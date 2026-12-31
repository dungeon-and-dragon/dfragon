import { displayStatusOf } from '@dfragon/lib/enchant-grades'
import {
  BUFF_PASSIVE_SKILL,
  buffSkillLevel,
  enchantGroup,
  type EnchantRole
} from '@dfragon/lib/enchant-options'
import { isEnchantCategory, type LabItemCategory } from '@dfragon/lib/lab-items'
import type { LabEnchantOption } from '#entities/item'
import type { LabItem } from './api/useLabItems'
import type { QuoteSection } from './enchant-quote'
import type { CharacterComparison } from './equipped-slot'

const ALL_ELEMENTS = '모든 속성 강화'
const SINGLE_ELEMENT = '단일 속성 강화'

export function findEnchantOption(
  slots: CharacterComparison['slots'],
  role: EnchantRole,
  category: LabItemCategory,
  item: LabItem
): LabEnchantOption | undefined {
  const slot = slots.find(({ slotId, role: slotRole }) => slotId === category && slotRole === role)

  return slot?.tiers
    .flatMap(({ options }) => options)
    .find(({ cards }) =>
      cards.some(({ itemId, itemName }) => itemId === item.itemId && itemName === item.itemName)
    )
}

function isOnlySingleElement(name: string): boolean {
  return name === SINGLE_ELEMENT || (name !== ALL_ELEMENTS && enchantGroup(name) === ALL_ELEMENTS)
}

export function enchantStats(
  sections: readonly QuoteSection[],
  role: EnchantRole,
  slots: CharacterComparison['slots']
) {
  let finalDamageMultiplier = 1
  let allElements = 0
  let amplification = 0
  let passive = 0
  let allStats = 0
  let count = 0
  let complete = true

  for (const { rows } of sections) {
    for (const { selected, category } of rows) {
      if (!selected || !isEnchantCategory(category)) {
        continue
      }

      const option = findEnchantOption(slots, role, category, selected)
      const stage = selected.tooltip?.card?.enchants.toSorted((a, b) => b.upgrade - a.upgrade)[0]
      count += 1
      if (!option && !stage) {
        complete = false
        continue
      }
      const display = option?.display ?? (stage ? displayStatusOf(stage) : [])
      const skillLevel = option ? option.skillLevel : buffSkillLevel(stage ?? null)
      // 옵션 API는 단일 속성 선택 상자를 모든 속성 강화 카드와 묶는다.
      const singleElement =
        stage?.status.some(({ name }) => isOnlySingleElement(name)) &&
        !stage.status.some(({ name }) => name === ALL_ELEMENTS)

      passive += skillLevel ?? 0
      for (const { name, value } of display) {
        const amount = typeof value === 'number' ? value : Number.parseFloat(value)
        if (!Number.isFinite(amount)) {
          continue
        }

        switch (name) {
          case '최종 데미지 증가':
            finalDamageMultiplier *= 1 + amount / 100
            break
          case ALL_ELEMENTS:
            allElements += singleElement ? 0 : amount
            break
          case '공격력 증폭':
            amplification += amount
            break
          case BUFF_PASSIVE_SKILL:
            passive += skillLevel === null ? amount : 0
            break
          case '올스탯':
            allStats += amount
            break
        }
      }
    }
  }

  return {
    finalDamage: (finalDamageMultiplier - 1) * 100,
    allElements,
    amplification,
    passive,
    allStats,
    count,
    complete
  }
}
