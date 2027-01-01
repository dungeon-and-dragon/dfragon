import { usePackageMarket } from './package/usePackageMarket'
import { PackageCalculator } from './package/PackageCalculator'
import { Collapsible, MotionChevron } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useEffect, useState } from 'react'
import type { BlogPost, BlogPostSummary, PackageArticle } from '#entities/blog'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import { BlogPostList } from './BlogPostList'
import { useAnalysisSections } from './hooks/useAnalysisSections'
import './blog.css'

const WIDE_BLOG_QUERY = '(width >= 768px)'

function BlogDisclosure({
  label,
  children
}: {
  label: string
  children: ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const media = window.matchMedia(WIDE_BLOG_QUERY)

    function syncOpen(): void {
      setOpen(media.matches)
    }

    syncOpen()
    media.addEventListener('change', syncOpen)

    return () => media.removeEventListener('change', syncOpen)
  }, [])

  return (
    <Collapsible.Root className="blog-disclosure" open={open} onOpenChange={setOpen}>
      <Collapsible.Trigger className="blog-heading focus-ring-inset">
        {label}
        <MotionChevron variant="tree" className="blog-chevron" />
      </Collapsible.Trigger>
      <Collapsible.Panel keepMounted inert={!open}>
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}

function PackageArticleView({ post, posts, ended }: ArticleProps & { ended: boolean }) {
  const spec = usePackageMarket(post.analysisKey ?? post.slug, ended)

  return (
    <PackageCalculator initialSpec={spec}>
      {(sections) => (
        <Article post={{ ...post, sections: [...post.sections, ...sections] }} posts={posts} />
      )}
    </PackageCalculator>
  )
}

type ArticleProps = {
  post: BlogPost
  posts: readonly BlogPostSummary[]
}

export function BlogArticlePage({
  post,
  posts,
  ended = false
}: ArticleProps & { ended?: boolean }): React.JSX.Element {
  if (post.analysisKey) {
    return <PackageArticleView key={post.analysisKey} post={post} posts={posts} ended={ended} />
  }

  if (post.analysis) {
    return (
      <PackageBlog
        key={post.slug + ':' + post.analysis.revision}
        post={post}
        posts={posts}
        analysis={post.analysis}
        ended={ended}
      />
    )
  }

  return <Article post={post} posts={posts} />
}

function PackageBlog({
  post,
  posts,
  analysis,
  ended
}: ArticleProps & { analysis: PackageArticle; ended: boolean }) {
  const marketSlug = post.analysisKey ?? post.slug
  const sections = useAnalysisSections(marketSlug, analysis, ended)

  return <Article post={{ ...post, sections: [...post.sections, ...sections] }} posts={posts} />
}

function Article({ post, posts }: ArticleProps): React.JSX.Element {
  const { slug, title, publishedAt, lead, tool, sections } = post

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
            {sections
              .filter((section) => section.title)
              .map(({ id, title }) => (
                <li key={id}>
                  <a href={`#${id}`} className="blog-link focus-ring-inset">
                    {title}
                  </a>
                </li>
              ))}
          </ul>
        </BlogDisclosure>
        <BlogDisclosure label="다른 글">
          <BlogPostList posts={posts} currentSlug={slug} openInNewTab />
        </BlogDisclosure>
      </aside>
      <div className="blog-body">
        {sections.map(({ id, title, body }) => (
          <section key={id}>
            {title && (
              <h2 id={id} tabIndex={-1}>
                {title}
              </h2>
            )}
            <div className="blog-section-content">{body}</div>
          </section>
        ))}
      </div>
    </article>
  )
}
