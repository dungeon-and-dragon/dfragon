import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import type { CharacterDetailView, CharacterHistory } from '#entities/character'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { CharacterStoryScreen } from '#testing/story-support/CharacterStoryScreen'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { simulatorStoryHandlers } from '#pages/character-simulator/api/simulation.handlers'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { storyCharacterDetail, storyHistory, storySingleHistory } from './api/character.fixture'
import { characterDetailHandlers, characterDetailLoadingHandlers } from './api/character.handlers'
import type { CharacterTab } from './character-tabs'

const meta = {
  title: 'Screens/캐릭터 상세',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function tabStory(
  tab: CharacterTab,
  detail = storyCharacterDetail('dealer'),
  history: CharacterHistory = storyHistory
): Story {
  const { character } = detail
  const affiliation = {
    adventureId: '31',
    adventureName: character.adventureName,
    hasVisibleCharacters: true
  }
  const characters = [
    { ...character, role: detail.card?.role ?? null, score: null },
    ...storyRankedCharacters(12)
  ]

  const msw = [
    ...characterDetailHandlers(detail, history),
    oathCatalogHandlers.catalog(oathCatalogFixture.characterDetail),
    ...simulatorStoryHandlers.calculated(detail),
    http.get(
      `${API_BASE_URL}/public/adventures/by-character/${character.serverId}/${character.characterId}`,
      () => HttpResponse.json(affiliation)
    ),
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({ ...affiliation, characters })
    )
  ]

  return {
    parameters: { msw },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <CharacterStoryScreen initialTab={tab} character={detail.character} />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

export const 장비: Story = { ...tabStory('equipment'), tags: ['ui-example-equipment'] }

const BUFF_BUTTON_NAME = /^광적인 믿음 \d+ \/ \d+$/

export const 버프강화: Story = {
  ...장비,
  tags: ['ui-example-character-buff'],
  play: async ({ canvas, userEvent }) => {
    const button = await canvas.findByRole('button', { name: BUFF_BUTTON_NAME })
    await userEvent.click(button)
  }
}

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

export const 서약빈칸: Story = tabStory('oath', partialOathDetail())

export const 스킬: Story = tabStory('skill')

export const 아바타: Story = tabStory('avatar')

export const 장비버퍼: Story = tabStory('equipment', storyCharacterDetail('buffer'))

export const 스탯: Story = tabStory('status')

export const 이력: Story = tabStory('history')

export const 이력하나: Story = tabStory(
  'history',
  storyCharacterDetail('dealer'),
  storySingleHistory
)

export const 받는중: Story = {
  parameters: { msw: characterDetailLoadingHandlers('dealer') },
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <CharacterStoryScreen
          initialTab="equipment"
          character={storyCharacterDetail('dealer').character}
        />
      </StoryScreen>
    </StoryFrame>
  )
}
