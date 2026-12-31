import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { clearStatsHandlers } from './api/clears.handlers'

const meta = {
  title: 'Screens/클리어',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 개요: Story = {
  parameters: { msw: clearStatsHandlers.stats },
  render: () => <StoryRoute path="/clears" />
}

export const 컨텐츠상세: Story = {
  parameters: { msw: clearStatsHandlers.stats },
  render: () => <StoryRoute path="/clears/michaela" />
}

export const 레기온상세: Story = {
  parameters: { msw: clearStatsHandlers.stats },
  render: () => <StoryRoute path="/clears/apocalypse" />
}

export const 받는중: Story = {
  parameters: { msw: clearStatsHandlers.loading },
  render: () => <StoryRoute path="/clears" />
}
