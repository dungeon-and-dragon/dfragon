import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { characterImageUrl } from '#entities/character'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { bufferCard, dealerCard } from '#entities/character/api/character-cards.fixture'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { characterDetailHandlers } from '#pages/character/api/character.handlers'
import { soulPricesFixture } from '#pages/home/api/soul-prices.fixture'
import { SOUL_PRICES_URL, soulPricesHandlers } from '#pages/home/api/soul-prices.handlers'
import { previewCharacter } from '#pages/multisearch/api/card-preview.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { type CharacterRole, WebBoard, type WebScreen } from './WebBoard'
import { catalogHandlers } from './catalogHandlers'

const meta = {
  title: 'Boards/공개 웹 레이아웃',
  parameters: boardParameters,
  globals: { colorMode: 'light' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const characters = [
  { ...storyCharacterDetail('dealer'), card: dealerCard },
  { ...storyCharacterDetail('buffer'), card: bufferCard }
]
const characterHandlers = [
  ...characters.flatMap((detail) => [
    ...characterDetailHandlers(detail),
    http.post(characterUrl(detail.character, '/refresh'), () =>
      HttpResponse.json({
        ...detail,
        freshness: { lastSuccessfulFetchAt: new Date().toISOString() }
      })
    ),
    http.get(characterImageUrl(detail.character).split('?')[0], () =>
      previewCharacter.image !== undefined
        ? fetch(previewCharacter.image)
        : new HttpResponse(null, { status: 404 })
    )
  ]),
  itemDetailHandlers.detail
]

const searchHandler = http.get(`${API_BASE_URL}/characters`, ({ request }) => {
  const search = new URL(request.url).searchParams
  const name = search.get('characterName')
  const server = search.get('serverId')

  const rows = characters.flatMap(({ character, card }) => {
    if (
      name == null ||
      character.characterName?.startsWith(name) !== true ||
      (server !== 'all' && server !== character.serverId)
    ) {
      return []
    }

    return [{ ...character, imageUrl: characterImageUrl(character), score: card.score }]
  })

  return HttpResponse.json({ rows })
})

const unavailablePrices = http.get(SOUL_PRICES_URL, () =>
  HttpResponse.json({
    crystals: soulPricesFixture.crystals.map((crystal) => ({ ...crystal, unitPrice: null }))
  })
)

const priceHandlers = {
  ...soulPricesHandlers,
  unavailable: unavailablePrices,
  empty: http.get(SOUL_PRICES_URL, () => HttpResponse.json({ crystals: [] }))
}

function screenStory(
  screen: WebScreen,
  width: 1440 | 390,
  options: {
    role?: CharacterRole
    priceState?: keyof typeof priceHandlers
    drawerOpen?: boolean
    simulatorInSummary?: boolean
    path?: string
  } = {}
): Story {
  const { role, priceState = 'prices', drawerOpen, path, simulatorInSummary } = options

  return {
    globals: boardViewport(width),
    parameters: {
      msw: [
        todayGradeHandlers.grade(85),
        priceHandlers[priceState],
        searchHandler,
        ...catalogHandlers,
        ...characterHandlers
      ]
    },
    render: () => (
      <StoryFrame path={path}>
        <WebBoard
          initialScreen={screen}
          role={role}
          initiallyOpen={drawerOpen}
          simulatorInSummary={simulatorInSummary}
        />
      </StoryFrame>
    )
  }
}

export const 홈: Story = screenStory('home', 1440)
export const 모바일홈: Story = screenStory('home', 390)
export const 모바일메뉴: Story = screenStory('home', 390, { drawerOpen: true })
export const 캐릭터검색: Story = screenStory('search', 1440)
export const 모바일캐릭터검색: Story = screenStory('search', 390)
export const 검색결과없음: Story = screenStory('search', 390, {
  path: '/search?characterName=없는캐릭터&serverId=all'
})
export const 소울결정가격: Story = screenStory('prices', 1440)
export const 모바일소울결정가격: Story = screenStory('prices', 390)
export const 소울결정가격받는중: Story = screenStory('prices', 390, { priceState: 'loading' })
export const 소울결정가격오류: Story = screenStory('prices', 390, { priceState: 'failure' })
export const 소울결정가격매물없음: Story = screenStory('prices', 390, { priceState: 'unavailable' })
export const 소울결정가격빈목록: Story = screenStory('prices', 390, { priceState: 'empty' })
export const 딜러: Story = screenStory('character', 1440)
export const 모바일딜러: Story = screenStory('character', 390)
export const 딜러갱신옆시뮬레이터: Story = screenStory('character', 1440, {
  simulatorInSummary: true
})
export const 모바일딜러갱신옆시뮬레이터: Story = screenStory('character', 390, {
  simulatorInSummary: true
})
export const 버퍼: Story = screenStory('character', 1440, { role: 'buffer' })
export const 모바일버퍼: Story = screenStory('character', 390, { role: 'buffer' })
export const 블로그: Story = screenStory('blog', 1440)
export const 모바일블로그: Story = screenStory('blog', 390)
