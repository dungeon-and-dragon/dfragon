import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { searchedCharacterRow } from './api/character-search.fixture'
import { CHARACTER_SEARCH_URL } from './api/character-search.handlers'
import { SimulatorSearchScreen } from './SimulatorSearchScreen'

const meta = {
  title: 'Screens/장비 시뮬레이터',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const searchHandler = http.get(CHARACTER_SEARCH_URL, () =>
  HttpResponse.json({
    rows: [
      searchedCharacterRow({
        serverId: 'cain',
        characterId: 'simulator-1',
        characterName: '캐릭터'
      }),
      searchedCharacterRow({
        characterId: 'simulator-2',
        characterName: '캐릭터',
        adventureName: '모험단'
      })
    ]
  })
)

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]

export const 검색전: Story = {
  parameters: { msw: frameHandlers },
  render: () => (
    <StorySearchFrame path="/simulator">
      <SimulatorSearchScreen query={{ characterName: '', serverId: 'all' }} />
    </StorySearchFrame>
  )
}

export const 캐릭터찾기: Story = {
  parameters: { msw: [...frameHandlers, searchHandler] },
  render: () => (
    <StorySearchFrame path="/simulator">
      <SimulatorSearchScreen query={{ characterName: '캐릭터', serverId: 'all' }} />
    </StorySearchFrame>
  )
}
