import { Link } from 'react-router-dom'
import Logo from './Logo'
import { NAV } from './navData'

type FooterLink = { label: string; to: string; lang?: 'he'; description?: string }
type FooterGroup = { heading?: string; dir?: 'rtl'; links: FooterLink[] }
type FooterColumn = { id: string; heading: string; lang?: 'he'; groups: FooterGroup[] }

/**
 * Footer columns mirror the header menu, derived from the same NAV data so the two cannot drift:
 * one column per top-level item (a plain link becomes a one-link column), plus Legal.
 */
const FOOTER_COLUMNS: readonly FooterColumn[] = [
  ...NAV.map((item) => ({
    id: item.id,
    heading: item.label,
    lang: item.lang,
    groups: item.groups
      ? item.groups.map((g) => ({ heading: g.heading, dir: g.dir, links: g.items }))
      : [{ links: item.to ? [{ label: item.footerLabel ?? item.label, to: item.to }] : [] }],
  })),
  { id: 'legal', heading: 'Legal', groups: [{ links: [{ label: 'Terms of Use & Disclaimer', to: '/terms' }] }] },
]

const LINK =
  'inline-flex min-h-11 items-center text-sm text-slate-600 underline-offset-4 hover:text-indigo-700 hover:underline lg:min-h-0'

function scrollToTop() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
}

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white sm:mt-16">
      <div className="mx-auto max-w-5xl px-4 py-10">
        {/* Row 1 — brand + link columns */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[14rem_1fr] lg:gap-10">
          <div>
            <Logo />
            <p className="mt-3 text-sm text-slate-600">
              Tools and data pages for exploring portfolio backtests, ETFs and the Israeli market. For information and
              education only.
            </p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-8 lg:grid-cols-4">
            {FOOTER_COLUMNS.map((column) => {
              const headingId = `footer-${column.id}-heading`
              // Sub-headings only where a column has several groups (e.g. US vs Israel ETFs).
              const showSubheads = column.groups.length > 1
              return (
                <section key={column.id} aria-labelledby={headingId}>
                  <h2
                    id={headingId}
                    dir={column.lang === 'he' ? 'rtl' : undefined}
                    lang={column.lang}
                    className="text-sm font-semibold text-slate-900"
                  >
                    {column.heading}
                  </h2>
                  {column.groups.map((group, gi) => (
                    <div
                      key={gi}
                      dir={group.dir}
                      lang={group.dir === 'rtl' ? 'he' : undefined}
                      className={gi === 0 ? 'mt-3' : 'mt-4'}
                    >
                      {showSubheads && group.heading && (
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{group.heading}</p>
                      )}
                      <ul className={`lg:space-y-1.5 ${showSubheads && group.heading ? 'mt-1' : ''}`}>
                        {group.links.map((link) => (
                          <li key={link.to}>
                            <Link
                              to={link.to}
                              dir={link.lang === 'he' ? 'rtl' : undefined}
                              lang={link.lang}
                              title={link.lang === 'he' ? link.description : undefined}
                              className={LINK}
                            >
                              {link.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              )
            })}
          </nav>
        </div>

        {/* Row 3 — mandatory disclaimer (verbatim) */}
        <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs leading-relaxed text-slate-600">
            <strong className="font-semibold text-slate-700">Not investment advice.</strong> All content on this site
            is for informational and educational purposes only. It is not financial, investment, tax or legal advice and
            is not a recommendation to buy or sell any security. Data comes from third-party sources, is provided
            &quot;as is&quot; without any warranty of accuracy, completeness or timeliness, and may be delayed or wrong.
            You invest entirely at your own risk.
          </p>
          <Link to="/terms" className="mt-2 inline-block text-xs font-medium text-indigo-700 underline underline-offset-4">
            Terms of Use &amp; Disclaimer
          </Link>
        </div>

        {/* Row 4 — bottom bar */}
        <div className="mt-6 flex flex-col gap-2 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} BacktestIQ. All rights reserved.</p>
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex min-h-11 items-center self-start rounded-md font-medium text-slate-600 underline-offset-4 hover:text-indigo-700 hover:underline sm:self-auto"
          >
            Back to top
          </button>
        </div>
      </div>
    </footer>
  )
}
