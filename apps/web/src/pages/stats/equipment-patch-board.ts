import type { OathUpgradeChoice } from '#entities/character'
import {
  currentSeasonWeapons,
  equipmentSetShortName,
  type ItemStats,
  oathSetShortName,
  SKILL_STATS_MIN_SAMPLE,
  type SetStats,
  WEAPON_SLOT
} from '#entities/ranking'
import { type PointChange, pointChangeOf } from '#shared/lib/point-change'
import { SKILL_LEVEL_SERIES, skillLevelChart } from './item-stats-bars'
import { type OathUpgradeGroup, oathUpgradeGroupsOf } from './oath-upgrade-bars'
import { type PatchRate, patchRateOf, roundShare, shownShare } from './skill-patch-board'

export type EquipmentPatchRow = Readonly<{
  key: string
  name: string
  itemId: string | null
  before: number
  after: number
  change: PointChange
}>

export type EquipmentPatchTable = Readonly<{ rows: readonly EquipmentPatchRow[]; max: number }>

export type LevelPatchGroup = Readonly<{
  slotId: string
  name: string
  levels: readonly Readonly<{ level: number; rate: PatchRate }>[]
}>

export type OathUpgradePatchChoice = Readonly<{ key: string; name: string; rate: PatchRate }>

export type OathUpgradePatchGroup = Readonly<{
  key: string
  steps: readonly Readonly<{
    step: number
    name: string
    choices: readonly OathUpgradePatchChoice[]
  }>[]
}>

export type EquipmentPatchBoard =
  | Readonly<{ status: 'no-after' }>
  | Readonly<{ status: 'few-samples' }>
  | Readonly<{
      status: 'rates'
      equipmentSets: EquipmentPatchTable
      oathSets: EquipmentPatchTable
      weapons: EquipmentPatchTable
      levels: readonly LevelPatchGroup[]
      oathUpgrades: readonly OathUpgradePatchGroup[]
    }>

export type EquipmentSnapshot = Readonly<{ items: ItemStats; sets: SetStats }>

type Counted = Readonly<{ key: string; name: string; itemId: string | null; count: number }>

type CountedSide = Readonly<{ counts: readonly Counted[]; total: number }>

function patchRowsOf(before: CountedSide, after: CountedSide): EquipmentPatchRow[] {
  const beforeByKey = new Map(before.counts.map((counted) => [counted.key, counted]))
  const afterByKey = new Map(after.counts.map((counted) => [counted.key, counted]))
  const keys = new Set([...beforeByKey.keys(), ...afterByKey.keys()])

  const rows = [...keys].map((key) => {
    const beforeCounted = beforeByKey.get(key)
    const afterCounted = afterByKey.get(key)
    const { name, itemId } = (afterCounted ?? beforeCounted)!
    const beforeShare = shownShare(beforeCounted?.count ?? 0, before.total)
    const afterShare = shownShare(afterCounted?.count ?? 0, after.total)
    const change = pointChangeOf(afterShare - beforeShare)

    return { key, name, itemId, before: beforeShare, after: afterShare, change }
  })

  return rows.toSorted(
    (left, right) =>
      Math.abs(right.change.points) - Math.abs(left.change.points) || right.after - left.after
  )
}

function patchTableOf(rows: readonly EquipmentPatchRow[]): EquipmentPatchTable {
  const max = Math.max(0, ...rows.flatMap(({ before, after }) => [before, after]))

  return { rows, max }
}

function equipmentSetsOf({ sets }: EquipmentSnapshot): CountedSide {
  const counts = sets.equipmentSets.map(({ setId, name, count }) => {
    const key = String(setId)
    const shortName = equipmentSetShortName(setId, name)

    return { key, name: shortName, itemId: null, count }
  })

  return { counts, total: sets.sampleSize }
}

function oathSetsOf({ sets }: EquipmentSnapshot): CountedSide {
  const counts = sets.oathSets.map(({ setId, name, count }) => {
    const key = String(setId)
    const shortName = oathSetShortName(name)

    return { key, name: shortName, itemId: null, count }
  })

  return { counts, total: sets.sampleSize }
}

function weaponsOf({ items }: EquipmentSnapshot): CountedSide {
  const weapons = items.slots.find(({ slotId }) => slotId === WEAPON_SLOT)?.items ?? []
  // 합친 무기의 itemId는 그 날짜에 접두사 없는 무기가 있는지에 따라 달라, 두 날짜를 합친 기준인 이름과 종류로 잇는다.
  const counts = currentSeasonWeapons(weapons).map(({ itemId, name, typeDetail, count }) => ({
    key: JSON.stringify([name, typeDetail]),
    name,
    itemId,
    count
  }))

  return { counts, total: items.sampleSize }
}

function isShown({ before, after }: Readonly<{ before: number; after: number }>): boolean {
  return before > 0 || after > 0
}

function levelSharesOf(items: ItemStats): ReadonlyMap<string, ReadonlyMap<number, number>> {
  const chart = skillLevelChart(items, SKILL_LEVEL_SERIES)
  const levels = chart.x.map(({ key }) => Number(key))

  return new Map(
    chart.bars.map(({ key, values }) => [
      key,
      new Map(levels.map((level, index) => [level, values[index]!]))
    ])
  )
}

function levelGroupsOf(before: ItemStats, after: ItemStats): LevelPatchGroup[] {
  const beforeShares = levelSharesOf(before)
  const afterShares = levelSharesOf(after)

  return SKILL_LEVEL_SERIES.flatMap(({ slotId, name }) => {
    const beforeByLevel = beforeShares.get(slotId) ?? new Map<number, number>()
    const afterByLevel = afterShares.get(slotId) ?? new Map<number, number>()
    const levels = [...new Set([...beforeByLevel.keys(), ...afterByLevel.keys()])]
      .toSorted((left, right) => left - right)
      .map((level) => {
        const beforeRate = roundShare(beforeByLevel.get(level) ?? 0)
        const afterRate = roundShare(afterByLevel.get(level) ?? 0)
        const rate = patchRateOf(beforeRate, afterRate)

        return { level, rate }
      })
      .filter(({ rate }) => isShown(rate))

    if (levels.length === 0) {
      return []
    }

    return [{ slotId, name, levels }]
  })
}

// 서약 포인트를 고른 비율은 보이지 않는다(저장소 소유자 요청 2026-12-04).
const HIDDEN_CHOICE: OathUpgradeChoice = 'oathPoint'

type StepShares = ReadonlyMap<string, number>

function stepSharesOf(groups: readonly OathUpgradeGroup[]): ReadonlyMap<number, StepShares> {
  return new Map(
    groups.flatMap(({ steps }) =>
      steps.map(({ step, segments }) => {
        const total = segments.reduce((sum, { value }) => sum + value, 0)
        const shares = new Map(segments.map(({ key, value }) => [key, shownShare(value, total)]))

        return [step, shares] as const
      })
    )
  )
}

function oathUpgradeGroupsPatchOf(before: ItemStats, after: ItemStats): OathUpgradePatchGroup[] {
  const beforeGroups = oathUpgradeGroupsOf(before)
  const afterGroups = oathUpgradeGroupsOf(after)
  const beforeShares = stepSharesOf(beforeGroups)
  const afterShares = stepSharesOf(afterGroups)
  const groupKeys = [...new Set([...beforeGroups, ...afterGroups].map(({ key }) => key))].toSorted()

  return groupKeys.map((key) => {
    const groupSteps = [...beforeGroups, ...afterGroups].filter((group) => group.key === key)
    const shownChoices = groupSteps[0]!.legend.filter(({ key: choice }) => choice !== HIDDEN_CHOICE)
    const stepNames = new Map(groupSteps.flatMap(({ steps }) => steps.map((s) => [s.step, s.name])))
    const steps = [...stepNames]
      .toSorted(([left], [right]) => left - right)
      .map(([step, name]) => {
        const choices = shownChoices.map(({ key: choice, name: choiceName }) => {
          const beforeRate = beforeShares.get(step)?.get(choice) ?? 0
          const afterRate = afterShares.get(step)?.get(choice) ?? 0
          const rate = patchRateOf(beforeRate, afterRate)

          return { key: choice, name: choiceName, rate }
        })

        return { step, name, choices }
      })

    return { key, steps }
  })
}

function hasFewSamples({ items, sets }: EquipmentSnapshot): boolean {
  return items.sampleSize < SKILL_STATS_MIN_SAMPLE || sets.sampleSize < SKILL_STATS_MIN_SAMPLE
}

export function equipmentPatchBoardOf(
  before: EquipmentSnapshot,
  after: EquipmentSnapshot
): EquipmentPatchBoard {
  if (after.items.computedAt === null || after.sets.computedAt === null) {
    return { status: 'no-after' }
  }

  if (hasFewSamples(before) || hasFewSamples(after)) {
    return { status: 'few-samples' }
  }

  const equipmentSetRows = patchRowsOf(equipmentSetsOf(before), equipmentSetsOf(after))
  const equipmentSets = patchTableOf(equipmentSetRows)
  const oathSetRows = patchRowsOf(oathSetsOf(before), oathSetsOf(after))
  const oathSets = patchTableOf(oathSetRows)
  const weaponRows = patchRowsOf(weaponsOf(before), weaponsOf(after)).filter(isShown)
  const weapons = patchTableOf(weaponRows)
  const levels = levelGroupsOf(before.items, after.items)
  const oathUpgrades = oathUpgradeGroupsPatchOf(before.items, after.items)

  return { status: 'rates', equipmentSets, oathSets, weapons, levels, oathUpgrades }
}
