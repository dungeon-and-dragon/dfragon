import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  recoverTimelineSyncRequests,
  replaceSeasonBackfillRange
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const restartMigration = '20261117130000_restart_enhancement_backfill'
const blockRetiredMigration = '20261229170000_block_retired_timeline'
const dropRetiredMigration = '20261229170100_drop_retired_timeline'
const clearProgressMigration = '20261229170200_clear_retired_enhancement_progress'
const migrationsDirectory = new URL('../prisma/migrations/', import.meta.url)

const connect = (database) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })

async function recreateDatabase(database) {
  const admin = connect('timeline_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }
}

async function runMigration(client, name) {
  const sql = await readFile(new URL(`${name}/migration.sql`, migrationsDirectory), 'utf8')

  for (const statement of sql
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    await client.$executeRawUnsafe(statement)
  }
}

async function migrationNames() {
  return (await readdir(migrationsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()
}

async function runMigrationsBefore(client, until) {
  for (const name of (await migrationNames()).filter((name) => name < until)) {
    await runMigration(client, name)
  }
}

async function migratedDatabase(t, database) {
  await recreateDatabase(database)
  const client = connect(database)
  t.after(() => client.$disconnect())

  for (const name of await migrationNames()) {
    await runMigration(client, name)
  }

  return client
}

// 합성 캐릭터와 타임라인 행이다. 실제 캐릭터, Neople 응답과 관계없다.
const character = { serverId: 'cain', characterId: 'name-backfill' }
const at = (time) => new Date(`${time}+09:00`)
const event = (code, occurredAt, name, data = {}) => ({
  code,
  occurredAt,
  name,
  raidName: null,
  data
})
const item = (code, occurredAt, name) => ({
  code,
  occurredAt,
  name,
  itemId: null,
  itemName: null,
  itemRarity: null,
  data: {}
})
const nameChange = event(102, at('2020-02-01T00:00:00'), '캐릭터명 변경', {
  beforeName: '합성이전',
  afterName: '합성이후'
})
const amplify = item(402, at('2020-02-03T00:00:00'), '아이템 증폭')

test('중천 전 타임라인 migration은 기록과 요청을 지우고 중천 시작부터는 보존한다', {
  skip: port === undefined
}, async (t) => {
  const database = 'timeline_backfill_retired'
  await recreateDatabase(database)
  const client = connect(database)
  t.after(() => client.$disconnect())
  await runMigrationsBefore(client, blockRetiredMigration)

  const startedAt = at('2026-11-01T00:00:00')
  const since = at('2025-01-09T06:00:00')
  const before = new Date(since.getTime() - 1)
  const keptEvent = { ...character, ...event(201, since, '중천') }
  const protectedCodes = [100, 101, 102, 103, 104, 105, 199, 401, 402]
  const protectedEvents = protectedCodes.map((code) => ({
    ...character,
    ...event(code, before, '보존', { code })
  }))
  const retiredEvent = { ...character, ...event(201, before, '선계') }
  const protectedItems = [
    '2017-09-21T00:00:00',
    '2018-08-09T06:00:00',
    '2020-01-09T06:00:00',
    '2022-03-17T06:00:00',
    '2023-09-14T06:00:00'
  ].flatMap((time) => {
    const occurredAt = at(time)

    return [401, 402].map((code) => ({
      ...character,
      ...item(code, occurredAt, '보존'),
      itemRarity: '에픽',
      itemId: 'synthetic-item',
      data: { result: true, after: 12 }
    }))
  })
  const keptItem = { ...character, ...item(403, since, '중천') }
  const retiredItem = { ...character, ...item(403, before, '선계') }
  const retainedItemData = [...protectedItems, keptItem]
  const keptCount = {
    ...character,
    code: 505,
    occurredAt: since,
    itemRarity: '레전더리',
    count: 1,
    equipmentLevel: 115
  }
  const retiredCount = { ...keptCount, occurredAt: before }
  const keptState = { ...character, seasonId: 10, backfilledUntil: since, completedAt: startedAt }
  const retiredState = { ...keptState, seasonId: 9, backfilledUntil: before }
  const sync = { ...character, kind: 'sync', seasonId: 0, startedAt, awaitedAt: startedAt }
  const season = { ...character, kind: 'season-backfill', seasonId: 10, startedAt }
  const retiredSeason = { ...season, seasonId: 9 }
  const enhancement = { ...sync, kind: 'enhancement-backfill' }

  await client.timelineEvent.createMany({ data: [...protectedEvents, keptEvent, retiredEvent] })
  const retainedEvents = await client.timelineEvent.findMany({
    where: { OR: [{ code: { in: protectedCodes } }, { occurredAt: { gte: since } }] },
    orderBy: { id: 'asc' }
  })
  await client.timelineItem.createMany({ data: [...retainedItemData, retiredItem] })
  const retainedItems = await client.timelineItem.findMany({
    where: { OR: [{ code: { in: protectedCodes } }, { occurredAt: { gte: since } }] },
    orderBy: { id: 'asc' }
  })
  const lastInserted = await client.timelineItem.findFirstOrThrow({ orderBy: { id: 'desc' } })
  await client.timelineItemCount.createMany({ data: [keptCount, retiredCount] })
  await client.timelineSeasonBackfill.createMany({ data: [keptState, retiredState] })
  await client.timelineSyncRequest.createMany({ data: [sync, season, retiredSeason, enhancement] })
  const requests = () => client.timelineSyncRequest.findMany({ orderBy: { seasonId: 'asc' } })
  const retainedRequests = (await requests()).filter(
    ({ kind, seasonId }) => kind === 'sync' || (kind === 'season-backfill' && seasonId === 10)
  )
  await client.timelineSyncState.create({
    data: {
      ...character,
      syncedFrom: since,
      syncedUntil: startedAt,
      enhancementBackfilledUntil: before
    }
  })

  await runMigration(client, blockRetiredMigration)
  await assert.rejects(client.timelineEvent.create({ data: retiredEvent }))
  await assert.rejects(client.timelineSeasonBackfill.create({ data: retiredState }))
  await assert.rejects(client.timelineSyncRequest.create({ data: retiredSeason }))
  await assert.rejects(client.timelineSyncRequest.create({ data: enhancement }))

  await runMigration(client, dropRetiredMigration)
  await runMigration(client, clearProgressMigration)
  assert.deepEqual(await client.timelineEvent.findMany({ orderBy: { id: 'asc' } }), retainedEvents)
  assert.deepEqual(await client.timelineItem.findMany({ orderBy: { id: 'asc' } }), retainedItems)
  const inserted = await client.timelineItem.create({ data: keptItem })
  assert.ok(inserted.id > lastInserted.id)
  assert.deepEqual(await client.timelineItemCount.findMany(), [keptCount])
  assert.deepEqual(await client.timelineSeasonBackfill.findMany(), [keptState])
  assert.deepEqual(await requests(), retainedRequests)
  assert.deepEqual(
    await client.timelineSyncState.findUniqueOrThrow({
      where: { serverId_characterId: character },
      select: { syncedFrom: true, syncedUntil: true, enhancementBackfilledUntil: true }
    }),
    { syncedFrom: since, syncedUntil: startedAt, enhancementBackfilledUntil: null }
  )
  assert.deepEqual(
    (await client.season.findMany({ orderBy: { id: 'asc' }, select: { id: true } })).map(
      ({ id }) => id
    ),
    [5, 6, 7, 8, 9, 10, 11]
  )
  assert.deepEqual(
    await client.$queryRaw`
      SELECT inhrelid::regclass::text AS name
      FROM pg_inherits
      WHERE inhparent IN ('timeline_items'::regclass, 'timeline_item_counts'::regclass)
      ORDER BY name`,
    [
      { name: 'timeline_item_counts_season_10' },
      { name: 'timeline_item_counts_season_11' },
      { name: 'timeline_items_season_10' },
      { name: 'timeline_items_season_11' },
      { name: 'timeline_items_season_5' },
      { name: 'timeline_items_season_6' },
      { name: 'timeline_items_season_7' },
      { name: 'timeline_items_season_8' },
      { name: 'timeline_items_season_9' }
    ]
  )
  await assert.rejects(client.timelineItem.create({ data: retiredItem }))
  await assert.rejects(client.timelineItemCount.create({ data: retiredCount }))
  const recoveredRequests = retainedRequests.map((request) => ({ ...request, startedAt: null }))
  for (let run = 0; run < 2; run++) {
    await recoverTimelineSyncRequests(client)
    assert.deepEqual(await requests(), recoveredRequests)
    assert.deepEqual(
      await client.timelineEvent.findMany({ orderBy: { id: 'asc' } }),
      retainedEvents
    )
    assert.deepEqual(await client.timelineItem.findMany({ orderBy: { id: 'asc' } }), [
      ...retainedItems,
      inserted
    ])
    assert.deepEqual(await client.timelineItemCount.findMany(), [keptCount])
    assert.deepEqual(await client.timelineSeasonBackfill.findMany(), [keptState])
  }
})

test('시즌 받기가 같은 구간을 다시 저장해도 기존 이름 변경과 증폭이 중복되지 않는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'timeline_season_after_backfill')
  const start = at('2025-01-09T06:00:00')
  const end = at('2025-04-08T05:59:00')
  const rename = { ...nameChange, occurredAt: start }
  const amplification = { ...amplify, occurredAt: end }

  await client.timelineEvent.create({ data: { ...character, ...rename } })
  await client.timelineItem.create({ data: { ...character, ...amplification } })
  await replaceSeasonBackfillRange(
    client,
    character,
    10,
    { start, end },
    [rename],
    [amplification],
    []
  )

  const events = await client.timelineEvent.findMany({
    where: character,
    select: { code: true, occurredAt: true }
  })
  const items = await client.timelineItem.findMany({
    where: character,
    select: { code: true, occurredAt: true }
  })

  assert.deepEqual(events, [{ code: 102, occurredAt: start }])
  assert.deepEqual(items, [{ code: 402, occurredAt: end }])
})

test('백필 위치를 비우는 migration은 강화 백필 위치만 비우고 정기 동기화 위치와 타임라인 행은 그대로 둔다', {
  skip: port === undefined
}, async (t) => {
  const database = 'timeline_backfill_restart'
  await recreateDatabase(database)
  const client = connect(database)
  t.after(() => client.$disconnect())
  await runMigrationsBefore(client, restartMigration)

  const syncedUntil = at('2026-11-01T00:00:00')
  const finished = { serverId: 'cain', characterId: 'backfill-finished' }
  const partial = { serverId: 'cain', characterId: 'backfill-partial' }
  const neverBackfilled = { serverId: 'cain', characterId: 'backfill-never' }
  await client.timelineSyncState.createMany({
    data: [
      { ...finished, syncedUntil, enhancementBackfilledUntil: at('2025-01-09T05:59:00') },
      { ...partial, syncedUntil, enhancementBackfilledUntil: at('2020-02-29T00:00:00') },
      { ...neverBackfilled, syncedUntil }
    ]
  })
  await client.timelineItem.create({ data: { ...finished, ...amplify } })

  await runMigration(client, restartMigration)

  for (const target of [finished, partial, neverBackfilled]) {
    const state = await client.timelineSyncState.findUniqueOrThrow({
      where: { serverId_characterId: target },
      select: { enhancementBackfilledUntil: true }
    })
    assert.equal(state.enhancementBackfilledUntil, null)
  }
  assert.deepEqual(
    (await client.timelineSyncState.findMany({ select: { syncedUntil: true } })).map(
      (state) => state.syncedUntil
    ),
    [syncedUntil, syncedUntil, syncedUntil]
  )
  assert.equal(await client.timelineItem.count({ where: finished }), 1)
})
