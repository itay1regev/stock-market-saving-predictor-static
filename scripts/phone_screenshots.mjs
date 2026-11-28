/**
 * Phone screenshots of the site, as it would look on an iPhone 14 (390x844) and a small Android (360x800).
 * Drives headless Microsoft Edge through the Chrome DevTools Protocol (real mobile emulation: viewport,
 * touch, phone user agent). No npm dependencies; needs Node >= 22 (built-in WebSocket).
 *
 * Usage (from the repo root):
 *   1. npx vite --port 5180 --strictPort        (in another terminal)
 *   2. node scripts/phone_screenshots.mjs [outDir] [baseUrl] [edgePath]
 *
 * Defaults: outDir = phone_screenshots, baseUrl = http://localhost:5180/stock-market-saving-predictor-static/,
 * edgePath = the standard Edge install path on Windows.
 * Output: <device>_<page>_<first-screen|full>.png, report.json (page heights, horizontal-overflow check)
 * and index.html (a gallery of all shots in phone-shaped frames). Edit ROUTES below to change the pages.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const outDir = process.argv[2] || 'phone_screenshots';
const base = process.argv[3] || 'http://localhost:5180/stock-market-saving-predictor-static/';
const edgePath = process.argv[4] || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profileDir = mkdtempSync(join(tmpdir(), 'phone-shots-edge-'));
mkdirSync(outDir, { recursive: true });
try { await fetch(base); } catch { console.error(`Dev server not reachable at ${base}. Start it with: npx vite --port 5180 --strictPort`); process.exit(1); }

const ROUTES = [
  ['news', '#/news'],
  ['news-article', '#/news/nvidia-nvda-q3-earnings-nov-2026'],
  ['learn', '#/learn'],
  ['learn-topic-basics', '#/learn/topic/basics'],
  ['learn-article', '#/learn/compound-interest-explained'],
  ['backtest', '#/backtest'],
  ['etf-sp500', '#/etf/sp500'],
  ['companies-ta125', '#/companies-by-weight/ta125'],
  ['us-stocks-sp500', '#/us-stocks/sp500'],
  ['gemel-hishtalmut', '#/gemel/hishtalmut'],
  ['indicators-us', '#/indicators/us'],
  ['terms', '#/terms'],
];
const DEVICES = [
  { name: 'iphone14', width: 390, height: 844,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
  { name: 'android360', width: 360, height: 800,
    ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
];
const DPR = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const port = 9344;
const edge = spawn(edgePath, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`,
  `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.find((t) => t.type === 'page')) break; } catch {}
  await sleep(200);
}
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; const t = setTimeout(() => { pending.delete(i); rej(new Error(method + ': timeout')); }, 45000); pending.set(i, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

await send('Page.enable'); await send('Runtime.enable');
const report = [];
for (const d of DEVICES) {
  await send('Emulation.setDeviceMetricsOverride', { width: d.width, height: d.height, deviceScaleFactor: DPR, mobile: true });
  await send('Emulation.setUserAgentOverride', { userAgent: d.ua });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  for (const [name, route] of ROUTES) {
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(150);
    await send('Page.navigate', { url: base + route });
    // wait for network data + render
    // wait until the routed page has rendered real content (h1 inside main) and data has loaded
    for (let i = 0; i < 80; i++) {
      await sleep(250);
      const ready = await evalJs(`(() => { const m = document.querySelector('main'); return !!(m && m.querySelector('h1') && !/Loading/i.test(m.innerText.slice(0, 400))); })()`).catch(() => false);
      if (ready) break;
    }
    await sleep(1200);
    await evalJs('window.scrollTo(0,0)');
    const info = await evalJs(`(() => {
      const vw = window.innerWidth, sw = document.documentElement.scrollWidth;
      const offenders = [];
      if (sw > vw) for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 1 && r.width > 0) {
          let p = el.parentElement, clipped = false;
          while (p) { const ox = getComputedStyle(p).overflowX; if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') { clipped = true; break; } p = p.parentElement; }
          if (!clipped) offenders.push(el.tagName.toLowerCase() + '.' + String(el.className).slice(0, 80));
        }
      }
      return { vw, sw, height: document.documentElement.scrollHeight, title: document.querySelector('h1')?.textContent?.trim()?.slice(0, 80) || null, offenders: offenders.slice(0, 5) };
    })()`);
    const first = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(outDir, `${d.name}_${name}_first-screen.png`), Buffer.from(first.data, 'base64'));
    // full page: resize the emulated viewport to the content height; lower the scale on long pages
    // so the PNG stays under Chromium's ~16k px texture limit
    const h = Math.min(info.height, 15000);
    const fullDpr = Math.max(1, Math.min(DPR, Math.floor(15000 / h)));
    await send('Emulation.setDeviceMetricsOverride', { width: d.width, height: h, deviceScaleFactor: fullDpr, mobile: true });
    await sleep(800);
    const full = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(outDir, `${d.name}_${name}_full.png`), Buffer.from(full.data, 'base64'));
    await send('Emulation.setDeviceMetricsOverride', { width: d.width, height: d.height, deviceScaleFactor: DPR, mobile: true });
    info.fullDpr = fullDpr;
    report.push({ device: d.name, page: name, route, ...info });
    console.log(`${d.name} ${name}: h1="${info.title}" height=${info.height} overflow=${info.sw > info.vw ? info.sw - info.vw + 'px' : 'none'} ${info.offenders.join(' | ')}`);
  }
}
writeFileSync(join(outDir, 'report.json'), JSON.stringify({ routes: ROUTES, devices: DEVICES.map((d) => d.name), results: report }, null, 2));
ws.close(); edge.kill();

// ---- gallery
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LABELS = { iphone14: 'iPhone 14 · 390×844', android360: 'Android · 360×800' };
const byKey = new Map(report.map((x) => [`${x.device}|${x.page}`, x]));
const sections = ROUTES.map(([name, route]) => {
  const head = byKey.get(`${DEVICES[0].name}|${name}`);
  const figs = DEVICES.flatMap((d) => ['first-screen', 'full'].map((kind) => {
    const x = byKey.get(`${d.name}|${name}`);
    const ov = x.sw <= x.vw ? 'no horizontal overflow' : `overflow ${x.sw - x.vw}px`;
    const f = `${d.name}_${name}_${kind}.png`;
    return `<figure><div class="phone ${kind}"><a href="${f}" target="_blank"><img loading="lazy" src="${f}" alt="${esc(`${d.name} ${name} ${kind}`)}"></a></div>
<figcaption><b>${LABELS[d.name] ?? d.name}</b><br>${kind === 'full' ? 'Full page' : 'First screen'} · ${ov}</figcaption></figure>`;
  })).join('');
  return `<section><h2>${esc(name)} <code>${esc(route)}</code></h2><p class="h1">H1: ${esc(head.title)} · page height ${head.height}px</p><div class="row">${figs}</div></section>`;
}).join('\n');
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(outDir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Phone screenshots · BacktestIQ · ${today}</title>
<style>
body{font-family:"Segoe UI",system-ui,sans-serif;background:#f1f5f9;color:#0f172a;margin:0;padding:24px}
h1{margin:0 0 4px}.sub{color:#64748b;margin:0 0 24px}
section{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin-bottom:24px}
h2{margin:0;font-size:18px}code{font-size:13px;color:#4f46e5;background:#eef2ff;padding:1px 6px;border-radius:4px}
.h1{color:#64748b;font-size:13px;margin:4px 0 12px}
.row{display:flex;gap:22px;overflow-x:auto;padding-bottom:8px;align-items:flex-start}
figure{margin:0;flex:0 0 auto;text-align:center}
.phone{width:230px;height:470px;border:10px solid #111827;border-radius:34px;overflow:hidden;background:#111827;box-shadow:0 8px 24px rgba(15,23,42,.25)}
.phone.full{overflow-y:auto}.phone img{width:100%;display:block;border-radius:24px}.phone.full img{border-radius:24px 24px 0 0}
figcaption{font-size:12px;color:#475569;margin-top:8px;line-height:1.4}
</style></head><body>
<h1>Phone screenshots: BacktestIQ</h1>
<p class="sub">Captured ${today} with headless Edge in mobile emulation (mobile viewport, touch, phone user agent). First-screen shots at ${DPR}× scale; full-page shots scaled down on very long pages. Click a shot to open it full size; full-page frames scroll.</p>
${sections}
</body></html>`);
console.log(`Done: ${report.length * 2} screenshots + index.html in ${outDir}`);
try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
process.exit(0);
