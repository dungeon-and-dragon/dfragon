import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMigrations, createDatabaseClient } from '@dfragon/database'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'

const port = process.env.DFRAGON_TEST_API_DATABASE_PORT

test('API를 재시작해도 저장한 아이템 상세를 Neople 호출 없이 응답한다', {
  skip: port === undefined
}, async (t) => {
  const databasePort = Number(port)
  const admin = createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database: 'pool_test',
    username: 'pool_test',
    password: 'synthetic'
  })

  let ownsDatabase = false
  t.after(async () => {
    try {
      if (ownsDatabase) {
        await admin.$executeRaw`DROP DATABASE item_detail_api WITH (FORCE)`
      }
    } finally {
      await admin.$disconnect()
    }
  })
  await admin.$executeRaw`CREATE DATABASE item_detail_api`
  ownsDatabase = true

  const environment = {
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: 'item_detail_api',
    DB_USERNAME: 'pool_test',
    DB_PASSWORD: 'synthetic'
  }

  const previous = { ...process.env }

  try {
    Object.assign(process.env, environment)
    await applyMigrations()
  } finally {
    process.env = previous
  }

  const configuration = await readRuntimeConfiguration(environment)
  const itemId = 'synthetic-weapon'
  const itemName = '합성 무기'
  const NativeResponse = globalThis.Response
  const fetchLocal = globalThis.fetch

  const neople = t.mock.method(globalThis, 'fetch', async (request: Request) => {
    const url = new URL(request.url)
    assert.equal(url.hostname, 'api.neople.co.kr')
    assert.equal(url.pathname, '/df/multi/items')
    assert.equal(url.searchParams.get('itemIds'), itemId)

    return NativeResponse.json({
      rows: [{ itemId, itemName, itemStatus: [{ name: '힘', value: 125 }] }]
    })
  })

  async function readItemDetail() {
    const options = createApiRuntimeOptions(configuration, testNeopleBudget())
    const { app } = await createApiHttpApp({ ...options, writeAccessLog: () => undefined })

    try {
      await app.listen(0, '127.0.0.1')
      const origin = await app.getUrl()
      const response = await fetchLocal(new URL(`/items/${itemId}`, origin))
      assert.equal(response.status, 200)

      return await response.json()
    } finally {
      await app.close()
    }
  }

  const first = await readItemDetail()
  assert.equal(first.itemId, itemId)
  assert.equal(first.name, itemName)
  assert.deepEqual(first.status, [{ name: '힘', value: '125' }])
  assert.equal(neople.mock.callCount(), 1)

  assert.deepEqual(await readItemDetail(), first)
  assert.equal(neople.mock.callCount(), 1)
})
