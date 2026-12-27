import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { type BlogPost, blogPostPath } from '#entities/blog'
import { BlogArticlePage } from '#pages/blog'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { analysisSections, LatestPrices, type MarketState } from './PackageAnalysis'

function PackageBlog({ state }: { state: MarketState }) {
  const post: BlogPost = {
    slug: 'forest-band',
    published: true,
    publishedAt: '2026-12-24T12:00:00+09:00',
    title: '숲속의 유랑악단 패키지 주또주 분석',
    lead: '39,200세라 × 10개',
    sections: [
      ...analysisSections,
      { id: 'latest', title: '지금 시세로 다시 계산하면', body: <LatestPrices state={state} /> }
    ]
  }

  const posts = [post]

  return (
    <StoryFrame path={blogPostPath(post.slug)}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={posts}>
          <BlogArticlePage post={post} posts={posts} />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}

const meta = {
  title: 'Boards/주또주 블로그',
  component: PackageBlog,
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(85),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
    ]
  }
} satisfies Meta<typeof PackageBlog>

export default meta
type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(375)

export const Success: Story = { name: 'PC 정상', globals: desktop, args: { state: 'success' } }
export const Loading: Story = { name: 'PC 조회 중', globals: desktop, args: { state: 'loading' } }
export const Partial: Story = { name: 'PC 부분 실패', globals: desktop, args: { state: 'partial' } }
export const Failure: Story = { name: 'PC 전체 실패', globals: desktop, args: { state: 'failure' } }
export const Ended: Story = { name: 'PC 판매 종료', globals: desktop, args: { state: 'ended' } }

export const MobileSuccess: Story = { name: '모바일 정상', globals: mobile, args: Success.args }
export const MobileLoading: Story = { name: '모바일 조회 중', globals: mobile, args: Loading.args }
export const MobilePartial: Story = {
  name: '모바일 부분 실패',
  globals: mobile,
  args: Partial.args
}
export const MobileFailure: Story = {
  name: '모바일 전체 실패',
  globals: mobile,
  args: Failure.args
}
export const MobileEnded: Story = { name: '모바일 판매 종료', globals: mobile, args: Ended.args }
