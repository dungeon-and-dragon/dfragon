import { createFileRoute } from '@tanstack/react-router'
import { useSitePosts } from '#app/use-site-posts'
import { publishedBlogPosts, sitePostsQuery } from '#entities/blog'
import { BlogIndexPage } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/')({
  ssr: true,
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ context }) => {
      const posts = await context.queryClient.fetchQuery(sitePostsQuery)
      const hasPosts = publishedBlogPosts.length > 0 || posts.some((post) => post.kind === 'blog')

      return { hasPosts }
    }
  },
  head: ({ loaderData }) => {
    const indexed = !isDevelopmentSite && Boolean(loaderData?.hasPosts)

    return pageHead({ title: '블로그', path: '/blog', indexed })
  },
  component: BlogIndexRoute
})

function BlogIndexRoute(): React.JSX.Element {
  const { blogPosts } = useSitePosts()

  return <BlogIndexPage posts={blogPosts} />
}
