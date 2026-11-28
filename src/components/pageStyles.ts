/**
 * Shared class tokens for the data pages (tables, tools, fund pages), matching the News / How to Invest
 * visual language. Mobile values first, one notch up from sm.
 */

/** Light masthead: full-bleed white band at the top of a page. */
export const MASTHEAD = 'border-b border-slate-200 bg-white'
export const MASTHEAD_INNER = 'mx-auto max-w-5xl px-4 pt-6 pb-5 sm:pt-8 sm:pb-6'
export const EYEBROW = 'text-sm font-semibold uppercase tracking-wider text-indigo-700'
export const H1 = 'mt-1 text-[1.75rem]/tight font-bold text-slate-900 sm:text-4xl'
export const LEDE = 'mt-2 max-w-3xl text-[15px] text-slate-600 sm:text-base'

/** Page body under a masthead. */
export const PAGE = 'mx-auto max-w-5xl px-4 py-6 sm:py-8'

/** Card padding. */
export const CARD_PAD = 'p-4 sm:p-6'

/** Table cells: tighter on phones. */
export const CELL = 'px-3 py-2.5 sm:px-4 sm:py-3'
/** First (name) column stays visible while the rest of the table scrolls sideways. */
export const STICKY_TH = 'sticky start-0 z-10 bg-slate-50'
export const STICKY_TD = 'sticky start-0 z-10 bg-white group-hover:bg-slate-50'

/** Form fields: 16px text on phones so iOS Safari does not zoom in on focus; 44px tap height. */
export const FIELD = 'min-h-11 text-base sm:min-h-0 sm:text-sm'
