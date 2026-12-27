import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrations = new URL('../prisma/migrations/', import.meta.url)
const migrationName = '20261227120000_add_search_filter_visibility'

function connect(database) {
  return createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })
}

async function applyMigration(client, name) {
  const sql = await readFile(new URL(`${name}/migration.sql`, migrations), 'utf8')

  for (const statement of sql
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    await client.$executeRawUnsafe(statement)
  }
}

test('검색 선택지 migration은 정한 세트와 장비, 당시 집계의 115레벨 태초 무기만 승인한다', {
  skip: port === undefined
}, async (t) => {
  const database = `search_filter_migration_${randomBytes(4).toString('hex')}`
  const admin = connect('timeline_test')
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  const client = connect(database)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  const names = (await readdir(migrations, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name < migrationName)
    .map(({ name }) => name)
    .toSorted()
  for (const name of names) {
    await applyMigration(client, name)
  }

  await client.$executeRaw`
    INSERT INTO items (item_id, available_level, item_rarity) VALUES
      ('primeval', 115, '태초'), ('primeval-variant', 115, '태초'), ('old', 110, '태초'),
      ('epic', 115, '에픽'), ('not-worn', 115, '태초'), ('not-weapon', 115, '태초')`
  await client.$executeRaw`
    INSERT INTO item_adoption (job_id, job_grow_id, role, slot_id, item_id, item_name, count, computed_at)
    SELECT 'job', 'grow', 'all', slot_id, item_id, item_name, count, now()
    FROM (VALUES
      ('WEAPON', 'primeval', '합성 무기', 5), ('WEAPON', 'primeval', '합성 무기', 3),
      ('WEAPON', 'primeval-variant', '검은 질병의 합성 무기', 4), ('WEAPON', 'old', '지난 시즌 무기', 1),
      ('WEAPON', 'epic', '에픽 무기', 1), ('WEAPON', 'no-dictionary', '사전에 없는 무기', 1),
      ('RING', 'not-weapon', '합성 반지', 1)
    ) AS worn(slot_id, item_id, item_name, count)`
  await client.$executeRaw`
    INSERT INTO set_adoption
      (job_id, job_grow_id, role, equipment_set_id, equipment_set_name, oath_set_id, oath_set_option, count, computed_at)
    VALUES ('job', 'grow', 'all', 'odyssey', '오디세이 고급', 16214, '다른 선택지', 6, now())`

  const readOriginal = async () =>
    Promise.all([
      client.$queryRaw`SELECT * FROM items ORDER BY item_id`,
      client.$queryRaw`SELECT * FROM item_adoption ORDER BY id`,
      client.$queryRaw`SELECT * FROM set_adoption ORDER BY id`
    ])
  const original = await readOriginal()

  await applyMigration(client, migrationName)

  const counts = await client.$queryRaw`
    SELECT kind::text, count(*)::int AS count FROM search_filter_visibility
    WHERE shown GROUP BY kind ORDER BY search_filter_visibility.kind`
  assert.deepEqual(counts, [
    { kind: 'equipmentSet', count: 12 },
    { kind: 'weapon', count: 2 },
    { kind: 'uniqueItem', count: 4 },
    { kind: 'oathSet', count: 12 },
    { kind: 'oathOption', count: 36 }
  ])

  const weapons = await client.$queryRaw`
    SELECT id FROM search_filter_visibility WHERE kind = 'weapon' ORDER BY id`
  assert.deepEqual(weapons, [{ id: 'primeval' }, { id: 'primeval-variant' }])
  const options = await client.$queryRaw`
    SELECT option_name AS option FROM search_filter_visibility
    WHERE kind = 'oathOption' AND id = '16204' ORDER BY option_name`
  assert.deepEqual(options.map(({ option }) => option).toSorted(), [
    '용투 : 세계를 태우는 불꽃',
    '용투 : 싸워야만 하는 운명',
    '용투 : 용제 강림'
  ])

  await assert.rejects(
    client.$executeRaw`
      INSERT INTO search_filter_visibility (kind, id, name)
      VALUES ('oathOption', '1234', '옵션 없는 서약')`,
    /search_filter_visibility_option_check/
  )

  assert.deepEqual(await readOriginal(), original)
  await client.$executeRaw`DROP TABLE search_filter_visibility`
  await client.$executeRaw`DROP TYPE "SearchFilterKind"`
  assert.deepEqual(await readOriginal(), original)
})
