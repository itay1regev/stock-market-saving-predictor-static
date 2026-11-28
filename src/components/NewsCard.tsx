import { useId } from 'react'
import { Link } from 'react-router-dom'
import { coverUrl, relativeNewsDate, thumbUrl, type NewsPost } from '../content/news'

interface Props {
  post: NewsPost
  /**
   * lead: large hero story · card: image on top · wide: image beside text, for a section with a single story ·
   * row: thumbnail beside text · headline: text only.
   * Below sm, card and wide collapse to the row layout (small thumbnail beside the text) so phone pages
   * are not a stack of full-width images.
   */
  variant?: 'lead' | 'card' | 'wide' | 'row' | 'headline'
  showCategory?: boolean
}

// Cover SVGs are 800×420; matching the box ratio avoids cropping the title text.
const COVER_RATIO = 'aspect-[40/21]'
const FOCUS = 'rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600'
/**
 * Thumbnail for row and grid cards. Phones get a square, text-free category tile (the cover art is
 * headline text, unreadable at this size); from sm up the real cover loads instead. Only one image
 * downloads. `display: contents` keeps the <img> itself as the flex item, so sm+ layout is unchanged.
 */
function Thumb({ post, img, smClass }: { post: NewsPost; img: string | null; smClass: string }) {
  return (
    // <source> is not display:none by default, so under `contents` it would become a flex item and add a gap.
    <picture className="contents [&>source]:hidden">
      {img && <source media="(min-width: 40rem)" srcSet={img} />}
      <img
        src={thumbUrl(post.category)}
        alt=""
        loading="lazy"
        className={`aspect-square w-16 shrink-0 rounded-md object-cover self-start sm:aspect-[40/21] ${
          img ? smClass : 'sm:hidden'
        }`}
      />
    </picture>
  )
}

function Kicker({ post }: { post: NewsPost }) {
  return <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">{post.category}</span>
}

function Dateline({ post }: { post: NewsPost }) {
  return (
    <p className="mt-1.5 text-xs text-slate-600">
      <time dateTime={post.published_at.slice(0, 10)}>{relativeNewsDate(post.published_at)}</time>
    </p>
  )
}

export default function NewsCard({ post, variant = 'card', showCategory = true }: Props) {
  const to = `/news/${post.slug}`
  const img = coverUrl(post.cover_image)
  const titleId = useId()

  if (variant === 'headline') {
    return (
      <Link to={to} aria-labelledby={titleId} className={`group block py-3 ${FOCUS}`}>
        {showCategory && <Kicker post={post} />}
        <h3 id={titleId} className="mt-0.5 font-semibold leading-snug text-slate-900 group-hover:text-indigo-700 group-hover:underline">
          {post.title}
        </h3>
        <Dateline post={post} />
      </Link>
    )
  }

  if (variant === 'row' || variant === 'wide') {
    const wide = variant === 'wide'
    return (
      <Link to={to} aria-labelledby={titleId} className={`group flex gap-3 ${wide ? 'sm:gap-6' : 'py-4 sm:gap-4'} ${FOCUS}`}>
        <Thumb post={post} img={img} smClass={wide ? 'sm:w-1/2' : 'sm:w-40'} />
        <div className="min-w-0">
          {showCategory && <Kicker post={post} />}
          <h3
            id={titleId}
            className={`mt-0.5 font-semibold leading-snug text-slate-900 group-hover:text-indigo-700 group-hover:underline ${
              wide ? 'font-bold sm:text-xl' : ''
            }`}
          >
            {post.title}
          </h3>
          <p className={`mt-1 text-sm text-slate-600 ${wide ? 'max-sm:line-clamp-3 sm:text-base' : 'line-clamp-2 hidden sm:block'}`}>
            {post.summary}
          </p>
          <Dateline post={post} />
        </div>
      </Link>
    )
  }

  const lead = variant === 'lead'
  return (
    // Only grid cards stretch to the row height; the lead keeps its natural height.
    <Link
      to={to}
      aria-labelledby={titleId}
      className={`group flex ${lead ? 'flex-col' : 'h-full gap-3 sm:flex-col sm:gap-0'} ${FOCUS}`}
    >
      {lead ? (
        img && (
          <img
            src={img}
            alt=""
            loading="eager"
            // Full-bleed on phones (cancels the page's px-4 gutter).
            className={`-mx-4 w-[calc(100%+2rem)] max-w-none object-cover ${COVER_RATIO} sm:mx-0 sm:w-full sm:rounded-md`}
          />
        )
      ) : (
        <Thumb post={post} img={img} smClass="sm:w-full" />
      )}
      <div className={lead ? 'pt-3' : 'min-w-0 sm:pt-3'}>
        {showCategory && <Kicker post={post} />}
        <h3
          id={titleId}
          className={`font-bold leading-tight ${lead ? 'mt-1' : 'mt-0.5 sm:mt-1'} text-slate-900 group-hover:text-indigo-700 group-hover:underline ${
            lead ? 'text-2xl sm:text-3xl' : 'text-base sm:text-lg'
          }`}
        >
          {post.title}
        </h3>
        <p className={`mt-2 text-slate-600 ${lead ? 'text-base sm:text-lg' : 'line-clamp-3 text-sm max-sm:hidden'}`}>{post.summary}</p>
        <Dateline post={post} />
      </div>
    </Link>
  )
}
