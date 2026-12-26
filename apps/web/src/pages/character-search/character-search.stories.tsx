import type { Meta, StoryObj } from '@storybook/react-vite'
import { useLocation } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { CHARACTER_SERVER_NAMES, characterImageUrl } from '#entities/character'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { CharacterSearchScreen } from './CharacterSearchScreen'

// 메인 story와 같은 title을 써서 story id(screens-메인--캐릭터검색결과)를 그대로 둔다.
const meta = {
  title: 'Screens/메인',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const searchedCharacters = storyRankedCharacters(4).map((character, index) => {
  const adventureName = index % 2 === 1 ? character.adventureName : null
  const imageUrl = characterImageUrl(character)
  const score = index === 2 ? null : character.score

  return {
    serverId: character.serverId,
    characterId: character.characterId,
    characterName: '캐릭터',
    serverName: CHARACTER_SERVER_NAMES[character.serverId],
    fame: character.fame,
    imageUrl,
    adventureName,
    jobName: character.jobName,
    jobGrowName: character.jobGrowName,
    score
  }
})
const searchHandler = http.get(`${API_BASE_URL}/characters`, () =>
  HttpResponse.json({ rows: searchedCharacters })
)

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]

export const 캐릭터검색: Story = {
  parameters: {
    msw: frameHandlers,
    publicWebTheme: true
  },
  render: () => (
    <StorySearchFrame path="/search">
      <CharacterSearchScreen />
    </StorySearchFrame>
  )
}

export const 캐릭터검색결과: Story = {
  parameters: { msw: [...frameHandlers, searchHandler] },
  render: () => (
    <StorySearchFrame path="/search">
      <CharacterSearchScreen query={{ characterName: '캐릭터', serverId: 'all' }} />
    </StorySearchFrame>
  )
}

const adventure = { adventureId: '31', adventureName: '모험단1', hasVisibleCharacters: true }

function AdventureSearch(): React.JSX.Element {
  const adventureName = useLocation({ select: ({ search }) => search.adventureName })

  return (
    <CharacterSearchScreen query={adventureName !== undefined ? { adventureName } : undefined} />
  )
}

export const 모험단검색결과: Story = {
  parameters: {
    publicWebTheme: true,
    msw: [
      ...frameHandlers,
      http.get(`${API_BASE_URL}/public/adventures/by-name/:adventureName`, () =>
        HttpResponse.json(adventure)
      ),
      http.get(`${API_BASE_URL}/public/adventures/31/characters`, () => {
        const characters = storyRankedCharacters(13)

        return HttpResponse.json({ ...adventure, characters })
      })
    ]
  },
  render: () => (
    <StorySearchFrame path="/search?adventureName=모험단1">
      <AdventureSearch />
    </StorySearchFrame>
  )
}

export const 모험단검색결과없음: Story = {
  parameters: {
    msw: [
      http.get(`${API_BASE_URL}/public/adventures/by-name/:adventureName`, () =>
        HttpResponse.json({ error: { code: 'ADVENTURE_NOT_FOUND' } }, { status: 404 })
      )
    ]
  },
  render: () => (
    <StoryFrame path="/search">
      <StoryScreen>
        <CharacterSearchScreen query={{ adventureName: '모험단1' }} />
      </StoryScreen>
    </StoryFrame>
  )
}
