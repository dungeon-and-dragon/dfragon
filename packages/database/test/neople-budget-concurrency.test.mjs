import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabaseClient } from '../dist/index.js'

const port = process.env.NEOPLE_BUDGET_TEST_PORT

test('같은 REPEATABLE READ 스냅샷에서 두 계정이 경쟁해도 시작 대기 중인 lease는 하나다', {
  skip: !port,
  timeout: 10000
}, async (t) => {
  const ready = Promise.withResolvers()
  const clients = ['neople_budget_api', 'neople_budget_dev'].map((username) => {
    const client = createDatabaseClient({
      host: '127.0.0.1',
      port: Number(port),
      database: 'dfragon_neople_budget',
      username,
      password: 'synthetic'
    })
    t.after(() => client.$disconnect())

    return client
  })
  let snapshots = 0

  const attempts = clients.map((client) =>
    client.$transaction(
      async (tx) => {
        // 두 연결 모두 첫 번째 허가가 커밋되기 전에 스냅샷을 고정한다.
        await tx.$queryRaw`SELECT pg_current_snapshot()::text`
        snapshots++

        if (snapshots === 2) {
          ready.resolve()
        }

        await ready.promise
        const [grant] = await tx.$queryRaw`SELECT * FROM neople_budget.acquire()`

        return grant
      },
      { isolationLevel: 'RepeatableRead' }
    )
  )
  const results = await Promise.allSettled(attempts)

  try {
    const grants = results.filter(
      (result) => result.status === 'fulfilled' && result.value.decision === 'granted'
    )
    assert.equal(grants.length, 1)
    const failure = results.find((result) => result.status === 'rejected')
    assert.equal(failure?.reason.meta?.driverAdapterError?.cause?.originalCode, '40001')
  } finally {
    for (const [index, result] of results.entries()) {
      if (result.status === 'fulfilled' && result.value.token) {
        const token = result.value.token
        await clients[index].$queryRaw`SELECT neople_budget.record(${token}::uuid, 'release')`
      }
    }
  }
})
