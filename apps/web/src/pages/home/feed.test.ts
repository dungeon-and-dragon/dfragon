import { expect, it } from 'vitest'
import type { BlogPost } from '#entities/blog'
import { createFeedEntries, type FeedNotice, parseFeedSearch } from './feed'

const post: BlogPost = {
  slug: '캐릭터-찾기',
  title: '파티원 이름으로 캐릭터 찾기',
  lead: '인식 결과를 확인하는 법을 정리했습니다.',
  published: true,
  publishedAt: '2026-12-19T18:20:00+09:00',
  sections: []
}

const notices: readonly FeedNotice[] = [
  {
    id: 'patch',
    category: 'update',
    title: '검색 입력 개선',
    excerpt: '서버 선택을 추가했습니다.',
    publishedAt: '2026-12-19T09:20:00Z'
  },
  {
    id: 'prices',
    category: 'tool',
    title: '소울 결정 가격',
    excerpt: '경매장 가격을 확인할 수 있습니다.',
    publishedAt: '2026-12-20T09:20:00Z',
    to: '/soul-prices'
  },
  {
    id: 'jobs',
    category: 'stats',
    title: '직업 분포 집계',
    excerpt: '직업별 비율을 집계했습니다.',
    publishedAt: '2026-12-21T09:20:00Z',
    baselineDate: '2026-12-18'
  }
]

it('시차 표기가 달라도 같은 시각은 같은 순서를 유지하고 집계 기준일은 발행 순서에 쓰이지 않는다', () => {
  const orders = [notices, [...notices].reverse()]

  for (const list of orders) {
    const items = createFeedEntries(list, [post])

    expect(items.map(({ category, id }) => [category, id])).toEqual([
      ['stats', 'jobs'],
      ['tool', 'prices'],
      ['blog', '캐릭터-찾기'],
      ['update', 'patch']
    ])
    expect(items[2]).toMatchObject({ title: post.title, excerpt: post.lead })
  }
})

it('주소에서 지원하는 분류만 읽고 나머지는 전체로 보여 준다', () => {
  expect(parseFeedSearch({ category: 'blog' })).toEqual({ category: 'blog' })
  expect(parseFeedSearch({ category: 'all' })).toEqual({ category: undefined })
  expect(parseFeedSearch({ category: 'other' })).toEqual({ category: undefined })
  expect(parseFeedSearch({ category: ['blog', 'tool'] })).toEqual({ category: undefined })
})
