import type { Meta, StoryObj } from '@storybook/react-vite'
import { useLocation } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import {
  StoryPendingCharacterSearch,
  StorySearchFrame
} from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { storySearchedCharacters } from './api/character-search.fixture'
import { characterSearchHandlers } from './api/character-search.handlers'
import { worldBossRankingsHandler } from './api/world-boss-rankings.handlers'
import { CharacterSearchScreen } from './CharacterSearchScreen'

// 메인 story와 같은 title을 써서 story id(screens-메인--캐릭터검색결과)를 그대로 둔다.
const meta = {
  title: 'Screens/메인',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const rankingPortrait = http.get(
  'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
  ({ params }) => {
    const number = Number(params.characterId)

    if (Number.isInteger(number) && number >= 1 && number <= 12) {
      return fetch(`./boards/adventure2978/${String(number).padStart(2, '0')}.png`)
    }

    return new HttpResponse(null, { status: 404 })
  }
)

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]

export const 캐릭터검색: Story = {
  parameters: {
    msw: [...frameHandlers, worldBossRankingsHandler, rankingPortrait],
    publicWebTheme: true
  },
  render: () => (
    <StorySearchFrame path="/">
      <CharacterSearchScreen />
    </StorySearchFrame>
  )
}

const searchHandlers = characterSearchHandlers(storySearchedCharacters(20))

export const 캐릭터검색결과: Story = {
  tags: ['ui-example-character-cards'],
  parameters: {
    publicWebTheme: true,
    msw: [...frameHandlers, ...searchHandlers]
  },
  render: () => (
    <StorySearchFrame path="/">
      <CharacterSearchScreen query={{ characterName: '캐릭터', serverId: 'all' }} />
    </StorySearchFrame>
  )
}

export const 캐릭터검색로딩: Story = {
  parameters: { publicWebTheme: true, msw: frameHandlers },
  render: () => <StoryPendingCharacterSearch />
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
    <StorySearchFrame path="/?adventureName=모험단1">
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
    <StoryFrame path="/">
      <StoryScreen>
        <CharacterSearchScreen query={{ adventureName: '모험단1' }} />
      </StoryScreen>
    </StoryFrame>
  )
}
