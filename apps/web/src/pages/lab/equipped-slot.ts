import { displayStatusOf, type EnchantDisplayStatus } from '@dfragon/lib/enchant-grades'
import { buffSkillLevel, enchantGroup, type EnchantRole } from '@dfragon/lib/enchant-options'
import {
  isEnchantCategory,
  isSameLabItem,
  type LabItemCategory,
  type LabItemTier
} from '@dfragon/lib/lab-items'
import { enchantLabelsForDisplay, type CharacterDetailView } from '#entities/character'
import type { EnchantOptions, LabEnchantOption } from '#entities/item'
import type { LabItem, LabItemGroup } from './api/useLabItems'

export type EquippedSlot = Readonly<{ currentLabel: string; tier: LabItemTier | undefined }>

export type CharacterComparison = Readonly<{
  detail: CharacterDetailView
  slots: EnchantOptions['slots']
  slotItems: EnchantOptions['slotItems']
}>

const SINGLE_ELEMENT = '단일 속성 강화'
const ALL_ELEMENTS = '모든 속성 강화'

function matchesEnchant(
  item: LabItem,
  option: LabEnchantOption,
  display: readonly EnchantDisplayStatus[],
  role: EnchantRole
): boolean {
  const linked = option.cards.some(
    (card) => card.itemId === item.itemId && card.itemName === item.itemName
  )
  if (!linked) {
    return false
  }

  // 선택형 보주와 모든 속성 강화 카드는 옵션 응답에서 한 묶음이므로 원래 보주를 확인한다.
  const stage = item.tooltip?.card?.enchants.toSorted((a, b) => b.upgrade - a.upgrade)[0]
  const single = stage?.status.find(({ name }) => name === SINGLE_ELEMENT)
  const current = display.map((stat) => {
    if (
      single &&
      stat.name !== ALL_ELEMENTS &&
      enchantGroup(stat.name) === ALL_ELEMENTS &&
      Number(single.value) === Number(stat.value)
    ) {
      return { name: ALL_ELEMENTS, value: stat.value }
    }

    return stat
  })
  const equipped = enchantLabelsForDisplay(current, null, role)
    .map(({ label }) => label)
    .sort()
  const target = enchantLabelsForDisplay(option.display, null, role)
    .map(({ label }) => label)
    .sort()

  return (
    target.length === equipped.length && target.every((label, index) => label === equipped[index])
  )
}

export function equippedSlotOf(
  { detail, slots, slotItems }: CharacterComparison,
  category: LabItemCategory,
  groups: readonly LabItemGroup[],
  role: EnchantRole
): EquippedSlot | undefined {
  const equipment = detail.equipment.equipment.find(({ slotId }) => slotId === category)
  if (isEnchantCategory(category)) {
    const enchant = equipment?.enchant
    if (!enchant) {
      return undefined
    }
    const status = enchant.status.flatMap(({ name, value }) =>
      name != null && value != null ? [{ name, value }] : []
    )
    const display = displayStatusOf({ status: status.filter(({ name }) => name !== '모험가 명성') })
    const level = buffSkillLevel(enchant)
    const labels = enchantLabelsForDisplay(display, level, role).map(({ label }) => label)
    if (!labels.length) {
      return undefined
    }

    const slot = slots.find((candidate) => candidate.slotId === category && candidate.role === role)
    const options =
      slot?.tiers.flatMap((tier) => tier.options).filter((option) => option.skillLevel === level) ??
      []
    const matched = groups.find(({ items }) =>
      items.some((item) => options.some((option) => matchesEnchant(item, option, display, role)))
    )

    return { currentLabel: labels.join(', '), tier: matched?.tier }
  }

  const worn = {
    CREATURE: detail.creature,
    AURA: detail.avatar.find(({ slotId }) => slotId === 'AURORA'),
    TITLE: equipment
  }[category]
  if (!worn?.itemName && !worn?.itemId) {
    return undefined
  }

  const slotItemCategory = {
    CREATURE: 'creature',
    AURA: 'aura',
    TITLE: 'title'
  }[category]

  const slotItemCards =
    slotItems
      .find((entry) => entry.category === slotItemCategory)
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
