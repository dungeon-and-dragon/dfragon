import { AWAKENING } from '@dfragon/lib/package-analysis'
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
import { BlogArticlePage, packageSnapshotQuery } from '#pages/blog'
import { isDevelopmentSite } from '#shared/config/development-site'
import { articleHead, DNF_GAME, MAX_PREVIEW_ROBOTS, siteUrl } from '#shared/lib/page-head'

const MARKDOWN_URL = /\[([^\]]+)\]\([^)]+\)/g
const MARKDOWN_MARKERS = /[`*_#>~|]/g
const WHITESPACE = /\s+/

type BlogSeoExtra = Readonly<{
  tag: string
  keywords: readonly string[]
  about: readonly Record<string, unknown>[]
  mentions: readonly Record<string, unknown>[]
}>

const BLOG_SEO_EXTRAS: Readonly<Record<string, BlogSeoExtra>> = {
  'amplify-expected-cost': {
    tag: '강화, 증폭 기댓값',
    keywords: [
      '던전앤파이터',
      '던파',
      '증폭 기댓값',
      '강화 기댓값',
      '증폭 계산기',
      '운 분포',
      '최적 루트',
      '거지증폭',
      '안전 증폭',
      '증폭 이벤트',
      '기하분포',
      '음이항분포'
    ],
    about: [
      DNF_GAME,
      { '@type': 'Thing', name: '강화, 증폭 기대 비용' },
      { '@type': 'Thing', name: '운 분포 백분위' }
    ],
    mentions: [
      {
        '@type': 'WebApplication',
        '@id': `${siteUrl('/amplify')}#app`,
        name: '던파 강화, 증폭 기댓값 계산기',
        url: siteUrl('/amplify')
      }
    ]
  }
}

function markdownWordCount(markdown: string): number {
  const plain = markdown.replace(MARKDOWN_URL, '$1').replace(MARKDOWN_MARKERS, ' ').trim()

  if (!plain) {
    return 0
  }

  return plain.split(WHITESPACE).length
}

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

      if (typeof window === 'undefined' && post?.analysisKey === AWAKENING.slug) {
        await context.queryClient.prefetchQuery(packageSnapshotQuery)
      }
      const analysis = post?.analysisKey
        ? { 'forest-band': forestBandAnalysis, [AWAKENING.slug]: AWAKENING }[post.analysisKey]
        : example?.analysis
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
    const extra = BLOG_SEO_EXTRAS[slug]
    const about =
      article.analysisKey === AWAKENING.slug
        ? [DNF_GAME, { '@type': 'Thing', name: AWAKENING.items['awakening-bundle'] }]
        : (extra?.about ?? [DNF_GAME])
    const wordCount =
      'bodyMarkdown' in article && !article.analysisKey
        ? markdownWordCount(article.bodyMarkdown)
        : undefined

    return articleHead({
      type: 'BlogPosting',
      title: article.title,
      description: 'summary' in article ? article.summary : article.lead,
      publishedAt: article.publishedAt,
      path,
      indexed: !isDevelopmentSite,
      robots: MAX_PREVIEW_ROBOTS,
      section: '던전앤파이터',
      tag: extra?.tag,
      keywords: extra?.keywords,
      about,
      mentions: extra?.mentions,
      wordCount,
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '블로그', path: '/blog' },
        { name: article.title, path }
      ]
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
        sections
      }
    : publishedBlogPosts.find((item) => item.slug === slug)
  if (!article) {
    return null
  }

  return <BlogArticlePage ended={ended} post={article} posts={blogPosts} />
}
