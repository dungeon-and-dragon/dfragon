import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { recordContentFirstClears } from './content-first-clear.js'
import type { Prisma } from './generated/prisma/client.js'

export type TimelineEventInput = {
  code: number
  occurredAt: Date
  name: string
  raidName: string | null
  data: Record<string, unknown>
}

export type TimelineItemInput = {
  code: number
  occurredAt: Date
  name: string
  itemId: string | null
  itemName: string | null
  itemRarity: string | null
  data: Record<string, unknown>
}

export type TimelineItemCountInput = {
  code: number
  occurredAt: Date
  itemRarity: string
  equipmentLevel: number
  count: number
}

export type TimelineCharacter = {
  serverId: string
  characterId: string
}

export type TimelineRange = {
  start: Date
  end: Date
}

export type TimelineSyncState = {
  syncedUntil: Date | null
  lastSucceededAt: Date | null
}

export type SeasonBackfillState = TimelineCharacter & {
  backfilledUntil: Date
  completedAt: Date | null
}

export type TimelineEventRow = {
  code: number
  occurredAt: Date
  name: string
  raidName: string | null
  data: unknown
}

export type TimelineItemRow = {
  id: bigint
  code: number
  occurredAt: Date
  name: string
  itemId: string | null
  itemName: string | null
  itemRarity: string | null
  data: unknown
}

export type RecentTimelineEventRow = TimelineEventRow & { id: bigint }

export type RecentTimelineEventQuery = Omit<RecentTimelineItemQuery, 'itemRarities'>

export type CharacterTimelineEventRow = TimelineCharacter & TimelineEventRow

export type CharacterTimelineItemRow = TimelineCharacter & TimelineItemRow

export type CharacterTimelineItemCountRow = TimelineCharacter & TimelineItemCountInput

export type StoredSeason = {
  id: number
  name: string
  startsAt: Date
}

export type TimelineItemCursor = {
  occurredAt: Date
  id: bigint
}

export type RecentTimelineItemQuery = {
  codes: readonly number[]
  itemRarities?: readonly string[]
  limit: number
  before?: TimelineItemCursor
}

// pg_advisory_xact_lock(int, int)는 Prisma migrate의 단일 bigint key와 다른 lock 공간을 쓴다.
// 캐릭터 hash가 겹치면 다른 캐릭터의 교체가 잠깐 기다릴 뿐 결과는 같다.
const timelineLockNamespace = 1175
// Prisma interactive transaction의 기본 5초에는 lock 대기도 들어간다. 로컬 PostgreSQL 18.6에서
// items 1만 행 교체가 약 1초, 5만 행이 약 5초 걸렸다. 같은 캐릭터 교체 하나를 기다려도 끝나게 둔다.
const replaceTimeout = 60_000

function isInRange(occurredAt: Date, range: TimelineRange): boolean {
  return occurredAt >= range.start && occurredAt <= range.end
}

function toJson(data: Record<string, unknown>): Prisma.InputJsonObject {
  // Neople 응답 JSON에서 꺼낸 객체라 JSON 값만 담는다.
  return data as Prisma.InputJsonObject
}

function lockCharacter(
  transaction: Prisma.TransactionClient,
  { serverId, characterId }: TimelineCharacter
): Promise<unknown> {
  return transaction.$executeRaw`SELECT pg_advisory_xact_lock(${timelineLockNamespace}::int, hashtext(${`${serverId}/${characterId}`}))`
}

function toEventData({ serverId, characterId }: TimelineCharacter, event: TimelineEventInput) {
  return {
    serverId,
    characterId,
    code: event.code,
    occurredAt: event.occurredAt,
    name: event.name,
    raidName: event.raidName,
    data: toJson(event.data)
  }
}

// 열로 꺼낸 값은 data에 다시 저장하지 않는다. 행마다 약 120B라 timeline_items 전체에서 수십 GB를 차지했다(2026-12-01).
function withoutItemColumns(data: Record<string, unknown>): Record<string, unknown> {
  const { itemId, itemName, itemRarity, ...rest } = data

  return rest
}

function toItemData({ serverId, characterId }: TimelineCharacter, item: TimelineItemInput) {
  const data = toJson(withoutItemColumns(item.data))

  return {
    serverId,
    characterId,
    code: item.code,
    occurredAt: item.occurredAt,
    name: item.name,
    itemId: item.itemId,
    itemName: item.itemName,
    itemRarity: item.itemRarity,
    data
  }
}

function toItemCountData(
  { serverId, characterId }: TimelineCharacter,
  { code, occurredAt, itemRarity, equipmentLevel, count }: TimelineItemCountInput
) {
  return { serverId, characterId, code, occurredAt, itemRarity, equipmentLevel, count }
}

function assertRowsInRange(
  range: TimelineRange,
  events: readonly TimelineEventInput[],
  items: readonly TimelineItemInput[],
  counts: readonly TimelineItemCountInput[] = []
): void {
  // 구간 밖 행을 넣으면 그 구간을 교체할 때 지워지지 않고 두 번 들어간다.
  if (![...events, ...items, ...counts].every((row) => isInRange(row.occurredAt, range))) {
    throw new RangeError('Timeline row outside replaced range')
  }
}

async function replaceRangeRows(
  transaction: Prisma.TransactionClient,
  character: TimelineCharacter,
  range: TimelineRange,
  events: readonly TimelineEventInput[],
  items: readonly TimelineItemInput[],
  counts: readonly TimelineItemCountInput[]
): Promise<void> {
  const { serverId, characterId } = character
  const occurredAt = { gte: range.start, lte: range.end }
  const where = { serverId, characterId, occurredAt }

  // 같은 캐릭터의 교체가 겹치면 둘 다 지운 뒤 넣어 행이 두 번 들어가므로 지우기 전에 잡는다.
  await lockCharacter(transaction, character)
  await transaction.timelineEvent.deleteMany({ where })
  await transaction.timelineItem.deleteMany({ where })
  await transaction.timelineItemCount.deleteMany({ where })
  await transaction.timelineEvent.createMany({
    data: events.map((event) => toEventData(character, event))
  })
  await transaction.timelineItem.createMany({
    data: items.map((item) => toItemData(character, item))
  })
  await transaction.timelineItemCount.createMany({
    data: counts.map((count) => toItemCountData(character, count))
  })
  await recordContentFirstClears(transaction, character, range)
}

export async function replaceTimelineRange(
  client: DatabaseClient,
  character: TimelineCharacter,
  range: TimelineRange,
  events: readonly TimelineEventInput[],
  items: readonly TimelineItemInput[],
  counts: readonly TimelineItemCountInput[]
): Promise<void> {
  assertRowsInRange(range, events, items, counts)
  const { serverId, characterId } = character

  await client.$transaction(
    async (transaction) => {
      await replaceRangeRows(transaction, character, range, events, items, counts)
      await transaction.timelineSyncState.upsert({
        where: { serverId_characterId: { serverId, characterId } },
        create: { serverId, characterId, syncedFrom: range.start, syncedUntil: range.end },
        update: { syncedUntil: range.end }
      })
      // 백필이나 실패 기록이 먼저 만든 행에는 시작 시각이 없어, 처음 저장한 구간의 시작을 여기서 채운다.
      await transaction.timelineSyncState.updateMany({
        where: { serverId, characterId, syncedFrom: null },
        data: { syncedFrom: range.start }
      })
    },
    { timeout: replaceTimeout }
  )
}

export async function replaceEnhancementBackfillRange(
  client: DatabaseClient,
  character: TimelineCharacter,
  range: TimelineRange,
  codes: readonly number[],
  events: readonly TimelineEventInput[],
  items: readonly TimelineItemInput[]
): Promise<void> {
  assertRowsInRange(range, events, items)
  // 백필 코드가 아닌 행을 넣으면 같은 구간을 다시 교체할 때 지워지지 않고 두 번 들어간다.
  if (![...events, ...items].every((row) => codes.includes(row.code))) {
    throw new RangeError('Timeline row outside replaced backfill')
  }

  const { serverId, characterId } = character
  const where = {
    serverId,
    characterId,
    code: { in: [...codes] },
    occurredAt: { gte: range.start, lte: range.end }
  }

  await client.$transaction(
    async (transaction) => {
      await lockCharacter(transaction, character)
      await transaction.timelineEvent.deleteMany({ where })
      await transaction.timelineItem.deleteMany({ where })
      await transaction.timelineEvent.createMany({
        data: events.map((event) => toEventData(character, event))
      })
      await transaction.timelineItem.createMany({
        data: items.map((item) => toItemData(character, item))
      })
      await transaction.timelineSyncState.upsert({
        where: { serverId_characterId: { serverId, characterId } },
        create: { serverId, characterId, enhancementBackfilledUntil: range.end },
        update: { enhancementBackfilledUntil: range.end }
      })
    },
    { timeout: replaceTimeout }
  )
}

export async function replaceSeasonBackfillRange(
  client: DatabaseClient,
  character: TimelineCharacter,
  seasonId: number,
  range: TimelineRange,
  events: readonly TimelineEventInput[],
  items: readonly TimelineItemInput[],
  counts: readonly TimelineItemCountInput[]
): Promise<void> {
  assertRowsInRange(range, events, items, counts)
  const { serverId, characterId } = character

  await client.$transaction(
    async (transaction) => {
      await replaceRangeRows(transaction, character, range, events, items, counts)
      await transaction.timelineSeasonBackfill.upsert({
        where: { serverId_characterId_seasonId: { serverId, characterId, seasonId } },
        create: { serverId, characterId, seasonId, backfilledUntil: range.end },
        update: { backfilledUntil: range.end }
      })
    },
    { timeout: replaceTimeout }
  )
}

export async function recordSeasonBackfillCompleted(
  client: DatabaseClient,
  { serverId, characterId }: TimelineCharacter,
  seasonId: number
): Promise<void> {
  await client.timelineSeasonBackfill.update({
    where: { serverId_characterId_seasonId: { serverId, characterId, seasonId } },
    data: { completedAt: new Date() }
  })
}

export function readSeasonBackfillStates(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  seasonId: number
): Promise<SeasonBackfillState[]> {
  return client.timelineSeasonBackfill.findMany({
    where: {
      OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })),
      seasonId
    },
    orderBy: [{ serverId: 'asc' }, { characterId: 'asc' }],
    select: { serverId: true, characterId: true, backfilledUntil: true, completedAt: true }
  })
}

export async function readEnhancementBackfilledUntil(
  client: DatabaseClient,
  { serverId, characterId }: TimelineCharacter
): Promise<Date | null> {
  const state = await client.timelineSyncState.findUnique({
    where: { serverId_characterId: { serverId, characterId } },
    select: { enhancementBackfilledUntil: true }
  })

  if (state === null) {
    return null
  }

  return state.enhancementBackfilledUntil
}

export type TimelineSyncStateRow = TimelineCharacter & {
  syncedFrom: Date | null
  lastSucceededAt: Date | null
  enhancementBackfilledUntil: Date | null
}

export function readTimelineSyncStates(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[]
): Promise<TimelineSyncStateRow[]> {
  return client.timelineSyncState.findMany({
    where: { OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })) },
    select: {
      serverId: true,
      characterId: true,
      syncedFrom: true,
      lastSucceededAt: true,
      enhancementBackfilledUntil: true
    }
  })
}

export async function readTimelineSyncedFrom(
  client: DatabaseClient,
  { serverId, characterId }: TimelineCharacter
): Promise<Date | null> {
  const state = await client.timelineSyncState.findUnique({
    where: { serverId_characterId: { serverId, characterId } },
    select: { syncedFrom: true }
  })

  if (state === null) {
    return null
  }

  return state.syncedFrom
}

export async function readTimelineSyncState(
  client: DatabaseClient,
  character: TimelineCharacter
): Promise<TimelineSyncState | undefined> {
  const { serverId, characterId } = character
  const state = await client.timelineSyncState.findUnique({
    where: { serverId_characterId: { serverId, characterId } },
    select: { syncedUntil: true, lastSucceededAt: true }
  })

  if (state === null) {
    return undefined
  }

  return state
}

export async function recordTimelineSyncSuccess(
  client: DatabaseClient,
  character: TimelineCharacter
): Promise<void> {
  const { serverId, characterId } = character
  const now = new Date()
  const result = { lastAttemptedAt: now, lastSucceededAt: now, lastFailure: null }
  await client.timelineSyncState.upsert({
    where: { serverId_characterId: { serverId, characterId } },
    create: { serverId, characterId, ...result },
    update: result
  })
}

export async function recordTimelineSyncFailure(
  client: DatabaseClient,
  character: TimelineCharacter,
  failure: string
): Promise<void> {
  const { serverId, characterId } = character
  const result = { lastAttemptedAt: new Date(), lastFailure: failure }
  await client.timelineSyncState.upsert({
    where: { serverId_characterId: { serverId, characterId } },
    create: { serverId, characterId, ...result },
    update: result
  })
}

export function readSeasons(client: DatabaseTransaction): Promise<StoredSeason[]> {
  return client.season.findMany({
    orderBy: { startsAt: 'asc' },
    select: { id: true, name: true, startsAt: true }
  })
}

// Neople은 시각을 분 단위로, 행을 최신 순으로 주고 그 순서대로 저장하므로 같은 시각에서는 id가 클수록 오래된 기록이다.
export function readTimelineEvents(
  client: DatabaseClient,
  character: TimelineCharacter,
  codes: readonly number[],
  since: Date
): Promise<TimelineEventRow[]> {
  const { serverId, characterId } = character

  return client.timelineEvent.findMany({
    where: { serverId, characterId, code: { in: [...codes] }, occurredAt: { gte: since } },
    orderBy: [{ occurredAt: 'asc' }, { id: 'desc' }],
    select: { code: true, occurredAt: true, name: true, raidName: true, data: true }
  })
}

export function readCharactersTimelineEvents(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  codes: readonly number[],
  since: Date,
  until?: Date
): Promise<CharacterTimelineEventRow[]> {
  return client.timelineEvent.findMany({
    where: {
      OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })),
      code: { in: [...codes] },
      occurredAt: { gte: since, lt: until }
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'desc' }],
    select: {
      serverId: true,
      characterId: true,
      code: true,
      occurredAt: true,
      name: true,
      raidName: true,
      data: true
    }
  })
}

export function readCharactersTimelineItems(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  codes: readonly number[],
  since: Date,
  until?: Date
): Promise<CharacterTimelineItemRow[]> {
  return client.timelineItem.findMany({
    where: {
      OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })),
      code: { in: [...codes] },
      occurredAt: { gte: since, lt: until }
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'desc' }],
    select: {
      serverId: true,
      characterId: true,
      id: true,
      code: true,
      occurredAt: true,
      name: true,
      itemId: true,
      itemName: true,
      itemRarity: true,
      data: true
    }
  })
}

export function readCharactersTimelineItemCounts(
  client: DatabaseTransaction,
  characters: readonly TimelineCharacter[],
  since: Date,
  until?: Date
): Promise<CharacterTimelineItemCountRow[]> {
  return client.timelineItemCount.findMany({
    where: {
      OR: characters.map(({ serverId, characterId }) => ({ serverId, characterId })),
      occurredAt: { gte: since, lt: until }
    },
    orderBy: [{ occurredAt: 'asc' }],
    select: {
      serverId: true,
      characterId: true,
      code: true,
      occurredAt: true,
      itemRarity: true,
      equipmentLevel: true,
      count: true
    }
  })
}

export function readRecentTimelineEvents(
  client: DatabaseTransaction,
  character: TimelineCharacter,
  { codes, limit, before }: RecentTimelineEventQuery
): Promise<RecentTimelineEventRow[]> {
  const { serverId, characterId } = character

  return client.timelineEvent.findMany({
    where: {
      serverId,
      characterId,
      code: { in: [...codes] },
      OR: before && [
        { occurredAt: { lt: before.occurredAt } },
        { occurredAt: before.occurredAt, id: { gt: before.id } }
      ]
    },
    orderBy: [{ occurredAt: 'desc' }, { id: 'asc' }],
    take: limit,
    select: { id: true, code: true, occurredAt: true, name: true, raidName: true, data: true }
  })
}

export function readRecentTimelineItems(
  client: DatabaseTransaction,
  character: TimelineCharacter,
  { codes, itemRarities, limit, before }: RecentTimelineItemQuery
): Promise<TimelineItemRow[]> {
  const { serverId, characterId } = character

  return client.timelineItem.findMany({
    where: {
      serverId,
      characterId,
      code: { in: [...codes] },
      itemRarity: itemRarities && { in: [...itemRarities] },
      OR: before && [
        { occurredAt: { lt: before.occurredAt } },
        { occurredAt: before.occurredAt, id: { gt: before.id } }
      ]
    },
    orderBy: [{ occurredAt: 'desc' }, { id: 'asc' }],
    take: limit,
    select: {
      id: true,
      code: true,
      occurredAt: true,
      name: true,
      itemId: true,
      itemName: true,
      itemRarity: true,
      data: true
    }
  })
}
