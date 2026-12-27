import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CHARACTER_SERVER_NAMES,
  characterImageUrl,
  type SearchedCharacter
} from '#entities/character'
import { CharacterSearchScreen } from '#pages/character-search'
import { characterSearchHandlers } from '#pages/character-search/api/character-search.handlers'
import {
  StoryPendingCharacterSearch,
  StorySearchFrame
} from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { roster } from '../adventure2978/characters.fixture'

const searchItems = roster.slice(0, 20).map((character, index): SearchedCharacter => {
  const number = index + 1
  const { serverId, characterId, jobName, jobGrowName, fame, score } = character
  const name = number <= 3 ? '캐릭터' : `캐릭터${number}`
  const imageUrl = characterImageUrl(character)
  const missingScore = [3, 5, 7, 9, 14].includes(number)
  const item = {
    serverId,
    serverName: CHARACTER_SERVER_NAMES[serverId],
    characterId,
    characterName: number === 9 ? '캐릭터긴이름예시' : name,
    adventureName: null,
    jobName,
    jobGrowName,
    imageUrl,
    fame: number === 3 ? null : fame,
    score: missingScore ? null : score
  }

  if (number === 6 && score !== null) {
    return { ...item, score: { ...score, approximate: { source: 'common_level_skip_computed' } } }
  }

  return item
})

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]

function searchParameters(count: number) {
  const msw = [...frameHandlers, ...characterSearchHandlers(searchItems.slice(0, count))]

  return { msw }
}

const desktopViewport = boardViewport(1440)
const meta = {
  id: 'boards-search-cards',
  title: 'Boards/캐릭터 검색 카드',
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: { ...desktopViewport, colorMode: 'light' },
  render: () => (
    <StorySearchFrame path="/">
      <CharacterSearchScreen query={{ characterName: '캐릭터', serverId: 'all' }} />
    </StorySearchFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const fullResults = searchParameters(20)

export const 검색결과: Story = {
  name: '검색 결과 20명 확정',
  parameters: fullResults
}

const fewResults = searchParameters(4)

export const 검색결과소수: Story = {
  name: '검색 결과 4명 확정',
  parameters: fewResults
}

export const 검색결과로딩: Story = {
  name: '검색 결과 로딩 확정',
  parameters: { msw: frameHandlers },
  render: () => <StoryPendingCharacterSearch />
}

const mobileViewport = boardViewport(390)
const mobileResults = searchParameters(8)

export const 검색결과모바일: Story = {
  name: '검색 결과 모바일 확정',
  globals: { ...mobileViewport, colorMode: 'light' },
  parameters: mobileResults
}
