import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { auctionHandlers } from './api/auction-orbs.handlers'
import { LabAuctionOrbsScreen } from './LabAuctionOrbsScreen'

const meta = {
  title: 'Screens/실험실 경매 보주',
  parameters: { layout: 'fullscreen', msw: auctionHandlers }
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const 비교: Story = {
  tags: ['ui-example-orb-comparison'],
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <LabAuctionOrbsScreen initialAdventureName="모험단1" />
      </StoryScreen>
    </StoryFrame>
  )
}

export const 검색전: Story = {
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <LabAuctionOrbsScreen />
      </StoryScreen>
    </StoryFrame>
  )
}
