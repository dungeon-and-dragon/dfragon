import type { Meta, StoryObj } from '@storybook/react-vite'
import { AccountSessionProvider } from '#entities/account'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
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
    <StoryFrame path={path}>
      <AccountSessionProvider>
        <StoryScreen>
          <LabAuctionOrbsPage />
        </StoryScreen>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta<{ path: string }>
export default meta
type Story = StoryObj<typeof meta>

export const 비교: Story = {
  tags: ['ui-example-orb-comparison'],
  parameters: { msw: [adventureHandlers.member, adventureHandlers.single, ...auctionHandlers] }
}

const guest = [adventureHandlers.guest, ...publicAdventureHandlers, ...auctionHandlers]

export const 로그인전: Story = {
  beforeEach: () => {
    localStorage.removeItem('dfragon:lab:public-adventure-name')
  },
  parameters: { msw: [todayGradeHandlers.grade(85), ...guest] },
  render: ({ path }) => (
    <StorySearchFrame path={path}>
      <LabAuctionOrbsPage />
    </StorySearchFrame>
  )
}

export const 공개모험단검색결과: Story = {
  args: { path: '/lab/auction-orbs?adventureName=모험단1' },
  parameters: { msw: guest }
}

export const 미연동: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.unlinked] }
}

export const 모험단선택: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.multiple, ...auctionHandlers] }
}
