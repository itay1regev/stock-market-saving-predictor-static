import { Link, Navigate, useParams } from 'react-router-dom'
import LearnArticleCard from '../components/LearnArticleCard'
import DataDisclaimer from '../components/DataDisclaimer'
import { ErrorState, LoadingState } from '../components/StatusMessage'
import { articlesByTopic, getTopic, useLearnHub } from '../content/learn'

export default function LearnTopicPage() {
  const { topic: topicId = '' } = useParams<{ topic: string }>()
  const { hub, error } = useLearnHub()

  if (!hub) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        {error ? <ErrorState message="Could not load the guides right now. Try again in a moment." /> : <LoadingState />}
      </div>
    )
  }

  const topic = getTopic(hub, topicId)
  if (!topic) return <Navigate to="/learn" replace />
  const articles = articlesByTopic(hub, topic.id)

  return (
    <div>
      <section className="bg-slate-900 text-white">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-300">
            <Link to="/learn" className="inline-flex py-2 hover:text-white hover:underline sm:py-0">
              How to Invest
            </Link>
            <span aria-hidden="true"> / </span>
            <span aria-current="page">{topic.title}</span>
          </nav>
          <h1 className="mt-1 text-[1.75rem]/tight font-bold sm:mt-2 sm:text-3xl">{topic.title}</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-slate-300 sm:text-base">{topic.blurb}</p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {articles.map((a) => (
            <LearnArticleCard key={a.slug} article={a} topic={topic} />
          ))}
        </div>

        <section aria-labelledby="other-topics" className="mt-10 sm:mt-12">
          <h2 id="other-topics" className="text-lg font-semibold text-slate-900">
            Explore other topics
          </h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {hub.topics
              .filter((t) => t.id !== topic.id)
              .map((t) => (
                <li key={t.id}>
                  <Link
                    to={`/learn/topic/${t.id}`}
                    className={`inline-flex rounded-full px-3 py-2.5 text-sm sm:py-1.5 font-medium hover:underline ${t.chip}`}
                  >
                    {t.title}
                  </Link>
                </li>
              ))}
          </ul>
        </section>

        <DataDisclaimer />
      </div>
    </div>
  )
}
