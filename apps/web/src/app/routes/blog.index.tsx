import { createFileRoute } from '@tanstack/react-router'
import { publishedBlogPosts } from '#entities/blog'
import { BlogIndexPage } from '#pages/blog'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/')({
  ssr: true,
  head: () =>
    pageHead({
      title: '블로그',
      path: '/blog',
      indexed: publishedBlogPosts.length > 0
    }),
  component: BlogIndexRoute
})

function BlogIndexRoute(): React.JSX.Element {
  return <BlogIndexPage posts={publishedBlogPosts} />
}
