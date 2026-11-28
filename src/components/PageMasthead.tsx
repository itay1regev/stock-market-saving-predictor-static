import type { ReactNode } from 'react'
import { EYEBROW, H1, LEDE, MASTHEAD, MASTHEAD_INNER } from './pageStyles'

interface Props {
  eyebrow: string
  /** Page title; the h1 is left out while it is still loading. */
  title?: ReactNode
  /** Optional row above the eyebrow, e.g. a back link. */
  before?: ReactNode
  /** Optional one-line description under the title. */
  children?: ReactNode
  /** Inner width; defaults to the site's max-w-5xl column. */
  narrow?: boolean
  dir?: 'rtl' | 'ltr'
  lang?: string
}

/** Light page masthead (full-bleed white band) shared by the data pages, matching the News mastheads. */
export default function PageMasthead({ eyebrow, title, before, children, narrow, dir, lang }: Props) {
  return (
    <div className={MASTHEAD}>
      <div className={narrow ? MASTHEAD_INNER.replace('max-w-5xl', 'max-w-3xl') : MASTHEAD_INNER} dir={dir} lang={lang}>
        {before}
        <p className={EYEBROW}>{eyebrow}</p>
        {title && <h1 className={H1}>{title}</h1>}
        {children && <div className={LEDE}>{children}</div>}
      </div>
    </div>
  )
}
