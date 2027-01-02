import type { Meta, StoryObj } from '@storybook/react-vite'
import { publicRefreshHandlers } from '#pages/weekly/api/adventure.handlers'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { delay, HttpResponse, http } from 'msw'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { storySearchedCharacters } from './api/character-search.fixture'
import { characterSearchHandlers } from './api/character-search.handlers'
import {
  rankingPortrait,
  worldBossRankingsHandler
} from '#entities/ranking/api/world-boss-rankings.handlers'
import { CharacterSearchPage } from './CharacterSearchPage'

// 메인 story와 같은 title을 써서 story id(screens-메인--캐릭터검색결과)를 그대로 둔다.
const meta = {
  component: CharacterSearchPage,
  title: 'Screens/메인',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const searchHandlers = characterSearchHandlers(storySearchedCharacters(20))

export const 캐릭터검색: Story = {
  tags: ['ui-example-search-panel'],
  name: '통합 검색',
  parameters: {
    msw: [worldBossRankingsHandler, rankingPortrait, ...searchHandlers],
    publicWebTheme: true
  },
  render: () => <StoryRoute path="/" />
}

export const 캐릭터검색결과: Story = {
  tags: ['ui-example-character-cards'],
  parameters: {
    publicWebTheme: true,
    msw: searchHandlers
  },
  render: () => <StoryRoute path="/?characterName=캐릭터" />
}

export const 캐릭터검색로딩: Story = {
  parameters: {
    publicWebTheme: true,
    msw: [http.get(`${API_BASE_URL}/characters`, () => delay('infinite'))]
  },
  render: () => <StoryRoute path="/?characterName=캐릭터" />
}

const adventure = { adventureId: '31', adventureName: '모험단1', hasVisibleCharacters: true }

export const 모험단검색결과: Story = {
  parameters: {
    publicWebTheme: true,
    msw: [
      http.get(`${API_BASE_URL}/public/adventures/by-name/:adventureName`, () =>
        HttpResponse.json(adventure)
      ),
      ...publicRefreshHandlers,
      http.get(`${API_BASE_URL}/public/adventures/31/weekly`, () =>
        HttpResponse.json({ ...storyAdventureWeekly, adventureId: adventure.adventureId })
      )
    ]
  },
  render: () => <StoryRoute path="/?adventureName=모험단1" />
}

export const 모험단검색결과없음: Story = {
  parameters: {
    msw: [
      http.get(`${API_BASE_URL}/public/adventures/by-name/:adventureName`, () =>
        HttpResponse.json({ error: { code: 'ADVENTURE_NOT_FOUND' } }, { status: 404 })
      )
    ]
  },
  render: () => <StoryRoute path="/?adventureName=모험단1" />
}
