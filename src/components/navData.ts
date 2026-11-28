/* ------------------------------------------------------------------ */
/* Navigation data: header (desktop + drawer) and footer render from NAV */
/* ------------------------------------------------------------------ */

export type NavLinkItem = { label: string; to: string; description?: string; lang?: 'he' }
export type NavGroup = {
  heading?: string
  /** Hebrew fragment appended to the heading in parentheses, wrapped in <bdi>. */
  headingHe?: string
  /** Hebrew group: the whole block runs right-to-left, so the logical start/end classes mirror. */
  dir?: 'rtl'
  items: NavLinkItem[]
}
export type NavItem = {
  /** Stable slug used for element ids. */
  id: string
  label: string
  to?: string
  activePrefixes?: string[]
  groups?: NavGroup[]
  /** Desktop panel as a wide multi-column panel with this many columns. */
  mega?: 2 | 3
  /** First of the editorial items: pushed to the far end of the bar, behind a hairline divider. */
  pushEnd?: true
  /** Footer link text for a plain top-level link (the footer heading uses `label`). */
  footerLabel?: string
  /** Top-level label is Hebrew. */
  lang?: 'he'
}

export const NAV: readonly NavItem[] = [
  { id: 'backtest', label: 'Backtest', to: '/backtest', activePrefixes: ['/backtest'], footerLabel: 'Backtest a portfolio' },
  {
    id: 'stocks',
    label: 'Stocks',
    activePrefixes: ['/us-stocks', '/companies-by-weight', '/reit-stocks'],
    mega: 2,
    groups: [
      {
        heading: 'US stocks',
        items: [
          { label: 'S&P 500 by index weight', to: '/us-stocks/sp500' },
          { label: 'Nasdaq 100 by index weight', to: '/us-stocks/nasdaq100' },
        ],
      },
      {
        heading: 'Israeli stocks',
        items: [{ label: 'TA-125 by index weight', to: '/companies-by-weight/ta125' }],
      },
      {
        heading: 'נדל"ן מניב',
        dir: 'rtl',
        items: [
          { label: 'סלע נדל"ן', to: '/reit-stocks/1109644', lang: 'he', description: 'Sella Real Estate (REIT)' },
          { label: 'ריט 1', to: '/reit-stocks/1098920', lang: 'he', description: 'Reit 1 (REIT)' },
        ],
      },
    ],
  },
  {
    id: 'etfs',
    label: 'ETFs',
    activePrefixes: ['/etf'],
    mega: 3,
    groups: [
      {
        heading: 'US-listed ETFs',
        items: [
          { label: 'S&P 500 ETFs', to: '/etf/sp500' },
          { label: 'Nasdaq 100 ETFs', to: '/etf/nasdaq100' },
          { label: 'MSCI World ETFs', to: '/etf/msci-world' },
          { label: 'Bond ETFs', to: '/etf/bond' },
        ],
      },
      {
        heading: 'Israel (TASE) ETFs',
        items: [
          { label: 'S&P 500', to: '/etf/israel-sp500' },
          { label: 'Nasdaq 100', to: '/etf/israel-nasdaq100' },
          { label: 'MSCI World', to: '/etf/israel-msci-world' },
          { label: 'TA-125', to: '/etf/israel-ta125' },
          { label: 'iShares', to: '/etf/ishares-tase' },
        ],
      },
      {
        heading: 'Sector analysis',
        items: [{ label: 'Sector Exposure', to: '/etf/sector-exposure' }],
      },
    ],
  },
  {
    id: 'funds',
    label: 'חיסכון פנסיוני',
    lang: 'he',
    activePrefixes: ['/gemel'],
    groups: [
      {
        dir: 'rtl',
        items: [
          { label: 'קרנות השתלמות', to: '/gemel/hishtalmut', lang: 'he', description: 'Study funds' },
          { label: 'קופות גמל', to: '/gemel/kupot-gemel', lang: 'he', description: 'Provident funds' },
          { label: 'קרנות פנסיה', to: '/gemel/pensia', lang: 'he', description: 'Pension funds' },
        ],
      },
    ],
  },
  {
    id: 'exposure',
    label: 'Exposure Analysis',
    activePrefixes: ['/fund-exposure'],
    groups: [
      {
        items: [
          { label: 'MOR Israel TA-125', to: '/fund-exposure/mor-israel-ta125', description: 'Full holdings by company and sector' },
          {
            label: 'Yalin Lapidot TA-125 Value',
            to: '/fund-exposure/yalin-lapidot-ta125-value',
            description: 'Full holdings by company and sector',
          },
        ],
      },
    ],
  },
  {
    id: 'economy',
    label: 'Economy',
    activePrefixes: ['/indicators'],
    groups: [
      {
        items: [
          { label: 'United States', to: '/indicators/us', description: 'GDP, prices, labour, housing, trade' },
          { label: 'Israel', to: '/indicators/israel', description: 'GDP, prices, labour, money, trade' },
          { label: 'Germany', to: '/indicators/germany', description: 'GDP, prices, business, trade' },
        ],
      },
    ],
  },
  {
    id: 'learn',
    label: 'How to Invest',
    activePrefixes: ['/learn'],
    pushEnd: true,
    groups: [
      {
        items: [{ label: 'All investing guides', to: '/learn', description: 'Start here: the full learning hub' }],
      },
      {
        heading: 'Topics',
        items: [
          { label: 'Investing Basics', to: '/learn/topic/basics' },
          { label: 'Stocks', to: '/learn/topic/stocks' },
          { label: 'ETFs & Index Funds', to: '/learn/topic/etfs' },
          { label: 'Bonds', to: '/learn/topic/bonds' },
          { label: 'Portfolio & Risk', to: '/learn/topic/portfolio' },
          { label: 'Retirement & Savings', to: '/learn/topic/retirement' },
        ],
      },
    ],
  },
  { id: 'news', label: 'News', to: '/news', activePrefixes: ['/news'], footerLabel: 'Top stories' },
]
