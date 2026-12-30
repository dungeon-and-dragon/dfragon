import { createFileRoute, notFound } from '@tanstack/react-router'
import { readSitePost } from '#entities/blog'
import { NoticePage } from '#pages/home'
import { articleHead } from '#shared/lib/page-head'
import { isDevelopmentSite } from '#shared/config/development-site'

export const Route = createFileRoute('/notices/$slug')({
  ssr: true,
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ params: { slug } }) => {
      const post = await readSitePost('notice', slug)
      if (!post?.bodyMarkdown.trim()) {
        throw notFound()
      }

      return post
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {}
    }
    const path = '/notices/' + encodeURIComponent(loaderData.slug)

    return articleHead({
      type: 'Article',
      title: loaderData.title,
      description: loaderData.summary,
      publishedAt: loaderData.publishedAt,
      path,
      indexed: !isDevelopmentSite
    })
  },
  component: NoticeRoute
})
function NoticeRoute() {
  const post = Route.useLoaderData()

  return <NoticePage post={post} />
}
