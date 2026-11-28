import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import type { Etf, EtfsResponse } from '../types'
import { LoadingState, ErrorState } from '../components/StatusMessage'
import { ChevronIcon } from '../components/icons'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import ScrollRegion from '../components/ScrollRegion'
import Segmented, { type SegmentedChoice } from '../components/Segmented'
import { CELL, PAGE, STICKY_TD, STICKY_TH } from '../components/pageStyles'

type EtfIndex =
  | 'sp500'
  | 'msci-world'
  | 'nasdaq100'
  | 'bond'
  | 'israel-sp500'
  | 'israel-nasdaq100'
  | 'israel-msci-world'
  | 'israel-ta125'
  | 'ishares-tase'
  | 'sector-exposure'

type SortKey = 'price' | 'change_pct' | 'aum' | 'expense_ratio' | 'avg_volume' | 'ytd_return_pct' | 'dividend_yield_pct'

const INDEX_CONFIG: Record<
  EtfIndex,
  { title: string; source: string; dataUrl: string; hideColumns?: SortKey[] }
> = {
  sp500: {
    title: 'S&P 500 ETFs',
    source: 'Yahoo Finance',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/sp500.json',
  },
  'msci-world': {
    title: 'MSCI World ETFs',
    source: 'Yahoo Finance',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/msci-world.json',
  },
  nasdaq100: {
    title: 'Nasdaq 100 ETFs',
    source: 'Yahoo Finance',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/nasdaq100.json',
  },
  bond: {
    title: 'Bond ETFs',
    source: 'Yahoo Finance',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/bond.json',
  },
  'israel-sp500': {
    title: 'S&P 500 ETF - Israel',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/israel-sp500.json',
  },
  'israel-nasdaq100': {
    title: 'Nasdaq 100 ETF - Israel',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/israel-nasdaq100.json',
  },
  'israel-msci-world': {
    title: 'MSCI World - TASE (Israel)',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/israel-msci-world.json',
  },
  'israel-ta125': {
    title: 'TA 125 - TASE (Israel)',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/israel-ta125.json',
  },
  'ishares-tase': {
    title: 'Ishares - TASE (Israel)',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/ishares-tase.json',
    hideColumns: ['ytd_return_pct'],
  },
  'sector-exposure': {
    title: 'Sector Exposure',
    source: 'funder.co.il',
    dataUrl: import.meta.env.BASE_URL + 'data/etfs/sector-exposure.json',
  },
}

interface Column {
  key: SortKey
  label: string
  /** Header label on phones. */
  short: string
  align: 'right'
  /** Direction a fresh sort starts in: cheapest first for costs, highest first otherwise. */
  defaultDir: SortDir
  /** Signed value, coloured green/red. */
  signed?: boolean
  getValue: (etf: Etf) => number | null
  getDisplay: (etf: Etf) => string
}

type SortDir = 'asc' | 'desc'

/** A missing or zero price (e.g. a renamed ticker) shows as a grey dash and sorts last. */
const priceMissing = (e: Etf) => !e.price

// Hairline on the frozen column's trailing edge while it is the only column that stays put (below md).
// Number columns stay compact at every width (px-3, no wrapping) so the full table fits the page at lg.
const NUM = 'px-3 py-2.5 sm:py-3'
const FROZEN_EDGE = 'max-md:shadow-[1px_0_0_0_var(--color-slate-200)]'

const COLUMNS: Column[] = [
  {
    key: 'price',
    label: 'Price',
    short: 'Price',
    align: 'right',
    defaultDir: 'desc',
    getValue: (e) => (priceMissing(e) ? null : e.price),
    getDisplay: (e) => (priceMissing(e) ? '—' : e.display_price),
  },
  {
    key: 'change_pct',
    label: 'Change',
    short: 'Change',
    align: 'right',
    defaultDir: 'desc',
    signed: true,
    getValue: (e) => (priceMissing(e) ? null : e.change_pct),
    getDisplay: (e) => (priceMissing(e) ? '—' : e.display_change_pct),
  },
  { key: 'aum', label: 'AUM', short: 'AUM', align: 'right', defaultDir: 'desc', getValue: (e) => e.aum, getDisplay: (e) => e.display_aum },
  {
    key: 'expense_ratio',
    label: 'Expense Ratio',
    short: 'Exp. ratio',
    align: 'right',
    defaultDir: 'asc',
    getValue: (e) => e.expense_ratio,
    getDisplay: (e) => e.display_expense_ratio,
  },
  {
    key: 'avg_volume',
    label: 'Avg Volume',
    short: 'Avg vol',
    align: 'right',
    defaultDir: 'desc',
    getValue: (e) => e.avg_volume,
    getDisplay: (e) => e.display_avg_volume,
  },
  {
    key: 'ytd_return_pct',
    label: 'YTD Return',
    short: 'YTD',
    align: 'right',
    defaultDir: 'desc',
    signed: true,
    getValue: (e) => e.ytd_return_pct,
    getDisplay: (e) => e.display_ytd_return_pct,
  },
  {
    key: 'dividend_yield_pct',
    label: 'Dividend Yield',
    short: 'Yield',
    align: 'right',
    defaultDir: 'desc',
    getValue: (e) => e.dividend_yield_pct,
    getDisplay: (e) => e.display_dividend_yield_pct,
  },
]

/* ------------------------------------------------------------------ */
/* Views: below lg the table shows the Fund cell plus one group of metrics, picked with a segmented
   control, so nothing scrolls sideways. From lg up every column shows. */
/* ------------------------------------------------------------------ */

type ViewId = 'costs' | 'price' | 'returns' | 'size'

const ICON = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
)

const VIEWS: { id: ViewId; label: string; icon: ReactNode; cols: SortKey[]; primary: SortKey; names: string }[] = [
  {
    id: 'costs',
    label: 'Costs',
    icon: ICON(
      <>
        <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
        <circle cx="7.5" cy="7.5" r="1.5" />
      </>,
    ),
    cols: ['expense_ratio'],
    primary: 'expense_ratio',
    names: 'expense ratio and dividend treatment',
  },
  {
    id: 'price',
    label: 'Price',
    icon: ICON(
      <>
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </>,
    ),
    cols: ['price', 'change_pct'],
    primary: 'change_pct',
    names: 'price and daily change',
  },
  {
    id: 'returns',
    label: 'Returns',
    icon: ICON(
      <>
        <path d="M19 5L5 19" />
        <circle cx="7" cy="7" r="2.5" />
        <circle cx="17" cy="17" r="2.5" />
      </>,
    ),
    cols: ['ytd_return_pct', 'dividend_yield_pct'],
    primary: 'ytd_return_pct',
    names: 'YTD return and dividend yield',
  },
  {
    id: 'size',
    label: 'Size',
    icon: ICON(
      <>
        <path d="M12 3l9 5-9 5-9-5 9-5z" />
        <path d="M3 13l9 5 9-5" />
      </>,
    ),
    cols: ['aum', 'avg_volume'],
    primary: 'aum',
    names: 'assets under management and average volume',
  },
]

const hasValue = (v: number | null) => v != null && v !== 0
/** A column counts as empty when fewer than this share of rows have a value (e.g. 1 of 23). */
const MIN_COVERAGE = 0.2
const covered = (etfs: Etf[], has: (e: Etf) => boolean) =>
  etfs.length > 0 && etfs.filter(has).length >= Math.max(1, etfs.length * MIN_COVERAGE)
const hasDividendText = (e: Etf) => Boolean(e.dividend_treatment && e.dividend_treatment.trim() && e.dividend_treatment !== '—')

/** Columns with enough real values in this dataset (empty ones are dropped at every width). */
function columnsWithData(etfs: Etf[], hide: SortKey[] = []): Column[] {
  return COLUMNS.filter((c) => !hide.includes(c.key) && covered(etfs, (e) => hasValue(c.getValue(e))))
}

/** Owner's rule: open on Costs (expense ratio); without expense-ratio data, the first other view that has data. */
function defaultView(cols: Column[], views: ViewId[]): ViewId {
  if (cols.some((c) => c.key === 'expense_ratio')) return 'costs'
  return views.find((v) => v !== 'costs') ?? views[0] ?? 'costs'
}

const sortPhrase = (col: Column | undefined, dir: SortDir) =>
  col ? `sorted by ${col.label.toLowerCase()}, ${dir === 'asc' ? 'lowest first' : 'highest first'}` : 'unsorted'

export default function EtfPage() {
  const { index } = useParams<{ index: string }>()
  const config = INDEX_CONFIG[index as EtfIndex] ?? INDEX_CONFIG.sp500

  const [etfs, setEtfs] = useState<Etf[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [view, setView] = useState<ViewId>('costs')
  // Polite announcement after the user changes the view or the sort (focus stays on the control).
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    setAnnouncement('')
    fetch(config.dataUrl)
      .then((r) => r.json())
      .then((data: EtfsResponse) => {
        setEtfs(data.etfs)
        // Default: Costs view, cheapest first (at every width). Fallback view when there is no expense ratio.
        const cols = columnsWithData(data.etfs, config.hideColumns)
        const dividends = covered(data.etfs, hasDividendText)
        const views = VIEWS.filter((v) => v.cols.some((k) => cols.some((c) => c.key === k)) || (v.id === 'costs' && dividends)).map((v) => v.id)
        const first = defaultView(cols, views)
        setView(first)
        // Open with the view's own default sort (Costs: expense ratio, cheapest first; Price: change, highest first).
        const v = VIEWS.find((x) => x.id === first)!
        const main = cols.find((c) => c.key === v.primary) ?? cols.find((c) => v.cols.includes(c.key))
        setSortKey(main?.key ?? null)
        setSortDir(main?.defaultDir ?? 'desc')
      })
      .catch(() => setError('Could not load ETF data right now. Try again in a moment.'))
      .finally(() => setLoading(false))
  }, [config])

  // Data-driven columns and views: drop what this dataset has no values for.
  const visibleColumns = columnsWithData(etfs, config.hideColumns)
  const hasExpense = visibleColumns.some((c) => c.key === 'expense_ratio')
  const hasDividend = covered(etfs, hasDividendText)
  const viewCols = (v: (typeof VIEWS)[number]) => visibleColumns.filter((c) => v.cols.includes(c.key))
  const views = VIEWS.filter((v) => viewCols(v).length > 0 || (v.id === 'costs' && hasDividend))
  const activeView = views.find((v) => v.id === view) ?? views[0]
  const inView = (key: SortKey) => Boolean(activeView?.cols.includes(key))
  // Below lg, Dividend Treatment belongs to Costs: a sub-line under the expense ratio on phones, its own
  // column from md (or at every width when there is no expense ratio to sit under).
  const costs = activeView?.id === 'costs'
  const dividendCellClass = !costs ? 'max-lg:hidden' : hasExpense ? 'max-md:hidden' : ''

  function viewOf(key: SortKey): ViewId | undefined {
    return VIEWS.find((v) => v.cols.includes(key))?.id
  }

  function handleSort(key: SortKey) {
    const col = visibleColumns.find((c) => c.key === key)
    const dir: SortDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : (col?.defaultDir ?? 'desc')
    setSortKey(key)
    setSortDir(dir)
    // Sorting on a desktop column also selects its view, so smaller screens show the sorted column.
    const v = viewOf(key)
    if (v) setView(v)
    setAnnouncement(sortPhrase(col, dir))
  }

  function selectView(id: ViewId) {
    const v = VIEWS.find((x) => x.id === id)!
    setView(id)
    const cols = viewCols(v)
    let key = sortKey
    let dir = sortDir
    // Never sort by a column that isn't visible: move the sort to the view's main column.
    if (!key || !v.cols.includes(key)) {
      const main = cols.find((c) => c.key === v.primary) ?? cols[0]
      key = main?.key ?? null
      dir = main?.defaultDir ?? 'desc'
      setSortKey(key)
      setSortDir(dir)
    }
    const shown = [...cols.map((c) => c.label), ...(id === 'costs' && hasDividend ? ['Dividends'] : [])].join(', ')
    setAnnouncement(`Showing ${v.label}: ${shown} · ${sortPhrase(visibleColumns.find((c) => c.key === key), dir)}`)
  }

  const column = visibleColumns.find((c) => c.key === sortKey)
  const rows = column
    ? [...etfs].sort((a, b) => {
        const av = column.getValue(a)
        const bv = column.getValue(b)
        if (av == null && bv == null) return 0
        if (av == null) return 1
        if (bv == null) return -1
        return sortDir === 'asc' ? av - bv : bv - av
      })
    : etfs

  return (
    <div>
      <PageMasthead eyebrow="ETFs" title={config.title} />
      <div className={PAGE}>

      {loading && <LoadingState message="Loading ETF data…" />}
      {error && <ErrorState message={error} />}

      {!loading && !error && (
        <>
        {views.length > 1 && activeView && (
          <Segmented
            className="mb-3 lg:hidden"
            srLegend
            legend="Columns to show"
            name="etf-view"
            choices={views.map((v): SegmentedChoice<ViewId> => ({ id: v.id, label: v.label, icon: v.icon }))}
            value={activeView.id}
            onChange={selectView}
          />
        )}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        <ScrollRegion
          label={`${config.title} table`}
          stickyStart
          className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
        >
          <table className="w-full text-sm">
            <caption className="sr-only">
              {config.title}
              {activeView && views.length > 1 && <span className="lg:hidden"> · showing {activeView.names}</span>}
              {` · ${sortPhrase(column, sortDir)}`}
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th scope="col" className={`${CELL} ${STICKY_TH} ${FROZEN_EDGE}`}>
                  Fund
                </th>
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={`${NUM} text-right max-lg:whitespace-nowrap ${inView(col.key) ? '' : 'max-lg:hidden'} ${
                      sortKey === col.key ? 'text-indigo-700' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex min-h-11 select-none items-center justify-end gap-1 text-right uppercase leading-tight tracking-wide hover:text-slate-700 sm:min-h-0"
                    >
                      <span className="sm:hidden">{col.short}</span>
                      <span className="max-sm:hidden">{col.label}</span>
                      {sortKey === col.key && (
                        <ChevronIcon direction={sortDir === 'asc' ? 'up' : 'down'} className="h-3 w-3 shrink-0" />
                      )}
                    </button>
                  </th>
                ))}
                {hasDividend && (
                  <th scope="col" className={`${NUM} ${dividendCellClass}`}>
                    Dividends
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((etf) => {
                const missing = priceMissing(etf)
                // Signed values: emerald-700 / red-700 keep AA contrast for small text.
                const signColor = (v: number | null) =>
                  v == null || v === 0 ? 'text-slate-500' : v > 0 ? 'text-emerald-700' : 'text-red-700'
                const hasName = Boolean(etf.name && etf.name !== '—' && etf.name !== etf.symbol)
                const meta = [etf.issuer, etf.category].filter((v) => v && v !== '—').join(' · ')
                return (
                  <tr key={etf.symbol} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    {/* One frozen "Fund" cell at every width: symbol, name (2 lines), then issuer · sector. */}
                    <th
                      scope="row"
                      className={`${CELL} ${STICKY_TD} ${FROZEN_EDGE} w-36 min-w-36 max-w-36 text-start font-normal max-[389px]:w-32 max-[389px]:max-w-32 max-[389px]:min-w-32 md:w-52 md:min-w-52 md:max-w-52`}
                    >
                      <span className="block font-semibold text-slate-900">{etf.symbol}</span>
                      {hasName && (
                        <span title={etf.name} className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-600 md:text-sm md:text-slate-700">
                          {etf.name}
                        </span>
                      )}
                      {meta && (
                        <span title={meta} className="mt-0.5 block truncate text-[11px] text-slate-500 md:text-xs">
                          <bdi>{meta}</bdi>
                        </span>
                      )}
                    </th>
                    {visibleColumns.map((col) => {
                      const value = col.getValue(etf)
                      const dash = value == null
                      return (
                        <td
                          key={col.key}
                          title={missing && (col.key === 'price' || col.key === 'change_pct') ? 'Price unavailable' : undefined}
                          className={`${NUM} whitespace-nowrap text-right tabular-nums max-sm:text-[15px] max-sm:font-semibold ${
                            inView(col.key) ? '' : 'max-lg:hidden'
                          } ${
                            dash
                              ? 'text-slate-400'
                              : col.signed
                                ? `font-medium ${signColor(value)}`
                                : 'text-slate-900 sm:text-slate-700'
                          }`}
                        >
                          {col.getDisplay(etf)}
                          {col.key === 'expense_ratio' && costs && hasDividendText(etf) && (
                            <span className="mt-0.5 block text-xs font-normal text-slate-500 md:hidden">
                              {etf.dividend_treatment}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    {hasDividend && (
                      <td className={`${NUM} whitespace-nowrap text-slate-700 ${dividendCellClass}`}>{etf.dividend_treatment}</td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollRegion>
        </>
      )}
      <DataDisclaimer source={config.source} />
      </div>
    </div>
  )
}
