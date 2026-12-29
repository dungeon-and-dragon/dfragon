import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import type { SkillDescription } from '#pages/character-simulator/api/useSkillDescriptions'
import { MISSING_VALUE } from '#shared/lib/missing-value'

const VALUE_PLACEHOLDER = /\{(value\d+)\}/g

const number = numberFormatter({ maximumFractionDigits: 3 })

export type SkillDescriptionAtLevel = Readonly<{
  level: number
  cooldown: string | null
  mp: string | null
  effect: string | null
}>

function valueText(value: number | string): string {
  if (typeof value === 'number') {
    return number.format(value)
  }

  return formatNumber(value)
}

export function skillDescriptionAt(
  { effect, levels }: SkillDescription,
  level: number
): SkillDescriptionAtLevel | null {
  const shown = levels.findLast((row) => row.level <= level) ?? levels[0]

  if (shown === undefined) {
    return null
  }

  const { values } = shown
  const cooldown = shown.cooldown !== null ? `${number.format(shown.cooldown)}초` : null
  const mp = shown.mp !== null ? number.format(shown.mp) : null
  const filledEffect =
    effect !== null
      ? effect.replace(VALUE_PLACEHOLDER, (_placeholder, key: string) =>
          valueText(values[key] ?? MISSING_VALUE)
        )
      : null

  return { level: shown.level, cooldown, mp, effect: filledEffect }
}
