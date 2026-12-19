import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readItemAdoptionDateSnapshot,
  readSetAdoptionDateSnapshot,
  recordItemDictionary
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

test('날짜별 저장분을 아이템, 세트 통계 응답 모양으로 읽고, 저장한 적 없는 날짜는 빈 값을 준다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshot_read')
  const job = { jobId: 'synthetic-equipment-job', jobGrowId: 'synthetic-equipment-grow' }
  const snapshotDate = '2026-12-02'
  const computedAt = new Date('2026-12-02T21:00:00Z')
  const item = (itemId, name, count) => ({ itemId, name, typeDetail: null, count })
  const upgrades = [{ step: 1, options: [{ name: '합성 진의', count: 2 }] }]
  const equipmentSets = [{ setId: 'set-a', name: '합성 세트', count: 2 }]
  const oathSets = [{ setId: 1, name: '합성 서약', count: 2, options: [{ name: null, count: 2 }] }]
  const adoption = (sampleSize) => ({
    minFame: 117014,
    sampleSize,
    // 저장 행은 부위 ID 순이다.
    items: [
      { slotId: 'CREATURE', items: [item('creature-a', '합성 크리쳐', sampleSize)] },
      { slotId: 'TITLE', items: [item('title-a', '합성 칭호', sampleSize)] },
      {
        slotId: 'WEAPON',
        items: [item('weapon-a', '합성 무기', sampleSize), item('weapon-b', '합성 다른 무기', 1)]
      }
    ],
    equipmentSets,
    oathSets,
    oathUpgrades: upgrades
  })

  await recordItemDictionary(client, [
    {
      itemId: 'weapon-a',
      availableLevel: 115,
      itemType: '무기',
      itemTypeDetail: '도',
      itemRarity: '태초',
      setItemId: null,
      setItemName: null
    }
  ])

  const date = new Date(snapshotDate)
  const all = adoption(2)
  const dealer = adoption(3)
  await client.equipmentAdoptionDateSnapshot.createMany({
    data: [
      { ...job, snapshotDate: date, role: 'all', computedAt, ...all },
      { ...job, snapshotDate: date, role: 'dealer', computedAt, ...dealer }
    ]
  })

  const query = { ...job, snapshotDate }
  const withDictionary = (entry, rarity = null, level = null) => ({ ...entry, rarity, level })

  assert.deepEqual(await readItemAdoptionDateSnapshot(client, query), {
    computedAt,
    sampleSize: 2,
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          withDictionary(item('weapon-a', '합성 무기', 2), '태초', 115),
          withDictionary(item('weapon-b', '합성 다른 무기', 1))
        ]
      },
      { slotId: 'TITLE', items: [withDictionary(item('title-a', '합성 칭호', 2))] },
      { slotId: 'CREATURE', items: [withDictionary(item('creature-a', '합성 크리쳐', 2))] }
    ],
    oathUpgrades: upgrades
  })
  assert.equal(
    (await readItemAdoptionDateSnapshot(client, { ...query, role: 'dealer' })).sampleSize,
    3
  )
  assert.deepEqual(await readSetAdoptionDateSnapshot(client, query), {
    computedAt,
    sampleSize: 2,
    equipmentSets,
    oathSets,
    combos: []
  })
  assert.deepEqual(
    await readItemAdoptionDateSnapshot(client, { ...query, snapshotDate: '2026-12-10' }),
    { computedAt: null, sampleSize: 0, slots: [], oathUpgrades: [] }
  )
  assert.deepEqual(await readSetAdoptionDateSnapshot(client, { ...query, role: 'buffer' }), {
    computedAt: null,
    sampleSize: 0,
    equipmentSets: [],
    oathSets: [],
    combos: []
  })
})
