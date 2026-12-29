import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
const ITEM_RARITY_BY_NAME = {
  커먼: 'common',
  언커먼: 'uncommon',
  레어: 'rare',
  유니크: 'unique',
  레전더리: 'legendary',
  에픽: 'epic',
  크로니클: 'chronicle',
  태초: 'primordial',
  신화: 'mythic'
} as const

export type ItemRarity = (typeof ITEM_RARITY_BY_NAME)[keyof typeof ITEM_RARITY_BY_NAME]

export function itemRarityOf(name: string | null): ItemRarity | null {
  const rarityByName: Readonly<Record<string, ItemRarity>> = ITEM_RARITY_BY_NAME
  const rarity = name != null ? rarityByName[name] : undefined
  if (rarity == null) {
    return null
  }

  return rarity
}

const statNumber = numberFormatter({ maximumFractionDigits: 3 })

export function formatStatValue(value: number | string): string {
  if (typeof value === 'number') {
    return statNumber.format(value)
  }

  return formatNumber(value)
}
