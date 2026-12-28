import type { SitePostDetail } from '@dfragon/lib/site-posts'
import { PostMarkdown } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import './feed.css'

export function NoticePage({ post }: { post: SitePostDetail }) {
  return (
    <article className="home-feed">
      <header className="home-feed-copy">
        <Link to="/notices">공지사항</Link>
        <h1>{post.title}</h1>
        <p>{post.summary}</p>
        <time dateTime={post.publishedAt}>{formatSeoulFullDateTime(post.publishedAt)}</time>
        {post.baselineDate && <span>집계 기준일 {post.baselineDate}</span>}
        {post.toolPath && <Link to={post.toolPath}>도구 열기</Link>}
      </header>
      <div className="notice-body">
        <PostMarkdown source={post.bodyMarkdown} />
      </div>
    </article>
  )
}
