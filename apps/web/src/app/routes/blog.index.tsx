import { createFileRoute } from '@tanstack/react-router'
import { blogSummaries, publishedBlogPosts, sitePostsQuery } from '#entities/blog'
import { BlogIndexPage } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/')({
  ssr: true,
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ context }) =>
      blogSummaries(await context.queryClient.fetchQuery(sitePostsQuery), publishedBlogPosts)
  },
  head: ({ loaderData }) =>
    pageHead({
      title: '블로그',
      path: '/blog',
      indexed: !isDevelopmentSite && Boolean(loaderData?.length)
    }),
  component: BlogIndexRoute
})

function BlogIndexRoute(): React.JSX.Element {
  const posts = Route.useLoaderData()

  return <BlogIndexPage posts={posts} />
}
