import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { UsIndexResponse } from '../types'
import { LoadingState, ErrorState } from '../components/StatusMessage'
import UsCompanyTable from '../components/UsCompanyTable'
import DataDisclaimer from '../components/DataDisclaimer'
import PageMasthead from '../components/PageMasthead'
import { PAGE } from '../components/pageStyles'

type UsIndex = 'sp500' | 'nasdaq100'

const INDEX_CONFIG: Record<UsIndex, { title: string; dataUrl: string }> = {
  sp500: {
    title: 'S&P 500 companies by index weight',
    dataUrl: import.meta.env.BASE_URL + 'data/companies/sp500.json',
  },
  nasdaq100: {
    title: 'Nasdaq 100 companies by index weight',
    dataUrl: import.meta.env.BASE_URL + 'data/companies/nasdaq100.json',
  },
}

export default function UsCompaniesByWeightPage() {
  const { index } = useParams<{ index: string }>()
  const config = INDEX_CONFIG[index as UsIndex] ?? INDEX_CONFIG.sp500

  const [data, setData] = useState<UsIndexResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    setData(null)
    fetch(config.dataUrl)
      .then((r) => r.json())
      .then((payload: UsIndexResponse) => setData(payload))
      .catch(() => setError('Could not load company data right now. Try again in a moment.'))
      .finally(() => setLoading(false))
  }, [config])

  return (
    <div>
      <PageMasthead eyebrow="US Stocks" title={config.title}>
        {data && <p>Snapshot from {data.as_of}</p>}
      </PageMasthead>
      <div className={PAGE}>

      {loading && <LoadingState message="Loading company data…" />}
      {error && <ErrorState message={error} />}

      {data && <UsCompanyTable companies={data.companies} />}
      <DataDisclaimer source={data ? data.sources.map((s) => s.label).join(', ') : undefined} />
      </div>
    </div>
  )
}
