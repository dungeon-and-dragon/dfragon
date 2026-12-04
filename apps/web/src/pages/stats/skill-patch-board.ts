import { PATCH_SKILL_DATES } from '@dfragon/lib/patch-skills'
import type { SkillIconImage, SkillWindow } from '#entities/catalog'
import { adoptedCountOf, SKILL_STATS_MIN_SAMPLE, type SkillStats } from '#entities/ranking'
import { type PointChange, pointChangeOf } from '#shared/lib/point-change'
import type { SortDirection } from '#shared/ui/SortableHeading'
import { shareOf } from './set-stats-bars'
import { isEnhancedEnough } from './skill-stats-board'

export const SKILL_PATCH_DATES = PATCH_SKILL_DATES

export type SkillPatchRow = Readonly<{
  name: string
  icon: SkillIconImage | null
  requiredLevel: number | null
  before: number
  after: number
  change: PointChange
}>

type BranchNames = readonly [string, string]

const ENHANCEMENT_NAMES: BranchNames = ['데미지 증가', '쿨타임 감소']

export type PatchRate = Readonly<{ before: number; after: number; change: PointChange }>

export type SkillPatchUpgrade = Readonly<{
  name: string
  icon: SkillIconImage | null
  requiredLevel: number | null
  rates: readonly [PatchRate, PatchRate]
  branchNames: BranchNames | null
}>

export type SkillPatchBoard =
  | Readonly<{ status: 'no-after' }>
  | Readonly<{ status: 'few-samples' }>
  | Readonly<{
      status: 'rates'
      skills: readonly SkillPatchRow[]
      evolutions: readonly SkillPatchUpgrade[]
      enhancements: readonly SkillPatchUpgrade[]
    }>

type PlacedIcon = Readonly<{
  icon: SkillIconImage
  requiredLevel: number | null
  evolutionNames: BranchNames | null
  order: number
}>

type Upgrades = SkillStats['evolutions']

export function roundShare(share: number): number {
  return Math.round(share * 10) / 10
}

export function shownShare(count: number, total: number): number {
  return roundShare(shareOf(count, total))
}

function placedIconsOf(skillWindow: SkillWindow): ReadonlyMap<string, PlacedIcon> {
  const placed = skillWindow.icons.toSorted(
    (left, right) => left.row - right.row || left.col - right.col
  )

  return new Map(
    placed.map(({ name, icon, requiredLevel, evolutionNames }, order) => [
      name,
      { icon, requiredLevel, evolutionNames, order }
    ])
  )
}

function learnedByNameOf(stats: SkillStats): ReadonlyMap<string, number> {
  return new Map(stats.skills.map(({ name, learned }) => [name, learned]))
}

function skillRowsOf(
  before: SkillStats,
  after: SkillStats,
  icons: ReadonlyMap<string, PlacedIcon>,
  hidden: ReadonlySet<string>
): SkillPatchRow[] {
  const beforeByName = new Map(before.skills.map((skill) => [skill.name, skill]))
  const afterByName = new Map(after.skills.map((skill) => [skill.name, skill]))
  const names = [...new Set([...beforeByName.keys(), ...afterByName.keys()])].filter(
    (name) => !hidden.has(name)
  )

  const rows = names.map((name) => {
    const beforeSkill = beforeByName.get(name)
    const afterSkill = afterByName.get(name)
    const beforeAdopted = beforeSkill !== undefined ? adoptedCountOf(beforeSkill.levels) : 0
    const afterAdopted = afterSkill !== undefined ? adoptedCountOf(afterSkill.levels) : 0
    const beforeShare = shownShare(beforeAdopted, before.sampleSize)
    const afterShare = shownShare(afterAdopted, after.sampleSize)
    const change = pointChangeOf(afterShare - beforeShare)
    const placed = icons.get(name)
    const icon = placed?.icon ?? null
    const requiredLevel = placed?.requiredLevel ?? null

    return { name, icon, requiredLevel, before: beforeShare, after: afterShare, change }
  })

  return rows.toSorted(
    (left, right) =>
      right.change.points - left.change.points ||
      (right.requiredLevel ?? 0) - (left.requiredLevel ?? 0)
  )
}

export type SkillPatchSortKey = 'requiredLevel' | 'before' | 'after' | 'change'

export type SkillPatchSort = Readonly<{ key: SkillPatchSortKey; direction: SortDirection }>

// 같은 열을 누를 때마다 내림차순, 오름차순, 정렬 없음 순서로 바꾼다(저장소 소유자 요청 2026-12-04).
export function nextSkillPatchSort(
  sort: SkillPatchSort | null,
  key: SkillPatchSortKey
): SkillPatchSort | null {
  if (sort?.key !== key) {
    return { key, direction: 'descending' }
  }

  if (sort.direction === 'descending') {
    return { key, direction: 'ascending' }
  }

  return null
}

function sortValueOf(row: SkillPatchRow, key: SkillPatchSortKey): number | null {
  switch (key) {
    case 'requiredLevel':
      return row.requiredLevel
    case 'before':
      return row.before
    case 'after':
      return row.after
    case 'change':
      return row.change.points
  }
}

// 값이 같은 행은 기본 순서를 지키고, 습득 레벨이 없는 스킬은 방향과 관계없이 맨 뒤에 둔다.
export function sortSkillPatchRows(
  rows: readonly SkillPatchRow[],
  sort: SkillPatchSort | null
): readonly SkillPatchRow[] {
  if (sort === null) {
    return rows
  }

  const sign = sort.direction === 'descending' ? -1 : 1

  return rows.toSorted((left, right) => {
    const leftValue = sortValueOf(left, sort.key)
    const rightValue = sortValueOf(right, sort.key)

    if (leftValue === null || rightValue === null) {
      return Number(leftValue === null) - Number(rightValue === null)
    }

    return sign * (leftValue - rightValue)
  })
}

export function patchRateOf(before: number, after: number): PatchRate {
  const change = pointChangeOf(after - before)

  return { before, after, change }
}

type BranchNamesOf = (placed: PlacedIcon | undefined) => BranchNames | null

function evolutionNamesOf(placed: PlacedIcon | undefined): BranchNames | null {
  if (placed === undefined) {
    return null
  }

  return placed.evolutionNames
}

function enhancementNamesOf(): BranchNames {
  return ENHANCEMENT_NAMES
}

function upgradeRowsOf(
  before: Upgrades,
  after: Upgrades,
  learned: Readonly<{ before: ReadonlyMap<string, number>; after: ReadonlyMap<string, number> }>,
  icons: ReadonlyMap<string, PlacedIcon>,
  branchNamesOf: BranchNamesOf
): SkillPatchUpgrade[] {
  const beforeByName = new Map(before.map((upgrade) => [upgrade.name, upgrade]))
  const afterByName = new Map(after.map((upgrade) => [upgrade.name, upgrade]))
  const names = new Set([...beforeByName.keys(), ...afterByName.keys()])

  const rows = [...names].map((name) => {
    const beforeUpgrade = beforeByName.get(name)
    const afterUpgrade = afterByName.get(name)
    const beforeLearned = learned.before.get(name) ?? 0
    const afterLearned = learned.after.get(name) ?? 0
    const rates = [
      patchRateOf(
        shownShare(beforeUpgrade?.type1 ?? 0, beforeLearned),
        shownShare(afterUpgrade?.type1 ?? 0, afterLearned)
      ),
      patchRateOf(
        shownShare(beforeUpgrade?.type2 ?? 0, beforeLearned),
        shownShare(afterUpgrade?.type2 ?? 0, afterLearned)
      )
    ] as const
    const placed = icons.get(name)
    const icon = placed?.icon ?? null
    const requiredLevel = placed?.requiredLevel ?? null
    const order = placed?.order ?? Number.POSITIVE_INFINITY
    const branchNames = branchNamesOf(placed)

    return { row: { name, icon, requiredLevel, rates, branchNames }, order }
  })

  return rows.toSorted((left, right) => left.order - right.order).map(({ row }) => row)
}

export function skillPatchBoardOf(
  before: SkillStats,
  after: SkillStats,
  skillWindow: SkillWindow,
  hidden: ReadonlySet<string>
): SkillPatchBoard {
  if (after.computedAt === null) {
    return { status: 'no-after' }
  }

  if (before.sampleSize < SKILL_STATS_MIN_SAMPLE || after.sampleSize < SKILL_STATS_MIN_SAMPLE) {
    return { status: 'few-samples' }
  }

  const icons = placedIconsOf(skillWindow)
  const learnedBefore = learnedByNameOf(before)
  const learnedAfter = learnedByNameOf(after)
  const learned = { before: learnedBefore, after: learnedAfter }
  const skills = skillRowsOf(before, after, icons, hidden)
  const evolutions = upgradeRowsOf(
    before.evolutions,
    after.evolutions,
    learned,
    icons,
    evolutionNamesOf
  )
  const enhancedNames = new Set(
    [
      ...before.enhancements.filter((upgrade) => isEnhancedEnough(upgrade, learned.before)),
      ...after.enhancements.filter((upgrade) => isEnhancedEnough(upgrade, learned.after))
    ].map(({ name }) => name)
  )
  const enhancements = upgradeRowsOf(
    before.enhancements.filter(({ name }) => enhancedNames.has(name)),
    after.enhancements.filter(({ name }) => enhancedNames.has(name)),
    learned,
    icons,
    enhancementNamesOf
  )

  return { status: 'rates', skills, evolutions, enhancements }
}
