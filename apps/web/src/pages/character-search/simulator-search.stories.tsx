import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  rankingPortrait,
  worldBossRankingsHandler
} from '#entities/ranking/api/world-boss-rankings.handlers'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { storySearchedCharacters } from './api/character-search.fixture'
import { characterSearchHandlers } from './api/character-search.handlers'
import { SimulatorSearchScreen } from './SimulatorSearchScreen'

const meta = {
  title: 'Screens/장비 시뮬레이터',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]

export const 검색전: Story = {
  parameters: { msw: [...frameHandlers, worldBossRankingsHandler, rankingPortrait] },
  render: () => (
    <StorySearchFrame path="/simulator">
      <SimulatorSearchScreen query={{ characterName: '', serverId: 'all' }} />
    </StorySearchFrame>
  )
}

const searchHandlers = characterSearchHandlers(storySearchedCharacters(4))

export const 캐릭터찾기: Story = {
  parameters: { msw: [...frameHandlers, ...searchHandlers] },
  render: () => (
    <StorySearchFrame path="/simulator">
      <SimulatorSearchScreen query={{ characterName: '캐릭터', serverId: 'all' }} />
    </StorySearchFrame>
  )
}
