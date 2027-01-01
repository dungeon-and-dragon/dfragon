import { displayStatusOf, type EnchantDisplayStatus } from '@dfragon/lib/enchant-grades'
import {
  buffSkillLevel,
  enchantGroup,
  isEmphasizedEnchant,
  BUFF_PASSIVE_SKILL,
  type EnchantRole
} from '@dfragon/lib/enchant-options'
import {
  isEnchantCategory,
  isSameLabItem,
  type LabItemCategory,
  type LabItemTier
} from '@dfragon/lib/lab-items'
import { enchantLabelsForDisplay, type CharacterDetailView } from '#entities/character'
import type { EnchantOptions, LabEnchantOption } from '#entities/item'
import type { LabItem, LabItemGroup } from './api/useLabItems'

type EnchantValues = {
  display: readonly EnchantDisplayStatus[]
  skillLevel: number | null
}

export type EquippedSlot = Readonly<{
  currentLabel: string
  tier: LabItemTier | undefined
  singleElement?: boolean
  partial?: EnchantValues & { role: EnchantRole; options: readonly LabEnchantOption[] }
}>

export type CharacterComparison = Readonly<{
  detail: CharacterDetailView
  slots: EnchantOptions['slots']
  slotItems: EnchantOptions['slotItems']
}>

export const SLOT_ITEMS = { TITLE: 'title', CREATURE: 'creature', AURA: 'aura' } as const

export function slotItemOption(
  slotItems: CharacterComparison['slotItems'],
  category: keyof typeof SLOT_ITEMS,
  item: LabItem
) {
  const group = slotItems.find((entry) => entry.category === SLOT_ITEMS[category])

  return group?.tiers
    .flatMap((tier) => tier.options)
    .find(({ cards }) =>
      cards.some(({ itemId, itemName }) => itemId === item.itemId && itemName === item.itemName)
    )
}

const SINGLE_ELEMENT = '단일 속성 강화'
const ALL_ELEMENTS = '모든 속성 강화'

export function wornEnchantOf(detail: CharacterDetailView, category: LabItemCategory) {
  const enchant = detail.equipment.equipment.find(({ slotId }) => slotId === category)?.enchant
  if (!enchant) {
    return undefined
  }
  const status = enchant.status.flatMap(({ name, value }) =>
    name != null && name !== '모험가 명성' && value != null ? [{ name, value }] : []
  )

  return { display: displayStatusOf({ status }), skillLevel: buffSkillLevel(enchant) }
}

export function linkedOption(options: readonly LabEnchantOption[], item: LabItem) {
  return options.find(({ cards }) =>
    cards.some(({ itemId, itemName }) => itemId === item.itemId && itemName === item.itemName)
  )
}

function matchesEnchant(
  display: readonly EnchantDisplayStatus[],
  targetDisplay: readonly EnchantDisplayStatus[],
  role: EnchantRole,
  single: string | undefined
): boolean {
  const current = display.map((stat) => {
    if (
      single &&
      stat.name !== ALL_ELEMENTS &&
      enchantGroup(stat.name) === ALL_ELEMENTS &&
      Number(single) === Number(stat.value)
    ) {
      return { name: ALL_ELEMENTS, value: stat.value }
    }

    return stat
  })
  const equipped = enchantLabelsForDisplay(current, null, role)
    .map(({ label }) => label)
    .sort()
  const target = enchantLabelsForDisplay(targetDisplay, null, role)
    .map(({ label }) => label)
    .sort()

  return (
    target.length === equipped.length && target.every((label, index) => label === equipped[index])
  )
}

function stagesOf(item: LabItem) {
  const stages = item.tooltip?.card?.enchants ?? []

  return stages.toSorted((a, b) => b.upgrade - a.upgrade)
}

function stageValues(stage: ReturnType<typeof stagesOf>[number]): EnchantValues {
  const status = stage.status.filter(({ name }) => name !== '모험가 명성')

  return { display: displayStatusOf({ status }), skillLevel: buffSkillLevel(stage) }
}

function optionValues({ display, skillLevel }: EnchantValues, role?: EnchantRole) {
  const values = new Map<string, number>()
  for (const { name, value } of display) {
    if (!role || isEmphasizedEnchant(enchantGroup(name), role)) {
      values.set(name, Number.parseFloat(String(value)))
    }
  }
  if (role !== 'dealer' && skillLevel !== null) {
    values.set(BUFF_PASSIVE_SKILL, skillLevel)
  }

  return values
}

// 풀업 전에는 상위 카드라도 실제 수치가 더 낮을 수 있다. 핵심 옵션이 서로 엇갈리면 자동 제외하지 않는다.
export function hasStrongerEnchant(current: NonNullable<EquippedSlot['partial']>, item: LabItem) {
  const candidate = linkedOption(current.options, item)
  if (!candidate) {
    return false
  }
  const worn = optionValues(current, current.role)
  const next = optionValues(candidate, current.role)
  if ([...next].some(([name, value]) => (worn.get(name) ?? 0) < value)) {
    return false
  }

  if ([...worn].some(([name, value]) => value > (next.get(name) ?? 0))) {
    return true
  }

  // 핵심 옵션이 같으면 부가 옵션까지 모두 유지되는 경우에만 교체를 생략한다.
  const allWorn = optionValues(current)
  const allNext = optionValues(candidate)

  return (
    allNext.size > 0 && [...allNext].every(([name, value]) => (allWorn.get(name) ?? 0) >= value)
  )
}

export function addsAllElements(item: LabItem): boolean {
  return stagesOf(item)[0]?.status.some(({ name }) => name === ALL_ELEMENTS) === true
}

export function equippedSlotOf(
  { detail, slots, slotItems }: CharacterComparison,
  category: LabItemCategory,
  groups: readonly LabItemGroup[],
  role: EnchantRole
): EquippedSlot | undefined {
  if (isEnchantCategory(category)) {
    const current = wornEnchantOf(detail, category)
    if (!current) {
      return undefined
    }
    const { display, skillLevel } = current
    const labels = enchantLabelsForDisplay(display, skillLevel, role).map(({ label }) => label)
    if (!labels.length) {
      return undefined
    }

    const currentLabel = labels.join(', ')
    const slot = slots.find((candidate) => candidate.slotId === category && candidate.role === role)
    const options = slot?.tiers.flatMap((tier) => tier.options) ?? []
    let partialTier: LabItemTier | undefined
    for (const { tier, items } of groups) {
      for (const item of items) {
        const [highest, ...lower] = stagesOf(item)
        const single = highest?.status.find(({ name }) => name === SINGLE_ELEMENT)?.value
        const option = linkedOption(options, item)
        if (!option) {
          continue
        }

        if (
          option.skillLevel === skillLevel &&
          matchesEnchant(display, option.display, role, single)
        ) {
          const singleElement = display.some(
            ({ name }) => name !== ALL_ELEMENTS && enchantGroup(name) === ALL_ELEMENTS
          )

          return { currentLabel, tier, singleElement }
        }
        for (const stage of lower) {
          const target = stageValues(stage)
          // 가격 목록에서 단계별 버프 스킬이 누락되면 해당 단계를 확정할 수 없다.
          if (option.skillLevel !== null && target.skillLevel === null) {
            continue
          }
          const singleValue = stage.status.find(({ name }) => name === SINGLE_ELEMENT)?.value
          if (
            target.skillLevel === skillLevel &&
            matchesEnchant(display, target.display, role, singleValue)
          ) {
            partialTier ??= tier
          }
        }
      }
    }
    if (partialTier) {
      return { currentLabel, tier: partialTier, partial: { ...current, role, options } }
    }

    return { currentLabel, tier: undefined }
  }

  const equipment = detail.equipment.equipment.find(({ slotId }) => slotId === category)
  const worn = {
    CREATURE: detail.creature,
    AURA: detail.avatar.find(({ slotId }) => slotId === 'AURORA'),
    TITLE: equipment
  }[category]
  if (!worn?.itemName && !worn?.itemId) {
    return undefined
  }

  const slotItemCards =
    slotItems
      .find((entry) => entry.category === SLOT_ITEMS[category])
      ?.tiers.flatMap((tier) => tier.options)
      .flatMap((option) => option.cards) ?? []

  const matched = groups.find(({ items }) =>
    items.some((item) => {
      if (worn.itemId !== null && item.itemId === worn.itemId) {
        return true
      }

      if (worn.itemName !== null && isSameLabItem(category, worn.itemName, item.itemName)) {
        return true
      }

      const linkedCards = slotItemCards.filter(
        (card) =>
          card.itemName === item.itemName || (card.itemId !== null && card.itemId === item.itemId)
      )

      return linkedCards.some(
        (card) =>
          (worn.itemId !== null && card.itemId === worn.itemId) ||
          (worn.itemName !== null && isSameLabItem(category, worn.itemName, card.gameItemName))
      )
    })
  )

  const currentLabel =
    worn.itemName ??
    matched?.items.find((item) => item.itemId === worn.itemId)?.itemName ??
    '장착 중'

  return { currentLabel, tier: matched?.tier }
}
