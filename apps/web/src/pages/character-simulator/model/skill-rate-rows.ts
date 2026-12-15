import { type LearnableSkillArt, type SkillIconImage, spSpentOf } from '#entities/catalog'
import type {
  BossDamageRow,
  SkillRates,
  SkillRateRow,
  SkillRatesSimulation
} from '#pages/character-simulator/api/useSkillRatesSimulation'

export type SkillRateTableRow = SkillRateRow &
  Readonly<{
    icon: SkillIconImage | null
    spSpent: number | null
    spEfficiency: number | null
    /** 지금 장비의 퍼쿨에 대한 바꾼 장비의 퍼쿨 비율에서 1을 뺀 값이고, 어느 쪽이든 퍼쿨이 없으면 null이다. */
    perCooldownChange: number | null
    part: BossDamageRow | null
    split: boolean
    damageChange: number | null
  }>

export type SkillRateOfSkill = Readonly<{
  /** 장비로 오른 레벨이다. */
  bonus: number
  perCooldown: number | null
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

function breakdownForPart(row: SkillRateRow, part: BossDamageRow) {
  const breakdown = row.breakdown
  if (!breakdown) {
    return null
  }

  const automatic = part.kind === 'automatic'
  const attacks = breakdown.attacks.filter(({ repeatSeconds }) =>
    automatic ? repeatSeconds === part.seconds : repeatSeconds === undefined
  )
  if (attacks.length === 0) {
    return null
  }

  const cooldown =
    automatic && part.seconds !== null
      ? {
          baseName: '기준 시간',
          base: part.seconds,
          steps: [],
          seconds: part.seconds,
          divisor: part.seconds
        }
      : breakdown.cooldown

  return { ...breakdown, attacks, cooldown }
}

export function skillRateTableRowsOf(
  rates: SkillRates,
  baseline: SkillRates | null,
  artOf: (skillName: string) => LearnableSkillArt | null
): SkillRateTableRow[] {
  const baselines = new Map(baseline?.rows.map((row) => [row.skillId, row]))
  const boss = rates.bossDamage
  const original = baseline?.bossDamage
  const comparable =
    boss && original && boss.name === original.name && boss.maxHp === original.maxHp
  const before = Map.groupBy(original?.rows ?? [], (row) => row.skillId)
  const parts = Map.groupBy(boss?.rows ?? [], (row) => row.skillId)

  return rates.rows.flatMap((row) => {
    const art = artOf(row.name)
    const spSpent = art?.sp != null ? spSpentOf(art.sp, row.learnedLevel) : null
    const icon = art?.icon ?? null
    const baselineRow = baselines.get(row.skillId)
    const currentParts = parts.get(row.skillId) ?? []
    const baselineParts = before.get(row.skillId) ?? []
    const split = currentParts.length > 1

    return (currentParts.length > 0 ? currentParts : [null]).map((part) => {
      const previous = baselineParts.find((entry) => entry.kind === part?.kind)
      const perCooldown = part && split ? part.perCooldown : row.perCooldown
      const beforeRate =
        split || (part && baselineParts.length > 0)
          ? previous?.perCooldown
          : baselineRow?.perCooldown
      const perCooldownChange = changeOf(perCooldown, beforeRate)
      const damageChange = comparable && part ? changeOf(part.damage, previous?.damage) : null
      const spEfficiency = spEfficiencyOf(perCooldown, spSpent)
      const breakdown = part && split ? breakdownForPart(row, part) : row.breakdown
      const coefficient = part && split ? part.coefficient : row.coefficient

      return {
        ...row,
        part,
        split,
        icon,
        spSpent,
        spEfficiency,
        perCooldown,
        perCooldownChange,
        damageChange,
        coefficient,
        breakdown
      }
    })
  })
}

// 스킬 창은 묶음의 스킬이라 응답 행과 이름으로 잇는다. 패시브처럼 표에 행이 없는 스킬은 빠진다. 바꾼 값으로 계산하지 못하면
// 착용 상태의 퍼쿨과 장비 추가 레벨이 바꾼 레벨에 섞이지 않게 비운다.
export function skillRatesByName(
  skillRates: SkillRatesSimulation | null
): ReadonlyMap<string, SkillRateOfSkill> {
  const shown = skillRates?.simulated ?? null

  if (shown === null) {
    return new Map()
  }

  const baselines = new Map(
    (skillRates?.baseline?.rows ?? []).map((row) => [row.skillId, row.perCooldown])
  )

  return new Map(
    shown.rows.map((row) => {
      const bonus = Math.max(0, row.level - row.learnedLevel)
      const perCooldownChange = changeOf(row.perCooldown, baselines.get(row.skillId))

      return [row.name, { bonus, perCooldown: row.perCooldown, perCooldownChange }]
    })
  )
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
