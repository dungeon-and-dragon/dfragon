import { ChevronDownIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { Fragment, type ReactNode, useEffect, useRef } from 'react'
import type { BlogPost, BlogPostSummary } from '#entities/blog'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { BlogPostList } from './BlogPostList'
import './blog.css'

const WIDE_BLOG_QUERY = '(width >= 1024px)'

function BlogDisclosure({
  label,
  children
}: {
  label: string
  children: ReactNode
}): React.JSX.Element {
  const details = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const media = window.matchMedia(WIDE_BLOG_QUERY)

    function syncOpen(): void {
      if (details.current !== null) {
        details.current.open = media.matches
      }
    }

    syncOpen()
    media.addEventListener('change', syncOpen)

    return () => media.removeEventListener('change', syncOpen)
  }, [])

  return (
    <details ref={details}>
      <summary className="focus-ring-inset">
        {label}
        <ChevronDownIcon aria-hidden="true" className="blog-chevron" />
      </summary>
      {children}
    </details>
  )
}

export function BlogArticlePage({
  post,
  posts
}: {
  post: BlogPost
  posts: readonly BlogPostSummary[]
}): React.JSX.Element {
  const { slug, title, publishedAt, lead, tool, sections, BodyProvider = Fragment } = post

  return (
    <article className="blog-article">
      <header className="blog-header">
        <span className="badge blog-badge">블로그</span>
        <h1 className="blog-title">{title}</h1>
        <p>{lead}</p>
        <div className="blog-meta">
          <time className="blog-time" dateTime={publishedAt}>
            {formatSeoulFullDateTime(publishedAt)}
          </time>
          {tool !== undefined && (
            <Link to={tool.to} className="focus-ring">
              {tool.label}
            </Link>
          )}
        </div>
      </header>
      <aside className="blog-rail" aria-label="글 탐색">
        <BlogDisclosure label="목차">
          <ul className="blog-links">
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a href={`#${id}`} className="blog-link focus-ring-inset">
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </BlogDisclosure>
        <BlogDisclosure label="다른 글">
          <BlogPostList posts={posts} currentSlug={slug} />
        </BlogDisclosure>
      </aside>
      <div className="blog-body">
        <BodyProvider>
          {sections.map(({ id, title, body }) => (
            <section key={id}>
              <h2 id={id} tabIndex={-1}>
                {title}
              </h2>
              <div className="blog-section-content">{body}</div>
            </section>
          ))}
        </BodyProvider>
      </div>
    </article>
  )
}
