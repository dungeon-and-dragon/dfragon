import { createFileRoute, notFound } from '@tanstack/react-router'
import { blogPostPath, publishedBlogPosts } from '#entities/blog'
import { BlogArticlePage } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/$slug')({
  ssr: true,
  loader: ({ params: { slug } }) => {
    const post = publishedBlogPosts.find((item) => item.slug === slug)

    if (post === undefined) {
      throw notFound()
    }

    const ended = post.analysis !== undefined && Date.parse(post.analysis.saleEndsAt) <= Date.now()

    return { ended }
  },
  head: ({ params: { slug } }) => {
    const post = publishedBlogPosts.find((item) => item.slug === slug)

    if (post === undefined) {
      return {}
    }

    const path = blogPostPath(post.slug)

    return pageHead({ title: post.title, path, indexed: !isDevelopmentSite })
  },
  component: BlogArticleRoute
})

function BlogArticleRoute(): React.JSX.Element | null {
  const { slug } = Route.useParams()
  const { ended } = Route.useLoaderData()
  const post = publishedBlogPosts.find((item) => item.slug === slug)

  if (post === undefined) {
    return null
  }

  return <BlogArticlePage ended={ended} post={post} posts={publishedBlogPosts} />
}
