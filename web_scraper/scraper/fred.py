"""Macroeconomic indicators from FRED (Federal Reserve Bank of St. Louis), via the public CSV download."""
from __future__ import annotations

import csv
import io
import logging
from datetime import date
from pathlib import Path

from . import config
from .excel import Sheet, write_workbook
from .http import Http

log = logging.getLogger(__name__)

FRED_CSV = "https://fred.stlouisfed.org/graph/fredgraph.csv"
COUNTRY_LABELS = {"us": "United States", "israel": "Israel", "germany": "Germany"}


def fetch_series(http: Http, series_id: str) -> list[tuple[date, float]]:
    text = http.text(FRED_CSV, params={"id": series_id})
    rows = list(csv.reader(io.StringIO(text)))
    out = []
    for r in rows[1:]:
        if len(r) < 2 or r[1] in ("", "."):
            continue
        out.append((date.fromisoformat(r[0]), float(r[1])))
    return out


def yoy(points: list[tuple[date, float]]) -> list[tuple[date, float]]:
    by_date = dict(points)
    out = []
    for d, v in points:
        prev = by_date.get(date(d.year - 1, d.month, d.day))
        if prev:
            out.append((d, (v / prev - 1) * 100))
    return out


def scrape_indicators(http: Http, out_dir: Path) -> list[Path]:
    paths = []
    for country, indicators in config.FRED_INDICATORS.items():
        summary, series_sheets = [], []
        for key, label, category, series_id, transform in indicators:
            try:
                points = fetch_series(http, series_id)
                if transform == "yoy":
                    points = yoy(points)
            except Exception as exc:
                log.warning("  FRED %s (%s) failed: %s", series_id, key, exc)
                summary.append([key, label, category, series_id, transform or "", None, None, None, f"error: {exc}"])
                continue
            latest = points[-1] if points else (None, None)
            previous = points[-2][1] if len(points) > 1 else None
            summary.append([key, label, category, series_id, transform or "", latest[0], latest[1], previous, ""])
            unit = "% change vs 12 months earlier" if transform == "yoy" else "value"
            series_sheets.append(Sheet(key, ["Date", f"{label} ({unit})"], points))
            log.info("  FRED %s/%s (%s): %d points", country, key, series_id, len(points))
        headers = ["Key", "Indicator", "Category", "FRED series", "Transform", "Latest date", "Latest value",
                   "Previous value", "Note"]
        sheets = [Sheet("Summary", headers, summary)] + series_sheets
        paths.append(write_workbook(out_dir / f"indicators_{country}.xlsx", sheets))
    return paths
