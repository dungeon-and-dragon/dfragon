import { formatNumber } from '@dfragon/lib/number-format'
import {
  PLATINUM_CATEGORIES,
  type PlatinumCategory,
  platinumLevelOf,
  platinumSlotItemsOf,
  platinumWeaponAvatarsOf
} from '@dfragon/lib/platinum-items'
import type { CharacterDetailView } from '#entities/character'
import { BEST_AVATAR_PRESET } from './simulator-avatar'
import {
  type SimulationBody,
  type SimulatorChanges,
  type SimulatorRow,
  simulatorReducer,
  slotItemChoiceOf
} from './simulator-draft'

/**
 * itemLevel은 레벨을 보내지 않았을 때 API가 쓰는 아이템의 레벨이고, original은 레벨을 고르지 않았을 때 쓸 레벨이다. 칭호나 크리쳐를
 * 다른 것으로 바꿔도 착용한 레벨을 유지하므로 둘이 다를 수 있다.
 */
export type SimulatorPlatinum = Readonly<{
  levels: readonly number[]
  itemLevel: number | null
  original: number | null
  value: number | null
}>

/** 레벨을 고를 수 없는 아이템은 null이다. */
export type SimulatorPlatinums = Readonly<Record<PlatinumCategory, SimulatorPlatinum | null>>

export const NO_PLATINUMS: SimulatorPlatinums = { title: null, creature: null, weaponAvatar: null }

const WEAPON_AVATAR_SLOT_ID = 'WEAPON'
const RARE = '레어'

function platinumOf(
  levels: readonly number[],
  itemLevel: number | null,
  wornLevel: number | null,
  chosen: number | null
): SimulatorPlatinum | null {
  if (levels.length === 0) {
    return null
  }

  const original = wornLevel !== null && levels.includes(wornLevel) ? wornLevel : itemLevel
  const value = chosen !== null && levels.includes(chosen) ? chosen : original

  return { levels, itemLevel, original, value }
}

function slotItemPlatinumOf(
  category: 'title' | 'creature',
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges
): SimulatorPlatinum | null {
  const row = rows.find(
    (candidate) => candidate.kind === 'slotItem' && candidate.slotItem.category === category
  )

  if (row?.kind !== 'slotItem') {
    return null
  }

  const { slotItem } = row
  const chosenId = slotItemChoiceOf(slotItem, changes)
  const choice =
    chosenId !== slotItem.wornChoiceId
      ? slotItem.choices.find(({ id }) => id === chosenId)
      : undefined
  const itemName = choice?.name ?? slotItem.itemName
  const itemLevel = choice !== undefined ? choice.platinumLevel : slotItem.platinumLevel

  if (itemName === null || itemLevel === null) {
    return null
  }

  const levels = platinumSlotItemsOf(category, itemName).map(({ level }) => level)

  return platinumOf(levels, itemLevel, slotItem.platinumLevel, changes.platinumLevels[category])
}

function weaponAvatarPlatinumOf(
  { character, avatar }: CharacterDetailView,
  changes: SimulatorChanges
): SimulatorPlatinum | null {
  const worn = avatar.find(({ slotId }) => slotId === WEAPON_AVATAR_SLOT_ID)
  const rare = worn?.itemRarity === RARE || changes.avatarPreset === BEST_AVATAR_PRESET

  if (!rare || character.jobId === null) {
    return null
  }

  const levels = platinumWeaponAvatarsOf(character.jobId).map(({ level }) => level)
  const wornLevel = worn?.itemName != null ? platinumLevelOf(worn.itemName) : null

  return platinumOf(levels, wornLevel, wornLevel, changes.platinumLevels.weaponAvatar)
}

export function simulatorPlatinumsOf(
  detail: CharacterDetailView,
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges
): SimulatorPlatinums {
  const title = slotItemPlatinumOf('title', rows, changes)
  const creature = slotItemPlatinumOf('creature', rows, changes)
  const weaponAvatar = weaponAvatarPlatinumOf(detail, changes)

  return { title, creature, weaponAvatar }
}

export function platinumLevelChangeOf(
  platinum: SimulatorPlatinum | null,
  level: number | null
): number | null {
  if (platinum === null || level === platinum.original) {
    return null
  }

  return level
}

/** 아이템을 바꿔 고를 수 없게 된 레벨을 변경에서 지운다. */
export function withSelectablePlatinum(
  detail: CharacterDetailView,
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges,
  category: PlatinumCategory
): SimulatorChanges {
  const platinum = simulatorPlatinumsOf(detail, rows, changes)[category]
  const level = platinumLevelChangeOf(platinum, platinum?.value ?? null)

  return simulatorReducer(changes, { type: 'platinumLevel', category, level })
}

export function platinumRequestOf(
  platinums: SimulatorPlatinums
): Pick<SimulationBody, 'platinumLevels'> {
  const changed = PLATINUM_CATEGORIES.flatMap((category) => {
    const platinum = platinums[category]

    if (platinum === null || platinum.value === null || platinum.value === platinum.itemLevel) {
      return []
    }

    return [[category, platinum.value] as const]
  })

  if (changed.length === 0) {
    return {}
  }

  const platinumLevels = Object.fromEntries(changed)

  return { platinumLevels }
}

export function platinumLevelText(level: number): string {
  return `${formatNumber(level)}Lv`
}
