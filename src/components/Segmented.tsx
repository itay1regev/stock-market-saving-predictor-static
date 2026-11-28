import type { ReactNode } from 'react'

export interface SegmentedChoice<T extends string = string> {
  id: T
  label: ReactNode
  /** Second, smaller line under the label (e.g. a ticker). */
  sub?: string
  /** Small icon above the label; inherits currentColor, so it turns indigo when selected. */
  icon?: ReactNode
}

/**
 * Segmented control built from native radios in a fieldset: arrow keys (direction-aware in RTL), one tab
 * stop and screen-reader radiogroup semantics come for free. Equal-width options; the track never scrolls.
 */
export default function Segmented<T extends string>({
  legend,
  name,
  choices,
  value,
  onChange,
  dir,
  lang,
  srLegend,
  className = '',
}: {
  legend: string
  name: string
  choices: SegmentedChoice<T>[]
  value: T
  onChange: (id: T) => void
  dir?: 'rtl' | 'ltr'
  lang?: string
  /** Legend for screen readers only. */
  srLegend?: boolean
  /** Appended to the fieldset, e.g. 'sm:hidden'. */
  className?: string
}) {
  return (
    <fieldset dir={dir} lang={lang} className={`min-w-0 ${className}`}>
      <legend className={srLegend ? 'sr-only' : 'text-sm font-medium text-slate-700'}>{legend}</legend>
      <div
        className={`grid gap-1 rounded-lg bg-slate-100 p-1 ${srLegend ? '' : 'mt-1.5'} ${choices.length >= 5 ? '[&_span]:text-xs' : ''}`}
        style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}
      >
        {choices.map((c) => (
          <label key={c.id} className="relative">
            <input
              type="radio"
              name={name}
              value={c.id}
              checked={value === c.id}
              onChange={() => onChange(c.id)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md px-2 py-1 text-center text-sm font-medium leading-tight text-slate-600 hover:text-slate-900 peer-checked:bg-white peer-checked:text-indigo-700 peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-indigo-600">
              {c.icon && (
                <span aria-hidden="true" className="mb-0.5 inline-flex">
                  {c.icon}
                </span>
              )}
              {c.label}
              {c.sub && <span className="text-xs font-normal text-slate-500">{c.sub}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
