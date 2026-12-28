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
const adventureNameChange = event(105, at('2020-02-01T12:00:00'), '모험단명 변경', {
  beforeName: '합성모험단',
  afterName: '새합성모험단'
})
const amplify = item(402, at('2020-02-03T00:00:00'), '아이템 증폭')

test('시작할 때 대기 중이거나 중단된 강화 백필 요청만 지우고 재시작해도 이력, 진행 위치와 다른 요청을 보존한다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'timeline_backfill_retired')
  const startedAt = at('2026-11-01T00:00:00')
  const progress = at('2020-02-29T00:00:00')
  const waiting = { ...character, kind: 'enhancement-backfill' }
  const running = { ...waiting, characterId: 'interrupted', startedAt }
  const sync = { ...character, kind: 'sync', startedAt, awaitedAt: startedAt }
  const season = { ...character, kind: 'season-backfill', seasonId: 10 }

  await recoverTimelineSyncRequests(client)
  await client.timelineEvent.createMany({
    data: [
      { ...character, ...nameChange },
      { ...character, ...adventureNameChange }
    ]
  })
  await client.timelineItem.create({ data: { ...character, ...amplify } })
  await client.timelineSyncState.create({
    data: { ...character, enhancementBackfilledUntil: progress }
  })
  await client.timelineSyncRequest.createMany({ data: [waiting, running, sync, season] })

  const stored = async () => {
    const events = await client.timelineEvent.findMany({ orderBy: { id: 'asc' } })
    const items = await client.timelineItem.findMany()
    const states = await client.timelineSyncState.findMany()

    return { events, items, states }
  }
  const requests = () => client.timelineSyncRequest.findMany({ orderBy: { kind: 'asc' } })
  const history = await stored()
  const active = (await requests()).filter(({ kind }) => kind !== 'enhancement-backfill')
  const recovered = active.map((request) => ({ ...request, startedAt: null }))

  for (let run = 0; run < 2; run++) {
    await recoverTimelineSyncRequests(client)
    assert.deepEqual(await requests(), recovered)
    assert.deepEqual(await stored(), history)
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
