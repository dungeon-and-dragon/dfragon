import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrationsDirectory = new URL('../prisma/migrations/', import.meta.url)
const rollbackSql = 'DROP TABLE "equipment_adoption_snapshots"'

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

async function migratedDatabase(t, database) {
  await recreateDatabase(database)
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

const insertSnapshot = (
  client,
  { snapshotDate = '2026-12-02', jobGrowId = 'synthetic-grow', role = 'all' } = {}
) =>
  client.$executeRawUnsafe(
    `INSERT INTO "equipment_adoption_snapshots"
       ("snapshot_date", "job_id", "job_grow_id", "role", "computed_at", "min_fame", "sample_size",
        "items", "equipment_sets", "oath_sets", "oath_upgrades")
     VALUES ($1::date, 'synthetic-job', $2, $3, now(), 117014, 10,
             '[]', '[]', '[]', '[]')`,
    snapshotDate,
    jobGrowId,
    role
  )

async function tableNames(client) {
  const rows = await client.$queryRawUnsafe(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
  )

  return rows.map(({ tablename }) => tablename)
}

test('같은 날짜, 전직, 역할의 스냅샷은 한 행만 둔다', { skip: port === undefined }, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshots_key')

  await insertSnapshot(client)
  await insertSnapshot(client, { snapshotDate: '2026-12-10' })
  await insertSnapshot(client, { jobGrowId: 'other-grow' })
  await insertSnapshot(client, { role: 'dealer' })

  await assert.rejects(insertSnapshot(client), /equipment_adoption_snapshots_pkey/)
})

test('역할이 all, dealer, buffer가 아니면 거절한다', { skip: port === undefined }, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshots_role')

  await insertSnapshot(client, { role: 'buffer' })

  await assert.rejects(
    insertSnapshot(client, { role: 'tanker' }),
    /equipment_adoption_snapshots_role_check/
  )
})

test('rollback SQL은 스냅샷 테이블만 지우고 다른 테이블은 남긴다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshots_rollback')
  const before = await tableNames(client)

  await client.$executeRawUnsafe(rollbackSql)

  assert.ok(before.includes('equipment_adoption_snapshots'))
  assert.ok(before.includes('item_adoption'))
  assert.ok(before.includes('set_adoption'))
  assert.ok(before.includes('skill_adoption_snapshots'))
  assert.deepEqual(
    await tableNames(client),
    before.filter((name) => name !== 'equipment_adoption_snapshots')
  )
})
