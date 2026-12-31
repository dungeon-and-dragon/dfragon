import { LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import { delay, HttpResponse, http, type RequestHandler } from 'msw'
import { CHARACTER_SERVER_NAMES, type CharacterCardScore } from '#entities/character'
import {
  EQUIPMENT_SIMULATION_PATH,
  type EquipmentSimulationChange
} from '#entities/character-detail'
import { ENCHANT_OPTIONS_PATH, type EnchantOptionsResponse } from '#entities/item'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { amplifyHandlers } from '#pages/amplify/api/prices.handlers'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import {
  searchedCharacterRow,
  storySearchedCharacters
} from '#pages/character-search/api/character-search.fixture'
import {
  CHARACTER_SEARCH_URL,
  characterSearchHandlers
} from '#pages/character-search/api/character-search.handlers'
import { simulationScore } from '#pages/character-simulator/api/simulation.fixture'
import { LAB_ITEM_ICON_PATH } from '#pages/lab/api/lab-items.fixture'
import { LAB_ITEMS_URL, labItemsHandlers } from '#pages/lab/api/lab-items.handlers'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import {
  adventureHandlers,
  ownedCharactersUrl
} from '#widgets/verified-adventure/api/verified-adventure.handlers'

const SIMULATION_URL = `${API_BASE_URL}/characters/:serverId/:characterId${EQUIPMENT_SIMULATION_PATH}`

const dealerRow = searchedCharacterRow({
  serverId: 'cain',
  characterId: 'story-dealer',
  characterName: '캐릭터1'
})

const bufferRow = searchedCharacterRow({
  serverId: 'cain',
  characterId: 'story-buffer',
  characterName: '캐릭터2'
})

function searchRows(...characters: (typeof dealerRow)[]) {
  return http.get(CHARACTER_SEARCH_URL, ({ request }) => {
    const params = new URL(request.url).searchParams
    const server = params.get('serverId')
    const name = params.get('characterName') ?? ''
    const rows = characters.filter(
      (row) => (server === 'all' || server === row.serverId) && row.characterName.startsWith(name)
    )

    return HttpResponse.json({ rows })
  })
}

function detailUrl(row: typeof dealerRow): string {
  return `${API_BASE_URL}/characters/${row.serverId}/${row.characterId}`
}

const dealerBaseDetail = storyCharacterDetail('dealer')
const bufferBaseDetail = storyCharacterDetail('buffer')

const DEALER_BASE_FAME = dealerBaseDetail.character.fame ?? 136_647
const BUFFER_BASE_FAME = bufferBaseDetail.character.fame ?? 125_689
const DEALER_BASE_SCORE = simulationScore('equipment')
const BUFFER_BASE_SCORE = simulationScore('buff')

function approximateScore(
  calculator: CharacterCardScore['calculator'],
  value: number
): CharacterCardScore {
  return simulationScore(calculator, {
    value: null,
    skipped: { kind: 'simulation', message: 'fixture' },
    approximate: { value, source: 'input_gate_diagnostic', warning: 'fixture' }
  })
}

const dealerDetailHandler = http.get(detailUrl(dealerRow), () => {
  const equipment = dealerBaseDetail.equipment.equipment.map((item) => {
    if (item.slotId === 'WEAPON') {
      return { ...item, reinforce: 13, amplificationName: null }
    }

    if (item.slotId === 'TITLE') {
      return item
    }

    const reinforce = item.slotId === 'EARRING' ? 11 : 10

    return {
      ...item,
      reinforce,
      amplificationName: '차원의 힘'
    }
  })

  return HttpResponse.json({
    ...dealerBaseDetail,
    character: {
      ...dealerBaseDetail.character,
      serverId: dealerRow.serverId,
      serverName: dealerRow.serverName,
      characterId: dealerRow.characterId,
      characterName: dealerRow.characterName
    },
    equipment: { ...dealerBaseDetail.equipment, equipment },
    card: { role: 'dealer', score: DEALER_BASE_SCORE }
  })
})

const bufferDetailHandler = http.get(detailUrl(bufferRow), () => {
  const equipment = bufferBaseDetail.equipment.equipment.map((item) => {
    if (item.slotId === 'TITLE') {
      return item
    }

    const reinforce = item.slotId === 'EARRING' ? 11 : 10

    return {
      ...item,
      reinforce,
      amplificationName: '차원의 정신력'
    }
  })

  return HttpResponse.json({
    ...bufferBaseDetail,
    character: {
      ...bufferBaseDetail.character,
      serverId: bufferRow.serverId,
      serverName: bufferRow.serverName,
      characterId: bufferRow.characterId,
      characterName: bufferRow.characterName
    },
    equipment: { ...bufferBaseDetail.equipment, equipment },
    card: { role: 'buffer', score: BUFFER_BASE_SCORE }
  })
})

const commonAmplifyHandlers: RequestHandler[] = [
  todayGradeHandlers.grade(13),
  http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
  amplifyHandlers.prices,
  searchRows(dealerRow, bufferRow),
  dealerDetailHandler,
  bufferDetailHandler
]

function amplifySimulation(
  respond: () => {
    baseline: CharacterCardScore
    simulated: CharacterCardScore
    fame: { baseline: number; simulated: number }
  },
  pendingSlot?: string,
  pendingLevel?: number
) {
  return http.post<Record<string, string>, { equipment: EquipmentSimulationChange[] }>(
    SIMULATION_URL,
    async ({ request }) => {
      const { equipment } = await request.json()
      if (
        equipment.some(
          ({ slotId, reinforce }) => slotId === pendingSlot && reinforce === pendingLevel
        )
      ) {
        await delay('infinite')
      }

      return HttpResponse.json(respond())
    }
  )
}

export const amplifyBoardHandlers = {
  firstCalculationPending: [
    ...commonAmplifyHandlers,
    http.post(SIMULATION_URL, async () => {
      await delay('infinite')
    })
  ],
  recalculateBefore: [
    ...commonAmplifyHandlers,
    amplifySimulation(() => ({
      baseline: DEALER_BASE_SCORE,
      simulated: approximateScore('equipment', (DEALER_BASE_SCORE.value ?? 0) + 12_400),
      fame: { baseline: DEALER_BASE_FAME, simulated: DEALER_BASE_FAME + 898 }
    }))
  ],
  recalculatePending: [
    ...commonAmplifyHandlers,
    amplifySimulation(
      () => ({
        baseline: DEALER_BASE_SCORE,
        simulated: approximateScore('equipment', (DEALER_BASE_SCORE.value ?? 0) + 12_400),
        fame: { baseline: DEALER_BASE_FAME, simulated: DEALER_BASE_FAME + 898 }
      }),
      'WEAPON',
      15
    )
  ],
  recalculateDone: [
    ...commonAmplifyHandlers,
    amplifySimulation(() => ({
      baseline: DEALER_BASE_SCORE,
      simulated: approximateScore('equipment', (DEALER_BASE_SCORE.value ?? 0) + 24_800),
      fame: { baseline: DEALER_BASE_FAME, simulated: DEALER_BASE_FAME + 1_347 }
    }))
  ],
  bufferRecalculatePending: [
    ...commonAmplifyHandlers,
    amplifySimulation(
      () => ({
        baseline: BUFFER_BASE_SCORE,
        simulated: simulationScore('buff', { value: (BUFFER_BASE_SCORE.value ?? 0) + 12_400 }),
        fame: { baseline: BUFFER_BASE_FAME, simulated: BUFFER_BASE_FAME + 449 }
      }),
      'JACKET',
      13
    )
  ],
  marketLoading: [
    todayGradeHandlers.grade(13),
    http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
    amplifyHandlers.loading
  ],
  initialLookup: [
    todayGradeHandlers.grade(13),
    http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
    amplifyHandlers.prices,
    searchRows(dealerRow, bufferRow),
    http.get(detailUrl(dealerRow), async () => {
      await delay('infinite')
    })
  ],
  emptySearch: [...commonAmplifyHandlers],
  calculationError: [
    ...commonAmplifyHandlers,
    http.post(SIMULATION_URL, () => new HttpResponse(null, { status: 500 }))
  ]
}

const ENCHANT_CHECKED_AT = '2026-11-26T05:30:00.000Z'

const enchantSlotsSpec = [
  {
    slotId: 'JACKET' as const,
    slotName: '상의',
    prefix: 'jacket',
    display: (index: number) => ({ name: '최종 데미지 증가', value: `${3 - index}%` }),
    prices: [3_000_000, 2_000_000, 1_000_000]
  },
  {
    slotId: 'SHOULDER' as const,
    slotName: '머리어깨',
    prefix: 'shoulder',
    display: (index: number) =>
      index < 2
        ? { name: '최종 데미지 증가', value: `${2 - index}%` }
        : { name: '모든 속성 강화', value: '15' },
    prices: [2_600_000, 1_500_000, 800_000]
  }
] as const

const enchantOptions: EnchantOptionsResponse = {
  slots: enchantSlotsSpec.map(({ slotId, slotName, prefix, display, prices }) => ({
    slotId,
    role: 'dealer',
    tiers: LAB_ITEM_TIERS.map((tier: LabItemTier, index) => ({
      tier,
      options: [
        {
          id: `${prefix}-${index}`,
          display: [display(index)],
          skillLevel: null,
          cards: [
            {
              itemName: `${tier} ${slotName} 카드`,
              itemId: null,
              itemRarity: '레전더리',
              iconPath: LAB_ITEM_ICON_PATH,
              unitPrice: prices[index] ?? 1_000_000,
              cost: null
            }
          ]
        }
      ]
    }))
  })),
  slotItems: []
}

const enchantItems = {
  groups: enchantSlotsSpec.flatMap(({ slotId, slotName, display, prices }) =>
    LAB_ITEM_TIERS.map((tier: LabItemTier, index) => ({
      category: slotId,
      role: 'dealer' as const,
      tier,
      items: [
        {
          itemName: `${tier} ${slotName} 카드`,
          itemId: null,
          itemRarity: '레전더리',
          iconPath: LAB_ITEM_ICON_PATH,
          fame: 221 - index * 30,
          description: null,
          unitPrice: prices[index] ?? 1_000_000,
          checkedAt: ENCHANT_CHECKED_AT,
          cost: null,
          tooltip: {
            typeDetail: null,
            availableLevel: null,
            fame: 221 - index * 30,
            card: {
              slots: [slotName],
              enchants: [{ upgrade: 0, status: [display(index)], reinforceSkill: [] }]
            }
          }
        }
      ]
    }))
  )
}

const enchantRoster = storyRankedCharacters(14).map((character, index) => ({
  ...character,
  visible: index !== 0,
  visibility: index === 0 ? 'removed' : 'public'
}))

const [, enchantPortraitHandler] = characterSearchHandlers(storySearchedCharacters(14))

const ENCHANT_BASE_SCORE = 120_000

function enchantScoreResponse(value: number, approximate = false) {
  const simulated = approximate
    ? approximateScore('equipment', value)
    : simulationScore('equipment', { value })

  return HttpResponse.json({
    baseline: simulationScore('equipment', { value: ENCHANT_BASE_SCORE }),
    simulated
  })
}

const enchantCharacterHandler = http.get(
  `${API_BASE_URL}/characters/:serverId/:characterId`,
  ({ params }) => {
    const match = enchantRoster.find(
      (row) => row.serverId === params.serverId && row.characterId === params.characterId
    )
    if (!match) {
      return new HttpResponse(null, { status: 404 })
    }

    const { serverId, characterId, characterName, role, jobName, jobGrowName } = match
    const characterRole = role === 'buffer' ? 'buffer' : 'dealer'
    const base = storyCharacterDetail(characterRole)

    return HttpResponse.json({
      ...base,
      character: {
        ...base.character,
        serverId,
        serverName: CHARACTER_SERVER_NAMES[serverId],
        characterId,
        characterName,
        jobName,
        jobGrowName
      },
      equipment: {
        equipment: [
          {
            slotId: 'JACKET',
            itemId: 'equipped-jacket',
            reinforce: 10,
            amplificationName: '차원의 힘',
            enchant: { status: [{ name: '힘', value: 50 }] }
          },
          {
            slotId: 'SHOULDER',
            itemId: 'equipped-shoulder',
            reinforce: 10,
            amplificationName: '차원의 힘',
            enchant: { status: [{ name: '물리 크리티컬 히트', value: '5%' }] }
          }
        ]
      },
      card: {
        role: characterRole,
        score: simulationScore('equipment', { value: ENCHANT_BASE_SCORE })
      }
    })
  }
)

function enchantSimulationHandler(mode: 'before' | 'pending' | 'done') {
  return http.post<
    { serverId: string; characterId: string },
    { equipment: EquipmentSimulationChange[] }
  >(SIMULATION_URL, async ({ request }) => {
    const body = await request.json()
    const key = body.equipment
      .map((item) => item.enchantId ?? '')
      .sort()
      .join('+')

    if (key === 'jacket-0+shoulder-0') {
      return enchantScoreResponse(132_500)
    }

    if (key === 'jacket-1+shoulder-1') {
      return enchantScoreResponse(124_300)
    }

    if (key === 'jacket-2+shoulder-2') {
      return enchantScoreResponse(120_100)
    }

    if (key === 'jacket-0+shoulder-1') {
      return enchantScoreResponse(128_400, true)
    }

    if (key === 'jacket-0+shoulder-2') {
      if (mode === 'pending') {
        await delay('infinite')
      }

      return enchantScoreResponse(126_200, true)
    }

    return enchantScoreResponse(ENCHANT_BASE_SCORE)
  })
}

function enchantComparisonBoardHandlers(mode: 'before' | 'pending' | 'done'): RequestHandler[] {
  return [
    todayGradeHandlers.grade(50),
    enchantPortraitHandler,
    http.get(LAB_ITEMS_URL, () => HttpResponse.json(enchantItems)),
    http.get(`${API_BASE_URL}${ENCHANT_OPTIONS_PATH}`, () => HttpResponse.json(enchantOptions)),
    labItemsHandlers.itemIcon,
    labItemsHandlers.currencyIcon,
    adventureHandlers.member,
    adventureHandlers.single,
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({ adventureName: '모험단1', characters: enchantRoster })
    ),
    enchantCharacterHandler,
    enchantSimulationHandler(mode)
  ]
}

export const enchantBoardHandlers = {
  before: enchantComparisonBoardHandlers('before'),
  pending: enchantComparisonBoardHandlers('pending'),
  done: enchantComparisonBoardHandlers('done'),
  initial: [todayGradeHandlers.grade(50), labItemsHandlers.loading, adventureHandlers.guest],
  empty: [todayGradeHandlers.grade(50), labItemsHandlers.empty, adventureHandlers.guest],
  error: [todayGradeHandlers.grade(50), labItemsHandlers.failure, adventureHandlers.guest]
}
