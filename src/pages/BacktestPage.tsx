import { useEffect, useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import type { BacktestResult } from '../types'
import { ErrorState, LoadingState } from '../components/StatusMessage'
import StatCard from '../components/StatCard'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import Segmented, { type SegmentedChoice } from '../components/Segmented'
import { CARD_PAD, PAGE } from '../components/pageStyles'
import ScrollRegion from '../components/ScrollRegion'

type Scenario = BacktestResult & { scenario_id: string; scenario_label: string }
type ScenarioMap = Record<string, Scenario>

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const currencyPrecise = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const currencyCompact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact' })
const percent = (v: number) => `${(v * 100).toFixed(2)}%`
const PANEL = `rounded-lg border border-slate-200 bg-white shadow-sm ${CARD_PAD}`

/* Scenario ids are `{asset}__{strategy}`; labels are `Asset (TICKER) -- Strategy -- amounts`. */
const STRATEGY_SHORT: Record<string, string> = { lump_sum: 'Lump sum', monthly_dca: 'Monthly', combo: 'Both' }

type Choice = SegmentedChoice

function labelParts(label: string): string[] {
  return label.split(' -- ')
}

/** Readable scenario name, e.g. "S&P 500 (SPY) · Lump sum + DCA". */
function scenarioTitle(s: Scenario): string {
  return labelParts(s.scenario_label).slice(0, 2).join(' · ')
}

function buildChoices(scenarios: ScenarioMap): { assets: Choice[]; strategies: Choice[] } {
  const assets: Choice[] = []
  const strategies: Choice[] = []
  for (const s of Object.values(scenarios)) {
    const [assetId, strategyId] = s.scenario_id.split('__')
    const [assetLabel = assetId, strategyLabel = strategyId] = labelParts(s.scenario_label)
    if (!assets.some((a) => a.id === assetId)) {
      const m = /^(.*?)\s*\(([^)]+)\)$/.exec(assetLabel)
      assets.push(m ? { id: assetId, label: m[1], sub: m[2] } : { id: assetId, label: assetLabel })
    }
    if (!strategies.some((t) => t.id === strategyId)) {
      strategies.push({ id: strategyId, label: STRATEGY_SHORT[strategyId] ?? strategyLabel })
    }
  }
  return { assets, strategies }
}

export default function BacktestPage() {
  const [scenarios, setScenarios] = useState<ScenarioMap | null>(null)
  const [scenarioId, setScenarioId] = useState<string>('sp500__combo')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(import.meta.env.BASE_URL + 'data/backtest-scenarios.json')
      .then((r) => {
        if (!r.ok) throw new Error('Could not load backtest scenarios.')
        return r.json()
      })
      .then((data: ScenarioMap) => setScenarios(data))
      .catch(() => setError('Could not load backtest scenarios right now.'))
      .finally(() => setLoading(false))
  }, [])

  const result = scenarios?.[scenarioId] ?? null
  const [assetId, strategyId] = scenarioId.split('__')
  const choices = scenarios ? buildChoices(scenarios) : null
  // Pick the scenario from the two choices; keep the other half if the combination exists.
  const pick = (asset: string, strategy: string) => {
    const id = `${asset}__${strategy}`
    if (scenarios?.[id]) setScenarioId(id)
  }

  const chartData =
    result?.growth_chart.map((p) => ({
      date: p.date,
      Balance: Math.round(p.balance),
      Contributed: Math.round(p.contributed),
    })) ?? []

  const annualData =
    result?.annual_returns.map((y) => ({
      year: y.year,
      returnPct: y.return_pct * 100,
    })) ?? []

  return (
    <div>
      <PageMasthead eyebrow="Backtest" title="Backtest a Portfolio" />
      <div className={PAGE}>
      <div className={PANEL}>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} />
        ) : (
          choices && (
            <>
              <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2 sm:gap-6">
                <Segmented
                  legend="Asset"
                  name="backtest-asset"
                  choices={choices.assets}
                  value={assetId}
                  onChange={(id) => pick(id, strategyId)}
                />
                <Segmented
                  legend="Strategy"
                  name="backtest-strategy"
                  choices={choices.strategies}
                  value={strategyId}
                  onChange={(id) => pick(assetId, id)}
                />
              </div>
              {result && (
                <p className="mt-3 text-sm text-slate-600">
                  {labelParts(result.scenario_label).slice(1).join(': ')}
                </p>
              )}
            </>
          )
        )}
      </div>

      {result && (
        <div className="mt-4 flex flex-col gap-4 sm:mt-6 sm:gap-6">
          <div className={PANEL}>
            <p className="text-sm text-slate-500">
              Results for <span className="font-semibold text-slate-900">{scenarioTitle(result)}</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {result.start_date} &rarr; {result.end_date}
            </p>
            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-500">End balance</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-600 sm:text-3xl">{currency.format(result.end_balance)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <StatCard label="Start balance" value={currency.format(result.start_balance)} />
            <StatCard label="Total contributed" value={currency.format(result.total_contributed)} />
            <StatCard label="Total gain" value={currency.format(result.total_gain)} />
            <StatCard label="CAGR" value={percent(result.cagr)} sub={`Price return, ${result.asset_label}`} />
            <StatCard label="Annualized volatility" value={percent(result.annualized_stdev)} />
            <StatCard label="Sharpe ratio" value={result.sharpe_ratio != null ? result.sharpe_ratio.toFixed(2) : 'N/A'} sub="0% risk-free rate assumed" />
            <StatCard label="Sortino ratio" value={result.sortino_ratio != null ? result.sortino_ratio.toFixed(2) : 'N/A'} />
            <StatCard label="Max drawdown" value={percent(result.max_drawdown_pct)} sub="Monthly-resolution" />
            <StatCard
              label="Best year"
              value={result.best_year ? `${result.best_year.year}: ${percent(result.best_year.return_pct)}` : 'N/A'}
            />
            <StatCard
              label="Worst year"
              value={result.worst_year ? `${result.worst_year.year}: ${percent(result.worst_year.return_pct)}` : 'N/A'}
            />
          </div>

          <div className={PANEL}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Portfolio growth</h2>
            <div className="h-64 sm:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
                <YAxis tickFormatter={(v) => currencyCompact.format(v)} width={52} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => currencyPrecise.format(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="Balance" stroke="#4f46e5" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="Contributed" stroke="#94a3b8" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
            </div>
          </div>

          <div className={PANEL}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Annual returns</h2>
            <div className="h-60 sm:h-70">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={annualData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
                <YAxis tickFormatter={(v) => `${v}%`} width={44} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `${Number(v).toFixed(2)}%`} />
                <Bar dataKey="returnPct">
                  {annualData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.returnPct >= 0 ? '#16a34a' : '#dc2626'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            </div>
          </div>

          <div className={PANEL}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Annual returns detail</h2>
            <ScrollRegion label="Annual returns detail" className="-mx-4 sm:-mx-6" innerClassName="px-4 sm:px-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-500">
                  <th className="py-2 pe-4">Year</th>
                  <th className="py-2 pe-4">Return</th>
                  <th className="py-2">Ending balance</th>
                </tr>
              </thead>
              <tbody>
                {result.annual_returns.map((y) => (
                  <tr key={y.year} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 pe-4 text-slate-900">{y.year}</td>
                    <td className={`py-2 pe-4 font-medium ${y.return_pct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      {percent(y.return_pct)}
                    </td>
                    <td className="py-2 text-slate-900">{currency.format(y.ending_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </ScrollRegion>
          </div>

          <div className={PANEL}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Worst drawdowns</h2>
            <ScrollRegion label="Worst drawdowns" className="-mx-4 sm:-mx-6" innerClassName="px-4 sm:px-6">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-500">
                  <th className="py-2 pe-4">Peak</th>
                  <th className="py-2 pe-4">Trough</th>
                  <th className="py-2 pe-4">Recovery</th>
                  <th className="py-2 pe-4">Depth</th>
                  <th className="py-2">Length (days)</th>
                </tr>
              </thead>
              <tbody>
                {result.drawdowns.map((d, idx) => (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-2 pe-4 text-slate-900">{d.peak_date}</td>
                    <td className="py-2 pe-4 text-slate-900">{d.trough_date}</td>
                    <td className="py-2 pe-4 text-slate-900">{d.recovery_date ?? 'Ongoing'}</td>
                    <td className="py-2 pe-4 font-medium text-red-600">{percent(d.depth_pct)}</td>
                    <td className="py-2 text-slate-900">{d.length_days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </ScrollRegion>
          </div>

          <div className={PANEL}>
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Trailing returns (annualized)</h2>
            <ScrollRegion label="Trailing returns" className="-mx-4 sm:-mx-6" innerClassName="px-4 sm:px-6">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-500">
                  {result.trailing_returns.map((t) => (
                    <th key={t.label} className="py-2 pe-4">
                      {t.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  {result.trailing_returns.map((t) => (
                    <td key={t.label} className="py-2 pe-4 text-slate-900">
                      {t.annualized_return_pct != null ? percent(t.annualized_return_pct) : 'N/A'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            </ScrollRegion>
          </div>

          <p className="text-xs text-slate-400">
            Results are hypothetical, based on historical {result.asset_label} prices as of this site's last build,
            and do not account for fees, taxes, or trading costs. Past performance does not guarantee future
            results.
          </p>
        </div>
      )}
      <DataDisclaimer source="Yahoo Finance" />
      </div>
    </div>
  )
}
