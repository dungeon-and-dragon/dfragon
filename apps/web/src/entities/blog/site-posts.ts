import type { BlogPostSummary } from './index'
import {
  sitePostSummary,
  sitePostDetail,
  type SitePostDetail,
  type SitePostSummary
} from '@dfragon/lib/site-posts'
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'

const list = z.object({ posts: z.array(sitePostSummary) })
const endpoint = API_BASE_URL + '/site-posts'

export const sitePostsQuery = queryOptions({
  queryKey: ['site-posts'],
  staleTime: 0,
  retry: false,
  queryFn: ({ signal }) => listSitePosts(signal)
})

export async function listSitePosts(signal?: AbortSignal) {
  const response = await dfragonHttp.get(endpoint, { signal })

  if (!response.ok) {
    throw new Error('글 목록을 불러오지 못했습니다.')
  }

  const { posts } = list.parse(await response.json())

  return posts
}

export async function readSitePost(kind: SitePostDetail['kind'], slug: string) {
  const response = await dfragonHttp.get(endpoint + '/' + kind + '/' + encodeURIComponent(slug))
  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error('글을 불러오지 못했습니다.')
  }

  return sitePostDetail.parse(await response.json())
}

export function blogSummaries(
  posts: readonly SitePostSummary[],
  examples: readonly BlogPostSummary[]
) {
  const blogs = posts.filter((post) => post.kind === 'blog')
  const slugs = new Set(blogs.map((post) => post.slug))
  const samples = examples.filter((example) => !slugs.has(example.slug))

  return [...blogs, ...samples].map(({ slug, title, publishedAt }) => ({
    slug,
    title,
    publishedAt
  }))
}
