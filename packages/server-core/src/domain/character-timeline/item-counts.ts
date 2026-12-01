import type {
  ItemDictionaryEntry,
  TimelineItemCountInput,
  TimelineItemInput
} from '@dfragon/database'
import {
  EQUIPMENT_ACQUISITION_CODES,
  EQUIPMENT_ITEM_TYPES,
  ITEM_DICTIONARY_SINCE,
  OATH_ACQUISITION_CODES,
  dictionaryItemIds
} from '#domain/item-dictionary/index.js'
import type { TimelineInputs } from './rows.js'

export type StoredTimeline = TimelineInputs & { counts: TimelineItemCountInput[] }

export type ItemDictionary = ReadonlyMap<string, ItemDictionaryEntry>

type Acquisition = Pick<TimelineItemInput, 'code' | 'itemId' | 'itemRarity'>

// 태초, 신화와 에픽만 무엇을 얻었는지 두고, 나머지 등급은 갯수만 둔다(2026-12-02 저장소 소유자 결정).
// 에픽도 THE NEXT JOURNEY(시즌 8)와 선계(시즌 9)는 갯수만 둔다. 시즌 12부터는 정하기 전까지 아이템별로 둔다.
const NAMED_RARITIES: ReadonlySet<string> = new Set(['태초', '신화', '에픽'])
const EPIC_COUNTED_FROM = new Date('2022-03-17T06:00:00+09:00')
const EPIC_COUNTED_UNTIL = new Date('2025-01-09T06:00:00+09:00')

const equipmentCodes: ReadonlySet<number> = new Set(EQUIPMENT_ACQUISITION_CODES)
const oathCodes: ReadonlySet<number> = new Set(OATH_ACQUISITION_CODES)

function isAcquisition(code: number): boolean {
  return equipmentCodes.has(code) || oathCodes.has(code)
}

// 서약 제작서(554), 무기고(555) 기록은 등급이 밀려 찍혀, 서약은 사전의 등급을 쓴다.
export function acquisitionRarity(
  { code, itemId, itemRarity }: Acquisition,
  dictionary: ItemDictionary
): string | null {
  if (!oathCodes.has(code) || itemId === null) {
    return itemRarity
  }

  const dictionaryRarity = dictionary.get(itemId)?.itemRarity

  if (dictionaryRarity === undefined || dictionaryRarity === null) {
    return itemRarity
  }

  return dictionaryRarity
}

export function isNamedAcquisition(occurredAt: Date, rarity: string): boolean {
  if (rarity === '에픽') {
    return occurredAt < EPIC_COUNTED_FROM || occurredAt >= EPIC_COUNTED_UNTIL
  }

  return NAMED_RARITIES.has(rarity)
}

// 시즌 장비 레벨로 장비 획득을 가르므로, 사전에서 장비 종류인 아이템만 레벨을 두고 나머지는 0이다.
// 중천 전 행은 사전을 채우지 않아 0이다.
function equipmentLevel(item: TimelineItemInput, dictionary: ItemDictionary): number {
  const entry = item.itemId !== null ? dictionary.get(item.itemId) : undefined

  if (
    !equipmentCodes.has(item.code) ||
    item.occurredAt < ITEM_DICTIONARY_SINCE ||
    entry === undefined ||
    !EQUIPMENT_ITEM_TYPES.has(entry.itemType)
  ) {
    return 0
  }

  if (entry.availableLevel === null) {
    return 0
  }

  return entry.availableLevel
}

function countKey({ code, occurredAt, itemRarity, equipmentLevel }: TimelineItemCountInput) {
  return `${occurredAt.getTime()}/${code}/${itemRarity}/${equipmentLevel}`
}

// 저장 전에 사전을 채울 itemId다. 중천 전 행은 집계가 사전을 보지 않아 묻지 않는다.
export function storedTimelineItemIds(items: readonly TimelineItemInput[]): string[] {
  return dictionaryItemIds(items.filter(({ occurredAt }) => occurredAt >= ITEM_DICTIONARY_SINCE))
}

export function toStoredTimeline(
  { events, items }: TimelineInputs,
  dictionary: ItemDictionary
): StoredTimeline {
  const named: TimelineItemInput[] = []
  const counts = new Map<string, TimelineItemCountInput>()

  for (const item of items) {
    const itemRarity = acquisitionRarity(item, dictionary)

    // 등급이 없는 획득은 셀 등급이 없어 아이템별로 둔다.
    if (
      !isAcquisition(item.code) ||
      itemRarity === null ||
      isNamedAcquisition(item.occurredAt, itemRarity)
    ) {
      named.push(item)
      continue
    }

    const { code, occurredAt } = item
    const level = equipmentLevel(item, dictionary)
    const count = { code, occurredAt, itemRarity, equipmentLevel: level, count: 0 }
    const key = countKey(count)
    const counted = counts.get(key) ?? count
    counted.count++
    counts.set(key, counted)
  }

  const countInputs = [...counts.values()]

  return { events, items: named, counts: countInputs }
}
