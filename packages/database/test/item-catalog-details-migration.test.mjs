import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_ITEM_DICTIONARY_PORT
const migrations = new URL('../prisma/migrations/', import.meta.url)

function connect(database) {
  const databasePort = Number(port)

  return createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database,
    username: 'dictionary_test',
    password: 'synthetic'
  })
}

async function applyMigration(client, name) {
  const sql = await readFile(new URL(`${name}/migration.sql`, migrations), 'utf8')

  await client.$transaction(async (tx) => {
    for (const statement of sql.split(';').map((part) => part.trim())) {
      if (statement && statement !== 'BEGIN' && statement !== 'COMMIT') {
        await tx.$executeRawUnsafe(statement)
      }
    }
  })
}

test('아이템 상세 migration은 기존 사전을 보존하고 사전에 없는 아이템의 상세도 저장한다', {
  skip: port === undefined
}, async (t) => {
  const database = `item_catalog_migration_${randomBytes(4).toString('hex')}`
  const admin = connect('dictionary_test')

  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } catch (error) {
    await admin.$disconnect()
    throw error
  }

  const client = connect(database)

  t.after(async () => {
    try {
      await client.$disconnect()
      await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    } finally {
      await admin.$disconnect()
    }
  })

  await applyMigration(client, '20261118110000_add_items')
  await applyMigration(client, '20261119140000_add_item_set_columns')

  const dictionaryItem = await client.item.create({
    data: { itemId: 'dictionary-only', availableLevel: 115, itemType: '무기' }
  })

  await applyMigration(client, '20261228000000_add_item_catalog_details')

  const fetchedAt = new Date('2026-12-28T00:00:00.123Z')
  const detail = {
    itemId: 'catalog-only',
    data: { itemName: '합성 아이템', options: [{ value: 10 }] },
    fetchedAt
  }

  assert.deepEqual(await client.itemCatalogDetail.create({ data: detail }), detail)
  await assert.rejects(client.itemCatalogDetail.create({ data: detail }), { code: 'P2002' })
  assert.deepEqual(await client.item.findMany(), [dictionaryItem])
})
