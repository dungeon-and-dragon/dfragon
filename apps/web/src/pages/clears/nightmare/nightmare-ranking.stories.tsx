import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { clearStatsHandlers } from '#pages/clears/api/clears.handlers'
import { nightmareRankingHandlers } from './api/nightmare-ranking.handlers'
import { NightmareRankingScreen } from './NightmareRankingScreen'

const meta = {
  title: 'Screens/클리어/각인된 악몽',
  parameters: { layout: 'fullscreen' },
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <NightmareRankingScreen />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 랭킹: Story = {
  parameters: { msw: [nightmareRankingHandlers.ranking, ...clearStatsHandlers.stats] }
}

export const 데이터없음: Story = {
  parameters: { msw: [nightmareRankingHandlers.notUploaded, ...clearStatsHandlers.stats] }
}

export const 받는중: Story = {
  parameters: { msw: [nightmareRankingHandlers.loading, ...clearStatsHandlers.loading] }
}
