import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import {
  rankingPortrait,
  worldBossRankingsHandler
} from '#entities/ranking/api/world-boss-rankings.handlers'
import { storySearchedCharacters } from './api/character-search.fixture'
import { characterSearchHandlers } from './api/character-search.handlers'
import { SimulatorSearchPage } from './SimulatorSearchPage'

const meta = {
  component: SimulatorSearchPage,
  title: 'Screens/장비 시뮬레이터',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const searchHandlers = characterSearchHandlers(storySearchedCharacters(4))

export const 검색전: Story = {
  parameters: { msw: [worldBossRankingsHandler, rankingPortrait, ...searchHandlers] },
  render: () => <StoryRoute path="/simulator" />
}

export const 캐릭터찾기: Story = {
  parameters: { msw: searchHandlers },
  render: () => <StoryRoute path="/simulator?characterName=캐릭터" />
}
