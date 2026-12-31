import { LAB_ITEM_TIERS } from '@dfragon/lib/lab-items'
import { http, HttpResponse } from 'msw'
import {
  EQUIPMENT_SIMULATION_PATH,
  type EquipmentSimulationChange
} from '#entities/character-detail'
import { ENCHANT_OPTIONS_PATH, type EnchantOptionsResponse } from '#entities/item'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { LAB_ITEMS_URL } from './lab-items.handlers'
import type { LabItemsResponse } from './useLabItems'

const tiers = LAB_ITEM_TIERS.map((tier, index) => ({
  tier,
  options: [
    {
      id: 'jacket-' + index,
      display: [{ name: '최종 데미지 증가', value: 3 - index + '%' }],
      skillLevel: null,
      cards: [
        {
          itemName: tier + ' 상의 카드',
          itemId: null,
          itemRarity: null,
          iconPath: null,
          unitPrice: 1000000 * (3 - index),
          cost: null
        }
      ]
    }
  ]
}))

const items: LabItemsResponse = {
  groups: tiers.map(({ tier, options }) => ({
    category: 'JACKET',
    role: 'dealer',
    tier,
    items: options.flatMap((option) =>
      option.cards.map((card) => ({ ...card, description: null, checkedAt: null }))
    )
  }))
}

const options: EnchantOptionsResponse = {
  slots: [{ slotId: 'JACKET', role: 'dealer', tiers }],
  slotItems: []
}

function score(value: number) {
  return {
    calculator: 'equipment',
    value,
    skipped: null,
    approximate: null,
    versions: { package: 'story', rulesRev: 'story', bundleId: 'story' }
  }
}

const scores = new Map([
  ['jacket-0', 132500],
  ['jacket-1', 124300],
  ['jacket-2', 120100]
])

export function comparisonHandlers(onRequest?: (id: string) => void) {
  return [
    http.get(LAB_ITEMS_URL, () => HttpResponse.json(items)),
    http.get(API_BASE_URL + ENCHANT_OPTIONS_PATH, () => HttpResponse.json(options)),
    http.post<
      { serverId: string; characterId: string },
      { equipment: EquipmentSimulationChange[] }
    >(
      API_BASE_URL + '/characters/:serverId/:characterId' + EQUIPMENT_SIMULATION_PATH,
      async ({ request }) => {
        const body = await request.json()
        const id = body.equipment[0]?.enchantId ?? ''
        onRequest?.(id)
        const value = scores.get(id)
        if (!value) {
          return new HttpResponse(null, { status: 400 })
        }

        return HttpResponse.json({ baseline: score(120000), simulated: score(value) })
      }
    )
  ]
}
