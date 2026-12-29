import { formatNumber } from '@dfragon/lib/number-format'
import { Tabs } from '@dfragon/ui'
import { ClientOnly, Link } from '@tanstack/react-router'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { RelativeTime } from '#shared/ui/RelativeTime'
import {
  FEED_CATEGORIES,
  type FeedCategory,
  type FeedEntry,
  feedEntryKey,
  isFeedCategory
} from './feed'
import './feed.css'

function FeedTitle({ entry }: { entry: FeedEntry }): React.JSX.Element {
  if (entry.category === 'blog') {
    return (
      <Link
        to="/blog/$slug"
        params={{ slug: entry.slug }}
        className="home-feed-link focus-ring-inset"
      >
        {entry.title}
      </Link>
    )
  }

  if (entry.detailSlug) {
    return (
      <Link
        to="/notices/$slug"
        params={{ slug: entry.detailSlug }}
        className="home-feed-link focus-ring-inset"
      >
        {entry.title}
      </Link>
    )
  }

  if (entry.to !== undefined) {
    return (
      <Link to={entry.to} className="home-feed-link focus-ring-inset">
        {entry.title}
      </Link>
    )
  }

  return <>{entry.title}</>
}

function FeedTime({ at }: { at: string }): React.JSX.Element {
  const displayTime = formatSeoulFullDateTime(at)

  return (
    <ClientOnly fallback={<time dateTime={at}>{displayTime}</time>}>
      <RelativeTime at={at} />
    </ClientOnly>
  )
}

function FeedCard({ entry }: { entry: FeedEntry }): React.JSX.Element {
  const { category, excerpt, image, publishedAt } = entry
  const label = FEED_CATEGORIES.find(({ id }) => id === category)?.label

  return (
    <article className="home-feed-card" data-category={category}>
      <div className="home-feed-copy">
        <span className="badge home-feed-badge">{label}</span>
        <h2>
          <FeedTitle entry={entry} />
        </h2>
        <p>{excerpt}</p>
        <div className="home-feed-meta">
          <FeedTime at={publishedAt} />
          {category === 'stats' && (
            <span>
              집계 기준일 <time dateTime={entry.baselineDate}>{entry.baselineDate}</time>
            </span>
          )}
          {category === 'blog' && <span className="home-feed-action">글 읽기</span>}
        </div>
      </div>
      {image !== undefined && (
        <img src={image.src} width={image.width} height={image.height} alt="" />
      )}
    </article>
  )
}

export function HomePage({
  category,
  entries,
  onCategoryChange
}: {
  category: FeedCategory
  entries: readonly FeedEntry[]
  onCategoryChange: (category: FeedCategory) => void
}): React.JSX.Element {
  const panels = FEED_CATEGORIES.map(({ id, label }) => {
    const items = id === 'all' ? entries : entries.filter((entry) => entry.category === id)

    return { id, label, items }
  })

  function selectCategory(value: unknown): void {
    if (isFeedCategory(value)) {
      onCategoryChange(value)
    }
  }

  return (
    <section className="home-feed">
      <h1>공지사항</h1>
      <Tabs.Root value={category} onValueChange={selectCategory}>
        <Tabs.List aria-label="소식 분류">
          {panels.map(({ id, label, items }) => (
            <Tabs.Tab key={id} value={id}>
              {label}
              {items.length > 0 && (
                <span className="home-feed-count">{formatNumber(items.length)}</span>
              )}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {panels.map(({ id, items }) => (
          <Tabs.Panel key={id} value={id} className="focus-ring-inset">
            {items.length === 0 ? (
              <p className="home-feed-empty">아직 등록된 소식이 없습니다.</p>
            ) : (
              items.map((entry) => <FeedCard key={feedEntryKey(entry)} entry={entry} />)
            )}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </section>
  )
}
