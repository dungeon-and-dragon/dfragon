import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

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

async function seasonBounds(client, table) {
  const rows = await client.$queryRawUnsafe(
    `SELECT regexp_replace(child.relname, '^.*_season_', '') AS season,
            pg_get_expr(child.relpartbound, child.oid) AS bound
       FROM pg_inherits
       JOIN pg_class parent ON parent.oid = pg_inherits.inhparent
       JOIN pg_class child ON child.oid = pg_inherits.inhrelid
      WHERE parent.relname = $1`,
    table
  )

  return new Map(rows.map(({ season, bound }) => [season, bound]))
}

// 정리 playbook이 시즌 partition을 두 테이블에서 같이 바꿔 끼우므로 경계가 같아야 한다.
test('획득 갯수 테이블은 timeline_items와 같은 시즌 partition 경계를 가진다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'timeline_item_counts_migration')

  const items = await seasonBounds(client, 'timeline_items')
  const counts = await seasonBounds(client, 'timeline_item_counts')

  assert.deepEqual([...counts.keys()].toSorted(), ['10', '11', '5', '6', '7', '8', '9'])
  assert.deepEqual(counts, items)
})
