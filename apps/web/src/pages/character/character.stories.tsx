import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { useState } from 'react'
import type { CharacterDetailView, CharacterHistory } from '#entities/character'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { storyCharacterDetail, storyHistory, storySingleHistory } from './api/character.fixture'
import { characterDetailHandlers, characterDetailLoadingHandlers } from './api/character.handlers'
import type { CharacterTab } from './character-tabs'
import { CharacterDetailScreen } from './CharacterDetailScreen'

const meta = {
  title: 'Screens/캐릭터 상세',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function Screen({
  initialTab,
  role = 'dealer'
}: {
  initialTab: CharacterTab
  role?: 'dealer' | 'buffer'
}): React.JSX.Element {
  const [tab, setTab] = useState(initialTab)
  const { serverId, characterId } = storyCharacterDetail(role).character

  return (
    <StoryScreen>
      <CharacterDetailScreen
        serverId={serverId}
        characterId={characterId}
        tab={tab}
        onTabChange={setTab}
      />
    </StoryScreen>
  )
}

function tabStory(
  tab: CharacterTab,
  role: 'dealer' | 'buffer' = 'dealer',
  history: CharacterHistory = storyHistory
): Story {
  const detail = storyCharacterDetail(role)
  const { character } = detail
  const affiliation = {
    adventureId: '31',
    adventureName: character.adventureName,
    hasVisibleCharacters: true
  }
  const characters = [{ ...character, role, score: null }, ...storyRankedCharacters(12)]

  return {
    parameters: {
      msw: [
        ...characterDetailHandlers(detail, history),
        oathCatalogHandlers.catalog(oathCatalogFixture.characterDetail),
        itemDetailHandlers.detail,
        http.get(
          `${API_BASE_URL}/public/adventures/by-character/${character.serverId}/${character.characterId}`,
          () => HttpResponse.json(affiliation)
        ),
        http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
          HttpResponse.json({ ...affiliation, characters })
        )
      ]
    },
    render: () => (
      <StoryFrame>
        <Screen initialTab={tab} role={role} />
      </StoryFrame>
    )
  }
}

export const 장비: Story = { ...tabStory('equipment'), tags: ['ui-example-equipment'] }

export const 서약: Story = tabStory('oath')

function partialOathDetail(): CharacterDetailView {
  const detail = storyCharacterDetail('dealer')
  const { oath } = detail

  if (oath?.info == null) {
    return detail
  }

  const upgrade = oath.info.oathUpgrade
  const oathUpgrade = upgrade != null ? { ...upgrade, options: upgrade.options.slice(0, 6) } : null
  const info = { ...oath.info, oathUpgrade }
  const crystal = oath.crystal.slice(0, 7)

  return { ...detail, oath: { ...oath, info, crystal } }
}

export const 서약빈칸: Story = {
  parameters: {
    msw: [
      ...characterDetailHandlers(partialOathDetail(), storyHistory),
      oathCatalogHandlers.catalog(oathCatalogFixture.characterDetail),
      itemDetailHandlers.detail
    ]
  },
  render: () => (
    <StoryFrame>
      <Screen initialTab="oath" />
    </StoryFrame>
  )
}

export const 스킬: Story = tabStory('skill')

export const 아바타: Story = tabStory('avatar')

export const 버프강화: Story = tabStory('buff', 'buffer')

export const 스탯: Story = tabStory('status')

export const 이력: Story = tabStory('history')

export const 이력하나: Story = tabStory('history', 'dealer', storySingleHistory)

export const 받는중: Story = {
  parameters: { msw: characterDetailLoadingHandlers('dealer') },
  render: () => (
    <StoryFrame>
      <Screen initialTab="equipment" />
    </StoryFrame>
  )
}
