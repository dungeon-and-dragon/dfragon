import type { LinkProps } from '@tanstack/react-router'
import { z } from 'zod'
import type { BlogPost } from '#entities/blog'
import { isDevelopmentSite } from '#shared/config/development-site'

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

const developmentNotices: readonly FeedNotice[] = [
  {
    id: 'example-soul-prices',
    category: 'tool',
    title: '[예시] 소울 결정 가격 비교',
    excerpt: '결정별 경매장 가격과 계시 하나당 가격을 같이 볼 수 있습니다.',
    publishedAt: '2026-12-22T09:00:00+09:00',
    to: '/soul-prices'
  },
  {
    id: 'example-simulator',
    category: 'tool',
    title: '[예시] 장비를 바꾸기 전에 점수 비교',
    excerpt: '장비 시뮬레이터에서 장비, 강화, 마법부여를 바꿔 보고 장비 점수를 비교할 수 있습니다.',
    publishedAt: '2026-12-20T16:00:00+09:00',
    to: '/simulator'
  },
  {
    id: 'example-fame-stats',
    category: 'stats',
    title: '[예시] 명성 구간별 캐릭터 분포',
    excerpt: '명성 통계에서 각 구간에 캐릭터가 얼마나 분포하는지 볼 수 있습니다.',
    publishedAt: '2026-12-21T18:30:00+09:00',
    baselineDate: '2026-12-20',
    to: '/stats'
  },
  {
    id: 'example-search',
    category: 'update',
    title: '[예시] 이름으로 캐릭터와 모험단 찾기',
    excerpt:
      '캐릭터 이름을 검색할 서버를 선택하거나, 모험단으로 바꿔 모험단 이름을 찾을 수 있습니다.',
    publishedAt: '2026-12-19T15:10:00+09:00',
    to: '/search'
  }
]

export const publicFeedNotices: readonly FeedNotice[] = isDevelopmentSite ? developmentNotices : []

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
