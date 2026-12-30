import { postSections } from '@dfragon/ui'
import { createFileRoute, notFound } from '@tanstack/react-router'
import {
  blogPostPath,
  forestBandAnalysis,
  publishedBlogPosts,
  readSitePost,
  sitePostsQuery,
  type BlogPost
} from '#entities/blog'
import { useSitePosts } from '#app/use-site-posts'
import { BlogArticlePage } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { articleHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/blog/$slug')({
  ssr: true,
  preloadStaleTime: 0,
  loader: {
    staleReloadMode: 'blocking',
    handler: async ({ context, params: { slug } }) => {
      const example = publishedBlogPosts.find((post) => post.slug === slug)
      const [post] = await Promise.all([
        readSitePost('blog', slug),
        context.queryClient.prefetchQuery(sitePostsQuery)
      ])
      if (!post && !example) {
        throw notFound()
      }
      const analysis = post?.analysisKey === 'forest-band' ? forestBandAnalysis : example?.analysis
      const ended = analysis !== undefined && Date.parse(analysis.saleEndsAt) <= Date.now()

      return { post, ended }
    }
  },
  head: ({ params: { slug }, loaderData }) => {
    const article = loaderData?.post ?? publishedBlogPosts.find((post) => post.slug === slug)
    if (!article) {
      return {}
    }

    const path = blogPostPath(slug)

    return articleHead({
      type: 'BlogPosting',
      title: article.title,
      description: 'summary' in article ? article.summary : article.lead,
      publishedAt: article.publishedAt,
      path,
      indexed: !isDevelopmentSite
    })
  },
  component: BlogArticleRoute
})

function BlogArticleRoute(): React.JSX.Element | null {
  const { slug } = Route.useParams()
  const { ended, post } = Route.useLoaderData()
  const { blogPosts } = useSitePosts()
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

  return <BlogArticlePage ended={ended} post={article} posts={blogPosts} />
}
