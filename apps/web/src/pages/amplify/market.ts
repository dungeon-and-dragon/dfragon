import { type Calculation, CUBES_PER_CRYSTAL, type Material } from '#entities/amplify'
import type { Listing } from './api/prices'

export const MATERIALS = {
  contradiction: '모순의 결정체',
  clearCube: '무색 큐브 조각',
  harmony: '조화의 결정체',
  ryanCore: '라이언 코어',
  amplifyProtection: '증폭 보호권',
  reinforceProtection: '장비 보호권',
  purifier: '이계 기운의 정화서'
} satisfies Record<Exclude<Material, 'replacement'>, string>

export type Supply = keyof typeof MATERIALS
export const AUCTION_NAMES = {
  ...MATERIALS,
  harmony: '무결점 조화의 결정체',
  ryanCore: '무결점 라이언 코어'
}

export type Overrides = Partial<Record<string, number | null>>
export const MAX_PRICE = Math.floor(Number.MAX_SAFE_INTEGER / CUBES_PER_CRYSTAL)

export function marketOf(listings: readonly Listing[], overrides: Overrides) {
  const byName = new Map(listings.map((item) => [item.itemName, item]))
  function quote(name: string) {
    const listing = byName.get(name)
    const price = overrides[name] !== undefined ? overrides[name] : (listing?.unitPrice ?? null)
    const itemId = listing?.itemId ?? null
    const rarity = listing?.itemRarity ?? null

    return { name, key: name, price, itemId, rarity }
  }
  const supplies = new Map<Supply, ReturnType<typeof quote>>()
  const prices: Calculation['prices'] = {}
  for (const key of Object.keys(MATERIALS) as Supply[]) {
    const item = quote(AUCTION_NAMES[key])
    supplies.set(key, { ...item, name: MATERIALS[key] })
    prices[key] = item.price
  }

  return { prices, supplies }
}

export type Market = ReturnType<typeof marketOf>
