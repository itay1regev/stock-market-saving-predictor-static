"""US-listed ETF quotes and backtest price history from Yahoo Finance (via yfinance)."""
from __future__ import annotations

import logging
from datetime import date, timedelta
from pathlib import Path

from . import config
from .excel import Sheet, write_workbook

log = logging.getLogger(__name__)

ETF_HEADERS = [
    "Symbol", "Name", "Issuer", "Category", "Currency", "Price", "Change %", "AUM",
    "Expense ratio %", "Avg volume", "YTD return %", "Dividend yield %", "Dividend treatment",
]


def _etf_row(symbol: str) -> list:
    import yfinance as yf

    info = yf.Ticker(symbol).info or {}
    name = info.get("longName") or info.get("shortName") or symbol
    div_yield = info.get("dividendYield")
    treatment = "Accumulating" if ("Acc" in name or not div_yield) else "Distributing"
    return [
        symbol,
        name,
        info.get("fundFamily"),
        info.get("category"),
        info.get("currency"),
        info.get("regularMarketPrice"),
        info.get("regularMarketChangePercent"),
        info.get("totalAssets"),
        info.get("netExpenseRatio"),
        info.get("averageVolume"),
        info.get("ytdReturn"),
        div_yield,
        treatment,
    ]


def us_etf_sheets() -> list[Sheet]:
    sheets = []
    for title, symbols in config.US_ETFS.items():
        rows = []
        for sym in symbols:
            try:
                rows.append(_etf_row(sym))
                log.info("  Yahoo %s", sym)
            except Exception as exc:  # one bad ticker shouldn't stop the run
                log.warning("  Yahoo %s failed: %s", sym, exc)
        sheets.append(Sheet(title, ETF_HEADERS, rows))
    return sheets


def scrape_backtest_prices(out_dir: Path) -> Path:
    import yfinance as yf

    end = date.today()
    start = end - timedelta(days=round(365.25 * config.BACKTEST_YEARS))
    sheets = []
    for label, symbol in config.BACKTEST_ASSETS.items():
        df = yf.download(symbol, start=start.isoformat(), end=(end + timedelta(days=1)).isoformat(),
                         auto_adjust=True, progress=False)
        if df.empty:
            log.warning("  no price data for %s", symbol)
            continue
        close = df["Close"][symbol] if hasattr(df["Close"], "columns") else df["Close"]
        rows = [[idx.date(), float(v)] for idx, v in close.dropna().items()]
        sheets.append(Sheet(f"{symbol}", ["Date", f"{label} adjusted close"], rows))
        log.info("  Yahoo prices %s: %d days", symbol, len(rows))
    return write_workbook(out_dir / "backtest_prices.xlsx", sheets)
