import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readCharactersTimelineItemCounts,
  replaceSeasonBackfillRange,
  replaceTimelineRange
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrationsDirectory = new URL('../prisma/migrations/', import.meta.url)

const connect = (database) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })

async function migratedDatabase(t, database) {
  const admin = connect('timeline_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }

  const client = connect(database)
  t.after(() => client.$disconnect())
  const names = (await readdir(migrationsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()

  for (const name of names) {
    const sql = await readFile(new URL(`${name}/migration.sql`, migrationsDirectory), 'utf8')

    for (const statement of sql
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)) {
      await client.$executeRawUnsafe(statement)
    }
  }

  return client
}

// 합성 캐릭터와 획득 갯수다. 실제 캐릭터, Neople 응답과 관계없다.
const character = { serverId: 'cain', characterId: 'item-counts' }
const other = { serverId: 'cain', characterId: 'item-counts-other' }
const at = (time) => new Date(`${time}+09:00`)
const legendary = (time, count, equipmentLevel = 115) => ({
  code: 505,
  occurredAt: at(time),
  itemRarity: '레전더리',
  equipmentLevel,
  count
})
const range = { start: at('2026-07-18T06:00:00'), end: at('2026-07-19T06:00:00') }

const storedCounts = async (client, characters = [character]) =>
  (await readCharactersTimelineItemCounts(client, characters, at('2017-09-21T00:00:00')))
    .map(
      ({ characterId, occurredAt, count }) => `${characterId}|${occurredAt.toISOString()}|${count}`
    )
    .toSorted()

test('같은 구간을 다시 교체하면 그 구간의 갯수를 새로 받은 값으로 바꾸고 구간 밖과 다른 캐릭터의 갯수는 그대로 둔다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'timeline_item_counts_replace')
  const outside = legendary('2026-07-17T12:00:00', 1)
  await replaceTimelineRange(
    client,
    character,
    { start: at('2026-07-17T06:00:00'), end: at('2026-07-18T05:59:00') },
    [],
    [],
    [outside]
  )
  await replaceTimelineRange(client, other, range, [], [], [legendary('2026-07-18T12:00:00', 4)])

  for (const count of [2, 3]) {
    await replaceTimelineRange(
      client,
      character,
      range,
      [],
      [],
      [legendary('2026-07-18T12:00:00', count), legendary('2026-07-18T12:00:00', 1, 0)]
    )
  }

  assert.deepEqual(
    await storedCounts(client, [character, other]),
    [
      `item-counts|${outside.occurredAt.toISOString()}|1`,
      `item-counts|${at('2026-07-18T12:00:00').toISOString()}|3`,
      `item-counts|${at('2026-07-18T12:00:00').toISOString()}|1`,
      `item-counts-other|${at('2026-07-18T12:00:00').toISOString()}|4`
    ].toSorted()
  )
})

test('시즌 받기도 같은 구간의 갯수를 바꾸고, 구간 밖 갯수를 받으면 저장하지 않고 거절한다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'timeline_item_counts_season')
  await replaceTimelineRange(
    client,
    character,
    range,
    [],
    [],
    [legendary('2026-07-18T12:00:00', 2)]
  )
  await replaceSeasonBackfillRange(
    client,
    character,
    11,
    range,
    [],
    [],
    [legendary('2026-07-18T13:00:00', 5)]
  )

  const countsCrossingRange = [
    legendary('2026-07-18T14:00:00', 1),
    legendary('2026-07-19T06:01:00', 1)
  ]

  await assert.rejects(
    replaceSeasonBackfillRange(client, character, 11, range, [], [], countsCrossingRange),
    RangeError
  )
  assert.deepEqual(await storedCounts(client), [
    `item-counts|${at('2026-07-18T13:00:00').toISOString()}|5`
  ])
})
