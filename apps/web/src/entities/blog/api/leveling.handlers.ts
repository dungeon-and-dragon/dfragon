import { http, HttpResponse } from 'msw'
import { guides } from '#entities/blog/leveling-builds'
import { catalog } from '#entities/profession/api/professions.fixture'
import { catalogUrl, pricesUrl, visibleUrl } from '#entities/profession/api/professions.handlers'

const materials = guides.flatMap(({ plans }) =>
  plans.flatMap(({ master }) => [...master.quantities.keys()])
)

const materialItems = Object.fromEntries(
  materials.map(({ itemKey, name, npcGold }) => {
    const tradeable = npcGold === undefined
    const npcGoldPrice = npcGold ?? null
    const item = { ...catalog.items.flower, key: itemKey, name, tradeable, npcGoldPrice }

    return [itemKey, item] as const
  })
)

export const levelingCatalog = {
  ...catalog,
  items: { ...catalog.items, ...materialItems }
}

export const checkedAt = '2026-12-26T02:34:00Z'

export function quotes(itemKeys: string[]) {
  const entries = itemKeys.map((key) => {
    const unitPrice = key === catalog.constants.colorlessCubeItemKey ? 2 : 100

    return [key, { status: 'ok', unitPrice, checkedAt }] as const
  })

  return Object.fromEntries(entries)
}

export const levelingHandlers = [
  http.get(catalogUrl, () => HttpResponse.json(levelingCatalog)),
  http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })),
  http.post<never, { itemKeys: string[] }>(pricesUrl, async ({ request }) => {
    const { itemKeys } = await request.json()

    const prices = quotes(itemKeys)

    return HttpResponse.json({ prices })
  })
]
