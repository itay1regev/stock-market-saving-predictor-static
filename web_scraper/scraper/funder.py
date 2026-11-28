"""Israeli funds, TASE-listed ETFs and fund holdings from funder.co.il.

Fund pages embed their data as JavaScript variables (`var fundData = {...}`), so we
read those JSON objects instead of parsing the rendered HTML.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path

from . import config
from .excel import Sheet, to_number, write_workbook
from .http import Http

log = logging.getLogger(__name__)

BASE = "https://www.funder.co.il"


def _js_var(html: str, name: str):
    marker = f"var {name} ="
    i = html.find(marker)
    if i < 0:
        return None
    i += len(marker)
    while html[i].isspace():
        i += 1
    value, _ = json.JSONDecoder().raw_decode(html[i:])
    return value


def fund_page(http: Http, fund_id: str) -> tuple[dict, list]:
    html = http.text(f"{BASE}/fund/{fund_id}")
    data = _js_var(html, "fundData")
    if not data or not data.get("x"):
        raise ValueError(f"no fundData on funder.co.il/fund/{fund_id}")
    return data["x"][0], _js_var(html, "fundHoldingItemsData") or []


def etf_page(http: Http, sec_id: str) -> tuple[dict, list]:
    html = http.text(f"{BASE}/etf/{sec_id}")
    data = _js_var(html, "fundData")
    if not data or not data.get("x"):
        raise ValueError(f"no fundData on funder.co.il/etf/{sec_id}")
    graph = (_js_var(html, "fundGraphData") or {}).get("x") or []
    return data["x"][0], graph


FUND_HEADERS = [
    "Fund number", "Name", "Long name", "Manager", "Classification", "Price (agorot)", "Change 1 day %",
    "Month to date %", "Year to date %", "1 year %", "3 years %", "Fund size (₪M)", "Size date",
    "Management fee %", "Trustee fee %", "Entry fee %", "Established", "Last update", "URL",
]


def israeli_fund_sheets(http: Http) -> list[Sheet]:
    sheets = []
    for title, ids in config.ISRAELI_FUNDS.items():
        rows = []
        for fid in ids:
            try:
                f, _ = fund_page(http, fid)
            except Exception as exc:
                log.warning("  funder fund %s failed: %s", fid, exc)
                continue
            rows.append([
                fid, f.get("fundName"), f.get("fundLongName"), f.get("fundMng"),
                " / ".join(x for x in (f.get("kotertRashitStr"), f.get("kotertMishnitStr")) if x),
                f.get("buyPrice"), f.get("1day"), f.get("monthBegin"), f.get("yearBegin"), f.get("1year"),
                f.get("3year"), f.get("rSize"), (f.get("rDate") or "")[:10], f.get("nihol"), f.get("nemanut"),
                f.get("hosafa"), (f.get("establishDate") or "")[:10], (f.get("lastUpdate") or "")[:10],
                f"{BASE}/fund/{fid}",
            ])
            log.info("  funder fund %s", fid)
        sheets.append(Sheet(title, FUND_HEADERS, rows))
    return sheets


ETF_HEADERS = [
    "Security number", "ISIN", "Name", "Long name", "Manager", "Underlying index", "Currency",
    "Last price (agorot)", "Price date", "Change 1 day %", "Month to date %", "Year to date %", "1 year %",
    "3 years %", "Updated", "URL",
]


def ishares_sheet(http: Http) -> Sheet:
    rows = []
    for sid in config.ISHARES_TASE:
        try:
            e, graph = etf_page(http, sid)
        except Exception as exc:
            log.warning("  funder ETF %s failed: %s", sid, exc)
            continue
        last = graph[-1] if graph else {}
        rows.append([
            sid, e.get("isin"), e.get("fundName"), e.get("fundLongName"), e.get("managerName"),
            e.get("UnderlyingAssetVal"), e.get("CurrencyValue"), last.get("p"), last.get("c"), e.get("y1d"),
            e.get("ymb"), e.get("yyb"), e.get("y1y"), e.get("y3y"), (e.get("yUpdate") or "")[:10],
            f"{BASE}/etf/{sid}",
        ])
        log.info("  funder ETF %s", sid)
    return Sheet("iShares - TASE", ETF_HEADERS, rows)


HOLDING_HEADERS = ["Asset group", "Security name", "Security number / ISIN", "Ticker", "Weight %",
                   "Value (₪K)", "Quantity", "Daily change %"]


def holdings_rows(groups: list) -> list[list]:
    rows = []
    for g in groups:
        for h in g.get("holdingItemsList", []):
            rows.append([
                g.get("title"), h.get("aName"), h.get("assetId") or None, h.get("TICKER") or None,
                to_number(h.get("perc")), to_number(h.get("valShk")), to_number(h.get("amount")),
                to_number(h.get("dailyCng")),
            ])
    return rows


def scrape_fund_exposure(http: Http, out_dir: Path) -> Path:
    sheets = []
    for title, fid in config.FUND_EXPOSURE.items():
        f, groups = fund_page(http, fid)
        sheets.append(Sheet(title, HOLDING_HEADERS, holdings_rows(groups), rtl=True))
        log.info("  funder holdings %s (%s): %s", title, fid, (f.get("rDate") or "")[:10])
    return write_workbook(out_dir / "fund_exposure.xlsx", sheets)


def ta125_members(http: Http) -> list[dict]:
    """TA-125 members with approximate index weights, from a TA-125 tracker fund's holdings."""
    _f, groups = fund_page(http, config.TA125_TRACKER_FUND)
    members = []
    for g in groups:
        if g.get("title") not in ("מניות", "יחידות השתתפות"):
            continue
        for h in g["holdingItemsList"]:
            if h.get("assetId"):
                members.append({"security_id": h["assetId"], "name": h.get("aName"), "ticker": h.get("TICKER"),
                                "perc": float(h.get("perc") or 0)})
    total = sum(m["perc"] for m in members) or 1
    for m in members:
        m["weight_pct"] = m["perc"] / total * 100
    members.sort(key=lambda m: m["weight_pct"], reverse=True)
    return members
