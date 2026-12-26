import { Link } from '@tanstack/react-router'
import type { BlogPostSummary } from '#entities/blog'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'

export function BlogPostList({
  posts,
  currentSlug
}: {
  posts: readonly BlogPostSummary[]
  currentSlug?: string
}): React.JSX.Element {
  return (
    <ul className="blog-links">
      {posts.map(({ slug, title, publishedAt }) => (
        <li key={slug}>
          <Link
            to="/blog/$slug"
            params={{ slug }}
            activeOptions={{ exact: true, includeSearch: false }}
            aria-current={slug === currentSlug ? 'page' : undefined}
            className="blog-link focus-ring-inset"
          >
            <strong>{title}</strong>
            <time dateTime={publishedAt} className="blog-time">
              {formatSeoulFullDateTime(publishedAt)}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  )
}
