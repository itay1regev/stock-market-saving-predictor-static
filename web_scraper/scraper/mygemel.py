"""Study fund (קרנות השתלמות), provident fund (קופות גמל) and pension fund returns from mygemel.net."""
from __future__ import annotations

import logging
from pathlib import Path

from bs4 import BeautifulSoup

from . import config
from .excel import Sheet, to_number, write_workbook
from .http import Http

log = logging.getLogger(__name__)

AVERAGE_LABEL = "תשואה ממוצעת לקבוצה"


def parse_page(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    groups = []
    for wrap in soup.select(".comparison-cube-table-wrapper"):
        title = wrap.select_one("h2.title")
        table = wrap.find("table")
        if not table:
            continue
        heads = [th.get_text(strip=True) for th in table.find_all("th")]
        rows = []
        for tr in table.find_all("tr"):
            tds = tr.find_all("td")
            if len(tds) < 5:
                continue
            vals = [to_number(td.get("data-value", td.get_text(strip=True))) for td in tds[1:5]]
            rows.append([tds[0].get_text(" ", strip=True)] + vals)
        groups.append({"title": title.get_text(strip=True) if title else "", "month": heads[1] if len(heads) > 1 else "",
                       "rows": rows})
    return groups


def scrape_mygemel(http: Http, out_dir: Path) -> Path:
    sheets = []
    for kind, url in config.MYGEMEL_PAGES.items():
        groups = parse_page(http.text(url))
        month = next((g["month"] for g in groups if g["month"]), "חודש אחרון")
        rows = []
        for g in groups:
            for r in g["rows"]:
                rows.append([g["title"], r[0], "כן" if r[0] == AVERAGE_LABEL else "", *r[1:]])
        headers = ["מסלול", "שם הקופה", "ממוצע קבוצה", f"{month} %", "שנה %", "3 שנים %", "5 שנים %"]
        sheets.append(Sheet(kind, headers, rows, rtl=True))
        log.info("  mygemel %s: %d tracks, %d rows", kind, len(groups), len(rows))
    return write_workbook(out_dir / "gemel_pension_funds.xlsx", sheets)
