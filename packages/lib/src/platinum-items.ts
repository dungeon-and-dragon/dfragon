import table from './platinum-items.json' with { type: 'json' }

export const PLATINUM_CATEGORIES = ['title', 'creature', 'weaponAvatar'] as const

export type PlatinumCategory = (typeof PLATINUM_CATEGORIES)[number]

export interface PlatinumItem {
  /** 이름 끝 `[NLv]`의 N이고, 이 습득 레벨의 스킬이 강해진다. */
  readonly level: number
  readonly itemId: string
  readonly itemName: string
}

type LevelItemIds = Readonly<Record<string, string>>

interface PlatinumTable {
  /** 칭호와 크리쳐는 `[NLv]`를 뺀 이름, 무기 아바타는 jobId가 key다. */
  readonly title: Readonly<Record<string, LevelItemIds>>
  readonly creature: Readonly<Record<string, LevelItemIds>>
  readonly weaponAvatar: Readonly<Record<string, LevelItemIds>>
}

const platinumTable: PlatinumTable = table
const WEAPON_AVATAR_NAME = '레어 무기 클론 아바타'
const LEVEL_SUFFIX = /\[(\d+)Lv\]$/

export function platinumLevelOf(itemName: string): number | null {
  const level = LEVEL_SUFFIX.exec(itemName)?.[1]

  if (level === undefined) {
    return null
  }

  return Number(level)
}

export function withoutPlatinumLevel(itemName: string): string {
  return itemName.replace(LEVEL_SUFFIX, '')
}

function platinumItemsIn(
  items: Readonly<Record<string, LevelItemIds>>,
  key: string,
  baseName: string
): PlatinumItem[] {
  if (!Object.hasOwn(items, key)) {
    return []
  }

  return Object.entries(items[key]!).map(([levelKey, itemId]) => {
    const level = Number(levelKey)
    const itemName = `${baseName}[${levelKey}Lv]`

    return { level, itemId, itemName }
  })
}

export function platinumSlotItemsOf(
  category: 'title' | 'creature',
  itemName: string
): PlatinumItem[] {
  const baseName = withoutPlatinumLevel(itemName)

  return platinumItemsIn(platinumTable[category], baseName, baseName)
}

export function platinumWeaponAvatarsOf(jobId: string): PlatinumItem[] {
  return platinumItemsIn(platinumTable.weaponAvatar, jobId, WEAPON_AVATAR_NAME)
}
