import { postSections } from '@dfragon/ui'
import { createFileRoute, notFound } from '@tanstack/react-router'
import {
  blogPostPath,
  blogSummaries,
  forestBandAnalysis,
  publishedBlogPosts,
  readSitePost,
  sitePostsQuery,
  type BlogPost
} from '#entities/blog'
import { BlogArticlePage } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/$slug')({
  ssr: true,
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ context, params: { slug } }) => {
      const example = publishedBlogPosts.find((post) => post.slug === slug)
      const [post, posts] = await Promise.all([
        readSitePost('blog', slug),
        context.queryClient.fetchQuery(sitePostsQuery).catch(() => [])
      ])
      if (!post && !example) {
        throw notFound()
      }
      const analysis = post?.analysisKey === 'forest-band' ? forestBandAnalysis : example?.analysis
      const ended = analysis !== undefined && Date.parse(analysis.saleEndsAt) <= Date.now()

      const title = post?.title ?? example?.title

      const summaries = blogSummaries(posts, publishedBlogPosts)

      return { post, posts: summaries, ended, title }
    }
  },
  head: ({ params: { slug }, loaderData }) => {
    if (!loaderData?.title) {
      return {}
    }

    const path = blogPostPath(slug)

    return pageHead({
      title: loaderData.title,
      path,
      indexed: !isDevelopmentSite
    })
  },
  component: BlogArticleRoute
})

function BlogArticleRoute(): React.JSX.Element | null {
  const { slug } = Route.useParams()
  const { ended, post, posts } = Route.useLoaderData()
  const sections = post ? postSections(post.bodyMarkdown) : []
  const article: BlogPost | undefined = post
    ? {
        ...post,
        published: true,
        lead: post.summary,
        sections,
        analysis: post.analysisKey === 'forest-band' ? forestBandAnalysis : undefined
      }
    : publishedBlogPosts.find((item) => item.slug === slug)
  if (!article) {
    return null
  }

  return <BlogArticlePage ended={ended} post={article} posts={posts} />
}
