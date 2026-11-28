import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ReitStockDetail, ReitYear } from '../types'
import { LoadingState, ErrorState } from '../components/StatusMessage'
import StatCard from '../components/StatCard'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import { CELL, PAGE, STICKY_TD, STICKY_TH } from '../components/pageStyles'
import ScrollRegion from '../components/ScrollRegion'

function midpoint(range: ReitYear['noi']): number | null {
  if (range.value != null) return range.value
  if (range.low != null && range.high != null) return (range.low + range.high) / 2
  return null
}

function fmtMillions(v: number | null): string {
  return v != null ? `₪${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}M` : '—'
}

function fmtMultiple(v: number | null): string {
  return v != null ? `${v.toFixed(2)}x` : '—'
}

export default function ReitStockPage() {
  const { securityId } = useParams<{ securityId: string }>()
  const [data, setData] = useState<ReitStockDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!securityId) return
    setLoading(true)
    setError('')
    fetch(`${import.meta.env.BASE_URL}data/reit-stocks/${securityId}.json`)
      .then((r) => {
        if (!r.ok) throw new Error('not found')
        return r.json()
      })
      .then(setData)
      .catch(() => setError('Could not load REIT data right now. Try again in a moment.'))
      .finally(() => setLoading(false))
  }, [securityId])

  if (loading) return <LoadingState message="Loading REIT data…" />
  if (error) return <ErrorState message={error} />
  if (!data) return null

  const actualYears = data.years.filter((y) => y.status === 'actual')
  const latest = actualYears[actualYears.length - 1]
  const prev = actualYears[actualYears.length - 2]
  const noiGrowthPct =
    latest && prev && latest.noi.value != null && prev.noi.value != null
      ? ((latest.noi.value / prev.noi.value - 1) * 100).toFixed(1)
      : null

  const chartData = data.years.map((y) => ({
    year: y.status === 'actual' ? String(y.year) : `${y.year}E`,
    NOI: midpoint(y.noi),
    FFO: midpoint(y.ffo),
  }))

  const navChartData = data.years
    .filter((y) => y.nav != null || y.market_cap != null)
    .map((y) => ({ year: String(y.year), NAV: y.nav, 'שווי שוק': y.market_cap }))

  const missingNavYears = data.years.filter((y) => y.status === 'actual' && y.nav == null).map((y) => y.year)
  const forecastYears = data.years.filter((y) => y.status !== 'actual').map((y) => y.year)

  return (
    <div>
      <PageMasthead
        eyebrow="מניות ישראליות"
        dir="rtl"
        title={
          <>
            {data.company.name} <span className="text-base font-normal text-slate-400 sm:text-xl">(קרן ריט)</span>
          </>
        }
      >
        <Link
          to={`/companies-by-weight/company/${data.security_id}`}
          className="inline-block py-1 text-sm text-indigo-600 hover:underline"
        >
          לדוחות הכספיים המלאים ולמכפילים ההיסטוריים ←
        </Link>
        <p className="mt-1 text-sm text-slate-500">
          מקור נתוני NOI/FFO/NAV: {data.source.title} מיום {data.source.publish_date} (
          <a href={data.source.pdf_url} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">
            PDF
          </a>
          )
        </p>
      </PageMasthead>
      <div className={PAGE}>

      {/* KPI strip -- the headline numbers for a prospective REIT investor */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:mb-8 sm:grid-cols-3 sm:gap-4 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        <StatCard
          label={`מכפיל NAV (${latest?.year ?? ''})`}
          value={fmtMultiple(latest?.p_nav ?? null)}
          sub="שווי שוק חלקי שווי נכסים נטו"
        />
        <StatCard
          label={`מכפיל FFO (${latest?.year ?? ''})`}
          value={fmtMultiple(latest?.p_ffo ?? null)}
          sub="שווי שוק חלקי FFO ריאלי"
        />
        <StatCard
          label={`NOI (${latest?.year ?? ''})`}
          value={fmtMillions(latest?.noi.value ?? null)}
          sub={noiGrowthPct ? `${Number(noiGrowthPct) > 0 ? '+' : ''}${noiGrowthPct}% לעומת ${prev?.year}` : undefined}
        />
      </div>
      {latest && (
        <p className="mb-6 text-sm text-slate-600 sm:mb-8" dir="rtl">
          החברה נסחרת כיום קרוב מאוד לשווי הנכסים הנקי שלה (מכפיל NAV ≈ {fmtMultiple(latest.p_nav)}) ובכ-
          {fmtMultiple(latest.p_ffo)} על ה-FFO הריאלי שלה.
        </p>
      )}

      {/* Charts */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:mb-8 sm:gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-900 sm:text-lg" dir="rtl">
            צמיחת NOI ו-FFO (מיליוני ש"ח)
          </h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `₪${Number(v).toFixed(0)}M`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="NOI" fill="#4f46e5" radius={[3, 3, 0, 0]} />
              <Bar dataKey="FFO" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="mt-2 text-xs text-slate-400" dir="rtl">
            2026-2027 הם אומדני/תחזיות החברה (טווח, מוצג כערך אמצע), לא נתונים בפועל.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-4 text-base font-semibold text-slate-900 sm:text-lg" dir="rtl">
            NAV מול שווי שוק (מיליוני ש"ח)
          </h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={navChartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => `₪${Number(v).toFixed(0)}M`} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="NAV" stroke="#16a34a" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="שווי שוק" stroke="#4f46e5" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
          <p className="mt-2 text-xs text-slate-400" dir="rtl">
            NAV זמין רק החל מ-2021 (מגבלת נתוני מאזן); כאשר הקו הכחול (שווי שוק) מעל הירוק (NAV), המניה נסחרת
            בפרמיה על שווי הנכסים.
          </p>
        </div>
      </div>

      {/* By-year table */}
      <div className="mb-6 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm sm:mb-8" dir="rtl">
        <ScrollRegion label="נתונים לפי שנה" stickyStart>
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-right text-xs font-medium uppercase tracking-wide text-slate-500">
              <th className={`${CELL} ${STICKY_TH}`}>שנה</th>
              <th className={CELL}>NOI</th>
              <th className={CELL}>FFO ריאלי</th>
              <th className={CELL}>FFO למניה (אג')</th>
              <th className={CELL}>שווי שוק</th>
              <th className={CELL}>GAV (שווי נכסים)</th>
              <th className={CELL}>חוב נטו</th>
              <th className={CELL}>NAV</th>
              <th className={CELL}>מכפיל NAV</th>
              <th className={CELL}>מכפיל FFO</th>
              <th className={CELL}>סטטוס</th>
            </tr>
          </thead>
          <tbody>
            {data.years.map((y) => (
              <tr key={y.year} className="group border-b border-slate-100 last:border-0 hover:bg-slate-50">
                <td className={`${CELL} ${STICKY_TD} font-semibold text-slate-900`}>{y.year}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{y.noi.display}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{y.ffo.display}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{y.ffo_per_share.display}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMillions(y.market_cap)}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMillions(y.gav)}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMillions(y.net_debt)}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMillions(y.nav)}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMultiple(y.p_nav)}</td>
                <td className={`${CELL} tabular-nums text-slate-700`} dir="ltr">{fmtMultiple(y.p_ffo)}</td>
                <td className={`${CELL} text-xs text-slate-500`}>{y.status_label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </ScrollRegion>
        <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-400" dir="rtl">
          {missingNavYears.length > 0 &&
            `NAV ומכפיל NAV אינם זמינים עבור ${missingNavYears[0]}-${missingNavYears[missingNavYears.length - 1]} (מגבלת נתוני מאזן היסטוריים). `}
          {forecastYears.length > 0 &&
            `${forecastYears[0]}${forecastYears.length > 1 ? `-${forecastYears[forecastYears.length - 1]}` : ''} ${forecastYears.length > 1 ? 'הם' : 'הוא'} תחזית/אומדן החברה בלבד — טרם קיים שווי שוק בפועל עבור${forecastYears.length > 1 ? 'ם' : 'ו'}.`}
        </p>
      </div>

      {/* General company info -- everything else the app tracks for this stock */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5" dir="rtl">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">פרטי החברה</h2>
        <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:gap-x-8 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">ענף</dt>
            <dd className="font-medium text-slate-900">{data.detail.industry ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">שנת יסוד</dt>
            <dd className="font-medium text-slate-900">{data.detail.founded_year ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">משקל במדד TA-125</dt>
            <dd className="font-medium text-slate-900">{data.company.display_weight_pct}</dd>
          </div>
          <div>
            <dt className="text-slate-500">מכפיל רווח (P/E) נוכחי</dt>
            <dd className="font-medium text-slate-900">{data.company.display_pe}</dd>
          </div>
          <div>
            <dt className="text-slate-500">מכפיל הון (P/B) נוכחי</dt>
            <dd className="font-medium text-slate-900">{data.company.display_pb}</dd>
          </div>
          <div>
            <dt className="text-slate-500">תשואה על ההון (ROE) נוכחי</dt>
            <dd className="font-medium text-slate-900">{data.company.display_roe_pct}</dd>
          </div>
        </dl>
        {data.detail.description && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{data.detail.description}</p>
        )}
      </div>
      <DataDisclaimer source="company reports filed on TASE MAYA, bizportal.co.il" />
      </div>
    </div>
  )
}
