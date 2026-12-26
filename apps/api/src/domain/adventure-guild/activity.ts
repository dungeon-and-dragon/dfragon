import type { ContentFirstClear, ItemDictionaryEntry, StoredSeason } from '@dfragon/database'
import { addHours } from 'date-fns'
import { z } from 'zod'
import {
  ACQUISITION_CODES,
  type TimelineClear,
  type TimelineEnhancement,
  acquisitionRarity,
  isNamedAcquisition,
  toSeasonTimelineStart
} from '@dfragon/server-core/domain/character-timeline/index.js'
import {
  EQUIPMENT_ACQUISITION_CODES,
  OATH_ACQUISITION_CODES
} from '@dfragon/server-core/domain/item-dictionary/index.js'
import type {
  SeasonBackfillProgress,
  SeasonBackfillSpan
} from '#domain/character-timeline/index.js'
import {
  formatResetDate,
  formatSeoulTime,
  parseResetDate
} from '@dfragon/server-core/domain/seoul-time.js'
import { toRaidStageLabel } from '@dfragon/server-core/domain/raid-stage.js'
import { isSeasonEquipment, seasonEquipmentLevel } from './season-equipment.js'

// 이전 시즌을 이미 받았거나 새 시즌이 시작돼도 중천과 천해천만 열어 둔다.
const ACTIVITY_SEASON_IDS: ReadonlySet<number> = new Set([10, 11])

const HIGH_AMPLIFY_TARGET = 10
const HIGH_REINFORCE_TARGET = 12
const ITEM_RARITIES = {
  레전더리: 'legendary',
  에픽: 'epic',
  태초: 'primeval',
  신화: 'mythic'
} as const
const ITEM_CODES = new Set(ACQUISITION_CODES)
const EQUIPMENT_CODES = new Set(EQUIPMENT_ACQUISITION_CODES)
const OATH_CODES = new Set(OATH_ACQUISITION_CODES)
const SPLIT_RARITIES = {
  레전더리: 'legendary',
  에픽: 'epic',
  태초: 'primeval'
} as const
// data.ticket은 강화권, 증폭권을 쓴 기록에만 있다. 운영 DB에서는 객체지만 안의 키를 확인하지 못해 값이 있는지만 본다.
// 권은 그 단계에 직접 도전한 기록이 아니라 단계별 성공률에서 뺀다.
const ticketData = z.object({ ticket: z.unknown().refine((ticket) => ticket != null) })
// 출시가 최근인 것부터다(2026-11-07 저장소 소유자 결정). 새 레이드, 레기온은 맨 앞에 더한다.
export const RAID_RELEASE_ORDER = [
  '무너진 성자 미카엘라 (하드)',
  '무너진 성자 미카엘라 (일반)',
  '무너진 성자 미카엘라 (싱글/매칭)',
  '디레지에 레이드 (하드)',
  '디레지에 레이드 (일반)',
  '디레지에 레이드 (매칭)',
  '이내 황혼전',
  '만들어진 신 나벨 (하드)',
  '만들어진 신 나벨 (일반)',
  '만들어진 신 나벨 (싱글/매칭)',
  '아스라한 (하드)',
  '아스라한 (일반)',
  '아스라한 (개전)',
  '기계 혁명 (하드)',
  '기계 혁명 (일반)',
  '기계 혁명 (개전)',
  '혼돈의 오즈마',
  '무형의 시로코',
  '프레이-이시스',
  '핀드워',
  '루크',
  '안톤'
] as const
export const LEGION_RELEASE_ORDER = [
  '아포칼립스',
  '베누스',
  '깨어난 숲(극)',
  '깨어난 숲(일반)',
  '어둑섬',
  '차원회랑',
  '이스핀즈'
] as const
const ACTIVITY_DAY_HOURS = 24
const ACTIVITY_TIME_PATTERN = "yyyy-MM-dd'T'HH:mm:ssxxx"

type ItemRarityName = keyof typeof ITEM_RARITIES
type ItemRarity = (typeof ITEM_RARITIES)[ItemRarityName]
type SplitRarityName = keyof typeof SPLIT_RARITIES
type SplitRarity = (typeof SPLIT_RARITIES)[SplitRarityName]
type Acquisition =
  | { kind: 'item'; rarityName: ItemRarityName }
  | { kind: 'oath'; rarityName: SplitRarityName }

export type SeasonBackfillStatus = SeasonBackfillProgress & { running: boolean }

type ActivitySeasonMetadata = {
  id: number
  name: string
  startsAt: Date
  available: boolean
}

type ActivitySeasonOf<Backfill> = ActivitySeasonMetadata & {
  backfill?: Backfill
}

export type StoredActivitySeason = ActivitySeasonOf<SeasonBackfillProgress>

export type ActivitySeason = ActivitySeasonOf<SeasonBackfillStatus>

export type ActivitySeasonRange = {
  id: number
  startsAt: Date
  endsAt: Date | null
  timelineStartsAt: Date
}

export type NameCount = {
  name: string
  count: number
}

export type RaidCount = NameCount & {
  raid: string
  stage: string | null
  hard: number
  normal: number
}

export type EnhancementTarget = {
  target: number
  attempts: number
  successes: number
}

type Released = {
  releasedAt: Date | null
}

export type ActivitySummary = {
  raids: (RaidCount & Released)[]
  legions: (NameCount & Released)[]
  items: Record<ItemRarity, number>
  oaths: Record<SplitRarity, number>
  enhancement: {
    attempts: number
    amplify: EnhancementTarget[]
    reinforce: EnhancementTarget[]
    amplifyBelow10: number
    reinforceBelow12: number
    refine: number
  }
}

export type ActivityDay = {
  date: string
  raid: number
  legion: number
  item: number
  enhance: number
  primeval: boolean
  mythic: boolean
  highEnhancement: boolean
  oath: number
  oathPrimeval: boolean
}

export type SeasonActivity = {
  summary: ActivitySummary
  days: ActivityDay[]
}

export type AdventureActivityOf<Season> = SeasonActivity & {
  seasons: Season[]
  season: ActivitySeasonRange | null
}

export type AdventureActivity = AdventureActivityOf<ActivitySeason>

export type PublicAdventureActivity = AdventureActivityOf<ActivitySeasonMetadata>

export type ActivityItem = {
  code: number
  occurredAt: Date
  itemId: string | null
  itemName: string | null
  itemRarity: string | null
  data: unknown
  enhancements: TimelineEnhancement[]
}

export type ContentReleases = {
  raids: ReadonlyMap<string, Date>
  legions: ReadonlyMap<string, Date>
}

export type ActivityItemDictionary = ReadonlyMap<string, ItemDictionaryEntry>

export type ActivityRecords = {
  clears: readonly TimelineClear[]
  items: readonly ActivityItem[]
  counts: readonly ActivityItemCount[]
  itemDictionary: ActivityItemDictionary
}

export type ActivityDayRange = {
  date: string
  startsAt: Date
  endsAt: Date
}

export type ActivityItemCount = {
  code: number
  occurredAt: Date
  itemRarity: string
  equipmentLevel: number
  count: number
}

export type ActivityDayItem = {
  at: string
  name: string | null
  rarity: ItemRarityName
}

export type ActivityDayRarityCount = {
  rarity: ItemRarityName
  count: number
}

export type ActivityDayOath = {
  at: string
  name: string | null
  rarity: SplitRarityName
}

export type ActivityDayEnhancement = {
  at: string
  kind: TimelineEnhancement['kind']
  target: number
  success: boolean
}

export type ActivityDayDetail = {
  date: string
  raids: RaidCount[]
  legions: NameCount[]
  items: ActivityDayItem[]
  itemCounts: ActivityDayRarityCount[]
  oaths: ActivityDayOath[]
  oathCounts: ActivityDayRarityCount[]
  enhancements: ActivityDayEnhancement[]
}

export type AdventureSeasonDays = {
  season: number
  days: ActivityDayDetail[]
}

export function isActivitySeasonAllowed(id: number): boolean {
  return ACTIVITY_SEASON_IDS.has(id)
}

export function toActivitySeasons(
  seasons: readonly StoredSeason[],
  now: Date
): ActivitySeasonMetadata[] {
  return seasons
    .filter(({ startsAt }) => startsAt <= now)
    .map(({ id, name, startsAt }) => {
      const available = isActivitySeasonAllowed(id)

      return { id, name, startsAt, available }
    })
}

export function findActivitySeason(
  seasons: readonly ActivitySeasonMetadata[],
  seasonId: number | undefined
): ActivitySeasonRange | undefined {
  const index =
    seasonId !== undefined
      ? seasons.findIndex(({ id, available }) => id === seasonId && available)
      : seasons.findLastIndex(({ available }) => available)
  const season = seasons[index]
  if (season === undefined) {
    return undefined
  }
  const endsAt = seasons[index + 1]?.startsAt ?? null
  const timelineStartsAt = toSeasonTimelineStart(season.startsAt)

  return { id: season.id, startsAt: season.startsAt, endsAt, timelineStartsAt }
}

export function toSeasonBackfillSpans(
  seasons: readonly StoredActivitySeason[]
): Map<number, SeasonBackfillSpan> {
  const spans = new Map<number, SeasonBackfillSpan>()

  for (const [index, season] of seasons.entries()) {
    if (!season.available) {
      continue
    }

    // 비활성 시즌의 시작 시각도 직전 시즌의 수집 경계다.
    const nextStartsAt = seasons[index + 1]?.startsAt
    spans.set(season.id, { startsAt: season.startsAt, nextStartsAt })
  }

  return spans
}

export function withSeasonBackfill(
  season: StoredActivitySeason,
  backfill: SeasonBackfillProgress
): StoredActivitySeason {
  if (!season.available) {
    return season
  }

  return { ...season, backfill }
}

export function withSeasonBackfills(
  seasons: readonly StoredActivitySeason[],
  backfills: ReadonlyMap<number, SeasonBackfillProgress>
): StoredActivitySeason[] {
  return seasons.map((season) => {
    const backfill = backfills.get(season.id)
    if (backfill === undefined) {
      return season
    }

    return withSeasonBackfill(season, backfill)
  })
}

function occursIn(
  { startsAt, endsAt }: { startsAt: Date; endsAt: Date | null },
  { occurredAt }: { occurredAt: Date }
): boolean {
  return occurredAt >= startsAt && (endsAt === null || occurredAt < endsAt)
}

function isItemRarityName(name: string): name is ItemRarityName {
  return Object.hasOwn(ITEM_RARITIES, name)
}

function isSplitRarityName(name: string | null): name is SplitRarityName {
  return name !== null && Object.hasOwn(SPLIT_RARITIES, name)
}

function toLegacyAcquisition(code: number, itemRarity: string | null): Acquisition | undefined {
  if (!ITEM_CODES.has(code) || itemRarity === null || !isItemRarityName(itemRarity)) {
    return undefined
  }

  return { kind: 'item', rarityName: itemRarity }
}

function isSeasonEquipmentItem(
  { itemId }: ActivityItem,
  itemDictionary: ActivityItemDictionary,
  equipmentLevel: number
): boolean {
  const entry = itemId !== null ? itemDictionary.get(itemId) : undefined

  return isSeasonEquipment(entry, equipmentLevel)
}

// 갯수로 둔 획득은 저장할 때 사전의 장비 레벨을 함께 두어, 아이템별 행과 같은 기준으로 가른다.
function toSplitAcquisition(
  code: number,
  itemRarity: string | null,
  isSeasonEquipment: () => boolean
): Acquisition | undefined {
  if (!isSplitRarityName(itemRarity)) {
    return undefined
  }

  if (OATH_CODES.has(code)) {
    return { kind: 'oath', rarityName: itemRarity }
  }

  if (EQUIPMENT_CODES.has(code) && isSeasonEquipment()) {
    return { kind: 'item', rarityName: itemRarity }
  }

  return undefined
}

function toAcquisition(
  seasonId: number,
  row: ActivityItem,
  itemDictionary: ActivityItemDictionary
): Acquisition | undefined {
  const equipmentLevel = seasonEquipmentLevel(seasonId)
  const itemRarity = acquisitionRarity(row, itemDictionary)

  if (equipmentLevel === undefined) {
    return toLegacyAcquisition(row.code, itemRarity)
  }

  return toSplitAcquisition(row.code, itemRarity, () =>
    isSeasonEquipmentItem(row, itemDictionary, equipmentLevel)
  )
}

function toCountedAcquisition(seasonId: number, row: ActivityItemCount): Acquisition | undefined {
  const equipmentLevel = seasonEquipmentLevel(seasonId)

  if (equipmentLevel === undefined) {
    return toLegacyAcquisition(row.code, row.itemRarity)
  }

  return toSplitAcquisition(row.code, row.itemRarity, () => row.equipmentLevel === equipmentLevel)
}

function usedTicket({ data }: ActivityItem): boolean {
  return ticketData.safeParse(data).success
}

function emptySummary(): ActivitySummary {
  return {
    raids: [],
    legions: [],
    items: { legendary: 0, epic: 0, primeval: 0, mythic: 0 },
    oaths: { legendary: 0, epic: 0, primeval: 0 },
    enhancement: {
      attempts: 0,
      amplify: [],
      reinforce: [],
      amplifyBelow10: 0,
      reinforceBelow12: 0,
      refine: 0
    }
  }
}

export function emptySeasonActivity(): SeasonActivity {
  const summary = emptySummary()

  return { summary, days: [] }
}

function countName(counts: Map<string, NameCount>, name: string): void {
  const counted = counts.get(name) ?? { name, count: 0 }
  counted.count++
  counts.set(name, counted)
}

function toRaidCountName(raid: string, stage: string | null): string {
  if (stage === null) {
    return raid
  }

  return `${raid} (${stage})`
}

function countRaid(counts: Map<string, RaidCount>, clear: TimelineClear): void {
  const stage = toRaidStageLabel(clear)
  const name = toRaidCountName(clear.name, stage)
  const raid = counts.get(name) ?? { name, raid: clear.name, stage, count: 0, hard: 0, normal: 0 }
  raid.count++
  if (clear.hard) {
    raid.hard++
  } else {
    raid.normal++
  }
  counts.set(name, raid)
}

function toNameCounts<Count extends NameCount>(
  counts: ReadonlyMap<string, Count>,
  releaseOrder: readonly string[]
): Count[] {
  const releaseRank = ({ name }: NameCount): number => {
    const rank = releaseOrder.indexOf(name)
    if (rank === -1) {
      return releaseOrder.length
    }

    return rank
  }

  return [...counts.values()].sort(
    (a, b) => releaseRank(a) - releaseRank(b) || b.count - a.count || (a.name < b.name ? -1 : 1)
  )
}

function countTarget(
  targets: Map<number, EnhancementTarget>,
  { after, result }: TimelineEnhancement
) {
  const target = targets.get(after) ?? { target: after, attempts: 0, successes: 0 }
  target.attempts++
  if (result) {
    target.successes++
  }
  targets.set(after, target)
}

function toTargets(targets: ReadonlyMap<number, EnhancementTarget>): EnhancementTarget[] {
  return [...targets.values()].sort((a, b) => a.target - b.target)
}

function isHighEnhancement({ kind, after }: TimelineEnhancement): boolean {
  if (kind === 'amplify') {
    return after >= HIGH_AMPLIFY_TARGET
  }

  return kind === 'reinforce' && after >= HIGH_REINFORCE_TARGET
}

export function toContentReleases(firstClears: readonly ContentFirstClear[]): ContentReleases {
  const releasesOf = (kind: string) =>
    new Map(
      firstClears
        .filter((firstClear) => firstClear.kind === kind)
        .map(({ name, firstClearedAt }) => [name, firstClearedAt])
    )

  const raids = releasesOf('raid')
  const legions = releasesOf('legion')

  return { raids, legions }
}

export function toSeasonActivity(
  season: ActivitySeasonRange,
  records: ActivityRecords,
  releases: ContentReleases
): SeasonActivity {
  const inSeason = (record: { occurredAt: Date }) => occursIn(season, record)
  const summary = emptySummary()
  const { items, oaths, enhancement } = summary
  const raids = new Map<string, RaidCount>()
  const legions = new Map<string, NameCount>()
  const amplify = new Map<number, EnhancementTarget>()
  const reinforce = new Map<number, EnhancementTarget>()
  const days = new Map<string, ActivityDay>()
  const dayOf = (occurredAt: Date): ActivityDay => {
    const date = formatResetDate(occurredAt)
    const day = days.get(date) ?? {
      date,
      raid: 0,
      legion: 0,
      item: 0,
      enhance: 0,
      primeval: false,
      mythic: false,
      highEnhancement: false,
      oath: 0,
      oathPrimeval: false
    }
    days.set(date, day)

    return day
  }

  for (const clear of records.clears.filter(inSeason)) {
    const day = dayOf(clear.occurredAt)
    if (clear.kind === 'raid') {
      countRaid(raids, clear)
      day.raid++
    } else {
      countName(legions, clear.name)
      day.legion++
    }
  }

  const countAcquisition = (
    acquisition: Acquisition | undefined,
    occurredAt: Date,
    count: number
  ): void => {
    if (acquisition?.kind === 'item') {
      const rarity = ITEM_RARITIES[acquisition.rarityName]
      const day = dayOf(occurredAt)
      items[rarity] += count
      day.item += count
      day.primeval ||= rarity === 'primeval'
      day.mythic ||= rarity === 'mythic'
    } else if (acquisition?.kind === 'oath') {
      const rarity = SPLIT_RARITIES[acquisition.rarityName]
      const day = dayOf(occurredAt)
      oaths[rarity] += count
      day.oath += count
      day.oathPrimeval ||= rarity === 'primeval'
    }
  }

  for (const row of records.counts.filter(inSeason)) {
    countAcquisition(toCountedAcquisition(season.id, row), row.occurredAt, row.count)
  }

  for (const row of records.items.filter(inSeason)) {
    countAcquisition(toAcquisition(season.id, row, records.itemDictionary), row.occurredAt, 1)

    const ticket = usedTicket(row)
    for (const attempt of row.enhancements) {
      const day = dayOf(attempt.occurredAt)
      enhancement.attempts++
      day.enhance++
      day.highEnhancement ||= isHighEnhancement(attempt)
      if (attempt.kind === 'refine') {
        enhancement.refine++
      } else if (attempt.kind === 'amplify' && attempt.after >= HIGH_AMPLIFY_TARGET) {
        if (!ticket) {
          countTarget(amplify, attempt)
        }
      } else if (attempt.kind === 'amplify') {
        enhancement.amplifyBelow10++
      } else if (attempt.after >= HIGH_REINFORCE_TARGET) {
        if (!ticket) {
          countTarget(reinforce, attempt)
        }
      } else {
        enhancement.reinforceBelow12++
      }
    }
  }

  summary.raids = toNameCounts(raids, RAID_RELEASE_ORDER).map((raid) => {
    const releasedAt = releases.raids.get(raid.raid) ?? null

    return { ...raid, releasedAt }
  })
  summary.legions = toNameCounts(legions, LEGION_RELEASE_ORDER).map((legion) => {
    const releasedAt = releases.legions.get(legion.name) ?? null

    return { ...legion, releasedAt }
  })
  enhancement.amplify = toTargets(amplify)
  enhancement.reinforce = toTargets(reinforce)

  const activeDays = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1))

  return { summary, days: activeDays }
}

export function toActivityDayRange(date: string): ActivityDayRange | undefined {
  const startsAt = parseResetDate(date)
  if (startsAt === null) {
    return undefined
  }

  const endsAt = addHours(startsAt, ACTIVITY_DAY_HOURS)

  return { date, startsAt, endsAt }
}

function toRarityCounts(counts: ReadonlyMap<ItemRarityName, number>): ActivityDayRarityCount[] {
  const order = Object.keys(ITEM_RARITIES)

  return [...counts]
    .map(([rarity, count]) => ({ rarity, count }))
    .sort((a, b) => order.indexOf(a.rarity) - order.indexOf(b.rarity))
}

function formatActivityTime(occurredAt: Date): string {
  return formatSeoulTime(occurredAt, ACTIVITY_TIME_PATTERN)
}

export function toActivityDayDetail(
  seasonId: number,
  day: ActivityDayRange,
  records: ActivityRecords
): ActivityDayDetail {
  const onDay = (record: { occurredAt: Date }) => occursIn(day, record)
  const raidCounts = new Map<string, RaidCount>()
  const legionCounts = new Map<string, NameCount>()
  for (const clear of records.clears.filter(onDay)) {
    if (clear.kind === 'raid') {
      countRaid(raidCounts, clear)
    } else {
      countName(legionCounts, clear.name)
    }
  }
  const rows = records.items
    .filter(onDay)
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
  const items: ActivityDayItem[] = []
  const oaths: ActivityDayOath[] = []
  const itemCounts = new Map<ItemRarityName, number>()
  const oathCounts = new Map<ItemRarityName, number>()
  const countAcquisition = ({ kind, rarityName }: Acquisition, count: number): void => {
    const counts = kind === 'item' ? itemCounts : oathCounts
    counts.set(rarityName, (counts.get(rarityName) ?? 0) + count)
  }

  for (const row of records.counts.filter(onDay)) {
    const acquisition = toCountedAcquisition(seasonId, row)

    if (acquisition !== undefined) {
      countAcquisition(acquisition, row.count)
    }
  }

  for (const row of rows) {
    const acquisition = toAcquisition(seasonId, row, records.itemDictionary)
    const at = formatActivityTime(row.occurredAt)

    // 갯수만 저장하는 등급이 정리 전 행으로 남아 있어도 갯수 저장분과 같게 보인다.
    if (acquisition !== undefined && !isNamedAcquisition(row.occurredAt, acquisition.rarityName)) {
      countAcquisition(acquisition, 1)
    } else if (acquisition?.kind === 'item') {
      items.push({ at, name: row.itemName, rarity: acquisition.rarityName })
    } else if (acquisition?.kind === 'oath') {
      oaths.push({ at, name: row.itemName, rarity: acquisition.rarityName })
    }
  }

  const enhancements = rows
    .flatMap((row) => row.enhancements)
    .map(({ occurredAt, kind, after, result }): ActivityDayEnhancement => {
      const at = formatActivityTime(occurredAt)

      return { at, kind, target: after, success: result }
    })
  const raids = toNameCounts(raidCounts, RAID_RELEASE_ORDER)
  const legions = toNameCounts(legionCounts, LEGION_RELEASE_ORDER)
  const itemRarityCounts = toRarityCounts(itemCounts)
  const oathRarityCounts = toRarityCounts(oathCounts)

  return {
    date: day.date,
    raids,
    legions,
    items,
    itemCounts: itemRarityCounts,
    oaths,
    oathCounts: oathRarityCounts,
    enhancements
  }
}

export function toSeasonDays(seasonId: number, records: ActivityRecords): ActivityDayDetail[] {
  const days = new Map<
    string,
    { clears: TimelineClear[]; items: ActivityItem[]; counts: ActivityItemCount[] }
  >()
  const recordsFor = (occurredAt: Date) => {
    const date = formatResetDate(occurredAt)
    const dayRecords = days.get(date) ?? { clears: [], items: [], counts: [] }
    days.set(date, dayRecords)

    return dayRecords
  }
  for (const clear of records.clears) {
    recordsFor(clear.occurredAt).clears.push(clear)
  }
  for (const item of records.items) {
    recordsFor(item.occurredAt).items.push(item)
  }
  for (const count of records.counts) {
    recordsFor(count.occurredAt).counts.push(count)
  }

  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, dayRecords]) => {
      const day = toActivityDayRange(date)
      if (day === undefined) {
        throw new Error('Invalid activity day')
      }
      const detail = toActivityDayDetail(seasonId, day, {
        ...dayRecords,
        itemDictionary: records.itemDictionary
      })
      const isEmpty =
        detail.raids.length +
          detail.legions.length +
          detail.items.length +
          detail.itemCounts.length +
          detail.oaths.length +
          detail.oathCounts.length +
          detail.enhancements.length ===
        0
      if (isEmpty) {
        return []
      }

      return [detail]
    })
}
