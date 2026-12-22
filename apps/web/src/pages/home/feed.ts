import type { LinkProps } from '@tanstack/react-router'
import { z } from 'zod'
import type { BlogPost } from '#entities/blog'

export const FEED_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'tool', label: '도구' },
  { id: 'blog', label: '블로그' },
  { id: 'stats', label: '통계' },
  { id: 'update', label: '업데이트' }
] as const

export type FeedCategory = (typeof FEED_CATEGORIES)[number]['id']

const feedCategorySchema = z.enum(FEED_CATEGORIES.map(({ id }) => id))

const PUBLIC_TOOL_PATHS = [
  '/search',
  '/find',
  '/soul-prices',
  '/lab/enchants',
  '/lab/auction-orbs',
  '/lab/epic-souls',
  '/lab/multisearch',
  '/simulator'
] as const satisfies readonly NonNullable<LinkProps['to']>[]

type PublicToolPath = (typeof PUBLIC_TOOL_PATHS)[number]

type FeedCopy = Readonly<{
  id: string
  title: string
  excerpt: string
  publishedAt: string
  image?: Readonly<{ src: string; width: number; height: number }>
}>

export type FeedNotice = FeedCopy &
  (
    | Readonly<{ category: 'tool'; to: PublicToolPath }>
    | Readonly<{ category: 'stats'; baselineDate: string; to?: '/stats' }>
    | Readonly<{ category: 'update'; to?: PublicToolPath | '/stats' }>
  )

export type FeedEntry = FeedNotice | (FeedCopy & Readonly<{ category: 'blog'; slug: string }>)

export const publicFeedNotices: readonly FeedNotice[] = []

export function isFeedCategory(value: unknown): value is FeedCategory {
  return feedCategorySchema.safeParse(value).success
}

export function parseFeedSearch(search: Record<string, unknown>): { category?: FeedCategory } {
  const { category } = search

  if (isFeedCategory(category) && category !== 'all') {
    return { category }
  }

  return { category: undefined }
}

export function createFeedEntries(
  notices: readonly FeedNotice[],
  posts: readonly BlogPost[]
): FeedEntry[] {
  const articles = posts.map(
    ({ slug, title, publishedAt, lead }): FeedEntry => ({
      id: slug,
      category: 'blog',
      slug,
      title,
      excerpt: lead,
      publishedAt
    })
  )

  return [...notices, ...articles].sort((left, right) => {
    const timestamp = Date.parse(right.publishedAt) - Date.parse(left.publishedAt)

    if (timestamp !== 0) {
      return timestamp
    }

    return feedEntryKey(left).localeCompare(feedEntryKey(right), 'en')
  })
}

export function feedEntryKey(entry: FeedEntry): string {
  return `${entry.category}/${entry.id}`
}
