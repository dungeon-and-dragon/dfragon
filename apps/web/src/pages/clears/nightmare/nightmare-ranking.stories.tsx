import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { statsSettingsHandler } from '#entities/ranking/api/stats-settings.handlers'
import { clearStatsHandlers } from '#pages/clears/api/clears.handlers'
import type { NightmareTab } from '#pages/clears/clear-search'
import { nightmareRankingHandlers } from './api/nightmare-ranking.handlers'
import { NightmareClosedScreen } from './NightmareClosedPage'

function NightmareStory({ initialTab }: { initialTab: NightmareTab }): React.JSX.Element {
  const [tab, setTab] = useState(initialTab)
  const [week, setWeek] = useState<string>()

  function openContent(contentKey: string): void {
    if (contentKey === 'nightmare') {
      setTab(1)
    }
  }

  return (
    <StoryFrame>
      <StoryScreen>
        <NightmareClosedScreen
          tab={tab}
          week={week}
          onTabSelect={setTab}
          onWeekSelect={setWeek}
          onContentOpen={openContent}
        />
      </StoryScreen>
    </StoryFrame>
  )
}

const meta = {
  title: 'Screens/클리어/각인된 악몽',
  parameters: { layout: 'fullscreen' },
  render: () => <NightmareStory initialTab={1} />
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
  render: () => <NightmareStory initialTab={2} />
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
