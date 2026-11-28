import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { LoadingState, ErrorState } from '../components/StatusMessage'
import { ChevronIcon } from '../components/icons'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import ScrollRegion from '../components/ScrollRegion'
import Segmented from '../components/Segmented'
import { CELL, FIELD, PAGE, STICKY_TH } from '../components/pageStyles'

type GemelKind = 'hishtalmut' | 'kupot-gemel' | 'pensia'

type Returns = { month: number | null; y1: number | null; y3: number | null; y5: number | null }
type GemelFund = Returns & { name: string }
type GemelGroup = { title: string; subtitle: string; month_label: string; rows: GemelFund[]; average: Returns | null }
type GemelResponse = { title: string; source: string; source_url: string; retrieved: string; groups: GemelGroup[] }

type SortKey = keyof Returns

const KIND_CONFIG: Record<GemelKind, { title: string; dataUrl: string }> = {
  hishtalmut: {
    title: 'קרנות השתלמות',
    dataUrl: import.meta.env.BASE_URL + 'data/gemel/hishtalmut.json',
  },
  'kupot-gemel': {
    title: 'קופות גמל',
    dataUrl: import.meta.env.BASE_URL + 'data/gemel/kupot-gemel.json',
  },
  pensia: {
    title: 'קרנות פנסיה',
    dataUrl: import.meta.env.BASE_URL + 'data/gemel/pensia.json',
  },
}

function formatPct(v: number | null) {
  return v == null ? '—' : `${v.toFixed(2)}%`
}

/** Short, fixed segment labels for the phone period picker (the month name goes in the column header). */
const PERIOD_SEGMENTS: { id: SortKey; label: string }[] = [
  { id: 'month', label: 'חודש' },
  { id: 'y1', label: 'שנה' },
  { id: 'y3', label: '3 שנים' },
  { id: 'y5', label: '5 שנים' },
]

function periodPhrase(key: SortKey, monthLabel: string) {
  return key === 'month' ? `חודש ${monthLabel}` : key === 'y1' ? 'שנה' : key === 'y3' ? '3 שנים' : '5 שנים'
}

function pctColor(v: number | null) {
  if (v == null || v === 0) return 'text-slate-500'
  return v > 0 ? 'text-emerald-700' : 'text-red-700'
}

export default function GemelFundsPage() {
  const { kind } = useParams<{ kind: string }>()
  const config = KIND_CONFIG[kind as GemelKind] ?? KIND_CONFIG.hishtalmut

  const [data, setData] = useState<GemelResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [groupIndex, setGroupIndex] = useState(0)
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  // Phones show one return column. Long-term products: always open on 5 years (owner's decision).
  const [period, setPeriod] = useState<SortKey>('y5')
  // Polite announcement after the user changes the period or the sort (focus stays on the control).
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    setGroupIndex(0)
    setSortKey(null)
    setPeriod('y5')
    setAnnouncement('')
    fetch(config.dataUrl)
      .then((r) => r.json())
      .then((d: GemelResponse) => setData({ ...d, groups: d.groups.filter((g) => g.rows.length > 0) }))
      .catch(() => setError('לא ניתן לטעון את הנתונים כרגע. נסו שוב בעוד רגע.'))
      .finally(() => setLoading(false))
  }, [config])

  const group = data?.groups[groupIndex]
  const monthLabel = group?.month_label || 'אחרון'
  const dirPhrase = (d: 'asc' | 'desc') => (d === 'desc' ? 'מהגבוה לנמוך' : 'מהנמוך לגבוה')

  function handleSort(key: SortKey) {
    const dir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'desc'
    setSortKey(key)
    setSortDir(dir)
    // A sort on another period (desktop) also selects that period for the phone layout.
    setPeriod(key)
    setAnnouncement(`ממוין לפי ${periodPhrase(key, monthLabel)}, ${dirPhrase(dir)}`)
  }

  function selectPeriod(next: SortKey) {
    setPeriod(next)
    // Never leave the table sorted by a column that isn't visible: the sort follows the period.
    if (sortKey && sortKey !== next) setSortKey(next)
    setAnnouncement(
      `מציג תשואה ל${periodPhrase(next, monthLabel)}${sortKey ? `, ממוין ${dirPhrase(sortDir)}` : ''}`,
    )
  }

  const rows = group
    ? sortKey
      ? [...group.rows].sort((a, b) => {
          const av = a[sortKey]
          const bv = b[sortKey]
          if (av == null && bv == null) return 0
          if (av == null) return 1
          if (bv == null) return -1
          return sortDir === 'asc' ? av - bv : bv - av
        })
      : group.rows
    : []

  const columns: { key: SortKey; label: string }[] = [
    { key: 'month', label: group?.month_label || 'חודש אחרון' },
    { key: 'y1', label: 'שנה' },
    { key: 'y3', label: '3 שנים' },
    { key: 'y5', label: '5 שנים' },
  ]

  return (
    <div>
      <PageMasthead eyebrow="חיסכון לטווח ארוך" title={config.title} dir="rtl" lang="he">
        השוואת תשואות לפי מסלול השקעה. התשואות מצטברות ולפני דמי ניהול. לחצו על כותרת עמודה כדי למיין.
      </PageMasthead>
      <div className={PAGE}>
      <div dir="rtl" lang="he">

        {loading && <LoadingState message="טוען נתונים…" />}
        {error && <ErrorState message={error} />}

        {!loading && !error && data && group && (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:max-w-md">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              מסלול השקעה
              <select
                value={groupIndex}
                onChange={(e) => {
                  setGroupIndex(Number(e.target.value))
                  setSortKey(null)
                  // Owner's rule: a new track always opens on 5 years, like a new page.
                  setPeriod('y5')
                }}
                className={`rounded-md border border-slate-300 bg-white px-3 py-2 ${FIELD}`}
              >
                {data.groups.map((g, i) => (
                  <option key={g.title} value={i}>
                    {g.title} ({g.rows.length})
                  </option>
                ))}
              </select>
            </label>
            {/* Phones: one return column at a time, picked here. From sm up the full table shows every period. */}
            <Segmented
              className="sm:hidden"
              dir="rtl"
              lang="he"
              legend="תקופת תשואה"
              name="gemel-period"
              choices={PERIOD_SEGMENTS}
              value={period}
              onChange={selectPeriod}
            />
            <p className="-mt-1 text-xs text-slate-500 sm:hidden">תשואה מצטברת, לפני דמי ניהול</p>
            </div>
            <p aria-live="polite" className="sr-only">
              {announcement}
            </p>

            <ScrollRegion
              label={group.title}
              stickyStart
              className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
            >
              <table className="w-full text-sm max-sm:table-fixed sm:min-w-[34rem]">
                <caption className="sr-only">
                  {group.title}
                  <span className="sm:hidden"> · תשואה ל{periodPhrase(period, monthLabel)}</span>
                  {sortKey && ` · ממוין לפי ${periodPhrase(sortKey, monthLabel)}, ${dirPhrase(sortDir)}`}
                </caption>
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-start text-xs font-medium text-slate-500">
                    <th scope="col" className={`${CELL} ${STICKY_TH} text-start`}>
                      שם הקופה
                    </th>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        scope="col"
                        aria-sort={sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                        className={`${CELL} whitespace-nowrap text-end sm:text-center ${col.key === period ? 'max-sm:w-28' : 'max-sm:hidden'} ${
                          sortKey === col.key ? 'text-indigo-700' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex min-h-11 items-center gap-1 rounded-md hover:text-slate-700 sm:min-h-0"
                        >
                          {col.label}
                          {sortKey === col.key && (
                            <ChevronIcon direction={sortDir === 'asc' ? 'up' : 'down'} className="h-3 w-3" />
                          )}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => (
                    <tr key={f.name} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50">
                      <th scope="row" className={`${CELL} sticky start-0 z-10 bg-white text-start font-medium text-slate-900 group-hover:bg-slate-50`}>
                        {f.name}
                      </th>
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          dir="ltr"
                          className={`${CELL} whitespace-nowrap text-end tabular-nums max-sm:text-[15px] max-sm:font-semibold sm:text-center ${
                            col.key === period ? '' : 'max-sm:hidden'
                          } ${f[col.key] == null ? 'text-slate-400' : pctColor(f[col.key])}`}
                        >
                          {formatPct(f[col.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {group.average && (
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50 font-medium">
                      <th scope="row" className={`${CELL} ${STICKY_TH} text-start text-slate-700`}>
                        <span className="sm:hidden">ממוצע לקבוצה</span>
                        <span className="max-sm:hidden">תשואה ממוצעת לקבוצה</span>
                      </th>
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          dir="ltr"
                          className={`${CELL} whitespace-nowrap text-end tabular-nums max-sm:text-[15px] max-sm:font-semibold sm:text-center ${
                            col.key === period ? '' : 'max-sm:hidden'
                          } ${pctColor(group.average![col.key])}`}
                        >
                          {formatPct(group.average![col.key])}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </ScrollRegion>

          </>
        )}
      </div>

      <DataDisclaimer source="mygemel.net" />
      </div>
    </div>
  )
}
