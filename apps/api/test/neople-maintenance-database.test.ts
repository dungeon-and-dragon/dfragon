import { testNeopleBudget } from './fixtures/neople-budget.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { applyMigrations, createDatabaseClient, saveMaintenanceWindow } from '@dfragon/database'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const port = process.env.DFRAGON_TEST_API_DATABASE_PORT
const NativeResponse = globalThis.Response

test('재시작 후 첫 요청부터 전체 점검을 막고 DNF980을 DB로 공유하며 공지 확인을 요청한다', {
  skip: port === undefined
}, async (t) => {
  const database = 'neople_maintenance_api'
  const databasePort = Number(port)
  const admin = createDatabaseClient({
    host: '127.0.0.1',
    port: databasePort,
    database: 'pool_test',
    username: 'pool_test',
    password: 'synthetic'
  })

  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  t.after(async () => {
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}" WITH (FORCE)`)
    await admin.$disconnect()
  })

  const environment = {
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: database,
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
  assert(configuration.database)
  const client = createDatabaseClient(configuration.database)
  const startsAt = new Date(Date.now() - 60000)
  const endsAt = new Date(Date.now() + 60000)
  const checkedAt = new Date()
  const notice = {
    noticeId: '100',
    noticeUrl: 'https://example.test/100',
    title: '임시점검 안내',
    kind: 'temporary',
    startsAt,
    endsAt,
    parseStatus: 'parsed',
    sourceHash: 'test',
    publishedAt: null,
    checkedAt
  } as const

  const jobName = 'dnf-maintenance-notices'
  const workerSeenAt = new Date()
  await client.job.create({
    data: {
      name: jobName,
      displayName: '점검 공지 확인',
      argsSchema: {},
      delayMinutes: 5,
      workerSeenAt
    }
  })

  let requests = 0
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    requests++

    return NativeResponse.json({ error: { code: 'DNF980' } }, { status: 503 })
  })

  const query = { serverId: 'cain', characterName: '합성', limit: 10 }

  async function requestAfterRestart() {
    const options = createApiRuntimeOptions(configuration, testNeopleBudget(), () => {
      calls++
    })

    try {
      await assert.rejects(options.search.searchCharacters(query), { kind: 'unavailable' })
      const characterId = 'a'.repeat(32)
      await assert.rejects(
        options.details.fetchDetails({ serverId: 'cain', characterId }, t.signal, () => undefined),
        { kind: 'unavailable' }
      )
    } finally {
      await options.closeDatabase?.()
    }
  }

  try {
    // 일정 조회가 잠금에 걸려도 트랜잭션 종료를 기다리지 않고 unavailable로 응답해야 한다.
    await client.$transaction(async (transaction) => {
      await transaction.$executeRaw`LOCK TABLE dnf_maintenance_windows IN ACCESS EXCLUSIVE MODE`
      await requestAfterRestart()
      assert.deepEqual([requests, calls], [0, 0])
    })

    await saveMaintenanceWindow(client, { ...notice, scope: 'all' })
    await requestAfterRestart()
    assert.deepEqual([requests, calls], [0, 0])

    await saveMaintenanceWindow(client, { ...notice, scope: 'partial' })
    await requestAfterRestart()
    assert.deepEqual([requests, calls], [1, 1])
    assert.equal(await client.jobRun.count({ where: { jobName, status: 'requested' } }), 1)

    await requestAfterRestart()
    assert.deepEqual([requests, calls], [1, 1])
  } finally {
    await client.$disconnect()
  }
})
