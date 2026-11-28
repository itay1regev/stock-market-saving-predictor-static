---
description: Save screenshots of the website as it would look on phones (iPhone / Android sizes)
argument-hint: "[routes, e.g. #/news #/learn]  (default: main pages)"
---

Take screenshots of this website the way it will look in a phone browser, and save them as PNG files.

Routes to capture: $ARGUMENTS
If no routes were given, capture: #/news, one news article, #/learn, #/learn/topic/basics, one learn article,
#/backtest, #/etf/sp500, #/companies-by-weight/ta125, #/us-stocks/sp500, #/gemel/hishtalmut, #/indicators/us, #/terms.
Check the exact route patterns in src/App.tsx and pick real slugs/ids from data/Content and public/data.

Fast path: `scripts/phone_screenshots.mjs` already does steps 2–3 and 6. Start the dev server
(`npx vite --port 5180 --strictPort`, in the background), then run `node scripts/phone_screenshots.mjs [outDir]`
(default outDir: phone_screenshots). To capture other routes, edit the ROUTES list at the top of the script.
Then do steps 4, 5 and 7. Use the manual steps below only if the script fails.

Steps:
1. Start the dev server in the background from the repo root: `npx vite --port 5180 --strictPort`.
   Pages are at `http://localhost:5180/stock-market-saving-predictor-static/#/<route>` (HashRouter + Vite base path).
2. For each route, take screenshots with headless Microsoft Edge using phone emulation:
   - iPhone 14: viewport 390x844, device scale factor 3, iPhone Safari user agent
   - Small Android: viewport 360x800, device scale factor 3, Android Chrome user agent
   Take two shots per device:
   - **first screen** at the real phone height (844 / 800): what the user sees without scrolling
   - **full page**: viewport height 6000, or as tall as the content
   Example:
   ```
   "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu --hide-scrollbars \
     --window-size=390,844 --force-device-scale-factor=3 --virtual-time-budget=6000 \
     --user-agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" \
     --screenshot="docs/phone-screenshots/<date>/iphone14_<page>_first-screen.png" \
     "http://localhost:5180/stock-market-saving-predictor-static/#/news"
   ```
   If Edge headless doesn't apply the mobile viewport correctly (e.g. the desktop nav shows instead of the hamburger),
   use the Chrome DevTools Protocol (`Emulation.setDeviceMetricsOverride` with `mobile: true`) or Playwright,
   if it is already installed. Don't install new project dependencies.
3. Save the files in `docs/phone-screenshots/<YYYY-MM-DD>/`, named `<device>_<page>_<first-screen|full>.png`.
4. Open each screenshot with the Read tool and check it like a phone user would:
   - horizontal overflow or content cut off at the right edge
   - text too large or too small
   - tables that don't scroll inside their box
   - charts that don't fit
   - tap targets that are too small
   - Hebrew RTL alignment
5. Stop the dev server.
6. Write `docs/phone-screenshots/<YYYY-MM-DD>/index.html`: a simple gallery that shows the shots side by side in phone-shaped frames, labelled by page and device, so they can be viewed in one place.
7. Report: the folder path, a list of the files, and any problems you noticed per page with file:line suggestions.
   Don't change the site code unless I ask.
