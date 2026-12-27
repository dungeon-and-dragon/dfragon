import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { blogPostPath } from '#entities/blog'
import { BlogArticlePage } from '#pages/blog'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { packagePost } from '#testing/story-support/package-fixture'
import { packagePriceHandlers } from '#pages/blog/api/package-prices.handlers'

type MarketState = keyof typeof packagePriceHandlers | 'ended'

function PackageBlog({ state }: { state: MarketState }) {
  const post = packagePost
  const posts = [post]

  return (
    <StoryFrame path={blogPostPath(post.slug)}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={posts}>
          <BlogArticlePage ended={state === 'ended'} post={post} posts={posts} />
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
    publicWebTheme: true
  }
} satisfies Meta<typeof PackageBlog>

function parameters(state: MarketState) {
  const handlers = state === 'ended' ? [] : [packagePriceHandlers[state]]

  return {
    msw: [
      todayGradeHandlers.grade(85),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      ...handlers
    ]
  }
}

export default meta
type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(375)

const successParameters = parameters('success')

export const Success: Story = {
  name: 'PC 정상',
  globals: desktop,
  parameters: successParameters,
  args: { state: 'success' }
}
const loadingParameters = parameters('loading')

export const Loading: Story = {
  name: 'PC 조회 중',
  globals: desktop,
  parameters: loadingParameters,
  args: { state: 'loading' }
}
const partialParameters = parameters('partial')

export const Partial: Story = {
  name: 'PC 부분 실패',
  globals: desktop,
  parameters: partialParameters,
  args: { state: 'partial' }
}
const failureParameters = parameters('failure')

export const Failure: Story = {
  name: 'PC 전체 실패',
  globals: desktop,
  parameters: failureParameters,
  args: { state: 'failure' }
}
const endedParameters = parameters('ended')

export const Ended: Story = {
  name: 'PC 판매 종료',
  globals: desktop,
  parameters: endedParameters,
  args: { state: 'ended' }
}

export const MobileSuccess: Story = {
  name: '모바일 정상',
  globals: mobile,
  parameters: Success.parameters,
  args: Success.args
}
export const MobileLoading: Story = {
  name: '모바일 조회 중',
  globals: mobile,
  parameters: Loading.parameters,
  args: Loading.args
}
export const MobilePartial: Story = {
  name: '모바일 부분 실패',
  globals: mobile,
  parameters: Partial.parameters,
  args: Partial.args
}
export const MobileFailure: Story = {
  name: '모바일 전체 실패',
  globals: mobile,
  parameters: Failure.parameters,
  args: Failure.args
}
export const MobileEnded: Story = {
  name: '모바일 판매 종료',
  globals: mobile,
  parameters: Ended.parameters,
  args: Ended.args
}
