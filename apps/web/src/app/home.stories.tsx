import type { SitePostDetail } from '@dfragon/lib/site-posts'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { soulPricesHandlers } from '#pages/home/api/soul-prices.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { forestBand, publishedForestBand } from '#testing/test-support/site-posts'

const endpoint = API_BASE_URL + '/site-posts'
const notice: SitePostDetail = {
  kind: 'notice',
  slug: 'soul-prices',
  category: 'tool',
  title: '소울 결정 가격',
  summary: '소울 결정의 경매장 가격과 계시 한 개당 가격을 비교할 수 있습니다.',
  publishedAt: '2026-12-21T10:30:00+09:00',
  toolPath: '/soul-prices',
  sortOrder: 0,
  baselineDate: null,
  analysisKey: null,
  bodyMarkdown:
    '## 소울 결정 가격 비교\n\n[소울 결정 가격](/soul-prices)에서 1개당 가격과 헬 1판당 가격을 확인할 수 있습니다.'
}

const { bodyMarkdown, ...summary } = notice
const posts = [
  { ...forestBand, hasBody: true },
  { ...summary, hasBody: Boolean(bodyMarkdown) },
  {
    ...summary,
    slug: 'skill-pick-rates',
    category: 'stats',
    title: '직업별 스킬 채택률과 개화 분포 집계',
    summary: '전직별 스킬 채택률과 개화 Ⅰ, Ⅱ의 선택 비율을 집계했습니다.',
    publishedAt: '2026-12-19T09:00:00+09:00',
    baselineDate: '2026-12-18',
    toolPath: null,
    hasBody: false
  },
  {
    ...summary,
    slug: 'enchant-prices',
    category: 'update',
    title: '마부 현황, 경매장 카드 최저가 비교 열 추가',
    summary: '부위별 마법부여 카드의 경매장 최저가와 보주 가격을 나란히 비교할 수 있습니다.',
    publishedAt: '2026-11-18T11:30:00+09:00',
    toolPath: null,
    hasBody: false
  }
]

const handlers = [
  http.get(endpoint, () => HttpResponse.json({ posts })),
  http.get(`${endpoint}/notice/${notice.slug}`, () => HttpResponse.json(notice)),
  ...publishedForestBand,
  soulPricesHandlers.prices
]

const meta = {
  title: 'Screens/메인',
  parameters: { layout: 'fullscreen', msw: handlers },
  render: () => <StoryRoute path="/notices" />
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 메인: Story = { name: '공지사항' }

export const 예시소식: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('link', { name: notice.title }))
    await canvas.findByRole('heading', { name: notice.title, level: 1 })
  }
}

export const 공지상세: Story = {
  render: () => <StoryRoute path={`/notices/${notice.slug}`} />
}

export const 공지없음: Story = {
  parameters: { msw: [http.get(endpoint, () => HttpResponse.json({ posts: [] }))] }
}
