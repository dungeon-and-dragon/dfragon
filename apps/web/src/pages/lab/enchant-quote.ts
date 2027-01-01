import { cardOptionRows, type EnchantRole } from '@dfragon/lib/enchant-options'
import {
  isEnchantCategory,
  LAB_ITEM_TIERS,
  type LabItemCategory,
  type LabItemTier
} from '@dfragon/lib/lab-items'
import { numberFormatter } from '@dfragon/lib/number-format'
import { enchantLabelsForDisplay } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import type { LabItem, LabItemGroup } from './api/useLabItems'
import {
  addsAllElements,
  equippedSlotOf,
  hasStrongerEnchant,
  slotItemOption,
  type CharacterComparison,
  type EquippedSlot
} from './equipped-slot'

const integer = numberFormatter()
const GOLD_ROUNDING_THRESHOLD = 100_000
const GOLD_ROUNDING_UNIT = 10_000

export const CATEGORY_NAMES: Readonly<Record<LabItemCategory, string>> = {
  SHOULDER: '머리어깨',
  JACKET: '상의',
  PANTS: '하의',
  WAIST: '벨트',
  SHOES: '신발',
  WEAPON: '무기',
  WRIST: '팔찌',
  AMULET: '목걸이',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이',
  TITLE: '칭호',
  CREATURE: '크리쳐',
  AURA: '오라'
}

type SlotGroupId = 'armor' | 'weaponAccessory' | 'special' | 'accessory'

type SlotGroupConfig = Readonly<{
  id: SlotGroupId
  title: string
  isAccessory: boolean
  categories: readonly LabItemCategory[]
}>

export const SLOT_GROUPS: readonly SlotGroupConfig[] = [
  {
    id: 'armor',
    title: '방어구',
    isAccessory: false,
    categories: ['SHOULDER', 'JACKET', 'PANTS', 'WAIST', 'SHOES']
  },
  {
    id: 'weaponAccessory',
    title: '무기, 악세서리',
    isAccessory: false,
    categories: ['WEAPON', 'WRIST', 'AMULET', 'RING']
  },
  {
    id: 'special',
    title: '특수장비',
    isAccessory: false,
    categories: ['SUPPORT', 'MAGIC_STON', 'EARRING']
  },
  {
    id: 'accessory',
    title: '칭호, 크리쳐, 오라',
    isAccessory: true,
    categories: ['TITLE', 'CREATURE', 'AURA']
  }
]

export function formatUnifiedGold(value: number): string {
  if (value < GOLD_ROUNDING_THRESHOLD) {
    return integer.format(value)
  }

  return goldText(Math.round(value / GOLD_ROUNDING_UNIT) * GOLD_ROUNDING_UNIT)
}

export function effectiveGoldOf(item: LabItem): number | null {
  if (item.cost) {
    return null
  }

  if (item.unitPrice === null && item.lastSale) {
    return item.lastSale.unitPrice
  }

  return item.unitPrice
}

function pickRepresentative(items: readonly LabItem[]): LabItem | undefined {
  if (items.length === 0) {
    return undefined
  }

  let cheapestListing: LabItem | undefined
  for (const item of items) {
    if (
      item.cost === null &&
      item.unitPrice !== null &&
      (cheapestListing === undefined || item.unitPrice < (cheapestListing.unitPrice ?? Infinity))
    ) {
      cheapestListing = item
    }
  }

  if (cheapestListing !== undefined) {
    return cheapestListing
  }

  let cheapestCurrency: LabItem | undefined
  for (const item of items) {
    if (item.cost === null) {
      continue
    }

    if (
      cheapestCurrency === undefined ||
      (item.cost.currencyName === cheapestCurrency.cost?.currencyName &&
        item.cost.count < cheapestCurrency.cost.count)
    ) {
      cheapestCurrency = item
    }
  }

  if (cheapestCurrency !== undefined) {
    return cheapestCurrency
  }

  let latestSale: LabItem | undefined
  for (const item of items) {
    if (item.lastSale === undefined) {
      continue
    }

    if (
      latestSale === undefined ||
      item.lastSale.soldDate > (latestSale.lastSale?.soldDate ?? '')
    ) {
      latestSale = item
    }
  }

  if (latestSale !== undefined) {
    return latestSale
  }

  return items[0]
}

export function summarizeCardStats(
  item: LabItem,
  role: EnchantRole
): { primary: string | null; secondary: string | null } {
  const card = item.tooltip?.card
  if (!card) {
    return { primary: null, secondary: null }
  }

  const rows = cardOptionRows(card, role).filter(
    ({ name }) => name !== '모험가 명성' && name !== '내구도'
  )
  const display = enchantLabelsForDisplay(rows, null, role)

  if (display.length === 0) {
    return { primary: null, secondary: null }
  }

  const emphasized = display.filter((option) => option.emphasized)
  const rest = display.filter((option) => !option.emphasized)

  if (emphasized.length > 0) {
    const primary = emphasized
      .slice(0, 2)
      .map((option) => option.label)
      .join(', ')
    const secondary = emphasized.length === 1 && rest.length > 0 ? rest[0].label : null

    return { primary, secondary }
  }

  const primary = display[0].label
  const secondary = display.length > 1 ? display[1].label : null

  return { primary, secondary }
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

type SlotChanges = Readonly<{ tier?: LabItemTier; itemName?: string; included?: boolean }>
export type QuoteChanges = Partial<Record<LabItemCategory, SlotChanges>>
export type CharacterSlotStatus = 'owned' | 'upgrade' | 'missing' | null

function statusOf(
  slot: EquippedSlot | undefined,
  tier: LabItemTier,
  selected: LabItem | undefined
): CharacterSlotStatus {
  if (!slot) {
    return 'missing'
  }

  if (slot.tier && LAB_ITEM_TIERS.indexOf(slot.tier) <= LAB_ITEM_TIERS.indexOf(tier)) {
    if (slot.singleElement && tier === slot.tier && selected && addsAllElements(selected)) {
      return 'upgrade'
    }

    if (
      slot.partial &&
      (tier === slot.tier || !selected || !hasStrongerEnchant(slot.partial, selected))
    ) {
      return 'upgrade'
    }

    return 'owned'
  }

  return 'upgrade'
}

export function quoteOptionsOf(
  groups: readonly LabItemGroup[],
  role: EnchantRole,
  comparison: CharacterComparison | null
) {
  const characterRole = comparison?.detail.card?.role
  const matchesRole = characterRole === role || (role === 'dealer' && characterRole === 'synergy')

  return SLOT_GROUPS.map((group) => {
    const slots = group.categories.map((category) => {
      const options = groups.filter(
        (item) => item.category === category && (item.role === role || item.role === 'all')
      )
      const characterSlot = comparison
        ? equippedSlotOf(comparison, category, options, role)
        : undefined

      const choices = options.map(({ tier, items }) => {
        const available =
          comparison &&
          matchesRole &&
          !isEnchantCategory(category) &&
          statusOf(characterSlot, tier, undefined) !== 'owned'
            ? items.filter((item) => slotItemOption(comparison.slotItems, category, item))
            : items
        const representative = pickRepresentative(available.length ? available : items)

        return { tier, items, representative }
      })

      return { category, options: choices, characterSlot, comparing: comparison !== null }
    })

    return { group, slots }
  })
}

type QuoteOptions = ReturnType<typeof quoteOptionsOf>

export function quoteOf(options: QuoteOptions, preset: LabItemTier, changes: QuoteChanges = {}) {
  const currencies = new Map<string, number>()
  const counts = { owned: 0, upgrade: 0, missing: 0 }
  let includedCount = 0
  let enchantGold = 0
  let accessoryGold = 0
  let customized = false
  const sections = options.map(({ group, slots }) => {
    let subtotal = 0
    const rows = slots.map(({ category, options, characterSlot, comparing }) => {
      const change = changes[category]
      const tier = change?.tier ?? preset
      const choice = options.find((option) => option.tier === tier)
      const candidates = choice?.items ?? []
      const representative = choice?.representative
      const selected =
        candidates.find((item) => item.itemName === change?.itemName) ?? representative
      const characterStatus = comparing ? statusOf(characterSlot, tier, selected) : null
      const defaultIncluded = selected !== undefined && characterStatus !== 'owned'
      const included = selected !== undefined && (change?.included ?? defaultIncluded)
      if (tier !== preset || selected !== representative || included !== defaultIncluded) {
        customized = true
      }

      if (selected && characterStatus) {
        counts[characterStatus] += 1
      }

      if (selected && included) {
        includedCount += 1
        subtotal += effectiveGoldOf(selected) ?? 0
        if (selected.cost) {
          const { currencyName, count } = selected.cost
          currencies.set(currencyName, (currencies.get(currencyName) ?? 0) + count)
        }
      }

      return {
        category,
        tier,
        overridden: tier !== preset,
        candidates,
        selected,
        included,
        defaultIncluded,
        characterSlot,
        characterStatus
      }
    })

    if (group.isAccessory) {
      accessoryGold += subtotal
    } else {
      enchantGold += subtotal
    }

    return { group, rows, subtotal }
  })

  return {
    sections,
    counts,
    customized,
    includedCount,
    enchantGold,
    accessoryGold,
    totalGold: enchantGold + accessoryGold,
    currencies: Array.from(currencies.entries())
  }
}

export type QuoteSection = ReturnType<typeof quoteOf>['sections'][number]
export type ResolvedSlot = QuoteSection['rows'][number]

export function presetComparisonSections(
  sections: readonly QuoteSection[],
  includeAllEnchants: boolean
): readonly QuoteSection[] {
  if (!includeAllEnchants) {
    return sections
  }

  return sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) =>
      isEnchantCategory(row.category) && row.selected ? { ...row, included: true } : row
    )
  }))
}
