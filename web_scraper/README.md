# web_scraper

Standalone scrapers that collect the data shown on the website and save it as Excel (`.xlsx`) files.

This folder is self-contained: it doesn't import anything from the web app, and the web app doesn't
use anything from here. It has its own Python dependencies (`requirements.txt`).

## Setup

Requires Python 3.10+.

```bash
cd web_scraper
python -m venv .venv
.venv\Scripts\activate          # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
```

## Run

```bash
python run.py                          # all data sets -> ./output
python run.py --only etfs indicators   # just some data sets
python run.py --out D:\data --delay 2  # other output folder, slower request pace
```

A full run takes roughly 10 minutes, most of it the TA-125 company pages (about 380 requests at
one request per second).

## Data sets and output files

| `--only` name   | Output file(s)                                   | Source |
|-----------------|--------------------------------------------------|--------|
| `etfs`          | `etfs.xlsx` (one sheet per ETF / fund category)  | Yahoo Finance (US ETFs), funder.co.il (Israeli funds, iShares on TASE) |
| `backtest`      | `backtest_prices.xlsx` (10 years of daily adjusted closes for SPY, QQQ, URTH) | Yahoo Finance |
| `indicators`    | `indicators_us.xlsx`, `indicators_israel.xlsx`, `indicators_germany.xlsx` (summary sheet + full history per indicator) | FRED |
| `ta125`         | `ta125_companies.xlsx` + `companies/<id>_<name>.xlsx` per company (profile, quarterly P&L, balance sheet, cash flow, ratios) | funder.co.il (member list), bizportal.co.il |
| `reits`         | `reit_stocks.xlsx` + `companies/<id>_<name>.xlsx` | bizportal.co.il |
| `fund_exposure` | `fund_exposure.xlsx` (full holdings per fund)    | funder.co.il |
| `gemel`         | `gemel_pension_funds.xlsx` (קרנות השתלמות, קופות גמל, קרנות פנסיה) | mygemel.net |

What gets scraped (tickers, fund numbers, FRED series, REITs) is listed in `scraper/config.py`.

## Notes and limitations

- **TA-125 weights are approximate.** There's no public page with official index weights that can be
  read without an API key, so the member list and weights come from the holdings of a TA-125 tracker
  fund (`TA125_TRACKER_FUND` in `config.py`), normalised to 100%. P/B and ROE are computed from the
  quarterly reports (see the notes sheet in `ta125_companies.xlsx`).
- **Only quarterly financial reports.** bizportal serves its yearly report tables through a request
  that is behind bot protection. The scraper doesn't try to get around that, so yearly tables are not
  included.
- **REIT NOI / FFO / NAV figures are not scraped.** On the website they come from REIT investor
  presentations (PDFs on TASE MAYA) and were extracted per report; that isn't automated here.
- **FRED series IDs** were matched to the website's indicators by comparing values. Values can differ
  slightly from the website because FRED revises past data.
- The scraper identifies itself with its own User-Agent, waits between requests to the same site,
  and skips (with a warning) anything that fails or is blocked instead of retrying aggressively.
- **Check each site's terms of use** before republishing data. Some (for example mygemel.net,
  "all rights reserved") may not allow it.
- On networks that inspect TLS traffic (corporate proxies, some antivirus), the scraper adds the
  Windows certificate store to the CA bundle automatically (`scraper/http.py`).
