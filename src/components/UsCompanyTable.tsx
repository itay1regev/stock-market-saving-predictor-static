import { useRef, useState } from 'react'
import type { UsIndexCompany } from '../types'
import { ChevronIcon } from './icons'
import { CELL, FIELD } from './pageStyles'
import ScrollRegion from './ScrollRegion'

type SortKey = 'rank' | 'weight_pct' | 'price' | 'change_pct' | 'market_cap'
type SortDir = 'asc' | 'desc'

interface Column {
  key: SortKey
  label: string
  title?: string
  getValue: (c: UsIndexCompany) => number | null
  getDisplay: (c: UsIndexCompany) => string
  className?: (c: UsIndexCompany) => string
  /** Shown on phones too; the other columns appear from sm up. */
  phone?: boolean
}

const COLUMNS: Column[] = [
  {
    key: 'weight_pct',
    label: 'Index weight',
    getValue: (c) => c.weight_pct,
    getDisplay: (c) => c.display_weight_pct,
    className: () => 'font-medium text-slate-900',
    phone: true,
  },
  { key: 'price', label: 'Price', getValue: (c) => c.price, getDisplay: (c) => c.display_price },
  {
    key: 'change_pct',
    label: 'Day',
    getValue: (c) => c.change_pct,
    getDisplay: (c) => c.display_change_pct,
    className: (c) =>
      c.change_pct == null || c.change_pct === 0
        ? 'text-slate-500'
        : c.change_pct > 0
          ? 'text-emerald-700'
          : 'text-red-700',
    phone: true,
  },
  { key: 'market_cap', label: 'Market cap', getValue: (c) => c.market_cap, getDisplay: (c) => c.display_market_cap },
]

/** Phone-only sort picker, since Price, Market cap and Rank have no visible header below sm. */
const SORT_OPTIONS: { key: SortKey; dir: SortDir; label: string }[] = [
  { key: 'weight_pct', dir: 'desc', label: 'Index weight (high to low)' },
  { key: 'change_pct', dir: 'desc', label: 'Day change (high to low)' },
  { key: 'change_pct', dir: 'asc', label: 'Day change (low to high)' },
  { key: 'market_cap', dir: 'desc', label: 'Market cap (high to low)' },
  { key: 'price', dir: 'desc', label: 'Price (high to low)' },
  { key: 'rank', dir: 'asc', label: 'Rank' },
]

/** Rows rendered per step; a list barely over one step is shown whole. */
const STEP = 50

const PHONE_HIDDEN = 'hidden sm:table-cell'

export default function UsCompanyTable({ companies }: { companies: UsIndexCompany[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('weight_pct')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(STEP)
  const searchRef = useRef<HTMLInputElement>(null)

  function applySort(key: SortKey, dir: SortDir) {
    setSortKey(key)
    setSortDir(dir)
    setLimit(STEP)
  }

  function handleSort(key: SortKey) {
    if (sortKey === key) applySort(key, sortDir === 'asc' ? 'desc' : 'asc')
    else applySort(key, key === 'rank' ? 'asc' : 'desc')
  }

  // Search always runs over every row, not just the ones rendered.
  const q = query.trim().toLowerCase()
  const filtered = q
    ? companies.filter((c) => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    : companies

  const getValue = sortKey === 'rank' ? (c: UsIndexCompany) => c.rank : COLUMNS.find((c) => c.key === sortKey)!.getValue
  const rows = [...filtered].sort((a, b) => {
    const av = getValue(a)
    const bv = getValue(b)
    if (av == null && bv == null) return 0
    if (av == null) return 1
    if (bv == null) return -1
    return sortDir === 'asc' ? av - bv : bv - av
  })
  const shownCount = rows.length <= limit * 1.5 ? rows.length : limit
  const shown = rows.slice(0, shownCount)
  const remaining = rows.length - shownCount
  // On phones Price and Market cap have no column; when one drives the sort, show it in the company cell.
  const hiddenSortColumn = COLUMNS.find((c) => c.key === sortKey && !c.phone)
  const noMatches = q !== '' && rows.length === 0

  function clearSearch() {
    setQuery('')
    setLimit(STEP)
    searchRef.current?.focus()
  }

  const sortValue = `${sortKey}:${sortDir}`
  const sortOptions = SORT_OPTIONS.some((o) => `${o.key}:${o.dir}` === sortValue)
    ? SORT_OPTIONS
    : [
        ...SORT_OPTIONS,
        {
          key: sortKey,
          dir: sortDir,
          label: `${COLUMNS.find((c) => c.key === sortKey)?.label ?? 'Rank'} (${sortDir === 'asc' ? 'low to high' : 'high to low'})`,
        },
      ]

  const sortHeader = (key: SortKey, label: string, opts: { title?: string; align?: string; extra?: string } = {}) => (
    <th
      key={key}
      scope="col"
      aria-sort={sortKey === key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`${CELL} ${opts.align ?? 'text-right'} ${opts.extra ?? ''} sm:whitespace-nowrap`}
    >
      <button
        type="button"
        title={opts.title}
        onClick={() => handleSort(key)}
        className="inline-flex min-h-11 items-center gap-1 uppercase tracking-wide hover:text-slate-700 sm:min-h-0"
      >
        {label}
        {sortKey === key && <ChevronIcon direction={sortDir === 'asc' ? 'up' : 'down'} className="h-3 w-3 shrink-0" />}
      </button>
    </th>
  )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none">
          <label htmlFor="company-search" className="font-medium text-slate-600">
            Search
          </label>
          <input
            ref={searchRef}
            id="company-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(STEP)
            }}
            placeholder="Company or symbol"
            className={`min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none sm:w-56 sm:flex-none ${FIELD}`}
          />
        </div>
        <label className="flex w-full items-center gap-2 sm:hidden">
          <span className="shrink-0 font-medium text-slate-600">Sort by</span>
          <select
            value={sortValue}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(':') as [SortKey, SortDir]
              applySort(key, dir)
            }}
            className={`min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none ${FIELD}`}
          >
            {sortOptions.map((o) => (
              <option key={`${o.key}:${o.dir}`} value={`${o.key}:${o.dir}`}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <span aria-live="polite" className="text-slate-500">
          {noMatches
            ? 'No matches'
            : `Showing ${shownCount} of ${rows.length} ${rows.length === 1 ? 'company' : 'companies'}`}
        </span>
      </div>

      {noMatches ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-8 text-center shadow-sm">
          <p className="text-sm text-slate-600">
            No companies match <span className="font-medium text-slate-900">&ldquo;{query.trim()}&rdquo;</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Try a company name or ticker symbol, e.g. Apple or AAPL.</p>
          <button
            type="button"
            onClick={clearSearch}
            className="mt-4 inline-flex min-h-11 items-center rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:border-indigo-300 hover:text-indigo-700 sm:min-h-0 sm:py-2"
          >
            Clear search
          </button>
        </div>
      ) : (
      /* Below sm the table fits the screen (Company, Index weight, Day); from sm up it scrolls with a frozen Company column. */
      <ScrollRegion label="Index companies" stickyStart className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full table-fixed text-sm sm:min-w-[640px] sm:table-auto">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
              {sortHeader('rank', '#', { title: 'Rank by index weight', align: 'text-left', extra: PHONE_HIDDEN })}
              <th
                scope="col"
                className={`${CELL} w-[56%] bg-slate-50 uppercase tracking-wide sm:sticky sm:start-0 sm:z-10 sm:w-auto`}
              >
                Company
              </th>
              {COLUMNS.map((col) => sortHeader(col.key, col.label, { title: col.title, extra: col.phone ? '' : PHONE_HIDDEN }))}
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.symbol} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className={`${CELL} ${PHONE_HIDDEN} tabular-nums text-slate-500`}>{c.rank}</td>
                <td className={`${CELL} bg-white group-hover:bg-slate-50 sm:sticky sm:start-0 sm:z-10`}>
                  <span title={c.name} className="block truncate font-semibold text-slate-900 sm:inline sm:whitespace-normal">
                    {c.name}
                  </span>
                  <span className="block font-mono text-xs text-slate-500 sm:ms-2 sm:inline">
                    <span className="sm:hidden">#{c.rank} · </span>
                    {c.symbol}
                  </span>
                  {hiddenSortColumn && (
                    <span className="mt-0.5 block text-xs text-slate-600 sm:hidden">
                      {hiddenSortColumn.label}{' '}
                      <span className="font-medium tabular-nums text-slate-900">{hiddenSortColumn.getDisplay(c)}</span>
                    </span>
                  )}
                </td>
                {COLUMNS.map((col) => (
                  <td
                    key={col.key}
                    className={`${CELL} ${col.phone ? '' : PHONE_HIDDEN} whitespace-nowrap text-right tabular-nums ${col.className?.(c) ?? 'text-slate-700'}`}
                  >
                    {col.getDisplay(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollRegion>
      )}

      {remaining > 0 && (
        <div className="mt-4 flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-4">
          <button
            type="button"
            onClick={() => setLimit((n) => n + STEP)}
            className="min-h-11 w-full rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:border-indigo-300 hover:text-indigo-700 sm:w-auto"
          >
            Show {Math.min(STEP, remaining)} more{' '}
            <span className="font-normal text-slate-500">({remaining} left)</span>
          </button>
          <button
            type="button"
            onClick={() => setLimit(rows.length)}
            className="min-h-11 px-2 text-sm font-medium text-indigo-700 hover:underline"
          >
            Show all {rows.length}
          </button>
        </div>
      )}
    </>
  )
}
