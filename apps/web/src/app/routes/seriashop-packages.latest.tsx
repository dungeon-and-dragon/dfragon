import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { listSitePosts } from '#entities/blog'

export const Route = createFileRoute('/seriashop-packages/latest')({
  ssr: true,
  beforeLoad: async ({ abortController }) => {
    const posts = await listSitePosts(abortController.signal)
    const [latest] = posts
      .filter((post) => post.kind === 'blog' && post.hasBody && post.analysisKey !== null)
      .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))

    if (!latest) {
      throw notFound()
    }

    throw redirect({ to: '/blog/$slug', params: { slug: latest.slug }, replace: true })
  }
})
