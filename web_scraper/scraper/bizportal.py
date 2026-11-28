"""Company profiles and quarterly financial reports from bizportal.co.il.

Only the public HTML pages are read. bizportal loads its *yearly* report tables through
an AJAX endpoint behind bot protection, so yearly tables are not scraped.
"""
from __future__ import annotations

import logging
import re
from pathlib import Path
from urllib.parse import urlparse

from bs4 import BeautifulSoup

from . import config
from .excel import Sheet, to_number, write_workbook
from .funder import ta125_members
from .http import BlockedError, Http

log = logging.getLogger(__name__)

BASE = "https://www.bizportal.co.il"
REPORT_SECTIONS = {
    "רווח והפסד": "רווח והפסד - רבעוני",
    "מאזן": "מאזן - רבעוני",
    "תזרים מזומנים": "תזרים מזומנים - רבעוני",
    "יחסים פיננסיים": "יחסים פיננסיים - רבעוני",
}


def _category(http: Http, sec_id: str) -> tuple[str, BeautifulSoup]:
    """bizportal redirects /capitalmarket/quote/generalview/<id> to the right category (biomed, realestates...)."""
    resp = http.get(f"{BASE}/capitalmarket/quote/generalview/{sec_id}")
    resp.raise_for_status()
    parts = urlparse(resp.url).path.strip("/").split("/")
    return parts[0], BeautifulSoup(resp.text, "html.parser")


def _labeled_stats(soup: BeautifulSoup) -> dict[str, str]:
    stats = {}
    for li in soup.select("li"):
        label = li.find("label")
        if not label:
            continue
        key = label.get_text(" ", strip=True).rstrip(":").strip()
        val = li.get_text(" ", strip=True)[len(label.get_text(" ", strip=True)):].strip(" :")
        if key and val and len(key) < 40:
            stats.setdefault(key, val)
    return stats


def _profile(soup: BeautifulSoup) -> dict[str, str]:
    info = {}
    wrap = soup.select_one(".paper_profile_wrap dl")
    if wrap:
        for dt in wrap.find_all("dt"):
            dd = dt.find_next_sibling("dd")
            info[dt.get_text(" ", strip=True)] = dd.get_text(" ", strip=True) if dd else ""
    desc = soup.select_one(".paper_desc")
    info["תיאור"] = desc.get_text("\n", strip=True) if desc else ""
    h1 = soup.find("h1")
    info["_h1"] = re.sub(r"^\s*מניית\s*", "", h1.get_text(strip=True)) if h1 else ""
    return info


def _report_tables(soup: BeautifulSoup) -> list[Sheet]:
    sheets = []
    for table in soup.select("table.biz_tbl"):
        hdr = table.find_previous(class_="hdr")
        section = re.sub(r"\s*\(.*?\)\s*$", "", hdr.get_text(strip=True)) if hdr else ""  # "יחסים פיננסים (%)"
        if section.startswith("יחסים"):  # spelled both "פיננסים" and "פיננסיים"
            section = "יחסים פיננסיים"
        title = REPORT_SECTIONS.get(section)
        if not title:
            continue
        periods = [th.get_text(strip=True) for th in table.find_all("th")][1:]
        rows, category = [], None
        for tr in table.find_all("tr")[1:]:
            cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
            if len(cells) == 1:
                category = cells[0]
                continue
            if not cells:
                continue
            rows.append([category, cells[0]] + [to_number(v) for v in cells[1:]])
        sheets.append(Sheet(title, ["קטגוריה", "שורה"] + periods, rows, rtl=True))
    return sheets


def _find_row(sheets: list[Sheet], sheet_title: str, label: str) -> list | None:
    for s in sheets:
        if s.title == sheet_title:
            for r in s.rows:
                if r[1] == label:
                    return r[2:]
    return None


def scrape_company(http: Http, sec_id: str, out_dir: Path) -> dict:
    category, general = _category(http, sec_id)
    stats = _labeled_stats(general)
    profile_soup = BeautifulSoup(http.text(f"{BASE}/{category}/quote/profile/{sec_id}"), "html.parser")
    reports_soup = BeautifulSoup(http.text(f"{BASE}/{category}/quote/reports/{sec_id}"), "html.parser")
    profile = _profile(profile_soup)
    reports = _report_tables(reports_soup)

    name = profile.get("_h1") or profile.get("שם חברה") or sec_id
    market_cap = to_number(stats.get("שווי שוק (אלפי ₪)"))
    pe = to_number(stats.get("מכפיל רווח"))
    equity = _find_row(reports, "מאזן - רבעוני", "הון עצמי")
    net_income = _find_row(reports, "רווח והפסד - רבעוני", "רווח נקי")
    latest_equity = equity[0] if equity and isinstance(equity[0], (int, float)) else None
    ttm_income = sum(v for v in (net_income or [])[:4] if isinstance(v, (int, float))) if net_income else None
    pb = round(market_cap / latest_equity, 2) if market_cap and latest_equity and latest_equity > 0 else None
    roe = round(ttm_income / latest_equity * 100, 2) if ttm_income is not None and latest_equity and latest_equity > 0 else None

    profile_rows = [
        ["מספר נייר", sec_id], ["שם", name], ["שם חברה", profile.get("שם חברה")], ["ענף", profile.get("ענף")],
        ["שנת יסוד", profile.get("שנת יסוד")], ["רו\"ח", profile.get('רו"ח')], ["אתר הבית", profile.get("אתר הבית")],
        ["שווי שוק (אלפי ₪)", market_cap], ["מכפיל רווח", pe], ["תשואה מתחילת השנה", stats.get("השנה")],
        ["תשואה 12 חודשים", stats.get("12 חודשים")], ["תיאור", profile.get("תיאור")],
        ["פרופיל", f"{BASE}/{category}/quote/profile/{sec_id}"], ["דוחות", f"{BASE}/{category}/quote/reports/{sec_id}"],
    ]
    safe_name = re.sub(r'[\\/:*?"<>|]', "", name).strip() or sec_id
    write_workbook(out_dir / "companies" / f"{sec_id}_{safe_name}.xlsx",
                   [Sheet("פרופיל", ["שדה", "ערך"], profile_rows, rtl=True)] + reports)
    return {
        "security_id": sec_id, "name": name, "industry": profile.get("ענף"), "market_cap": market_cap, "pe": pe,
        "pb": pb, "roe_pct": roe, "url": f"{BASE}/{category}/quote/generalview/{sec_id}",
    }


LIST_HEADERS = ["מספר נייר", "שם", "סימול", "משקל במדד (קירוב) %", "ענף", "שווי שוק (אלפי ₪)", "מכפיל רווח (P/E)",
                "מכפיל הון (P/B) מחושב", "תשואה על ההון (ROE) מחושב %", "bizportal"]


def scrape_ta125(http: Http, out_dir: Path) -> Path:
    members = ta125_members(http)
    log.info("  TA-125: %d members from tracker fund %s", len(members), config.TA125_TRACKER_FUND)
    rows = []
    for i, m in enumerate(members, 1):
        try:
            c = scrape_company(http, m["security_id"], out_dir)
            log.info("  [%d/%d] bizportal %s %s", i, len(members), m["security_id"], c["name"])
        except (BlockedError, Exception) as exc:
            log.warning("  [%d/%d] bizportal %s failed: %s", i, len(members), m["security_id"], exc)
            c = {"name": m["name"]}
        rows.append([m["security_id"], c.get("name"), m["ticker"], round(m["weight_pct"], 4), c.get("industry"),
                     c.get("market_cap"), c.get("pe"), c.get("pb"), c.get("roe_pct"), c.get("url")])
    note = Sheet("הערות", ["הערה"], [
        [f"רשימת החברות והמשקלים מבוססת על אחזקות קרן המחקה {config.TA125_TRACKER_FUND} באתר funder.co.il, "
         "מנורמלת ל-100%. זהו קירוב למשקל במדד, לא נתון רשמי של הבורסה."],
        ["P/B = שווי שוק / הון עצמי ברבעון האחרון. ROE = רווח נקי ב-4 הרבעונים האחרונים / הון עצמי ברבעון האחרון."],
    ], rtl=True)
    return write_workbook(out_dir / "ta125_companies.xlsx", [Sheet("TA-125", LIST_HEADERS, rows, rtl=True), note])


def scrape_reits(http: Http, out_dir: Path) -> Path:
    rows = []
    for sec_id in config.REIT_SECURITY_IDS:
        try:
            c = scrape_company(http, sec_id, out_dir)
            log.info("  REIT %s %s", sec_id, c["name"])
        except Exception as exc:
            log.warning("  REIT %s failed: %s", sec_id, exc)
            continue
        rows.append([sec_id, c["name"], None, None, c["industry"], c["market_cap"], c["pe"], c["pb"], c["roe_pct"],
                     c["url"]])
    return write_workbook(out_dir / "reit_stocks.xlsx", [Sheet("REITs", LIST_HEADERS, rows, rtl=True)])
