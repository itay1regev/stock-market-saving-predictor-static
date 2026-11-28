"""What to scrape. Edit these lists to add or remove securities, funds or indicators."""

# ---------------------------------------------------------------- Yahoo Finance
US_ETFS = {
    "S&P 500 ETFs": ["VOO", "IVV", "SPY", "RSP", "SPLG"],
    "MSCI World ETFs": ["URTH", "MXWO.L"],
    "Nasdaq 100 ETFs": ["QQQ", "QQQM", "IQQ"],
    "Bond ETFs": ["SHY", "SHV"],
}

# Assets used by the backtest scenarios (daily adjusted close prices).
BACKTEST_ASSETS = {"S&P 500 (SPY)": "SPY", "Nasdaq 100 (QQQ)": "QQQ", "MSCI World (URTH)": "URTH"}
BACKTEST_YEARS = 10

# ---------------------------------------------------------------- funder.co.il
# Israeli index-tracking mutual funds (fund numbers), shown at funder.co.il/fund/<id>
ISRAELI_FUNDS = {
    "S&P 500 - Israel": ["5124482", "5129275", "5122627", "5125869", "5127527", "5123021", "5139282"],
    "Nasdaq 100 - Israel": ["5128905", "5129283", "5134531"],
    "MSCI World - Israel": ["5122569", "5124573", "5139696", "5140165"],
    "TA 125 - Israel": ["5112628", "5109889", "5114657", "5122510", "5113345", "5113063", "5141205"],
    "Sector Exposure": ["5136395", "5135157"],
}

# iShares UCITS ETFs cross-listed on TASE (security numbers), shown at funder.co.il/etf/<id>
ISHARES_TASE = [
    "1159193", "1159128", "1159250", "1159243", "1159094", "1159151", "1159235", "1159144",
    "1159201", "1159219", "1159169", "1159177", "1159102", "1159268", "1159136", "1159110",
    "1158989", "1159060", "1159078", "1159086", "1159185", "1159227", "1159276",
]

# Funds whose full holdings are exported ("Mutual fund exposure analysis").
FUND_EXPOSURE = {"MOR Israel TA-125": "5119466", "Yalin Lapidot TA-125 Value": "5128368"}

# TA-125 member list + approximate weights come from the holdings of this TA-125 tracker fund.
TA125_TRACKER_FUND = "5112628"

# ---------------------------------------------------------------- bizportal.co.il
REIT_SECURITY_IDS = ["1109644", "1098920"]

# ---------------------------------------------------------------- mygemel.net
MYGEMEL_PAGES = {
    "קרנות השתלמות": "https://www.mygemel.net/%D7%A7%D7%A8%D7%A0%D7%95%D7%AA-%D7%94%D7%A9%D7%AA%D7%9C%D7%9E%D7%95%D7%AA",
    "קופות גמל": "https://www.mygemel.net/%D7%A7%D7%95%D7%A4%D7%95%D7%AA-%D7%92%D7%9E%D7%9C",
    "קרנות פנסיה": "https://www.mygemel.net/%D7%A4%D7%A0%D7%A1%D7%99%D7%94",
}

# ---------------------------------------------------------------- FRED
# (key, label, category, FRED series id, transform). transform "yoy" = % change vs 12 months earlier.
FRED_INDICATORS = {
    "us": [
        ("gdp", "GDP", "GDP", "GDP", None),
        ("gdp_growth", "GDP Growth Rate", "GDP", "A191RL1Q225SBEA", None),
        ("gdp_per_capita", "GDP per Capita", "GDP", "A939RC0Q052SBEA", None),
        ("unemployment_rate", "Unemployment Rate", "Labour", "UNRATE", None),
        ("nonfarm_payrolls", "Total Nonfarm Employment", "Labour", "PAYEMS", None),
        ("jobless_claims", "Initial Jobless Claims", "Labour", "ICSA", None),
        ("inflation_rate", "Inflation Rate", "Prices", "CPIAUCSL", "yoy"),
        ("core_inflation_rate", "Core Inflation Rate", "Prices", "CPILFESL", "yoy"),
        ("cpi", "Consumer Price Index", "Prices", "CPIAUCSL", None),
        ("ppi", "Producer Price Index (All Commodities)", "Prices", "PPIACO", None),
        ("interest_rate", "Effective Federal Funds Rate", "Money", "FEDFUNDS", None),
        ("m1", "Money Supply M1", "Money", "M1SL", None),
        ("m2", "Money Supply M2", "Money", "M2SL", None),
        ("trade_balance", "Balance of Trade", "Trade", "BOPGSTB", None),
        ("exports", "Exports", "Trade", "BOPTEXP", None),
        ("imports", "Imports", "Trade", "BOPTIMP", None),
        ("gov_debt_to_gdp", "Government Debt to GDP", "Government", "GFDEGDQ188S", None),
        ("gov_spending", "Government Spending", "Government", "FGEXPND", None),
        ("industrial_production", "Industrial Production Index", "Business", "INDPRO", None),
        ("consumer_sentiment", "Consumer Sentiment", "Consumer", "UMCSENT", None),
        ("retail_sales", "Retail Sales", "Consumer", "RSAFS", None),
        ("personal_income", "Personal Income", "Consumer", "PI", None),
        ("housing_starts", "Housing Starts", "Housing", "HOUST", None),
        ("building_permits", "Building Permits", "Housing", "PERMIT", None),
        ("mortgage_rate", "30-Year Mortgage Rate", "Housing", "MORTGAGE30US", None),
        ("median_house_price", "Median House Price", "Housing", "MSPUS", None),
    ],
    "israel": [
        ("gdp", "GDP", "GDP", "MKTGDPILA646NWDB", None),
        ("gdp_growth", "GDP Growth Rate (QoQ)", "GDP", "NAEXKP01ILQ657S", None),
        ("population", "Population", "GDP", "POPTOTILA647NWDB", None),
        ("unemployment_rate", "Unemployment Rate", "Labour", "LRHUTTTTILM156S", None),
        ("inflation_rate", "Inflation Rate", "Prices", "CPALTT01ILM659N", None),
        ("interest_rate", "Interbank Interest Rate", "Money", "IRSTCI01ILM156N", None),
        ("m3", "Money Supply M3", "Money", "MABMM301ILM189S", None),
        ("real_exchange_rate", "Real Effective Exchange Rate", "Money", "CCRETT01ILM661N", None),
        ("exports", "Exports", "Trade", "XTEXVA01ILM667S", None),
        ("imports", "Imports", "Trade", "XTIMVA01ILM667S", None),
    ],
    "germany": [
        ("gdp", "GDP", "GDP", "MKTGDPDEA646NWDB", None),
        ("gdp_growth", "GDP Growth Rate (QoQ)", "GDP", "NAEXKP01DEQ657S", None),
        ("population", "Population", "GDP", "POPTOTDEA647NWDB", None),
        ("unemployment_rate", "Unemployment Rate", "Labour", "LRHUTTTTDEM156S", None),
        ("inflation_rate", "Inflation Rate", "Prices", "CPALTT01DEM659N", None),
        ("cpi", "Consumer Price Index", "Prices", "DEUCPIALLMINMEI", None),
        ("ppi", "Producer Price Inflation", "Prices", "PIEAMP01DEM661N", "yoy"),
        ("interest_rate", "Interbank Rate (3M)", "Money", "IR3TIB01DEM156N", None),
        ("long_term_rate", "10-Year Bond Yield", "Money", "IRLTLT01DEM156N", None),
        ("real_exchange_rate", "Real Effective Exchange Rate", "Money", "CCRETT01DEM661N", None),
        ("trade_balance", "Balance of Trade", "Trade", "XTNTVA01DEM667S", None),
        ("exports", "Exports", "Trade", "XTEXVA01DEM667S", None),
        ("imports", "Imports", "Trade", "XTIMVA01DEM667S", None),
        ("gov_debt_to_gdp", "Government Debt to GDP", "Government", "GGGDTADEA188N", None),
        ("industrial_production", "Industrial Production Index", "Business", "DEUPROINDMISMEI", None),
        ("business_confidence", "Business Confidence", "Business", "BSCICP03DEM665S", None),
        ("consumer_confidence", "Consumer Confidence", "Consumer", "CSCICP03DEM665S", None),
    ],
}
