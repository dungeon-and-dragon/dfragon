import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { setTimeout } from 'node:timers/promises'
import {
  createDatabaseClient,
  readItemCatalogDetails,
  recordItemCatalogDetails
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_ITEM_DICTIONARY_PORT
const migration = new URL(
  '../prisma/migrations/20261228000000_add_item_catalog_details/migration.sql',
  import.meta.url
)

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

const beforeCutoff = new Date('2026-12-28T00:00:00.100Z')
const cutoff = new Date('2026-12-28T00:00:00.101Z')
const afterCutoff = new Date('2026-12-28T00:00:00.102Z')

async function waitForBlockedWrite(tx, pid) {
  const deadline = Date.now() + 2000
  while (Date.now() < deadline) {
    const [{ blocked }] = await tx.$queryRaw`
      SELECT pg_backend_pid() = ANY(pg_blocking_pids(${pid}::integer)) AS blocked
    `
    if (blocked) {
      return
    }

    await setTimeout(10)
  }

  assert.fail('이전 응답의 upsert가 다른 트랜잭션을 기다리지 않았다')
}

test('아이템 상세를 PostgreSQL에 저장하고 조회한다', { skip: port === undefined }, async (t) => {
  const database = `item_catalog_details_${randomBytes(4).toString('hex')}`
  const admin = connect('dictionary_test')

  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } catch (error) {
    await admin.$disconnect()
    throw error
  }

  const client = connect(database)
  const other = connect(database)

  t.after(async () => {
    try {
      await Promise.all([client.$disconnect(), other.$disconnect()])
      await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    } finally {
      await admin.$disconnect()
    }
  })

  const sql = await readFile(migration, 'utf8')

  await client.$executeRawUnsafe(sql.slice(sql.indexOf('CREATE TABLE'), sql.lastIndexOf('COMMIT;')))

  await t.test('요청한 ID의 기준 시각보다 최신 응답만 반환한다', async () => {
    const current = {
      itemId: 'fresh',
      data: { itemId: 'fresh', itemName: '합성 아이템', options: [{ value: 0 }, null] },
      fetchedAt: afterCutoff
    }
    await recordItemCatalogDetails(client, [])
    await recordItemCatalogDetails(client, [
      current,
      { itemId: 'expired', data: {}, fetchedAt: beforeCutoff },
      { itemId: 'at-cutoff', data: {}, fetchedAt: cutoff },
      { itemId: 'unrequested', data: {}, fetchedAt: afterCutoff },
      { itemId: 'fresh', data: { itemName: '이전 응답' }, fetchedAt: cutoff }
    ])
    await recordItemCatalogDetails(client, [
      { itemId: 'fresh', data: { itemName: '같은 시각의 응답' }, fetchedAt: afterCutoff }
    ])

    assert.deepEqual(await readItemCatalogDetails(other, [], cutoff), [])
    assert.deepEqual(
      await readItemCatalogDetails(
        other,
        ['fresh', 'expired', 'at-cutoff', 'missing', 'fresh'],
        cutoff
      ),
      [current]
    )
  })

  await t.test(
    '최신 응답이 commit되는 동안 기다린 이전 응답은 상세를 덮어쓰지 않는다',
    async () => {
      const itemId = 'overlap'
      const newer = { itemId, data: { itemName: '최신 응답' }, fetchedAt: afterCutoff }
      await recordItemCatalogDetails(client, [{ itemId, data: {}, fetchedAt: beforeCutoff }])

      let olderWrite
      try {
        await client.$transaction(async (tx) => {
          await recordItemCatalogDetails(tx, [newer])
          const backend = Promise.withResolvers()
          olderWrite = other.$transaction(async (older) => {
            const [{ pid }] = await older.$queryRaw`SELECT pg_backend_pid() AS pid`
            backend.resolve(pid)
            await recordItemCatalogDetails(older, [
              { itemId, data: { itemName: '이전 응답' }, fetchedAt: cutoff }
            ])
          })
          const pid = await Promise.race([backend.promise, olderWrite])

          await waitForBlockedWrite(tx, pid)
        })
      } finally {
        await olderWrite
      }

      assert.deepEqual(await readItemCatalogDetails(client, [itemId], beforeCutoff), [newer])
    }
  )
})
