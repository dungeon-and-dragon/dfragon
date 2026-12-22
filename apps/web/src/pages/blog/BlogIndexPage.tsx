import type { BlogPostSummary } from '#entities/blog'
import { BlogPostList } from './BlogPostList'
import './blog.css'

export function BlogIndexPage({ posts }: { posts: readonly BlogPostSummary[] }): React.JSX.Element {
  return (
    <div className="blog-index">
      <h1 className="blog-title">블로그</h1>
      {posts.length === 0 ? (
        <p className="blog-empty">아직 등록된 글이 없습니다.</p>
      ) : (
        <BlogPostList posts={posts} />
      )}
    </div>
  )
}
