import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'

/**
 * Horizontal scroll container for wide tables with a "more columns" cue: a soft shadow on whichever edge
 * still has content beyond it, gone once that edge is reached. Works in RTL (logical start/end; scrollLeft
 * runs 0 → negative there, so the position is taken as an absolute value).
 *
 * While the content actually overflows, the scroller becomes a focusable, labelled region so keyboard users
 * can scroll it with the arrow keys (axe: scrollable-region-focusable).
 */
export default function ScrollRegion({
  label,
  children,
  className = '',
  innerClassName = '',
  dir,
  stickyStart,
}: {
  /** Accessible name of the table, e.g. "Annual returns"; " (scrollable)" is appended. */
  label: string
  children: ReactNode
  /** Outer box (border, radius, background, negative margins). */
  className?: string
  /** Scroller itself (padding). */
  innerClassName?: string
  dir?: 'rtl' | 'ltr'
  /** The table has a frozen first column (it carries its own edge line), so skip the start-side shadow. */
  stickyStart?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ start: false, end: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const max = el.scrollWidth - el.clientWidth
      const pos = Math.abs(el.scrollLeft)
      const next = { start: max > 1 && pos > 1, end: max > 1 && pos < max - 1 }
      setMore((prev) => (prev.start === next.start && prev.end === next.end ? prev : next))
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [])

  const scrollable = more.start || more.end
  const EDGE = 'pointer-events-none absolute inset-y-0 z-20 w-4 from-slate-900/15 to-transparent transition-opacity duration-150'

  return (
    <div className={`relative ${className}`} dir={dir}>
      <div
        ref={ref}
        role={scrollable ? 'region' : undefined}
        aria-label={scrollable ? `${label} (scrollable)` : undefined}
        tabIndex={scrollable ? 0 : undefined}
        className={`overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600 ${innerClassName}`}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        className={`${EDGE} start-0 bg-linear-to-r rtl:bg-linear-to-l ${more.start && !stickyStart ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        aria-hidden="true"
        className={`${EDGE} end-0 bg-linear-to-l rtl:bg-linear-to-r ${more.end ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}

/**
 * For HTML we don't render ourselves (Markdown tables wrapped in `.table-scroll` by lib/markdown): while a
 * wrapper overflows, make it a focusable, labelled region. The edge shadows come from the `.table-scroll`
 * CSS in index.css.
 */
export function useScrollableTables(root: RefObject<HTMLElement | null>, contentKey: unknown) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const wrappers = Array.from(el.querySelectorAll<HTMLElement>('.table-scroll'))
    if (wrappers.length === 0) return
    const update = () => {
      for (const w of wrappers) {
        if (w.scrollWidth - w.clientWidth > 1) {
          w.setAttribute('role', 'region')
          w.setAttribute('tabindex', '0')
          w.setAttribute('aria-label', 'Table (scrollable)')
        } else {
          w.removeAttribute('role')
          w.removeAttribute('tabindex')
          w.removeAttribute('aria-label')
        }
      }
    }
    update()
    const ro = new ResizeObserver(update)
    wrappers.forEach((w) => ro.observe(w))
    return () => ro.disconnect()
  }, [root, contentKey])
}
