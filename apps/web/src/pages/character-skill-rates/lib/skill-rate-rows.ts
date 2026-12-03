import type { LearnableSkillArt, SkillIconImage } from '#entities/catalog'
import type { SkillRateRow } from '#pages/character-skill-rates/api/useSkillRates'

export type SkillRateTableRow = SkillRateRow &
  Readonly<{ icon: SkillIconImage | null; spSpent: number | null; spEfficiency: number | null }>

export type SkillRateSort = 'requiredLevel' | 'coefficient' | 'perCooldown' | 'spEfficiency'

export type ValueTone = 'high' | 'low'

type ValueTiers = Readonly<{ high: number; low: number }>

// sp[i]는 i + 1번째 레벨의 SP이고, 배열보다 높은 레벨은 마지막 값을 쓴다.
export function spSpentOf(sp: readonly number[], learnedLevel: number): number {
  let spent = 0

  for (let level = 0; level < learnedLevel; level += 1) {
    spent += sp[Math.min(level, sp.length - 1)] ?? 0
  }

  return spent
}

function spEfficiencyOf(perCooldown: number | null, spSpent: number | null): number | null {
  if (perCooldown === null || spSpent === null || spSpent === 0) {
    return null
  }

  return perCooldown / spSpent
}

export function skillRateTableRowsOf(
  rows: readonly SkillRateRow[],
  artOf: (skillName: string) => LearnableSkillArt | null
): SkillRateTableRow[] {
  return rows.map((row) => {
    const art = artOf(row.name)
    const spSpent = art?.sp != null ? spSpentOf(art.sp, row.learnedLevel) : null
    const spEfficiency = spEfficiencyOf(row.perCooldown, spSpent)
    const icon = art?.icon ?? null

    return { ...row, icon, spSpent, spEfficiency }
  })
}

export function sortSkillRateRows(
  rows: readonly SkillRateTableRow[],
  sort: SkillRateSort
): SkillRateTableRow[] {
  if (sort === 'requiredLevel') {
    return rows.toSorted((left, right) => left.requiredLevel - right.requiredLevel)
  }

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
