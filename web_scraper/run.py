"""Scrape all of the website's data sources and save them as XLSX files.

Usage:
    python run.py                        # everything, into ./output
    python run.py --only etfs indicators # selected data sets
    python run.py --out D:/data --delay 2
"""
from __future__ import annotations

import argparse
import logging
import sys
import time
from pathlib import Path

from scraper.http import Http, install_ca_bundle

DATASETS = ["etfs", "backtest", "indicators", "ta125", "reits", "fund_exposure", "gemel"]


def run_dataset(name: str, http: Http, out: Path) -> list[Path]:
    # Imports are local so a missing optional package only breaks the data set that needs it.
    if name == "etfs":
        from scraper import funder, yahoo
        from scraper.excel import write_workbook

        sheets = yahoo.us_etf_sheets() + funder.israeli_fund_sheets(http) + [funder.ishares_sheet(http)]
        return [write_workbook(out / "etfs.xlsx", sheets)]
    if name == "backtest":
        from scraper import yahoo

        return [yahoo.scrape_backtest_prices(out)]
    if name == "indicators":
        from scraper import fred

        return fred.scrape_indicators(http, out)
    if name == "ta125":
        from scraper import bizportal

        return [bizportal.scrape_ta125(http, out)]
    if name == "reits":
        from scraper import bizportal

        return [bizportal.scrape_reits(http, out)]
    if name == "fund_exposure":
        from scraper import funder

        return [funder.scrape_fund_exposure(http, out)]
    if name == "gemel":
        from scraper import mygemel

        return [mygemel.scrape_mygemel(http, out)]
    raise ValueError(name)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", nargs="+", choices=DATASETS, help="data sets to scrape (default: all)")
    parser.add_argument("--out", type=Path, default=Path(__file__).parent / "output", help="output folder")
    parser.add_argument("--delay", type=float, default=1.0, help="seconds between requests to the same site")
    parser.add_argument("-v", "--verbose", action="store_true")
    args = parser.parse_args()

    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(message)s",
                        stream=sys.stdout)
    for noisy in ("urllib3", "yfinance", "peewee", "curl_cffi"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    install_ca_bundle()

    http = Http(delay_seconds=args.delay)
    failed = []
    for name in args.only or DATASETS:
        start = time.monotonic()
        logging.info("== %s", name)
        try:
            for path in run_dataset(name, http, args.out):
                logging.info("   saved %s", path)
        except Exception as exc:
            failed.append(name)
            logging.exception("   %s failed: %s", name, exc)
        logging.info("   (%.0fs)", time.monotonic() - start)
    if failed:
        logging.error("Failed data sets: %s", ", ".join(failed))
        return 1
    logging.info("Done. Files are in %s", args.out.resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
