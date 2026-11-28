import { Fragment, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { CompanyDetail, PeriodicReportTable, ReportTable } from '../types'
import { LoadingState, ErrorState } from '../components/StatusMessage'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import { PAGE } from '../components/pageStyles'
import ScrollRegion from '../components/ScrollRegion'

type Period = 'quarterly' | 'yearly'

const PERIODIC_SECTIONS: { id: string; title: string; key: keyof Pick<CompanyDetail, 'balance_sheet' | 'income_statement' | 'cash_flow'> }[] = [
  { id: 'balance', title: 'מאזן', key: 'balance_sheet' },
  { id: 'pnl', title: 'רווח והפסד', key: 'income_statement' },
  { id: 'cashflow', title: 'תזרים מזומנים', key: 'cash_flow' },
]

/**
 * In-page jump to a report table. A plain `href="#id"` would be read by HashRouter as a route change
 * (and fall through to the catch-all redirect), so scroll programmatically instead.
 */
function scrollToSection(id: string) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' })
}

const JUMP_LINK =
  'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-3 font-medium text-slate-600 hover:bg-slate-100 sm:min-h-0 sm:px-2 sm:py-1'

function ReportTableView({ id, title, table }: { id: string; title: string; table: ReportTable }) {
  if (table.rows.length === 0) return null

  let lastCategory: string | null | undefined
  return (
    <div id={id} className="mb-6 scroll-mt-20 overflow-hidden rounded-lg border border-slate-200" dir="rtl">
      <h3 className="border-b border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-900 sm:px-4">
        {title}
      </h3>
      {/* Only the table scrolls sideways; the title stays put. */}
      <ScrollRegion label={title} stickyStart>
      <table className="w-full min-w-[600px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-right text-xs font-medium uppercase tracking-wide text-slate-500">
            <th className="sticky start-0 z-10 bg-white px-3 py-2 sm:px-4">שורה</th>
            {table.periods.map((p) => (
              <th key={p} className="px-3 py-2 text-right sm:px-4" dir="ltr">
                {p}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => {
            const showCategory = row.category && row.category !== lastCategory
            lastCategory = row.category
            return (
              <Fragment key={i}>
                {showCategory && (
                  <tr className="bg-slate-50">
                    <td colSpan={table.periods.length + 1} className="px-3 py-1.5 text-xs font-medium text-slate-400 sm:px-4">
                      {row.category}
                    </td>
                  </tr>
                )}
                <tr className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="sticky start-0 z-10 bg-white px-3 py-2 text-slate-700 sm:px-4">{row.label}</td>
                  {row.values.map((v, j) => (
                    <td key={j} className="px-3 py-2 text-right tabular-nums text-slate-700 sm:px-4" dir="ltr">
                      {v}
                    </td>
                  ))}
                </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
      </ScrollRegion>
    </div>
  )
}

function PeriodToggle({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  return (
    <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-sm" dir="rtl">
      {(['quarterly', 'yearly'] as const).map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => onChange(p)}
          className={`min-h-10 rounded px-4 font-medium sm:min-h-0 sm:px-3 sm:py-1 ${
            period === p ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          {p === 'quarterly' ? 'רבעוני' : 'שנתי'}
        </button>
      ))}
    </div>
  )
}

export default function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [detail, setDetail] = useState<CompanyDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<Period>('quarterly')

  useEffect(() => {
    if (!id) return
    setLoading(true)
    setError('')
    setPeriod('quarterly')
    fetch(`${import.meta.env.BASE_URL}data/companies/ta125/${id}.json`)
      .then((r) => {
        if (!r.ok) throw new Error('not found')
        return r.json()
      })
      .then(setDetail)
      .catch(() => setError('Could not load company data right now. Try again in a moment.'))
      .finally(() => setLoading(false))
  }, [id])

  function tableFor(periodic: PeriodicReportTable): ReportTable {
    return period === 'quarterly' ? periodic.quarterly : periodic.yearly
  }

  return (
    <div>
      <PageMasthead
        eyebrow="מניות ישראליות"
        dir="rtl"
        title={!loading && !error ? detail?.name : undefined}
        before={
          <div dir="ltr" className="mb-2">
            <Link to="/companies-by-weight/ta125" className="inline-block py-1 text-sm text-indigo-600 hover:underline">
              ← Back to TA-125 companies by index weight
            </Link>
          </div>
        }
      />
      <div className={PAGE}>

      {loading && <LoadingState message="Loading company data…" />}
      {error && <ErrorState message={error} />}

      {!loading && !error && detail && (
        <>
          <section className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:mb-8 sm:p-5" dir="rtl">
            <h2 className="mb-3 text-lg font-semibold text-slate-900">פרופיל</h2>
            <dl className="mb-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-slate-500">ענף</dt>
                <dd className="font-medium text-slate-900">{detail.industry ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500">שנת יסוד</dt>
                <dd className="font-medium text-slate-900">{detail.founded_year ?? '—'}</dd>
              </div>
            </dl>
            {detail.description && (
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{detail.description}</p>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center" dir="rtl">
              <h2 className="text-lg font-semibold text-slate-900">דוחות</h2>
              <div className="flex w-full min-w-0 flex-wrap items-center gap-3 sm:w-auto">
                <PeriodToggle period={period} onChange={setPeriod} />
                {/* One swipeable row on phones; wraps from sm up. */}
                <nav
                  aria-label="דוחות"
                  className="-mx-4 flex max-w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 text-sm [scrollbar-width:none] sm:mx-0 sm:max-w-none sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
                >
                  <button type="button" onClick={() => scrollToSection('ratios')} className={JUMP_LINK}>
                    יחסים פיננסיים
                  </button>
                  {PERIODIC_SECTIONS.map((s) => (
                    <button key={s.id} type="button" onClick={() => scrollToSection(s.id)} className={JUMP_LINK}>
                      {s.title}
                    </button>
                  ))}
                </nav>
              </div>
            </div>

            <div id="ratios" className="scroll-mt-20">
              {period === 'quarterly' ? (
                <>
                  <p className="mb-2 text-xs text-slate-400" dir="rtl">
                    מקור: bizportal.co.il, רבעון אחרון
                  </p>
                  <ReportTableView id="ratios-table" title="יחסים פיננסיים" table={detail.ratios} />
                </>
              ) : detail.ratios_yearly ? (
                <>
                  <p className="mb-2 text-xs text-slate-400" dir="rtl">
                    מחושב: שווי שוק בסוף כל שנה (בורסה לני"ע, שער נעילה × הון רשום למסחר) חלקי רווח נקי / הון עצמי
                    מהדוחות השנתיים. ROE מחושב לפי הון עצמי בסוף השנה (לא ממוצע שנתי); בשנים עם הון עצמי שלילי
                    הערך מסומן כ"לא רלוונטי" במקום אחוז מטעה.
                  </p>
                  <ReportTableView id="ratios-table" title="יחסים פיננסיים" table={detail.ratios_yearly} />
                </>
              ) : (
                <p className="text-sm text-slate-400" dir="rtl">
                  אין נתונים שנתיים זמינים עבור חברה זו
                </p>
              )}
            </div>

            {PERIODIC_SECTIONS.map((s) => (
              <ReportTableView key={s.id} id={s.id} title={s.title} table={tableFor(detail[s.key])} />
            ))}
          </section>
        </>
      )}
      <DataDisclaimer source="bizportal.co.il, Tel Aviv Stock Exchange (TASE)" />
      </div>
    </div>
  )
}
