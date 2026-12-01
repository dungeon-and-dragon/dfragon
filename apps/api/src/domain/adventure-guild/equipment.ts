import type {
  CharacterTimelineItemRow,
  ItemDictionaryEntry,
  StoredCharacter,
  StoredSeason,
  TimelineCharacter
} from '@dfragon/database'
import { groupBy } from 'remeda'
import {
  EQUIPMENT_ACQUISITION_CODES,
  OATH_ACQUISITION_CODES
} from '@dfragon/server-core/domain/item-dictionary/index.js'
import { type CharacterRow, toCharacterRow } from '#domain/character-row.js'
import {
  isSeasonEquipment,
  readTranscendenceDirection,
  seasonEquipmentLevel
} from './season-equipment.js'

// 레전더리는 아이템별로 저장하지 않아 보유를 셀 수 없다.
const HOLDING_RARITIES = ['에픽', '태초'] as const
const OATH_KINDS: ReadonlyMap<string | null, OathKind> = new Map([
  ['서약', 'oath'],
  ['서약결정', 'crystal']
])
const EQUIPMENT_CODES: ReadonlySet<number> = new Set(EQUIPMENT_ACQUISITION_CODES)
const OATH_CODES: ReadonlySet<number> = new Set(OATH_ACQUISITION_CODES)
const TRANSCENDENCE_CODES: ReadonlySet<number> = new Set([516, 556])
// 업그레이드(511), 제작서(514), 서약 업그레이드(553), 무기고(555)는 이미 가진 것을 바꾸거나 꺼낸 기록일 수 있어
// 개수를 더하지 않고 없던 칸만 1로 만든다(2026-11-19 저장소 소유자 결정, #1852).
const KEEP_CODES: ReadonlySet<number> = new Set([511, 514, 553, 555])
// 서약 업그레이드(553)로 얻은 결정은 다른 결정을 재료로 새로 만든 것이라 하나씩 더한다(2026-11-21 저장소 소유자 결정).
const OATH_UPGRADE_CODE = 553
// 고유 장비는 Neople 사전에 세트가 없어 이름 앞의 "고유 - "로 가르고, 세트 하나처럼 묶는다(2026-11-19 저장소 소유자 결정).
// 이름에 "고유"가 없는 세트 없는 태초 장비는 묶지 않는다.
// 고유 서약과 안개 결정은 이름에 "고유"가 없어 세트 없는 서약, 서약결정을 모두 고유로 묶는다(2026-11-21 저장소 소유자 결정).
const UNIQUE_NAME_PREFIX = '고유 - '
const UNIQUE_SET: EquipmentSet = { setItemId: 'unique', setItemName: '고유' }
// 저장소 소유자가 #1781에서 정한 세트 줄임말 표의 순서다. 응답 sets의 순서와 기본 세트를 정한다(#1868).
const EQUIPMENT_SET_ORDER: readonly string[] = [
  '7f788a703a87d783079b41d0fe6448c9',
  '11f7d203a05ea6f13300c0facb39f11e',
  '4ee7bd5912cda6e2a24c1f36d5202b46',
  '93e7825053bdec4e0f4c12837cf4f57e',
  'b92ca7784123b5fea9cea40144925194',
  'e23286107ba4328af86c83aabc347e9e',
  '7c9c8335b72c2907df20786f8f5b27f0',
  '3af7c961e7d8cd8b5b42c5f82af2a0ad',
  '854dc8c01b1bc231e132dae5df3c52bc',
  '2877466bc2fc8bedf7799d88167c9fe3',
  '4e65968c4d30898e6879434dc641b6e4',
  '8e9cb65cb6285d7e2f084f440aa18870'
]

type HoldingRarity = (typeof HOLDING_RARITIES)[number]
type OathKind = 'oath' | 'crystal'

export type HoldingRecord = Pick<
  CharacterTimelineItemRow,
  'serverId' | 'characterId' | 'code' | 'itemId' | 'itemName' | 'data'
>

export type EquipmentHolding = {
  setItemId: string
  slot: string
  rarity: string
  itemId: string
  itemName: string
  count: number
}

export type OathHolding = {
  setItemId: string
  kind: OathKind
  rarity: string
  itemId: string
  itemName: string
  count: number
}

export type EquipmentSet = { setItemId: string; setItemName: string }

export type EquipmentCharacter = CharacterRow & {
  equipment: EquipmentHolding[]
  oaths: OathHolding[]
}

export type AdventureEquipment = {
  sets: EquipmentSet[]
  servers: { serverId: string; characters: EquipmentCharacter[] }[]
}

export type EquipmentQuery = { serverId: string | undefined; setItemId: string | undefined }

export type EquipmentSelection = { serverId: string; setItemId: string | null }

export type SelectedAdventureEquipment = AdventureEquipment & {
  selected: EquipmentSelection | null
}

export type EquipmentWindow = { since: Date; equipmentLevel: number | undefined }

type HoldingCell =
  | { kind: 'equipment'; setItemId: string; slot: string; rarity: HoldingRarity }
  | { kind: OathKind; setItemId: string; rarity: HoldingRarity }

type CountedCell = {
  cell: HoldingCell
  setItemName: string
  itemId: string
  itemName: string
  count: number
}

function isHoldingRarity(rarity: string | null): rarity is HoldingRarity {
  return HOLDING_RARITIES.some((name) => name === rarity)
}

// 기록은 지금 시즌과 장비 레벨이 같은 시즌 가운데 가장 이른 시즌의 시작부터 읽는다.
export function toEquipmentWindow(
  seasons: readonly StoredSeason[],
  now: Date
): EquipmentWindow | undefined {
  const started = seasons.filter(({ startsAt }) => startsAt <= now)
  const current = started.at(-1)

  if (current === undefined) {
    return undefined
  }

  const equipmentLevel = seasonEquipmentLevel(current.id)
  const first =
    equipmentLevel !== undefined
      ? (started.find(({ id }) => seasonEquipmentLevel(id) === equipmentLevel) ?? current)
      : current

  return { since: first.startsAt, equipmentLevel }
}

function holdingSet(entry: ItemDictionaryEntry, itemName: string | null): EquipmentSet | undefined {
  const { setItemId, setItemName, itemType } = entry

  if (setItemId !== null && setItemName !== null) {
    return { setItemId, setItemName }
  }

  if (setItemId !== null) {
    return undefined
  }

  if (itemName?.startsWith(UNIQUE_NAME_PREFIX) || OATH_KINDS.has(itemType)) {
    return UNIQUE_SET
  }

  return undefined
}

function toHoldingCell(
  code: number,
  entry: ItemDictionaryEntry,
  setItemId: string,
  equipmentLevel: number | undefined
): HoldingCell | undefined {
  const { itemRarity, itemTypeDetail, itemType } = entry

  if (!isHoldingRarity(itemRarity)) {
    return undefined
  }

  if (EQUIPMENT_CODES.has(code)) {
    const isEquipment =
      equipmentLevel !== undefined &&
      itemType !== '무기' &&
      isSeasonEquipment(entry, equipmentLevel)

    if (!isEquipment || itemTypeDetail === null) {
      return undefined
    }

    return { kind: 'equipment', setItemId, slot: itemTypeDetail, rarity: itemRarity }
  }

  const kind = OATH_KINDS.get(itemType)

  if (!OATH_CODES.has(code) || kind === undefined) {
    return undefined
  }

  return { kind, setItemId, rarity: itemRarity }
}

function keepsCount(code: number, cell: HoldingCell): boolean {
  if (cell.kind === 'crystal' && code === OATH_UPGRADE_CODE) {
    return false
  }

  return KEEP_CODES.has(code)
}

function cellPart(cell: HoldingCell): string {
  if (cell.kind === 'equipment') {
    return cell.slot
  }

  return cell.kind
}

function cellKey(cell: HoldingCell): string {
  return `${cell.setItemId}/${cellPart(cell)}/${cell.rarity}`
}

function countHoldings(
  records: readonly HoldingRecord[],
  dictionary: ReadonlyMap<string, ItemDictionaryEntry>,
  equipmentLevel: number | undefined
): CountedCell[] {
  const cells = new Map<string, CountedCell>()

  for (const { code, itemId, itemName, data } of records) {
    const entry = itemId !== null ? dictionary.get(itemId) : undefined
    const set = entry && holdingSet(entry, itemName)
    const cell = set && toHoldingCell(code, entry, set.setItemId, equipmentLevel)

    if (itemId === null || set === undefined || cell === undefined) {
      continue
    }

    const key = cellKey(cell)
    const counted = cells.get(key) ?? { cell, setItemName: '', itemId, itemName: '', count: 0 }
    const out = TRANSCENDENCE_CODES.has(code) && readTranscendenceDirection(data) === 'out'

    if (out) {
      counted.count--
    } else {
      counted.count = keepsCount(code, cell) ? Math.max(counted.count, 1) : counted.count + 1
      counted.itemId = itemId
      counted.itemName = itemName ?? ''
      counted.setItemName = set.setItemName
    }
    cells.set(key, counted)
  }

  return [...cells.values()].filter(({ count }) => count > 0)
}

function rarityRank(rarity: HoldingRarity): number {
  return HOLDING_RARITIES.indexOf(rarity)
}

function compareCells(a: CountedCell, b: CountedCell): number {
  const bySet = a.cell.setItemId.localeCompare(b.cell.setItemId)

  if (bySet !== 0) {
    return bySet
  }

  const byPart = cellPart(a.cell).localeCompare(cellPart(b.cell), 'ko')

  if (byPart !== 0) {
    return byPart
  }

  return rarityRank(a.cell.rarity) - rarityRank(b.cell.rarity)
}

function toCharacterHoldings(counted: readonly CountedCell[]) {
  const equipment: EquipmentHolding[] = []
  const oaths: OathHolding[] = []

  for (const { cell, itemId, itemName, count } of counted.toSorted(compareCells)) {
    if (cell.kind === 'equipment') {
      const { setItemId, slot, rarity } = cell
      equipment.push({ setItemId, slot, rarity, itemId, itemName, count })
    } else {
      const { setItemId, kind, rarity } = cell
      oaths.push({ setItemId, kind, rarity, itemId, itemName, count })
    }
  }

  return { equipment, oaths }
}

function setRank(setItemId: string): number {
  const rank = EQUIPMENT_SET_ORDER.indexOf(setItemId)

  if (rank === -1) {
    return EQUIPMENT_SET_ORDER.length
  }

  return rank
}

function compareSets(a: EquipmentSet, b: EquipmentSet): number {
  const byRank = setRank(a.setItemId) - setRank(b.setItemId)

  if (byRank !== 0) {
    return byRank
  }

  return a.setItemName.localeCompare(b.setItemName, 'ko')
}

function characterKey({ serverId, characterId }: TimelineCharacter): string {
  return `${serverId}/${characterId}`
}

// records는 캐릭터마다 시간순이어야 한다. 같은 칸의 획득과 초월을 기록 순서대로 더하고 뺀다.
export function toAdventureEquipment(
  characters: readonly StoredCharacter[],
  records: readonly HoldingRecord[],
  dictionary: ReadonlyMap<string, ItemDictionaryEntry>,
  equipmentLevel: number | undefined
): AdventureEquipment {
  const recordsByCharacter = groupBy(records, characterKey)
  const sets = new Map<string, string>()
  const servers = new Map<string, EquipmentCharacter[]>()

  for (const character of characters) {
    const counted = countHoldings(
      recordsByCharacter[characterKey(character)] ?? [],
      dictionary,
      equipmentLevel
    )

    for (const { cell, setItemName } of counted) {
      if (!sets.has(cell.setItemId)) {
        sets.set(cell.setItemId, setItemName)
      }
    }

    const serverCharacters = servers.get(character.serverId) ?? []
    const row = toCharacterRow(character)
    const holdings = toCharacterHoldings(counted)

    serverCharacters.push({ ...row, ...holdings })
    servers.set(character.serverId, serverCharacters)
  }

  const setList = [...sets]
    .map(([setItemId, setItemName]) => ({ setItemId, setItemName }))
    .sort(compareSets)
  const serverList = [...servers].map(([serverId, serverCharacters]) => ({
    serverId,
    characters: serverCharacters
  }))

  return { sets: setList, servers: serverList }
}

function toSelection(
  { sets, servers }: AdventureEquipment,
  { serverId, setItemId }: EquipmentQuery
): EquipmentSelection | null {
  const server = servers.find((candidate) => candidate.serverId === serverId) ?? servers[0]

  if (server === undefined) {
    return null
  }

  const set = sets.find((candidate) => candidate.setItemId === setItemId) ?? sets[0]
  const selectedSetItemId = set?.setItemId ?? null

  return { serverId: server.serverId, setItemId: selectedSetItemId }
}

function onlySet(character: EquipmentCharacter, setItemId: string | null): EquipmentCharacter {
  const equipment = character.equipment.filter((holding) => holding.setItemId === setItemId)
  const oaths = character.oaths.filter((holding) => holding.setItemId === setItemId)

  return { ...character, equipment, oaths }
}

// 칩 목록은 모험단 전체 기준으로 두고, 캐릭터와 보유는 고른 서버, 세트만 남긴다.
// 없거나 모험단에 없는 값이면 첫 서버와 sets의 첫 세트를 고른다(2026-11-19 저장소 소유자 결정, #1868).
export function selectAdventureEquipment(
  equipment: AdventureEquipment,
  query: EquipmentQuery
): SelectedAdventureEquipment {
  const selected = toSelection(equipment, query)
  const servers = equipment.servers.map(({ serverId, characters }) => {
    if (serverId !== selected?.serverId) {
      return { serverId, characters: [] }
    }

    const selectedCharacters = characters.map((character) => onlySet(character, selected.setItemId))

    return { serverId, characters: selectedCharacters }
  })

  return { sets: equipment.sets, servers, selected }
}
