import assert from 'node:assert/strict'
import test from 'node:test'
import { createDatabaseClient } from '@dfragon/database'
import { DatabaseItemDictionaryRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import {
  DatabaseAcquisitionItemRepository,
  DatabaseLabItemRepository,
  DatabaseMaintenanceRepository,
  DatabaseStatsJobRepository
} from '../src/infrastructure/database/index.js'
import { DnfMaintenanceNotices } from '../src/infrastructure/notices/index.js'
import { createWorkerJobs } from '../src/runtime/worker-jobs.js'

test('점검 중 통계 계산과 점검 취소 확인은 계속하고 사전, 경매장 job은 종료 뒤 실행한다', async (t) => {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: 1,
    database: 'synthetic',
    username: 'synthetic',
    password: 'synthetic'
  })

  t.after(() => client.$disconnect())
  t.mock.method(DatabaseStatsJobRepository.prototype, 'replaceSetAdoption', async () => 12)
  t.mock.method(DnfMaintenanceNotices.prototype, 'list', async () => [
    { noticeId: '123', noticeUrl: 'https://example.test/123', title: '임시점검 취소 안내' }
  ])
  const withdraw = t.mock.method(
    DatabaseMaintenanceRepository.prototype,
    'withdraw',
    async () => {}
  )

  t.mock.method(DatabaseItemDictionaryRepository.prototype, 'readUnlistedItemIds', async () => [])
  const items = t.mock.method(
    DatabaseAcquisitionItemRepository.prototype,
    'readUnlistedItemIds',
    async () => []
  )

  const prices = t.mock.method(
    DatabaseLabItemRepository.prototype,
    'readPriceTargets',
    async () => []
  )

  t.mock.method(DatabaseLabItemRepository.prototype, 'deleteHistoryBefore', async () => 0)
  let resume!: () => void
  const resumed = new Promise<void>((resolve) => {
    resume = resolve
  })

  const jobs = createWorkerJobs(client, {
    waitUntilAvailable: () => resumed,
    fetchItemDetails: () => assert.fail(),
    fetchLowestListing: () => assert.fail(),
    fetchLowestLevelListing: () => assert.fail(),
    findItem: () => assert.fail()
  })

  const run = (name: string) => {
    const job = jobs.find((candidate) => candidate.name === name)
    assert(job)

    return job.run({}, { reportProgress: () => {} })
  }

  const pending = Promise.all([run('item-dictionary-fill'), run('auction-price-refresh')])
  assert.deepEqual(await run('set-adoption'), { combinations: 12 })
  assert.deepEqual(await run('dnf-maintenance-notices'), { checked: 0, unparsed: 0 })
  assert.equal(withdraw.mock.calls[0].arguments[0], '123')
  assert.equal(items.mock.callCount(), 0)
  assert.equal(prices.mock.callCount(), 0)

  resume()
  assert.deepEqual(await pending, [{ fetched: 0 }, { checked: 0 }])
  assert.equal(items.mock.callCount(), 1)
  assert.equal(prices.mock.callCount(), 1)
})
