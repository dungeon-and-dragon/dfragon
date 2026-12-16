import type { TimelineCharacter } from '@dfragon/database'
import type { TimelineClear } from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  type ActivityItem,
  type ActivityItemCount,
  type ActivityItemDictionary,
  type ActivitySeasonRange,
  type SeasonBackfillStatus,
  toAcquisition,
  toCountedAcquisition
} from './activity.js'
import { TRANSCENDENCE_CODES, readTranscendenceDirection } from './season-equipment.js'

const RECAP_CONTENTS = [
  { name: '베누스', kind: 'legion' },
  { name: '만들어진 신 나벨', kind: 'raid' },
  { name: '이내 황혼전', kind: 'raid' },
  { name: '디레지에 레이드', kind: 'raid' },
  { name: '아포칼립스', kind: 'legion' },
  { name: '무너진 성자 미카엘라', kind: 'raid' }
] as const

export const RECAP_SEASON_IDS = [10, 11] as const

export type RecapCharacter = TimelineCharacter & {
  characterName: string
  fame: number | null
}

type RecapItem = TimelineCharacter & Omit<ActivityItem, 'enhancements'> & { id: bigint }
type RecapClear = TimelineCharacter & TimelineClear

type RecapRecords = {
  clears: readonly RecapClear[]
  items: readonly RecapItem[]
  counts: readonly ActivityItemCount[]
  itemDictionary: ActivityItemDictionary
}

type AcquisitionTotals = { primeval: number; epic: number }

type RecapContent = (typeof RECAP_CONTENTS)[number] & {
  total: number
  hard: number
  firstClearedAt: Date | null
  mostPlayedCharacter: (RecapCharacter & { count: number }) | null
}

export type RecapSummary = {
  characterCount: number
  representativeCharacter: RecapCharacter | null
  firstPrimevalWeapon: {
    itemName: string
    character: RecapCharacter
    acquiredAt: Date
  } | null
  equipment: AcquisitionTotals
  contents: RecapContent[]
  oaths: AcquisitionTotals
}

export type AdventureRecap = RecapSummary & {
  seasons: { id: number; complete: boolean; backfill: SeasonBackfillStatus }[]
}

function characterKey({ serverId, characterId }: TimelineCharacter): string {
  return `${serverId}/${characterId}`
}

function compareCharacters(left: TimelineCharacter, right: TimelineCharacter): number {
  return (
    left.serverId.localeCompare(right.serverId, 'en') ||
    left.characterId.localeCompare(right.characterId, 'en')
  )
}

function compareFame(left: RecapCharacter, right: RecapCharacter): number {
  return (right.fame ?? -1) - (left.fame ?? -1) || compareCharacters(left, right)
}

function compareWeapons(left: RecapItem, right: RecapItem): number {
  const byTime = left.occurredAt.getTime() - right.occurredAt.getTime()
  const byCharacter = compareCharacters(left, right)

  // 같은 캐릭터의 같은 분 기록은 최신 순으로 저장된다. 캐릭터 간 순서는 서버와 ID로 정한다.

  return byTime || byCharacter || Number(right.id > left.id) - Number(right.id < left.id)
}

function summarizeContent(
  content: (typeof RECAP_CONTENTS)[number],
  clears: readonly RecapClear[],
  characters: ReadonlyMap<string, RecapCharacter>
): RecapContent {
  let total = 0
  let hard = 0
  let firstClearedAt: Date | null = null
  const appearances = new Map<string, RecapCharacter & { count: number }>()

  for (const clear of clears) {
    if (clear.kind !== content.kind || clear.name !== content.name) {
      continue
    }

    const key = characterKey(clear)
    const character = characters.get(key)
    if (character === undefined) {
      continue
    }

    total++
    hard += Number(clear.kind === 'raid' && clear.hard)
    if (firstClearedAt === null || clear.occurredAt < firstClearedAt) {
      firstClearedAt = clear.occurredAt
    }

    const appearance = appearances.get(key) ?? { ...character, count: 0 }
    appearance.count++
    appearances.set(key, appearance)
  }

  const [mostPlayedCharacter = null] = [...appearances.values()].sort(
    (left, right) => right.count - left.count || compareFame(left, right)
  )

  return { ...content, total, hard, firstClearedAt, mostPlayedCharacter }
}

export function toRecapSummary(
  characters: readonly RecapCharacter[],
  seasons: readonly ActivitySeasonRange[],
  records: RecapRecords
): RecapSummary {
  const characterOf = new Map(characters.map((character) => [characterKey(character), character]))
  const seasonOf = (occurredAt: Date) =>
    seasons.find(
      ({ startsAt, endsAt }) => occurredAt >= startsAt && (endsAt === null || occurredAt < endsAt)
    )
  const [representativeCharacter = null] = characters
    .filter(({ fame }) => fame !== null)
    .sort(compareFame)
  const equipment = { primeval: 0, epic: 0 }
  const oaths = { primeval: 0, epic: 0 }
  let firstWeapon: RecapItem | undefined

  function countAcquisition(
    acquisition: ReturnType<typeof toAcquisition>,
    seasonId: number,
    count: number
  ): void {
    if (acquisition?.rarityName !== '태초' && acquisition?.rarityName !== '에픽') {
      return
    }

    const rarity = acquisition.rarityName === '태초' ? 'primeval' : 'epic'
    if (acquisition.kind === 'item') {
      equipment[rarity] += count
    } else if (seasonId === 11) {
      oaths[rarity] += count
    }
  }

  for (const row of records.items) {
    if (TRANSCENDENCE_CODES.has(row.code) && readTranscendenceDirection(row.data) === 'out') {
      continue
    }

    const season = seasonOf(row.occurredAt)
    if (season === undefined) {
      continue
    }

    const acquisition = toAcquisition(season.id, row, records.itemDictionary)
    countAcquisition(acquisition, season.id, 1)

    if (
      acquisition?.kind === 'item' &&
      acquisition.rarityName === '태초' &&
      row.itemId !== null &&
      row.itemName !== null &&
      records.itemDictionary.get(row.itemId)?.itemType === '무기' &&
      (firstWeapon === undefined || compareWeapons(row, firstWeapon) < 0)
    ) {
      firstWeapon = row
    }
  }

  for (const row of records.counts) {
    const season = seasonOf(row.occurredAt)
    if (season !== undefined) {
      countAcquisition(toCountedAcquisition(season.id, row), season.id, row.count)
    }
  }

  const weaponCharacter = firstWeapon && characterOf.get(characterKey(firstWeapon))
  const firstPrimevalWeapon =
    firstWeapon?.itemName != null && weaponCharacter !== undefined
      ? {
          itemName: firstWeapon.itemName,
          character: weaponCharacter,
          acquiredAt: firstWeapon.occurredAt
        }
      : null
  const clears = records.clears.filter(({ occurredAt }) => seasonOf(occurredAt) !== undefined)
  const contents = RECAP_CONTENTS.map((content) => summarizeContent(content, clears, characterOf))

  return {
    characterCount: characters.length,
    representativeCharacter,
    firstPrimevalWeapon,
    equipment,
    contents,
    oaths
  }
}

export function emptyRecapSummary(): RecapSummary {
  return toRecapSummary([], [], { clears: [], items: [], counts: [], itemDictionary: new Map() })
}
