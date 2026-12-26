import type { Meta, StoryObj } from '@storybook/react-vite'
import { AccountSessionProvider } from '#entities/account'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { auctionHandlers } from './api/auction-orbs.handlers'
import { LabAuctionOrbsPage } from './LabAuctionOrbsPage'

const meta = {
  title: 'Screens/실험실 마부 현황',
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  render: () => (
    <StoryFrame path="/lab/auction-orbs">
      <AccountSessionProvider>
        <StoryScreen>
          <LabAuctionOrbsPage />
        </StoryScreen>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const 비교: Story = {
  tags: ['ui-example-orb-comparison'],
  parameters: { msw: [adventureHandlers.member, adventureHandlers.single, ...auctionHandlers] }
}

export const 로그인전: Story = {
  parameters: { msw: [adventureHandlers.guest] }
}

export const 미연동: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.unlinked] }
}

export const 모험단선택: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.multiple, ...auctionHandlers] }
}
