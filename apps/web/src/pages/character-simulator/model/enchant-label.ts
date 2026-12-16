import { displayStatusOf, type EnchantDisplayStatus } from '@dfragon/lib/enchant-grades'
import {
  buffSkillLevel,
  enchantLabelsForDisplay,
  type EnchantOption,
  type EnchantRole,
  type EnchantStats
} from '#entities/character'

export function optionEnchantLabels(
  { display, skillLevel }: { display: readonly EnchantDisplayStatus[]; skillLevel: number | null },
  role: EnchantRole
): EnchantOption[] {
  return enchantLabelsForDisplay(display, skillLevel, role)
}

export function equippedEnchantLabels(
  enchant: EnchantStats | null,
  role: EnchantRole
): EnchantOption[] {
  const status = (enchant?.status ?? []).flatMap(({ name, value }) => {
    if (name == null || value == null) {
      return []
    }

    return [{ name, value }]
  })

  return enchantLabelsForDisplay(displayStatusOf({ status }), buffSkillLevel(enchant), role)
}
