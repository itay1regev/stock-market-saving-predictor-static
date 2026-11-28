"""
Convert the web_scraper Excel output into the static JSON snapshots under public/data/.

Replaces scripts/generate_static_data.py (which needed the old backend/ package). The JSON
shapes are exactly the ones the frontend already reads (src/types/index.ts, src/pages/*.tsx).
Fields the scraper does not collect are carried over from the existing JSON instead of being
dropped (Israeli fund English names/categories, yearly report tables, REIT NOI/FFO/NAV, ...).

Run from the repo root with the scraper's venv (needs openpyxl):

    web_scraper\\.venv\\Scripts\\python.exe scripts\\build_data_from_excel.py
    web_scraper\\.venv\\Scripts\\python.exe scripts\\build_data_from_excel.py --only etfs backtest
    web_scraper\\.venv\\Scripts\\python.exe scripts\\build_data_from_excel.py --src D:\\data --dry-run

Every dataset is built in memory and validated first. A dataset whose Excel file is missing or
fails validation is skipped with a warning and its existing JSON is left untouched.
"""
from __future__ import annotations

import argparse
import bisect
import calendar
import json
import math
import re
import statistics
import sys
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

try:
    import openpyxl
except ImportError:  # pragma: no cover
    sys.exit("openpyxl is required -- run with web_scraper\\.venv\\Scripts\\python.exe")

REPO_ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = REPO_ROOT / "public" / "data"
DEFAULT_SRC = REPO_ROOT / "web_scraper" / "output"

DATASETS = ["etfs", "backtest", "indicators", "ta125", "reits", "fund_exposure", "gemel"]
DASH = "—"  # em dash used by the frontend/old backend for "no value"


class SkipDataset(Exception):
    """Raised when a dataset can't be built or fails validation; its JSON is left untouched."""


# --------------------------------------------------------------------------- generic helpers
def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def dump_json(payload) -> str:
    return json.dumps(payload, indent=2, ensure_ascii=False)


def open_workbook(path: Path):
    if not path.exists():
        raise SkipDataset(f"missing source file {path}")
    return openpyxl.load_workbook(path, read_only=True, data_only=True)


def sheet_rows(ws) -> tuple[list, list[list]]:
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    if not rows:
        return [], []
    header = [str(h) if h is not None else "" for h in rows[0]]
    body = [r for r in rows[1:] if any(v not in (None, "") for v in r)]
    return header, body


def as_float(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return None if (isinstance(v, float) and math.isnan(v)) else float(v)
    s = str(v).strip().replace(",", "").replace("%", "")
    try:
        return float(s)
    except ValueError:
        return None


def as_str(v):
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def as_date(v) -> date | None:
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if isinstance(v, str) and v.strip():
        try:
            return date.fromisoformat(v.strip()[:10])
        except ValueError:
            return None
    return None


def mtime_date(path: Path) -> str:
    return datetime.fromtimestamp(path.stat().st_mtime).date().isoformat()


def pct(v, digits=2):
    return DASH if v is None else f"{v:.{digits}f}%"


def compact(v, prefix=""):
    if v is None:
        return DASH
    a = abs(v)
    for div, suffix in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if a >= div:
            return f"{prefix}{v / div:,.1f}{suffix}"
    return f"{prefix}{v:,.0f}"


# --------------------------------------------------------------------------- ETFs
ETF_SHEETS = {
    "S&P 500 ETFs": ("sp500", "us"),
    "MSCI World ETFs": ("msci-world", "us"),
    "Nasdaq 100 ETFs": ("nasdaq100", "us"),
    "Bond ETFs": ("bond", "us"),
    "S&P 500 - Israel": ("israel-sp500", "il_fund"),
    "Nasdaq 100 - Israel": ("israel-nasdaq100", "il_fund"),
    "MSCI World - Israel": ("israel-msci-world", "il_fund"),
    "TA 125 - Israel": ("israel-ta125", "il_fund"),
    "Sector Exposure": ("sector-exposure", "il_fund"),
    "iShares - TASE": ("ishares-tase", "ishares"),
}


def _etf_record(symbol, name, issuer, category, price, change, aum, expense, avg_volume, ytd, div_yield,
                treatment, currency, expense_digits):
    return {
        "symbol": symbol,
        "name": name,
        "issuer": issuer,
        "category": category,
        "price": price,
        "change_pct": change,
        "aum": aum,
        "expense_ratio": expense,
        "avg_volume": avg_volume,
        "ytd_return_pct": ytd,
        "dividend_yield_pct": div_yield,
        "dividend_treatment": treatment,
        "display_price": f"{currency}{price:,.2f}",
        "display_change_pct": pct(change),
        "display_aum": compact(aum, currency),
        "display_expense_ratio": pct(expense, expense_digits),
        "display_avg_volume": compact(avg_volume),
        "display_ytd_return_pct": pct(ytd),
        "display_dividend_yield_pct": pct(div_yield),
    }


def _etf_from_row(kind: str, r: dict, old: dict | None) -> dict:
    old = old or {}
    if kind == "us":
        sym = as_str(r["Symbol"])
        name = as_str(r["Name"]) or sym
        div_yield = as_float(r["Dividend yield %"])
        # The scraper guesses "Accumulating" whenever Yahoo omits the yield; the fund's policy
        # doesn't change, so keep the previously published value when the yield is missing.
        treatment = (old.get("dividend_treatment") if div_yield is None and old.get("dividend_treatment")
                     else as_str(r["Dividend treatment"]) or old.get("dividend_treatment") or DASH)
        return _etf_record(
            sym, name, as_str(r["Issuer"]) or DASH, as_str(r["Category"]) or DASH,
            as_float(r["Price"]) or 0.0, as_float(r["Change %"]) or 0.0, as_float(r["AUM"]),
            as_float(r["Expense ratio %"]), as_float(r["Avg volume"]), as_float(r["YTD return %"]), div_yield,
            treatment, "$", 2)
    if kind == "il_fund":
        sym = as_str(r["Fund number"])
        size = as_float(r["Fund size (₪M)"])
        mgmt, trustee = as_float(r["Management fee %"]), as_float(r["Trustee fee %"])
        expense = round((mgmt or 0) + (trustee or 0), 4) if (mgmt is not None or trustee is not None) else None
        return _etf_record(
            sym, old.get("name") or as_str(r["Name"]) or sym, old.get("issuer") or as_str(r["Manager"]) or DASH,
            old.get("category") or as_str(r["Classification"]) or DASH,
            as_float(r["Price (agorot)"]) or 0.0,  # published as-is (old site showed this number with ₪)
            as_float(r["Change 1 day %"]) or 0.0,
            float(round(size * 1_000_000)) if size is not None else None, expense, None,
            as_float(r["Year to date %"]), None, old.get("dividend_treatment") or "Accumulating", "₪", 3)
    # iShares on TASE: price in agorot -> shekels
    sym = as_str(r["Security number"])
    agorot = as_float(r["Last price (agorot)"])
    long_name = as_str(r["Long name"]) or sym
    default_treatment = "Accumulating" if "(ACC)" in long_name.upper() else DASH
    return _etf_record(
        sym, old.get("name") or long_name, old.get("issuer") or "iShares",
        old.get("category") or as_str(r["Underlying index"]) or DASH,
        round(agorot / 100, 6) if agorot else 0.0, as_float(r["Change 1 day %"]) or 0.0, None, None, None,
        as_float(r["Year to date %"]), None, old.get("dividend_treatment") or default_treatment, "₪", 2)


def build_etfs(src: Path, log) -> dict:
    path = src / "etfs.xlsx"
    wb = open_workbook(path)
    out, as_of = {}, set()
    for sheet, (variant, kind) in ETF_SHEETS.items():
        target = DATA_DIR / "etfs" / f"{variant}.json"
        old_list = (load_json(target) or {}).get("etfs", [])
        old_by_sym = {e["symbol"]: e for e in old_list}
        if sheet not in wb.sheetnames:
            log.warn(f"etfs: sheet '{sheet}' missing -> {variant}.json left untouched")
            continue
        header, body = sheet_rows(wb[sheet])
        records, fallback = [], 0
        for row in body:
            r = dict(zip(header, row))
            rec = _etf_from_row(kind, r, old_by_sym.get(as_str(row[0])))
            old = old_by_sym.get(rec["symbol"])
            if not rec["price"] or rec["price"] <= 0:
                if old and old.get("price"):
                    log.warn(f"etfs/{variant}: {rec['symbol']} has no price in Excel -> keeping previous record")
                    rec, fallback = old, fallback + 1
                else:
                    log.warn(f"etfs/{variant}: {rec['symbol']} has no price (none before either) -> price 0")
            for key in ("Last update", "Updated"):
                d = as_date(r.get(key))
                if d:
                    as_of.add(d.isoformat())
            records.append(rec)
        got = {e["symbol"] for e in records}
        for sym, old in old_by_sym.items():
            if sym not in got:
                log.warn(f"etfs/{variant}: {sym} missing from Excel -> keeping previous record")
                records.append(old)
                fallback += 1
        records.sort(key=lambda e: (e["aum"] is None, -(e["aum"] or 0)))
        if not records:
            log.warn(f"etfs/{variant}: no records -> left untouched")
            continue
        if old_list and fallback > len(records) / 2:
            log.warn(f"etfs/{variant}: {fallback}/{len(records)} records missing/invalid -> left untouched")
            continue
        out[target] = {"etfs": records}
        log.count(f"{variant}: {len(records)} ETFs" + (f" ({fallback} carried over)" if fallback else ""))
    if not out:
        raise SkipDataset("no ETF sheet passed validation")
    log.as_of(max(as_of) if as_of else f"file {mtime_date(path)}")
    return out


# --------------------------------------------------------------------------- indicators
COUNTRY_LABELS = {"us": "United States", "israel": "Israel", "germany": "Germany"}
NUM_RE = re.compile(r"^(?P<prefix>[^\d\-]*)(?P<num>-?[\d,]*\.?\d+)(?P<suffix>.*)$")


def infer_format(samples) -> dict | None:
    """Learn prefix/scale/decimals/suffix of an indicator's display strings from old (value, display) pairs."""
    for value, display in samples:
        m = NUM_RE.match(display or "")
        if not m or not value:
            continue
        n = float(m["num"].replace(",", ""))
        if n == 0:
            continue
        decimals = len(m["num"].split(".")[1]) if "." in m["num"] else 0
        return {"prefix": m["prefix"], "suffix": m["suffix"], "decimals": decimals,
                "scale": 10 ** round(math.log10(abs(value / n)))}
    return None


def format_indicator(value, fmt) -> str:
    if value is None:
        return DASH
    fmt = fmt or {"prefix": "", "suffix": "", "decimals": 2, "scale": 1}
    return f"{fmt['prefix']}{value / fmt['scale']:,.{fmt['decimals']}f}{fmt['suffix']}"


def build_indicators(src: Path, log) -> dict:
    out, as_of = {}, []
    for country, country_label in COUNTRY_LABELS.items():
        path = src / f"indicators_{country}.xlsx"
        target = DATA_DIR / "indicators" / f"{country}.json"
        old = load_json(target) or {}
        old_by_key = {i["key"]: i for i in old.get("indicators", [])}
        try:
            wb = open_workbook(path)
        except SkipDataset as exc:
            log.warn(f"indicators/{country}: {exc} -> left untouched")
            continue
        header, summary = sheet_rows(wb["Summary"])
        indicators, carried = [], 0
        for row in summary:
            r = dict(zip(header, row))
            key = as_str(r["Key"])
            prev_ind = old_by_key.get(key)
            yearly_path = DATA_DIR / "indicators" / country / f"{key}-yearly.json"
            old_yearly = load_json(yearly_path)
            points = []
            if key in wb.sheetnames:
                _, srows = sheet_rows(wb[key])
                points = [(as_date(d), as_float(v)) for d, v, *_ in srows]
                points = [(d, v) for d, v in points if d and v is not None]
            if len(points) < 2:
                if prev_ind:
                    log.warn(f"indicators/{country}/{key}: no usable series ({as_str(r.get('Note')) or 'empty'})"
                             " -> keeping previous values")
                    indicators.append(prev_ind)
                    carried += 1
                else:
                    log.warn(f"indicators/{country}/{key}: no usable series and no previous data -> dropped")
                continue
            samples = []
            if prev_ind:
                samples += [(prev_ind["value"], prev_ind["display_value"]),
                            (prev_ind["previous"], prev_ind["display_previous"])]
            if old_yearly:
                samples += [(p["value"], p["display_value"]) for p in reversed(old_yearly["points"])]
            fmt = infer_format(samples)
            if fmt is None:
                log.warn(f"indicators/{country}/{key}: no previous display format -> using plain 2 decimals")
            label = as_str(r["Indicator"]) or (prev_ind or {}).get("label") or key
            category = as_str(r["Category"]) or (prev_ind or {}).get("category") or ""
            (d_last, v_last), (_, v_prev) = points[-1], points[-2]
            if prev_ind and prev_ind.get("as_of") and d_last.isoformat() < prev_ind["as_of"]:
                # e.g. the scraper's exact-date YoY drops a month when the year-earlier value is missing.
                log.warn(f"indicators/{country}/{key}: Excel ends {d_last}, older than the published "
                         f"{prev_ind['as_of']} -> keeping previous values")
                indicators.append(prev_ind)
                carried += 1
                continue
            indicators.append({
                "key": key,
                "label": label,
                "category": category,
                "value": v_last,
                "previous": v_prev,
                "change": v_last - v_prev,
                "display_value": format_indicator(v_last, fmt),
                "display_previous": format_indicator(v_prev, fmt),
                "as_of": d_last.isoformat(),
                "source": "FRED",
                "sparkline": [{"date": d.isoformat(), "value": v} for d, v in points[-60:]],
            })
            as_of.append(d_last.isoformat())
            by_year: dict[int, float] = {}
            for d, v in points:
                by_year[d.year] = v  # last observation of each year
            out[yearly_path] = {
                "key": key, "label": label, "category": category, "source": "FRED",
                "points": [{"year": y, "value": v, "display_value": format_indicator(v, fmt)}
                           for y, v in sorted(by_year.items())],
            }
        if not indicators or (old_by_key and len(indicators) < 0.8 * len(old_by_key)):
            log.warn(f"indicators/{country}: only {len(indicators)} indicators (was {len(old_by_key)}) -> left untouched")
            for p in [p for p in out if p.parent.name == country]:
                del out[p]
            continue
        out[target] = {"country": country, "country_label": country_label, "indicators": indicators}
        log.count(f"{country}: {len(indicators)} indicators" + (f" ({carried} carried over)" if carried else ""))
    if not out:
        raise SkipDataset("no indicator file passed validation")
    log.as_of(f"latest observation {max(as_of)}" if as_of else "n/a")
    return out


# --------------------------------------------------------------------------- company workbooks (TA-125, REITs)
REPORT_SHEETS = {
    "רווח והפסד - רבעוני": "income_statement",
    "מאזן - רבעוני": "balance_sheet",
    "תזרים מזומנים - רבעוני": "cash_flow",
    "יחסים פיננסיים - רבעוני": "ratios",
}
PCT_CHANGE_AFTER = ("הכנסות", "רווח תפעולי", "רווח נקי")  # income-statement rows followed by "אחוז שינוי"
EMPTY_TABLE = {"periods": [], "rows": []}


def fmt_report_value(v) -> str:
    """Numbers as bizportal shows them: thousands separators, at most 2 decimals, no trailing zeros."""
    if v is None:
        return "--"
    if isinstance(v, str):
        return v.strip() or "--"
    v = float(v)
    if v.is_integer():
        return f"{int(v):,}"
    return f"{v:,.2f}".rstrip("0").rstrip(".")


def _pct_change_row(category, raw: list) -> dict:
    values = []
    for j, cur in enumerate(raw):
        prev = raw[j + 1] if j + 1 < len(raw) else None
        cur, prev = as_float(cur), as_float(prev)
        values.append(f"{(cur / prev - 1) * 100:.2f}%" if cur is not None and prev else DASH)
    return {"category": category, "label": "אחוז שינוי", "values": values}


def read_report_table(ws, add_pct_change=False) -> dict:
    header, body = sheet_rows(ws)
    periods = [h for h in header[2:] if h]
    rows = []
    for r in body:
        raw = (list(r[2:]) + [None] * len(periods))[:len(periods)]
        label = as_str(r[1]) or ""
        rows.append({"category": as_str(r[0]), "label": label, "values": [fmt_report_value(v) for v in raw]})
        if add_pct_change and label in PCT_CHANGE_AFTER:
            rows.append(_pct_change_row(as_str(r[0]), raw))
    return {"periods": periods, "rows": rows}


def find_company_workbook(src: Path, security_id: str) -> Path | None:
    matches = sorted((src / "companies").glob(f"{security_id}_*.xlsx"), key=lambda p: p.stat().st_mtime)
    return matches[-1] if matches else None


def read_company_workbook(path: Path) -> dict:
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    profile = {}
    if "פרופיל" in wb.sheetnames:
        _, body = sheet_rows(wb["פרופיל"])
        profile = {as_str(r[0]): r[1] for r in body if r and as_str(r[0])}
    tables = {}
    for sheet, key in REPORT_SHEETS.items():
        if sheet in wb.sheetnames:
            tables[key] = read_report_table(wb[sheet], add_pct_change=(key == "income_statement"))
    return {"profile": profile, "tables": tables}


def latest_ratio(ratios: dict, label: str):
    for row in ratios.get("rows", []):
        if row["label"] == label and row["values"]:
            return as_float(row["values"][0])
    return None


def build_company_detail(security_id: str, wbdata: dict, old_detail: dict | None, fallback: dict, log, tag) -> dict:
    """CompanyDetail from a company workbook; yearly tables (not scraped) come from the old JSON."""
    old_detail = old_detail or {}
    prof, tables = wbdata["profile"], wbdata["tables"]

    def periodic(key):
        quarterly = tables.get(key)
        old_periodic = old_detail.get(key) or {}
        if quarterly is None or not quarterly["periods"]:
            log.warn(f"{tag}: {security_id} has no '{key}' table -> keeping previous quarterly table")
            quarterly = old_periodic.get("quarterly") or EMPTY_TABLE
        return {"quarterly": quarterly, "yearly": old_periodic.get("yearly") or EMPTY_TABLE}

    ratios = tables.get("ratios")
    if ratios is None or not ratios["periods"]:
        log.warn(f"{tag}: {security_id} has no ratios table -> keeping previous ratios")
        ratios = old_detail.get("ratios") or EMPTY_TABLE
    founded = prof.get("שנת יסוד")
    return {
        "security_id": security_id,
        "name": as_str(prof.get("שם")) or old_detail.get("name") or fallback.get("name"),
        "profile_url": as_str(prof.get("פרופיל")) or old_detail.get("profile_url"),
        "reports_url": as_str(prof.get("דוחות")) or old_detail.get("reports_url"),
        "industry": as_str(prof.get("ענף")) or old_detail.get("industry") or fallback.get("industry"),
        "founded_year": as_str(int(founded) if isinstance(founded, float) else founded) or old_detail.get("founded_year"),
        "description": as_str(prof.get("תיאור")) or old_detail.get("description"),
        "is_saved": False,
        "ratios": ratios,
        "ratios_yearly": old_detail.get("ratios_yearly"),
        "balance_sheet": periodic("balance_sheet"),
        "income_statement": periodic("income_statement"),
        "cash_flow": periodic("cash_flow"),
    }


def company_record(security_id, name, industry, weight, pe, pb, roe, url) -> dict:
    return {
        "security_id": security_id,
        "name": name,
        "industry": industry,
        "weight_pct": weight,
        "pe": pe,
        "pb": pb,
        "roe_pct": roe,
        "bizportal_url": url,
        "display_weight_pct": pct(weight),
        "display_pe": DASH if pe is None else f"{pe:.2f}",
        "display_pb": DASH if pb is None else f"{pb:.2f}",
        "display_roe_pct": pct(roe),
        "is_saved": False,
    }


def read_company_list(path: Path) -> list[dict]:
    wb = open_workbook(path)
    _, body = sheet_rows(wb.worksheets[0])
    out = []
    for r in body:
        sid = as_str(r[0])
        if not sid:
            continue
        out.append({"security_id": sid, "name": as_str(r[1]), "ticker": as_str(r[2]), "weight_pct": as_float(r[3]),
                    "industry": as_str(r[4]), "market_cap": as_float(r[5]), "pe": as_float(r[6]),
                    "pb": as_float(r[7]), "roe_pct": as_float(r[8]), "url": as_str(r[9])})
    return out


def _company_entry(src, m, weight, old_rec, old_detail, log, tag):
    """Returns (list record, detail or None). Detail None => workbook missing, keep old detail file."""
    old_rec = old_rec or {}
    wb_path = find_company_workbook(src, m["security_id"])
    wbdata = read_company_workbook(wb_path) if wb_path else None
    if not wbdata or not wbdata["tables"]:
        log.warn(f"{tag}: no company workbook for {m['security_id']} {m.get('name') or ''}"
                 " -> keeping previous detail/ratios")
        rec = company_record(m["security_id"], m.get("name") or old_rec.get("name"),
                             m.get("industry") or old_rec.get("industry"), weight,
                             old_rec.get("pe"), old_rec.get("pb"), old_rec.get("roe_pct"),
                             m.get("url") or old_rec.get("bizportal_url"))
        return rec, None
    detail = build_company_detail(m["security_id"], wbdata, old_detail, m, log, tag)
    ratios = detail["ratios"]
    # Same as the old backend: P/E, P/B, ROE are the latest quarter of bizportal's ratio table.
    pe = latest_ratio(ratios, "מכפיל רווח")
    pb = latest_ratio(ratios, "מכפיל הון")
    roe = latest_ratio(ratios, "תשואה על ההון")
    rec = company_record(m["security_id"], m.get("name") or detail["name"], m.get("industry") or detail["industry"],
                         weight, pe if pe is not None else m.get("pe"), pb if pb is not None else m.get("pb"),
                         roe if roe is not None else m.get("roe_pct"),
                         m.get("url") or old_rec.get("bizportal_url"))
    return rec, detail


def build_ta125(src: Path, log) -> dict:
    path = src / "ta125_companies.xlsx"
    members = read_company_list(path)
    old_list = (load_json(DATA_DIR / "companies" / "ta125.json") or {}).get("companies", [])
    old_by_id = {c["security_id"]: c for c in old_list}
    out, companies, missing, periods = {}, [], 0, Counter()
    for m in members:
        if m["weight_pct"] is None:
            log.warn(f"ta125: {m['security_id']} has no weight -> skipped")
            continue
        detail_path = DATA_DIR / "companies" / "ta125" / f"{m['security_id']}.json"
        rec, detail = _company_entry(src, m, m["weight_pct"], old_by_id.get(m["security_id"]),
                                     load_json(detail_path), log, "ta125")
        companies.append(rec)
        if detail is None:
            missing += 1
            if not detail_path.exists():
                log.warn(f"ta125: {m['security_id']} has no detail page at all (link will 404)")
            continue
        out[detail_path] = detail
        if detail["ratios"]["periods"]:
            periods[detail["ratios"]["periods"][0]] += 1
    total_w = sum(c["weight_pct"] for c in companies)
    if len(companies) < max(50, 0.8 * len(old_list)):
        raise SkipDataset(f"only {len(companies)} companies (was {len(old_list)})")
    if not 95 <= total_w <= 105:
        raise SkipDataset(f"weights sum to {total_w:.2f}%, expected ~100%")
    if missing > 0.2 * len(companies):
        raise SkipDataset(f"{missing}/{len(companies)} company workbooks missing")
    out[DATA_DIR / "companies" / "ta125.json"] = {"companies": companies}
    log.count(f"{len(companies)} companies, {len(out) - 1} detail files"
              + (f", {missing} details kept from previous run" if missing else ""))
    log.as_of(f"file {mtime_date(path)}, latest quarter {periods.most_common(1)[0][0] if periods else 'n/a'}")
    return out


def build_reits(src: Path, log) -> dict:
    path = src / "reit_stocks.xlsx"
    reits = read_company_list(path)
    if not reits:
        raise SkipDataset("reit_stocks.xlsx has no rows")
    old_list = (load_json(DATA_DIR / "reit-stocks" / "list.json") or {}).get("stocks", [])
    old_by_id = {c["security_id"]: c for c in old_list}
    ta_path = src / "ta125_companies.xlsx"
    ta_weights = {m["security_id"]: m["weight_pct"] for m in read_company_list(ta_path)} if ta_path.exists() else {}
    out, stocks = {}, []
    for m in reits:
        sid = m["security_id"]
        detail_path = DATA_DIR / "reit-stocks" / f"{sid}.json"
        old_full = load_json(detail_path) or {}
        weight = ta_weights.get(sid)
        if weight is None:
            weight = (old_by_id.get(sid) or {}).get("weight_pct")
            log.warn(f"reits: {sid} not in TA-125 Excel -> weight carried over ({weight})")
        rec, detail = _company_entry(src, m, weight, old_by_id.get(sid), old_full.get("detail"), log, "reits")
        stocks.append(rec)
        if detail is None:
            continue
        if not old_full.get("years") or not old_full.get("source"):
            log.warn(f"reits: {sid} has no previous NOI/FFO/NAV data (not scraped) -> detail page not written")
            continue
        # years (NOI/FFO/NAV from investor presentations) and source are not scraped: carried over as-is.
        out[detail_path] = {"security_id": sid, "company": rec, "detail": detail,
                            "source": old_full["source"], "years": old_full["years"]}
    for sid, old in old_by_id.items():
        if sid not in {s["security_id"] for s in stocks}:
            log.warn(f"reits: {sid} missing from Excel -> keeping previous list entry")
            stocks.append(old)
    out[DATA_DIR / "reit-stocks" / "list.json"] = {"stocks": stocks}
    log.count(f"{len(stocks)} REITs, {len(out) - 1} detail files (years/source carried over)")
    log.as_of(f"file {mtime_date(path)}")
    return out


# --------------------------------------------------------------------------- fund exposure
FUND_SHEETS = {"MOR Israel TA-125": "mor-israel-ta125", "Yalin Lapidot TA-125 Value": "yalin-lapidot-ta125-value"}
EQUITY_GROUPS = {"מניות", "מניות חו'ל"}  # the old JSON listed Israeli + foreign shares only
UNKNOWN_SECTOR = "אחר"


def build_fund_exposure(src: Path, log) -> dict:
    path = src / "fund_exposure.xlsx"
    wb = open_workbook(path)
    sectors: dict[str, str] = {}
    old_by_fund = {}
    for fund in FUND_SHEETS.values():
        old_by_fund[fund] = {h["security_number"]: h for h in
                             (load_json(DATA_DIR / "fund-exposure" / f"{fund}.json") or {}).get("holdings", [])}
    for c in (load_json(DATA_DIR / "companies" / "ta125.json") or {}).get("companies", []):
        if c.get("industry"):
            sectors.setdefault(c["security_id"], c["industry"])
    for old in old_by_fund.values():
        for sid, h in old.items():
            if h["sector"] == UNKNOWN_SECTOR:  # our own placeholder from an earlier run
                h["sector"] = None
            else:
                sectors.setdefault(sid, h["sector"])
    ta_path = src / "ta125_companies.xlsx"
    fresh_industry = ({m["security_id"]: m["industry"] for m in read_company_list(ta_path) if m["industry"]}
                      if ta_path.exists() else {})
    out = {}
    for sheet, fund in FUND_SHEETS.items():
        if sheet not in wb.sheetnames:
            log.warn(f"fund_exposure: sheet '{sheet}' missing -> {fund}.json left untouched")
            continue
        header, body = sheet_rows(wb[sheet])
        holdings, unknown = [], []
        for r in body:
            group, name, number, ticker, weight = r[0], as_str(r[1]), as_str(r[2]), as_str(r[3]), as_float(r[4])
            if group not in EQUITY_GROUPS or not number or weight is None:
                continue
            sector = (old_by_fund[fund].get(number, {}).get("sector") or fresh_industry.get(number)
                      or sectors.get(number))
            if not sector:
                unknown.append(name)
                sector = UNKNOWN_SECTOR
            holdings.append({
                "security_name": name or number,
                "security_number": number,
                "ticker": ticker or "",
                "weight_pct": weight,
                "sector": sector,
                "display_weight_pct": f"{weight:.2f}%",
                "display_security_ref": f"{number} / {ticker}" if ticker else number,
            })
        holdings.sort(key=lambda h: -h["weight_pct"])
        total = sum(h["weight_pct"] for h in holdings)
        if len(holdings) < 20 or not 50 <= total <= 105:
            log.warn(f"fund_exposure/{fund}: {len(holdings)} holdings summing to {total:.1f}% -> left untouched")
            continue
        if unknown:
            log.warn(f"fund_exposure/{fund}: no sector known for {', '.join(unknown)} -> 'אחר'")
        out[DATA_DIR / "fund-exposure" / f"{fund}.json"] = {"holdings": holdings}
        log.count(f"{fund}: {len(holdings)} holdings, {total:.1f}% of fund")
    if not out:
        raise SkipDataset("no fund passed validation")
    log.as_of(f"file {mtime_date(path)}")
    return out


# --------------------------------------------------------------------------- gemel / pension (mygemel.net)
GEMEL_SHEETS = {"קרנות השתלמות": "hishtalmut", "קופות גמל": "kupot-gemel", "קרנות פנסיה": "pensia"}
GEMEL_SUBTITLE = "על בסיס תשואה מצטברת לפני דמי ניהול"
GEMEL_URLS = {  # same as web_scraper/scraper/config.py MYGEMEL_PAGES
    "hishtalmut": "https://www.mygemel.net/%D7%A7%D7%A8%D7%A0%D7%95%D7%AA-%D7%94%D7%A9%D7%AA%D7%9C%D7%9E%D7%95%D7%AA",
    "kupot-gemel": "https://www.mygemel.net/%D7%A7%D7%95%D7%A4%D7%95%D7%AA-%D7%92%D7%9E%D7%9C",
    "pensia": "https://www.mygemel.net/%D7%A4%D7%A0%D7%A1%D7%99%D7%94",
}


def build_gemel(src: Path, log) -> dict:
    path = src / "gemel_pension_funds.xlsx"
    wb = open_workbook(path)
    retrieved = mtime_date(path)
    out = {}
    for sheet, kind in GEMEL_SHEETS.items():
        target = DATA_DIR / "gemel" / f"{kind}.json"
        old = load_json(target) or {}
        old_subtitles = {g["title"]: g.get("subtitle") for g in old.get("groups", [])}
        if sheet not in wb.sheetnames:
            log.warn(f"gemel: sheet '{sheet}' missing -> {kind}.json left untouched")
            continue
        header, body = sheet_rows(wb[sheet])
        month_label = re.sub(r"\s*%\s*$", "", header[3]) if len(header) > 3 else ""
        groups: dict[str, dict] = {}
        for r in body:
            title, name, is_avg = as_str(r[0]) or "", as_str(r[1]) or "", as_str(r[2]) == "כן"
            returns = {"month": as_float(r[3]), "y1": as_float(r[4]), "y3": as_float(r[5]), "y5": as_float(r[6])}
            g = groups.setdefault(title, {"title": title, "subtitle": old_subtitles.get(title) or GEMEL_SUBTITLE,
                                          "month_label": month_label, "rows": [], "average": None})
            if is_avg:
                g["average"] = returns
            else:
                g["rows"].append({"name": name, **returns})
        n_rows = sum(len(g["rows"]) for g in groups.values())
        values = [v for g in groups.values() for row in g["rows"] for k, v in row.items() if k != "name"]
        if not groups or n_rows < 10 or sum(v is not None for v in values) < 0.5 * len(values):
            log.warn(f"gemel/{kind}: {len(groups)} groups / {n_rows} funds look incomplete -> left untouched")
            continue
        dropped = [g["title"] for g in old.get("groups", []) if g["title"] not in groups]
        if dropped:
            log.warn(f"gemel/{kind}: groups no longer on mygemel.net: {', '.join(dropped)}")
        out[target] = {"title": old.get("title") or sheet, "source": "mygemel.net",
                       "source_url": old.get("source_url") or GEMEL_URLS[kind], "retrieved": retrieved,
                       "groups": list(groups.values())}
        log.count(f"{kind}: {len(groups)} groups, {n_rows} funds, month {month_label}")
    if not out:
        raise SkipDataset("no gemel sheet passed validation")
    log.as_of(retrieved)
    return out


# --------------------------------------------------------------------------- backtest scenarios
BACKTEST_ASSETS = [("sp500", "SPY", "S&P 500 (SPY)"), ("nasdaq100", "QQQ", "Nasdaq 100 (QQQ)"),
                   ("msci_world", "URTH", "MSCI World (URTH)")]
BACKTEST_STYLES = {  # same amounts/labels as scripts/generate_static_data.py
    "lump_sum": (10000.0, 0.0, "Lump sum -- $10,000 upfront, no contributions"),
    "monthly_dca": (0.0, 500.0, "Monthly DCA -- $500/month, no upfront"),
    "combo": (10000.0, 500.0, "Lump sum + DCA -- $10,000 upfront + $500/month"),
}
BACKTEST_DAYS = 3652  # date.today() - timedelta(days=365.25 * 10) in the old generator
TRAILING = [("1Y", 1), ("3Y", 3), ("5Y", 5), ("7Y", 7), ("10Y", 10), ("15Y", 15), ("20Y", 20)]


def add_months(d: date, k: int) -> date:
    y, m = divmod(d.month - 1 + k, 12)
    y, m = d.year + y, m + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def run_backtest(dates: list[date], prices: list[float], requested_start: date, end: date,
                 initial: float, monthly: float) -> dict:
    """Monthly-sampled backtest, reverse-engineered from the old backend's published numbers:

    - valuation points: first trading day >= requested start, every calendar month-end, and the end date;
      prices are "as of" (last close on or before the date);
    - monthly contributions on requested_start + k months (k >= 1, <= end) at that date's as-of price;
    - monthly returns / stdev / drawdowns / trailing returns use the complete-month series only
      (the final partial month is excluded); CAGR = growth over those months ^ (1 / years) - 1 with
      years = (end - start).days / 365.25; Sharpe = CAGR / stdev (rf = 0);
      Sortino = CAGR / (sample stdev of negative monthly returns * sqrt(12));
    - all return statistics are time-weighted (same for lump sum and DCA); balances are per style.
    """
    def asof(d):
        i = bisect.bisect_right(dates, d) - 1
        if i < 0:
            raise ValueError(f"no price on or before {d}")
        return prices[i]

    start = dates[bisect.bisect_left(dates, requested_start)]
    month_ends, y, m = [], start.year, start.month
    while True:
        me = date(y, m, calendar.monthrange(y, m)[1])
        if me > end:
            break
        if me > start:
            month_ends.append(me)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    points = [start] + month_ends + ([end] if not month_ends or month_ends[-1] != end else [])
    complete = 1 + len(month_ends)  # points[:complete] = start + complete months

    contributions = []
    if monthly:
        k = 1
        while add_months(requested_start, k) <= end:
            contributions.append(add_months(requested_start, k))
            k += 1

    p0 = asof(start)
    units = initial / p0 if initial else 0.0
    contributed, ci = initial, 0
    growth, index = [], []
    for d in points:
        while ci < len(contributions) and contributions[ci] <= d:
            units += monthly / asof(contributions[ci])
            contributed += monthly
            ci += 1
        price = asof(d)
        growth.append({"date": d.isoformat(), "balance": units * price, "contributed": contributed})
        index.append(price / p0)

    idx_m = index[:complete]
    rets = [idx_m[i] / idx_m[i - 1] - 1 for i in range(1, len(idx_m))]
    years = (end - start).days / 365.25
    cagr = idx_m[-1] ** (1 / years) - 1
    stdev = statistics.stdev(rets) * math.sqrt(12) if len(rets) > 1 else 0.0
    neg = [r for r in rets if r < 0]
    downside = statistics.stdev(neg) * math.sqrt(12) if len(neg) > 1 else 0.0

    # Yearly return compounds the complete months of that year (so the current year stops at the
    # last month-end), while ending_balance is the balance at the year's last point (or the end date).
    annual, prev_m = [], 0
    for yr in range(start.year, end.year + 1):
        last_m = max(i for i, d in enumerate(points[:complete]) if d.year <= yr)
        last_i = max(i for i, d in enumerate(points) if d.year <= yr)
        annual.append({"year": yr, "return_pct": idx_m[last_m] / idx_m[prev_m] - 1,
                       "ending_balance": growth[last_i]["balance"]})
        prev_m = last_m

    drawdowns, peak_i, trough_i, in_dd = [], 0, 0, False
    mdates = points[:complete]
    for i in range(1, len(idx_m)):
        if idx_m[i] >= idx_m[peak_i]:
            if in_dd:
                drawdowns.append((peak_i, trough_i, i))
                in_dd = False
            peak_i = i
        else:
            if not in_dd or idx_m[i] < idx_m[trough_i]:
                trough_i = i
            in_dd = True
    if in_dd:
        drawdowns.append((peak_i, trough_i, None))
    dd_out = [{
        "peak_date": mdates[p].isoformat(),
        "trough_date": mdates[t].isoformat(),
        "recovery_date": mdates[r].isoformat() if r is not None else None,
        "depth_pct": idx_m[t] / idx_m[p] - 1,
        "length_days": (mdates[t] - mdates[p]).days,
        "recovery_days": (mdates[r] - mdates[t]).days if r is not None else None,
    } for p, t, r in drawdowns]
    dd_out.sort(key=lambda x: x["depth_pct"])

    trailing = []
    for label, n in TRAILING:
        months = 12 * n
        val = (idx_m[-1] / idx_m[-1 - months]) ** (1 / n) - 1 if months <= len(rets) else None
        trailing.append({"label": label, "years": float(n), "annualized_return_pct": val})
    trailing.append({"label": "Full Period", "years": round(years, 2), "annualized_return_pct": cagr})

    end_balance = growth[-1]["balance"]
    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "start_balance": float(initial),
        "end_balance": end_balance,
        "total_contributed": contributed,
        "total_gain": end_balance - contributed,
        "cagr": cagr,
        "annualized_stdev": stdev,
        "best_year": max(annual, key=lambda a: a["return_pct"]) if annual else None,
        "worst_year": min(annual, key=lambda a: a["return_pct"]) if annual else None,
        "max_drawdown_pct": dd_out[0]["depth_pct"] if dd_out else 0.0,
        "sharpe_ratio": cagr / stdev if stdev else None,
        "sortino_ratio": cagr / downside if downside else None,
        "growth_chart": growth,
        "annual_returns": annual,
        "drawdowns": dd_out[:10],
        "trailing_returns": trailing,
    }


def read_price_sheet(wb, symbol) -> tuple[list[date], list[float]]:
    if symbol not in wb.sheetnames:
        raise SkipDataset(f"backtest_prices.xlsx has no '{symbol}' sheet")
    _, body = sheet_rows(wb[symbol])
    pts = sorted((as_date(r[0]), as_float(r[1])) for r in body if as_date(r[0]))
    if any(p is None or p <= 0 for _, p in pts):
        raise SkipDataset(f"{symbol}: zero/missing prices in backtest_prices.xlsx")
    return [d for d, _ in pts], [p for _, p in pts]


def build_backtest_scenarios(price_data: dict, end: date) -> dict:
    """price_data: asset key -> (dates, prices). Returns the backtest-scenarios.json payload."""
    requested_start = end - timedelta(days=BACKTEST_DAYS)
    scenarios = {}
    for asset, _symbol, label in BACKTEST_ASSETS:
        dates, prices = price_data[asset]
        for style, (initial, monthly, style_label) in BACKTEST_STYLES.items():
            res = run_backtest(dates, prices, requested_start, end, initial, monthly)
            sid = f"{asset}__{style}"
            scenarios[sid] = {"asset": asset, "asset_label": label, **res, "scenario_id": sid,
                              "scenario_label": f"{label} -- {style_label}"}
    return scenarios


def build_backtest(src: Path, log) -> dict:
    path = src / "backtest_prices.xlsx"
    wb = open_workbook(path)
    data = {asset: read_price_sheet(wb, symbol) for asset, symbol, _ in BACKTEST_ASSETS}
    end = min(d[-1] for d, _ in data.values())  # last date every asset has a price for
    for asset, (dates, _) in data.items():
        span = (end - dates[0]).days
        if span < BACKTEST_DAYS - 10 or len(dates) < 2400:
            raise SkipDataset(f"{asset}: only {len(dates)} prices over {span} days (need ~10 years)")
        if dates[-1] != end:
            log.warn(f"backtest: {asset} has prices after {end}; using the common end date {end}")
    scenarios = build_backtest_scenarios(data, end)
    old = load_json(DATA_DIR / "backtest-scenarios.json") or {}
    for sid, s in scenarios.items():
        if len(s["growth_chart"]) < 100 or not s["end_balance"] > 0 or not math.isfinite(s["cagr"]):
            raise SkipDataset(f"{sid}: implausible result (end_balance={s['end_balance']}, cagr={s['cagr']})")
        if sid in old and abs(s["cagr"] - old[sid]["cagr"]) > 0.05:
            log.warn(f"backtest: {sid} CAGR moved {old[sid]['cagr']:.4f} -> {s['cagr']:.4f}")
    if set(old) and set(old) != set(scenarios):
        log.warn(f"backtest: scenario ids differ from previous JSON: {sorted(set(old) ^ set(scenarios))}")
    log.count(f"{len(scenarios)} scenarios, " + ", ".join(
        f"{a} CAGR {scenarios[a + '__lump_sum']['cagr']:.2%}" for a, _, _ in BACKTEST_ASSETS))
    first = next(iter(scenarios.values()))
    log.as_of(f"{first['start_date']} .. {first['end_date']}")
    return {DATA_DIR / "backtest-scenarios.json": scenarios}


# --------------------------------------------------------------------------- driver
BUILDERS = {"etfs": build_etfs, "backtest": build_backtest, "indicators": build_indicators, "ta125": build_ta125,
            "reits": build_reits, "fund_exposure": build_fund_exposure, "gemel": build_gemel}


class DatasetLog:
    def __init__(self, name):
        self.name, self.warnings, self.counts, self.asof = name, [], [], None

    def warn(self, msg):
        self.warnings.append(msg)
        print(f"  WARNING: {msg}")

    def count(self, msg):
        self.counts.append(msg)

    def as_of(self, msg):
        self.asof = msg


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--src", type=Path, default=DEFAULT_SRC, help="scraper output folder (default: %(default)s)")
    parser.add_argument("--only", nargs="+", choices=DATASETS, metavar="DATASET",
                        help=f"datasets to convert (default: all): {', '.join(DATASETS)}")
    parser.add_argument("--dry-run", action="store_true", help="build and validate, but don't write any JSON")
    args = parser.parse_args()
    src = args.src if args.src.is_absolute() else (Path.cwd() / args.src)
    if not src.is_dir():
        print(f"Source folder not found: {src}")
        return 2

    print(f"Source: {src}\nTarget: {DATA_DIR}{'  (dry run)' if args.dry_run else ''}\n")
    summary, failed = [], []
    for name in args.only or DATASETS:
        print(f"== {name}")
        log = DatasetLog(name)
        try:
            files = BUILDERS[name](src, log)
        except SkipDataset as exc:
            print(f"  SKIPPED: {exc} -- existing JSON left untouched")
            summary.append((name, "SKIPPED", str(exc), log))
            failed.append(name)
            continue
        except Exception as exc:  # unexpected data shape: never write half-built output
            print(f"  SKIPPED: unexpected error {type(exc).__name__}: {exc} -- existing JSON left untouched")
            summary.append((name, "SKIPPED", f"{type(exc).__name__}: {exc}", log))
            failed.append(name)
            continue
        changed = 0
        for path, payload in files.items():
            text = dump_json(payload)
            if not args.dry_run:
                if not path.exists() or path.read_text(encoding="utf-8") != text:
                    changed += 1
                path.parent.mkdir(parents=True, exist_ok=True)
                with open(path, "w", encoding="utf-8", newline="\n") as fh:
                    fh.write(text)
        summary.append((name, "OK", f"{len(files)} files" + ("" if args.dry_run else f" ({changed} changed)"), log))

    print("\nSummary")
    for name, status, info, log in summary:
        print(f"  {name:<14} {status:<8} {info}; as of {log.asof or 'n/a'}; {len(log.warnings)} warning(s)")
        for c in log.counts:
            print(f"      - {c}")
    if failed:
        print(f"\nSkipped datasets (existing JSON kept): {', '.join(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
