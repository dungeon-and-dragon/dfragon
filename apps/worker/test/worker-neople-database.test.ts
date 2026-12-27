import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createDatabaseClient, readNeopleMaintenance } from '@dfragon/database'
import { startNeopleRequestLog } from '@dfragon/neople'
import { readCollectorConfiguration } from '../src/runtime/collector-configuration.js'
import { startWorkerNeople } from '../src/runtime/run-character-collector.js'

const port = process.env.DFRAGON_TEST_WORKER_DATABASE_PORT
const budgetPort = process.env.NEOPLE_BUDGET_TEST_PORT

test('worker 시작 시 전체 점검을 읽고 DNF980을 저장해 재시작 뒤에도 전송을 막는다', {
  skip: !port || !budgetPort,
  timeout: 10_000
}, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'worker-neople-'))
  t.after(() => rmSync(directory, { recursive: true }))
  const environment = {
    CHARACTER_IMPORT_FILES: '/synthetic/unused',
    NEOPLE_API_KEY: 'synthetic',
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: 'worker_test',
    DB_USERNAME: 'worker_test',
    DB_PASSWORD: 'synthetic',
    NEOPLE_BUDGET_DB_HOST: '127.0.0.1',
    NEOPLE_BUDGET_DB_PORT: budgetPort,
    NEOPLE_BUDGET_DB_PASSWORD: 'synthetic',
    NEOPLE_BUDGET_SIGNAL_DIR: directory
  }
  const configuration = readCollectorConfiguration(environment)
  const db = createDatabaseClient(configuration.database)
  const log = startNeopleRequestLog('worker', () => {})
  const noticeId = randomUUID()
  const startsAt = new Date()
  const endsAt = new Date(startsAt.getTime() + 60_000)
  t.mock.timers.enable({ apis: ['Date'], now: startsAt.getTime() })
  t.after(async () => {
    log.stop()

    try {
      await db.dnfMaintenanceWindow.deleteMany({ where: { noticeId } })
      await db.workerEvent.deleteMany({ where: { code: 'NEOPLE_DNF980', occurredAt: endsAt } })
    } finally {
      await db.$disconnect()
    }
  })

  await db.dnfMaintenanceWindow.create({
    data: {
      noticeId,
      noticeUrl: 'https://example.test/notice',
      title: '점검',
      kind: 'temporary',
      scope: 'all',
      startsAt,
      endsAt,
      parseStatus: 'parsed',
      sourceHash: 'synthetic',
      checkedAt: startsAt,
      updatedAt: startsAt
    }
  })
  let sent = 0
  t.mock.method(globalThis, 'fetch', async () => {
    sent++

    return Response.json({ error: { code: 'DNF980' } }, { status: 503 })
  })

  async function requestAfterRestart() {
    const worker = await startWorkerNeople(configuration, log, environment)

    try {
      await assert.rejects(worker.priorityNeople.multiItems(['fixture']), { keyUnavailable: true })
    } finally {
      await worker.close()
    }
  }

  await requestAfterRestart()
  assert.equal(sent, 0)
  t.mock.timers.tick(60_000)
  await requestAfterRestart()
  assert.equal(sent, 1)
  const saved = await readNeopleMaintenance(db, endsAt)
  assert.deepEqual(saved.observedAt, endsAt)
  await requestAfterRestart()
  assert.equal(sent, 1)
})
