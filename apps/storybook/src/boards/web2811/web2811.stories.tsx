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
  parameters: { ...boardParameters, publicWebTheme: true },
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
    http.post(characterUrl(detail.character, '/refresh'), () => {
      const lastSuccessfulFetchAt = new Date().toISOString()

      return HttpResponse.json({ ...detail, freshness: { lastSuccessfulFetchAt } })
    }),
    http.get(characterImageUrl(detail.character).split('?')[0], () => {
      if (previewCharacter.image !== undefined) {
        return fetch(previewCharacter.image)
      }

      return new HttpResponse(null, { status: 404 })
    })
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

    const imageUrl = characterImageUrl(character)

    return [{ ...character, imageUrl, score: card.score }]
  })

  return HttpResponse.json({ rows })
})

const unavailablePrices = http.get(SOUL_PRICES_URL, () => {
  const crystals = soulPricesFixture.crystals.map((crystal) => ({ ...crystal, unitPrice: null }))

  return HttpResponse.json({ crystals })
})

const emptyPrices = http.get(SOUL_PRICES_URL, () => HttpResponse.json({ crystals: [] }))

const priceHandlers = {
  ...soulPricesHandlers,
  unavailable: unavailablePrices,
  empty: emptyPrices
}

function screenStory(
  screen: WebScreen,
  width: 1440 | 390,
  options: {
    role?: CharacterRole
    priceState?: keyof typeof priceHandlers
    drawerOpen?: boolean
    path?: string
  } = {}
): Story {
  const { role, priceState = 'prices', drawerOpen, path } = options
  const globals = boardViewport(width)
  const msw = [
    todayGradeHandlers.grade(85),
    priceHandlers[priceState],
    searchHandler,
    ...catalogHandlers,
    ...characterHandlers
  ]

  return {
    globals,
    parameters: { msw },
    render: () => (
      <StoryFrame path={path}>
        <WebBoard initialScreen={screen} role={role} initiallyOpen={drawerOpen} />
      </StoryFrame>
    )
  }
}

export const 홈: Story = {
  ...screenStory('home', 1440),
  name: '홈 확정'
}

export const 모바일홈: Story = {
  ...screenStory('home', 390),
  name: '모바일 홈 확정'
}

export const 모바일메뉴: Story = {
  ...screenStory('home', 390, { drawerOpen: true }),
  name: '모바일 메뉴 확정'
}

export const 캐릭터검색: Story = {
  ...screenStory('search', 1440),
  name: '캐릭터 검색 확정'
}

export const 모바일캐릭터검색: Story = {
  ...screenStory('search', 390),
  name: '모바일 캐릭터 검색 확정'
}

export const 검색결과없음: Story = {
  ...screenStory('search', 390, {
    path: '/search?characterName=없는캐릭터&serverId=all'
  }),
  name: '검색 결과 없음 확정'
}

export const 소울결정가격: Story = {
  ...screenStory('prices', 1440),
  name: '소울 결정 가격 확정'
}

export const 모바일소울결정가격: Story = {
  ...screenStory('prices', 390),
  name: '모바일 소울 결정 가격 확정'
}

export const 소울결정가격받는중: Story = {
  ...screenStory('prices', 390, {
    priceState: 'loading'
  }),
  name: '소울 결정 가격 받는 중 확정'
}

export const 소울결정가격오류: Story = {
  ...screenStory('prices', 390, {
    priceState: 'failure'
  }),
  name: '소울 결정 가격 오류 확정'
}

export const 소울결정가격매물없음: Story = {
  ...screenStory('prices', 390, {
    priceState: 'unavailable'
  }),
  name: '소울 결정 가격 매물 없음 확정'
}

export const 소울결정가격빈목록: Story = {
  ...screenStory('prices', 390, {
    priceState: 'empty'
  }),
  name: '소울 결정 가격 목록 없음 확정'
}

export const 딜러: Story = {
  ...screenStory('character', 1440),
  name: '딜러 확정'
}

export const 모바일딜러: Story = {
  ...screenStory('character', 390),
  name: '모바일 딜러 확정'
}

export const 버퍼: Story = {
  ...screenStory('character', 1440, { role: 'buffer' }),
  name: '버퍼 확정'
}

export const 모바일버퍼: Story = {
  ...screenStory('character', 390, { role: 'buffer' }),
  name: '모바일 버퍼 확정'
}

export const 블로그: Story = {
  ...screenStory('blog', 1440),
  name: '블로그 확정'
}

export const 모바일블로그: Story = {
  ...screenStory('blog', 390),
  name: '모바일 블로그 확정'
}
