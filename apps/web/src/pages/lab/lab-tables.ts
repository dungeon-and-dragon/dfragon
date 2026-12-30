import { isEnchantCategory, type LabItemCategory, type LabItemTier } from '@dfragon/lib/lab-items'
import type { EnchantRole } from '#entities/character'
import type { LabItem, LabItemGroup } from './api/useLabItems'

export type { EnchantRole }

export const CATEGORY_NAMES: Readonly<Record<LabItemCategory, string>> = {
  WEAPON: '무기',
  JACKET: '상의',
  SHOULDER: '머리어깨',
  PANTS: '하의',
  WAIST: '벨트',
  SHOES: '신발',
  AMULET: '목걸이',
  WRIST: '팔찌',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이',
  TITLE: '칭호',
  CREATURE: '크리쳐',
  AURA: '오라'
}

export type LabItemRow = Readonly<{ item: LabItem; others: readonly LabItem[] }>

export type LabTierRows = Readonly<{ tier: LabItemGroup['tier']; items: readonly LabItemRow[] }>

export type LabCategoryRows = Readonly<{
  category: LabItemCategory
  tiers: readonly LabTierRows[]
}>

function goldPriceOf({ unitPrice, lastSale }: LabItem): number | null {
  if (unitPrice === null && lastSale) {
    return lastSale.unitPrice
  }

  return unitPrice
}

// 같은 성능 아이템은 구매 방법도 같아 경매장 최저가끼리, 또는 같은 재화의 개수끼리 비교한다.
function priceOf(item: LabItem): number | null {
  if (item.cost !== null) {
    return item.cost.count
  }

  return goldPriceOf(item)
}

function isCheaper(item: LabItem, than: LabItem): boolean {
  const price = priceOf(item)
  const current = priceOf(than)

  return price !== null && (current === null || price < current)
}

function itemRowOf(sameItems: readonly LabItem[]): LabItemRow {
  const item = sameItems.reduce((cheapest, candidate) => {
    if (isCheaper(candidate, cheapest)) {
      return candidate
    }

    return cheapest
  })

  const others = sameItems.filter((candidate) => candidate !== item)

  return { item, others }
}

function itemRowsOf(items: readonly LabItem[]): LabItemRow[] {
  const sameItemsByKey = new Map<string, LabItem[]>()
  const rows: LabItem[][] = []

  for (const item of items) {
    const key = item.performanceKey
    const sameItems = key !== null ? sameItemsByKey.get(key) : undefined

    if (sameItems !== undefined) {
      sameItems.push(item)
      continue
    }

    const row = [item]
    rows.push(row)

    if (key !== null) {
      sameItemsByKey.set(key, row)
    }
  }

  return rows.map(itemRowOf)
}

// 응답이 묶음을 부위, 등급 순으로 주므로 순서는 그대로 두고, 같은 부위의 이어진 묶음만 한 칸으로 모은다.
function categoryRowsOf(groups: readonly LabItemGroup[]): LabCategoryRows[] {
  const rows: { category: LabItemCategory; tiers: LabTierRows[] }[] = []

  for (const { category, tier, items } of groups) {
    if (items.length === 0) {
      continue
    }

    const last = rows.at(-1)
    const itemRows = itemRowsOf(items)
    const tierRows = { tier, items: itemRows }

    if (last?.category === category) {
      last.tiers.push(tierRows)
    } else {
      rows.push({ category, tiers: [tierRows] })
    }
  }

  return rows
}

// 등급을 고르지 않으면 모든 등급을 보인다.
function isShownTier(group: LabItemGroup, tier: LabItemTier | null): boolean {
  return tier === null || group.tier === tier
}

export function enchantRowsOf(
  groups: readonly LabItemGroup[],
  role: EnchantRole,
  tier: LabItemTier | null
): LabCategoryRows[] {
  return categoryRowsOf(
    groups.filter(
      (group) =>
        isEnchantCategory(group.category) && group.role === role && isShownTier(group, tier)
    )
  )
}

export function accessoryRowsOf(
  groups: readonly LabItemGroup[],
  tier: LabItemTier | null
): LabCategoryRows[] {
  return categoryRowsOf(
    groups.filter((group) => !isEnchantCategory(group.category) && isShownTier(group, tier))
  )
}

// 재화 개수는 골드와 더할 수 없으므로, 부위마다 경매장 가격이 있는 아이템 가운데 가장 싼 하나만 산다고 보고 더한다.
function cheapestGoldOf({ tiers }: LabCategoryRows): number | null {
  let cheapest: number | null = null

  for (const { items } of tiers) {
    for (const { item, others } of items) {
      for (const candidate of [item, ...others]) {
        const unitPrice = goldPriceOf(candidate)

        if (unitPrice !== null && (cheapest === null || unitPrice < cheapest)) {
          cheapest = unitPrice
        }
      }
    }
  }

  return cheapest
}

export type GoldTerm = Readonly<{ category: LabItemCategory; gold: number }>

export function goldTermsOf(rows: readonly LabCategoryRows[]): GoldTerm[] {
  const terms: GoldTerm[] = []

  for (const row of rows) {
    const gold = cheapestGoldOf(row)

    if (gold !== null) {
      terms.push({ category: row.category, gold })
    }
  }

  return terms
}

export function hasLabItems(groups: readonly LabItemGroup[]): boolean {
  return groups.some((group) => group.items.length > 0)
}

export function lastCheckedAtOf(groups: readonly LabItemGroup[]): string | null {
  let last: string | null = null

  for (const group of groups) {
    for (const { checkedAt } of group.items) {
      if (checkedAt !== null && (last === null || Date.parse(checkedAt) > Date.parse(last))) {
        last = checkedAt
      }
    }
  }

  return last
}
