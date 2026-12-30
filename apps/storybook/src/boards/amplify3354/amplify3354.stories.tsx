import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { Calculator, type Preview } from './Calculator'

const meta = {
  title: 'Boards/강화, 증폭 기댓값 계산기',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(13),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
    ]
  },
  render: ({ preview }) => (
    <StoryFrame path="/amplify">
      <AccountSessionProvider>
        <SiteFrame>
          <Calculator key={preview} preview={preview} />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta<{ preview: Preview }>
export default meta

type Story = StoryObj<typeof meta>
export const Amplify: Story = {
  name: '증폭',
  globals: boardViewport(1440),
  args: { preview: '증폭' }
}
export const AmplifyMobile: Story = {
  name: '증폭 모바일',
  globals: boardViewport(375),
  args: { preview: '증폭' }
}
export const Reinforce: Story = {
  name: '강화',
  globals: boardViewport(1440),
  args: { preview: '강화' }
}
export const ReinforceMobile: Story = {
  name: '강화 모바일',
  globals: boardViewport(375),
  args: { preview: '강화' }
}
export const ReinforceArmor: Story = {
  name: '강화 방어구',
  globals: boardViewport(1440),
  args: { preview: '강화 방어구' }
}
export const ReinforceArmorMobile: Story = {
  name: '강화 방어구 모바일',
  globals: boardViewport(375),
  args: { preview: '강화 방어구' }
}
export const Character: Story = {
  name: '내 캐릭터',
  globals: boardViewport(1440),
  args: { preview: '내 캐릭터' }
}
export const CharacterMobile: Story = {
  name: '내 캐릭터 모바일',
  globals: boardViewport(375),
  args: { preview: '내 캐릭터' }
}
export const Loading: Story = {
  name: '시세 로딩',
  globals: boardViewport(1440),
  args: { preview: '시세 로딩' }
}
export const LoadingMobile: Story = {
  name: '시세 로딩 모바일',
  globals: boardViewport(375),
  args: { preview: '시세 로딩' }
}
export const Missing: Story = {
  name: '매물 없음',
  globals: boardViewport(1440),
  args: { preview: '매물 없음' }
}
export const MissingMobile: Story = {
  name: '매물 없음 모바일',
  globals: boardViewport(375),
  args: { preview: '매물 없음' }
}
export const Failure: Story = {
  name: '조회 실패',
  globals: boardViewport(1440),
  args: { preview: '조회 실패' }
}
export const FailureMobile: Story = {
  name: '조회 실패 모바일',
  globals: boardViewport(375),
  args: { preview: '조회 실패' }
}
export const Empty: Story = {
  name: '검색 결과 없음',
  globals: boardViewport(1440),
  args: { preview: '검색 결과 없음' }
}
export const EmptyMobile: Story = {
  name: '검색 결과 없음 모바일',
  globals: boardViewport(375),
  args: { preview: '검색 결과 없음' }
}
