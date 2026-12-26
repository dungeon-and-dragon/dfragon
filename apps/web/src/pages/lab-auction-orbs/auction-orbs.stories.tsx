import type { Meta, StoryObj } from '@storybook/react-vite'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import {
  adventureHandlers,
  publicAdventureHandlers
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { auctionHandlers } from './api/auction-orbs.handlers'
import { LabAuctionOrbsPage } from './LabAuctionOrbsPage'

const meta = {
  title: 'Screens/실험실 마부 현황',
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  args: { path: '/lab/auction-orbs' },
  render: ({ path }) => (
    <StorySearchFrame path={path}>
      <LabAuctionOrbsPage />
    </StorySearchFrame>
  )
} satisfies Meta<{ path: string }>
export default meta
type Story = StoryObj<typeof meta>

const owner = [
  todayGradeHandlers.grade(85),
  adventureHandlers.member,
  adventureHandlers.single,
  ...auctionHandlers
]

export const 비교: Story = {
  tags: ['ui-example-orb-comparison'],
  parameters: { msw: owner }
}

const firstDiregieOrb = '제6사도 디레지에 보주'

export const 선택후: Story = {
  parameters: { msw: owner },
  play: async ({ canvas, userEvent }) => {
    const orb = await canvas.findByText(
      (_, button) => button?.textContent?.startsWith(firstDiregieOrb) === true,
      { selector: '[data-dungeon="diregie"] button[aria-pressed="false"]' }
    )
    await userEvent.click(orb)
    await canvas.findByRole('table')
  }
}

const grade = todayGradeHandlers.grade(85)
const guest = [grade, adventureHandlers.guest, ...publicAdventureHandlers, ...auctionHandlers]

export const 로그인전: Story = {
  beforeEach: () => {
    localStorage.removeItem('dfragon:lab:public-adventure-name')
  },
  parameters: { msw: guest }
}

export const 공개모험단검색결과: Story = {
  args: { path: '/lab/auction-orbs?adventureName=모험단1' },
  parameters: { msw: guest }
}

export const 미연동: Story = {
  parameters: { msw: [grade, adventureHandlers.member, adventureHandlers.unlinked] }
}

export const 모험단선택: Story = {
  parameters: {
    msw: [grade, adventureHandlers.member, adventureHandlers.multiple, ...auctionHandlers]
  }
}
