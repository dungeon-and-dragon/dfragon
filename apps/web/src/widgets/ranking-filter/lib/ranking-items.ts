import { formatNumber } from '@dfragon/lib/number-format'
import {
  type IsFilterChoicePublic,
  type ItemCount,
  type ItemStats,
  itemSlotName,
  mergePrefixedWeapons,
  SKILL_LEVEL_SLOTS,
  WEAPON_SLOT
} from '#entities/ranking'
import { ITEM_FILTER_LIMIT } from '#shared/config/ranking'
import type { SetChoice } from './ranking-sets'

export type UniqueItemGroup = Readonly<{
  slotId: string
  label: string
  choices: readonly SetChoice[]
}>

// label이 null인 묶음은 묶음 헤더 없이 보인다.
export type WeaponGroup = Readonly<{ label: string | null; choices: readonly SetChoice[] }>

export type ItemChoices = Readonly<{
  weaponNames: ReadonlyMap<string, string>
  weaponGroups: readonly WeaponGroup[]
  uniqueItems: ReadonlyMap<string, { slotId: string; name: string }>
  uniqueGroups: readonly UniqueItemGroup[]
}>

const NO_CHOICES: ItemChoices = {
  weaponNames: new Map(),
  weaponGroups: [],
  uniqueItems: new Map(),
  uniqueGroups: []
}

function choiceOf({ itemId, name }: ItemCount): SetChoice {
  return { value: itemId, label: name }
}

// 받은 순서대로 무기를 종류별로 묶는다. 종류는 처음 나온 순이고, 종류를 모르는 무기는 맨 끝이다.
function groupedByType(sorted: readonly ItemCount[]): WeaponGroup[] {
  const groups = new Map<string, SetChoice[]>()
  const unknown: SetChoice[] = []

  for (const weapon of sorted) {
    if (weapon.typeDetail === null) {
      unknown.push(choiceOf(weapon))
    } else {
      groups.set(weapon.typeDetail, [...(groups.get(weapon.typeDetail) ?? []), choiceOf(weapon)])
    }
  }

  const typed = [...groups].map(([label, choices]) => ({ label, choices }))

  if (unknown.length === 0) {
    return typed
  }

  return [...typed, { label: null, choices: unknown }]
}

function byCountDesc(a: { count: number }, b: { count: number }): number {
  return b.count - a.count
}

// 게임에서 계열마다 무기 종류를 늘어놓는 순서다. 한 직업은 자기 계열의 종류만 끼므로 계열 사이의 순서는 뜻이 없다.
const WEAPON_TYPE_ORDER: readonly string[] = [
  ...['소검', '도', '둔기', '대검', '광검'],
  ...['너클', '건틀릿', '클로', '권투글러브', '통파'],
  ...['리볼버', '자동권총', '머스켓', '핸드캐넌', '보우건'],
  ...['창', '봉', '로드', '스탭', '빗자루'],
  ...['십자가', '염주', '토템', '낫', '배틀액스'],
  ...['단검', '쌍검', '완드', '차크라 웨펀'],
  ...['장창', '미늘창', '광창', '투창'],
  ...['장도', '소태도', '중검', '코어블레이드'],
  ...['선현궁', '장궁', '크로스슈터', '에테리얼 보우', '컴파운드 보우'],
  '앵커'
]

function weaponTypeRank({ typeDetail }: ItemCount): number {
  const rank = WEAPON_TYPE_ORDER.findIndex((type) => type === typeDetail)

  if (rank === -1) {
    return WEAPON_TYPE_ORDER.length
  }

  return rank
}

function byWeaponType(a: ItemCount, b: ItemCount): number {
  return weaponTypeRank(a) - weaponTypeRank(b)
}

function weaponNameKey({ typeDetail, name }: ItemCount): string {
  return JSON.stringify([typeDetail, name])
}

function labelRepeatedWeaponNames(weapons: readonly ItemCount[]): ItemCount[] {
  const byTypeAndName = Map.groupBy(weapons, weaponNameKey)

  return weapons.map((weapon) => {
    if ((byTypeAndName.get(weaponNameKey(weapon))?.length ?? 0) < 2) {
      return weapon
    }

    const details: string[] = []
    if (weapon.rarity !== null) {
      details.push(weapon.rarity)
    }

    if (weapon.level !== null) {
      details.push(`Lv.${formatNumber(weapon.level)}`)
    }

    if (details.length === 0) {
      return weapon
    }

    const name = `${weapon.name} (${details.join(', ')})`

    return { ...weapon, name }
  })
}

export function itemChoicesOf(
  stats: ItemStats | null,
  jobChosen: boolean,
  isChoicePublic: IsFilterChoicePublic
): ItemChoices {
  if (stats === null) {
    return NO_CHOICES
  }

  const weaponCounts = stats.slots.find(({ slotId }) => slotId === WEAPON_SLOT)?.items ?? []
  const publicWeapons = weaponCounts.filter(({ itemId }) => isChoicePublic('weapon', itemId))
  const mergeableWeapons: ItemCount[] = []
  const individualWeapons: ItemCount[] = []
  for (const weapon of publicWeapons) {
    if (weapon.typeDetail !== null && weapon.rarity !== null && weapon.level !== null) {
      mergeableWeapons.push(weapon)
    } else {
      individualWeapons.push(weapon)
    }
  }
  const mergedWeapons = [...mergePrefixedWeapons(mergeableWeapons), ...individualWeapons]
  const sorted = labelRepeatedWeaponNames(mergedWeapons).toSorted(byCountDesc)
  const weaponNameEntries = [...weaponCounts, ...sorted].map(
    ({ itemId, name }) => [itemId, name] as const
  )
  const weaponNames = new Map(weaponNameEntries)
  const ordered = jobChosen ? sorted.toSorted(byWeaponType) : sorted
  const weaponGroups = groupedByType(ordered)
  const uniqueSlots = stats.slots.filter(
    ({ slotId }) => slotId !== WEAPON_SLOT && !SKILL_LEVEL_SLOTS.includes(slotId)
  )
  const uniqueItemEntries = uniqueSlots.flatMap(({ slotId, items }) =>
    items.map(({ itemId, name }) => [itemId, { slotId, name }] as const)
  )
  const uniqueItems = new Map(uniqueItemEntries)
  const uniqueGroups = uniqueSlots.flatMap(({ slotId, items }) => {
    const visible = items.filter(({ itemId }) => isChoicePublic('uniqueItem', itemId))

    if (visible.length === 0) {
      return []
    }

    const label = itemSlotName(slotId)
    const choices = visible.toSorted(byCountDesc).map(choiceOf)

    return [{ slotId, label, choices }]
  })

  return { weaponNames, weaponGroups, uniqueItems, uniqueGroups }
}

function uniqueSlotOf(choices: ItemChoices, itemId: string): string | undefined {
  return choices.uniqueItems.get(itemId)?.slotId
}

function isUnique(choices: ItemChoices, itemId: string): boolean {
  return choices.uniqueItems.has(itemId)
}

// 유일 장비 목록에 없는 itemId는 무기로 본다. 무기는 하나만 고른다.
export function chosenWeaponOf(
  choices: ItemChoices,
  itemIds: readonly string[]
): string | undefined {
  return itemIds.find((itemId) => !isUnique(choices, itemId))
}

export function chosenUniquesOf(choices: ItemChoices, itemIds: readonly string[]): string[] {
  return itemIds.filter((itemId) => isUnique(choices, itemId))
}

export function withWeapon(
  choices: ItemChoices,
  itemIds: readonly string[],
  weapon: string | undefined
): string[] {
  const uniques = chosenUniquesOf(choices, itemIds)

  if (weapon === undefined) {
    return uniques
  }

  return [...uniques, weapon]
}

// 한 부위에서는 하나만 고르므로, 새로 고른 아이템과 같은 부위의 앞선 선택은 뺀다.
export function withUniques(
  choices: ItemChoices,
  itemIds: readonly string[],
  next: readonly string[]
): string[] {
  const added = next.filter((itemId) => !itemIds.includes(itemId))
  const addedSlots = new Set(added.map((itemId) => uniqueSlotOf(choices, itemId)))
  const kept = next.filter(
    (itemId) => added.includes(itemId) || !addedSlots.has(uniqueSlotOf(choices, itemId))
  )
  const weapon = chosenWeaponOf(choices, itemIds)

  if (weapon === undefined) {
    return kept
  }

  return [...kept, weapon]
}

// 한도에 닿으면 아직 고르지 않은 부위의 아이템은 고를 수 없다. 고른 부위의 다른 아이템은 바꿀 수 있다.
export function isUniqueBlocked(
  choices: ItemChoices,
  itemIds: readonly string[],
  itemId: string
): boolean {
  if (itemIds.length < ITEM_FILTER_LIMIT) {
    return false
  }

  const slotId = uniqueSlotOf(choices, itemId)

  return !itemIds.some((chosen) => uniqueSlotOf(choices, chosen) === slotId)
}

/** 고른 직업, 전직의 통계에 없는 아이템을 뺀다. 통계가 비었으면 판단할 수 없어 그대로 둔다. */
export function itemIdsInStats(stats: ItemStats, itemIds: readonly string[]): readonly string[] {
  if (stats.sampleSize === 0) {
    return itemIds
  }

  const known = new Set(stats.slots.flatMap(({ items }) => items.map(({ itemId }) => itemId)))

  return itemIds.filter((itemId) => known.has(itemId))
}
