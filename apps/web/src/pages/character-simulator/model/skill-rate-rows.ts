import { type LearnableSkillArt, type SkillIconImage, spSpentOf } from '#entities/catalog'
import type { SkillRateRow } from '#pages/character-simulator/api/useSkillRatesSimulation'

export type SkillRateTableRow = SkillRateRow &
  Readonly<{
    icon: SkillIconImage | null
    spSpent: number | null
    spEfficiency: number | null
    /** 지금 장비의 퍼쿨에 대한 바꾼 장비의 퍼쿨 비율에서 1을 뺀 값이고, 어느 쪽이든 퍼쿨이 없으면 null이다. */
    perCooldownChange: number | null
  }>

export type SkillRateSort = 'perCooldown' | 'perCooldownChange' | 'spEfficiency'

export type ValueTone = 'high' | 'low'

type ValueTiers = Readonly<{ high: number; low: number }>

function spEfficiencyOf(perCooldown: number | null, spSpent: number | null): number | null {
  if (perCooldown === null || spSpent === null || spSpent === 0) {
    return null
  }

  return perCooldown / spSpent
}

function changeOf(perCooldown: number | null, baseline: number | null | undefined): number | null {
  if (perCooldown === null || baseline == null || baseline === 0) {
    return null
  }

  return perCooldown / baseline - 1
}

export function skillRateTableRowsOf(
  rows: readonly SkillRateRow[],
  baselineRows: readonly SkillRateRow[],
  artOf: (skillName: string) => LearnableSkillArt | null
): SkillRateTableRow[] {
  const baselines = new Map(baselineRows.map((row) => [row.skillId, row.perCooldown]))

  return rows.map((row) => {
    const art = artOf(row.name)
    const spSpent = art?.sp != null ? spSpentOf(art.sp, row.learnedLevel) : null
    const spEfficiency = spEfficiencyOf(row.perCooldown, spSpent)
    const icon = art?.icon ?? null
    const perCooldownChange = changeOf(row.perCooldown, baselines.get(row.skillId))

    return { ...row, icon, spSpent, spEfficiency, perCooldownChange }
  })
}

export function sortSkillRateRows(
  rows: readonly SkillRateTableRow[],
  sort: SkillRateSort
): SkillRateTableRow[] {
  return rows.toSorted((left, right) => {
    const leftValue = left[sort]
    const rightValue = right[sort]

    if (leftValue === null || rightValue === null) {
      return Number(leftValue === null) - Number(rightValue === null)
    }

    return rightValue - leftValue
  })
}

// 값이 있는 행에서 위 1/4과 아래 1/4을 가른다. 행이 넷보다 적어도 맨 위와 맨 아래 한 행씩은 고른다.
export function valueTiersOf(values: readonly (number | null)[]): ValueTiers | null {
  const present = values.filter((value) => value !== null).toSorted((left, right) => left - right)

  if (present.length === 0) {
    return null
  }

  const count = Math.max(1, Math.floor(present.length / 4))
  const high = present[present.length - count] ?? 0
  const low = present[count - 1] ?? 0

  return { high, low }
}

export function valueToneOf(value: number | null, tiers: ValueTiers | null): ValueTone | null {
  if (value === null || tiers === null) {
    return null
  }

  if (value >= tiers.high) {
    return 'high'
  }

  if (value <= tiers.low) {
    return 'low'
  }

  return null
}
