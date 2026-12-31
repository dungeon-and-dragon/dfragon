import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { statsSettingsHandler } from '#entities/ranking/api/stats-settings.handlers'
import { clearStatsHandlers } from '#pages/clears/api/clears.handlers'
import { nightmareRankingHandlers } from './api/nightmare-ranking.handlers'
import { NightmareClosedPage } from './NightmareClosedPage'

const meta = {
  component: NightmareClosedPage,
  title: 'Screens/클리어/각인된 악몽',
  parameters: { layout: 'fullscreen' },
  render: () => <StoryRoute path="/clears/closed/nightmare" />
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 랭킹: Story = {
  parameters: {
    msw: [statsSettingsHandler(), nightmareRankingHandlers.ranking, ...clearStatsHandlers.nightmare]
  }
}

export const 이차: Story = {
  parameters: {
    msw: [statsSettingsHandler(), nightmareRankingHandlers.ranking, ...clearStatsHandlers.nightmare]
  },
  render: () => <StoryRoute path="/clears/closed/nightmare?tab=2" />
}

export const 데이터없음: Story = {
  parameters: {
    msw: [
      statsSettingsHandler(),
      nightmareRankingHandlers.notUploaded,
      ...clearStatsHandlers.nightmare
    ]
  }
}

export const 받는중: Story = {
  parameters: {
    msw: [statsSettingsHandler(), nightmareRankingHandlers.loading, ...clearStatsHandlers.loading]
  }
}
