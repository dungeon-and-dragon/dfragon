import type { EnchantRole } from '@dfragon/lib/enchant-options'
import { LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import { http, HttpResponse } from 'msw'
import {
  EQUIPMENT_SIMULATION_PATH,
  type EquipmentSimulationChange
} from '#entities/character-detail'
import {
  ENCHANT_OPTIONS_PATH,
  type EnchantOptionsResponse,
  type LabEnchantOption
} from '#entities/item'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { LAB_ITEMS_URL } from './lab-items.handlers'
import type { LabItemsResponse } from './useLabItems'

type ComparisonTier = {
  tier: LabItemTier
  id: string
  display: LabEnchantOption['display']
  skillLevel: number | null
  unitPrice: number
  score: number
}

function score(value: number, calculator: 'equipment' | 'buff') {
  return {
    calculator,
    value,
    skipped: null,
    approximate: null,
    versions: { package: 'story', rulesRev: 'story', bundleId: 'story' }
  }
}

function comparisonHandlersOf(
  role: EnchantRole,
  entries: readonly ComparisonTier[],
  baseline: number,
  onRequest?: (equipment: EquipmentSimulationChange[]) => void
) {
  const tiers = entries.map(({ tier, id, display, skillLevel, unitPrice }) => ({
    tier,
    options: [
      {
        id,
        display,
        skillLevel,
        cards: [
          {
            itemName: tier + ' 상의 카드',
            itemId: null,
            itemRarity: null,
            iconPath: null,
            unitPrice,
            cost: null
          }
        ]
      }
    ]
  }))
  const items: LabItemsResponse = {
    groups: tiers.map(({ tier, options }) => ({
      category: 'JACKET',
      role,
      tier,
      items: options.flatMap(({ cards }) =>
        cards.map((card) => ({ ...card, description: null, checkedAt: null }))
      )
    }))
  }
  const options: EnchantOptionsResponse = {
    slots: [{ slotId: 'JACKET', role, tiers }],
    slotItems: []
  }
  const calculator = role === 'buffer' ? 'buff' : 'equipment'

  return [
    http.get(LAB_ITEMS_URL, () => HttpResponse.json(items)),
    http.get(API_BASE_URL + ENCHANT_OPTIONS_PATH, () => HttpResponse.json(options)),
    http.post<
      { serverId: string; characterId: string },
      { equipment: EquipmentSimulationChange[] }
    >(
      API_BASE_URL + '/characters/:serverId/:characterId' + EQUIPMENT_SIMULATION_PATH,
      async ({ request }) => {
        const { equipment } = await request.json()
        onRequest?.(equipment)
        const entry = entries.find(({ id }) => id === equipment[0]?.enchantId)
        if (!entry) {
          return new HttpResponse(null, { status: 400 })
        }

        return HttpResponse.json({
          baseline: score(baseline, calculator),
          simulated: score(entry.score, calculator)
        })
      }
    )
  ]
}

const dealerScores = [132500, 124300, 120100]
const dealerTiers = LAB_ITEM_TIERS.map((tier, index) => ({
  tier,
  id: 'jacket-' + index,
  display: [{ name: '최종 데미지 증가', value: 3 - index + '%' }],
  skillLevel: null,
  unitPrice: 1000000 * (3 - index),
  score: dealerScores[index]
}))

export function comparisonHandlers(onRequest?: (id: string) => void) {
  return comparisonHandlersOf('dealer', dealerTiers, 120000, (equipment) =>
    onRequest?.(equipment[0]?.enchantId ?? '')
  )
}

const bufferTiers = [
  { tier: '종결', id: 'buffer-jacket-final', passive: 4, allStats: 210, score: 100000 },
  { tier: '준종결', id: 'buffer-jacket-mid', passive: 3, allStats: 180, score: 99000 },
  { tier: '배럭', id: 'buffer-jacket-budget', passive: 2, allStats: 150, score: 97000 }
] as const

export function bufferComparisonHandlers(
  onRequest?: (equipment: EquipmentSimulationChange[]) => void
) {
  const entries = bufferTiers.map(({ passive, allStats, ...entry }) => ({
    ...entry,
    display: [{ name: '올스탯', value: allStats }],
    skillLevel: passive,
    unitPrice: 1_000_000
  }))

  return comparisonHandlersOf('buffer', entries, 100000, onRequest)
}
