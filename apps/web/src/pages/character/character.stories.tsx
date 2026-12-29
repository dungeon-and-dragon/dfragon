import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import {
  characterImageUrl,
  type CharacterDetailView,
  type CharacterHistory
} from '#entities/character'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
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

function oathImage(file: string): string {
  return new URL(`./boards/${file}`, window.location.href).href
}

const oathCatalog = oathCatalogFixture.characterDetail
const oathSet = oathCatalog.sets[0]
const options = oathSet.options.map((option, index) => ({
  ...option,
  icon: oathImage(`web2811/oath-${9 + index}.png`)
}))
const storyOathCatalog = {
  ...oathCatalog,
  sets: [
    { ...oathSet, icon: oathImage('web2811/oath-set.png'), options },
    {
      setId: 16202,
      name: '태고의 페어리 서약',
      icon: oathImage('web2811/fairy-set.png'),
      options: []
    }
  ],
  items: [
    { name: '세계를 태우는 용투 서약', rarity: '태초', icon: oathImage('d3308fecafdc.webp') },
    { name: '영겁의 안개 서약', rarity: '에픽', icon: oathImage('web2811/oath-mist.webp') }
  ]
}

const avatarPrices = [12_800_000, 24_500_000, null, 3_900_000, 'error', 7_600_000] as const

function tabStory(
  tab: CharacterTab,
  detail = storyCharacterDetail('dealer'),
  history: CharacterHistory = storyHistory
): Story {
  const { character } = detail
  const portrait = new URL(characterImageUrl(character))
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
    http.get(characterUrl(character, '/avatar-prices'), ({ request }) => {
      const itemIds = new URL(request.url).searchParams.get('itemIds')?.split(',') ?? []
      const prices = Object.fromEntries(
        itemIds.map((id, index) => [id, avatarPrices[index % avatarPrices.length]])
      )

      return HttpResponse.json({ prices })
    }),
    http.get(`${portrait.origin}${portrait.pathname}`, async () => {
      const url = new URL('./boards/adventure2978/01.png', window.location.href)
      const image = await fetch(url)

      return HttpResponse.arrayBuffer(await image.arrayBuffer(), {
        headers: { 'Content-Type': 'image/png' }
      })
    }),
    oathCatalogHandlers.catalog(storyOathCatalog),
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

function partialOathDetail(): CharacterDetailView {
  const detail = storyCharacterDetail('dealer')
  const { oath } = detail

  if (oath?.info == null) {
    return detail
  }

  const upgrade = oath.info.oathUpgrade
  const status = [
    { key: '스킬 쿨타임 감소', value: '22.1%' },
    { key: '모험가 명성', value: 2400 },
    { key: '버프력', value: 4800 },
    { key: '특수 오브젝트 데미지', value: '12%' },
    { key: '최종 데미지 증가', value: '12.5%' },
    { key: '공격속도', value: '8%' },
    { key: '캐스트속도', value: '8%' },
    { key: '이동속도', value: '8%' }
  ]
  const options = upgrade?.options.slice(0, 6)
  const oathUpgrade = options != null ? { status, options } : null
  const info = { ...oath.info, oathUpgrade }
  const crystal = oath.crystal.slice(0, 7)

  return { ...detail, oath: { ...oath, info, crystal } }
}

export const 장비서약빈칸: Story = tabStory('equipment', partialOathDetail())

export const 스킬: Story = tabStory('skill')

export const 아바타: Story = tabStory('avatar')

export const 장비버퍼: Story = tabStory('equipment', storyCharacterDetail('buffer'))

export const 스탯: Story = tabStory('status')

export const 이력: Story = tabStory('history')

export const 이력하나: Story = tabStory(
  'history',
  storyCharacterDetail('buffer'),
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
