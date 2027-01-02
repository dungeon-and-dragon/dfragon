import assert from 'node:assert/strict'
import test from 'node:test'
import type { DatabaseClient } from '@dfragon/database'
import { AWAKENING, PACKAGE_INTERVAL_MS, type PackageQuote } from '@dfragon/lib/package-analysis'
import { createJobSchedule } from '../src/infrastructure/jobs/scheduler.js'
import { createPackagePriceJob } from '../src/application/package-prices/index.js'
import { createWorkerJobs } from '../src/runtime/worker-jobs.js'

const scheduleContext = { trigger: 'schedule' as const, reportProgress: () => {} }
const manualContext = { trigger: 'manual' as const, reportProgress: () => {} }
const start = Date.parse(AWAKENING.saleStartsAt)
const end = Date.parse(AWAKENING.saleEndsAt)

test('실행 시각을 1시간 정각 단위로 맞춘다', () => {
  const job = createPackagePriceJob(
    { findId: () => assert.fail(), fetchPrices: () => assert.fail() },
    () => assert.fail()
  )
  assert.ok(job.schedule)
  assert.equal(job.schedule, '0 * * * *')
  assert.equal(job.delayMinutes, 5)
  assert.equal(PACKAGE_INTERVAL_MS, 60 * 60 * 1000)

  const schedule = createJobSchedule(job.schedule)
  let previous = new Date('2027-01-01T12:59:41+09:00')
  for (const hours of [0, 1, 2, 3]) {
    const next = schedule.nextRun(previous)
    assert.ok(next)
    assert.equal(next.getTime(), Date.parse('2027-01-01T13:00:00+09:00') + hours * 3_600_000)
    previous = next
  }
})

test('판매 기간 밖과 점검으로 늦어진 정기 회차는 건너뛴다', async () => {
  for (const at of [start - 1, start + 60_000, end, end + PACKAGE_INTERVAL_MS]) {
    const job = createPackagePriceJob(
      { findId: () => assert.fail(), fetchPrices: () => assert.fail() },
      () => assert.fail(),
      () => at
    )
    assert.equal(job.catchup, false)
    assert.deepEqual(await job.run({}, scheduleContext), { checked: 0, updated: 0 })
  }
})

test('정기 실행은 정시 슬롯 시각과 함께 관측값과 매물 없음만 저장하고 실패 항목은 제외한다', async () => {
  const slot = end - PACKAGE_INTERVAL_MS
  const at = slot + 12_000
  const saved: { quotes: PackageQuote[]; scheduledAt: Date | null }[] = []
  const searched: string[] = []
  const job = createPackagePriceJob(
    {
      findId: async (name) => {
        searched.push(name)

        if (name === AWAKENING.items['awakening-bundle']) {
          return 'bundle'
        }

        if (name === AWAKENING.items['awakening-aura']) {
          return 'aura'
        }

        return null
      },
      fetchPrices: async (itemId) => {
        if (itemId === 'bundle') {
          return {
            listing: { status: 'ok', unitPrice: 780 },
            sales: { status: 'temporary_failure' }
          }
        }

        return {
          listing: { status: 'no_listing' },
          sales: { status: 'no_sales' }
        }
      }
    },
    async (slug, revision, quotes, scheduledAt) => {
      assert.equal(slug, AWAKENING.slug)
      assert.equal(revision, AWAKENING.revision)
      saved.push({ quotes, scheduledAt })

      return quotes.length
    },
    () => at
  )

  assert.deepEqual(await job.run({}, scheduleContext), { checked: 7, updated: 3 })
  assert.equal(searched.length, 7)
  assert.equal(new Set(searched).size, 7)
  assert.equal(saved.length, 1)
  assert.equal(saved[0].scheduledAt?.toISOString(), new Date(slot).toISOString())
  assert.deepEqual(saved[0].quotes, [
    {
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 780,
      checkedAt: new Date(at).toISOString()
    },
    {
      marketId: 'awakening-aura',
      kind: 'listing',
      gold: null,
      checkedAt: new Date(at).toISOString()
    },
    {
      marketId: 'awakening-aura',
      kind: 'sales',
      gold: null,
      checkedAt: new Date(at).toISOString()
    }
  ])
})

test('수동 실행은 정시 이력 슬롯 없이 최신 스냅샷 저장 경로로만 전달한다', async () => {
  const at = start + 15 * 60_000
  const calls: { scheduledAt: Date | null; count: number }[] = []
  const job = createPackagePriceJob(
    {
      findId: async (name) => (name === AWAKENING.items['awakening-bundle'] ? 'bundle' : null),
      fetchPrices: async () => ({
        listing: { status: 'ok', unitPrice: 30_000_000 },
        sales: { status: 'no_sales' }
      })
    },
    async (_slug, _revision, quotes, scheduledAt) => {
      calls.push({ scheduledAt, count: quotes.length })

      return quotes.length
    },
    () => at
  )

  assert.deepEqual(await job.run({}, manualContext), { checked: 7, updated: 2 })
  assert.deepEqual(calls, [{ scheduledAt: null, count: 2 }])
})

test('모든 구성품 조회가 실패하면 저장하지 않고 오류를 던진다', async () => {
  const at = start + 5_000
  const job = createPackagePriceJob(
    {
      findId: async () => 'bundle',
      fetchPrices: async () => ({
        listing: { status: 'temporary_failure' },
        sales: { status: 'temporary_failure' }
      })
    },
    () => assert.fail(),
    () => at
  )

  await assert.rejects(job.run({}, scheduleContext), /시세를 확인할 수 없습니다/)
})

test('아이템 검색 도중 판매가 끝나면 경매장을 조회하지 않는다', async () => {
  let at = end - PACKAGE_INTERVAL_MS
  const job = createPackagePriceJob(
    {
      findId: async () => {
        at = end

        return 'bundle'
      },
      fetchPrices: () => assert.fail()
    },
    () => assert.fail(),
    () => at
  )
  assert.deepEqual(await job.run({}, scheduleContext), { checked: 1, updated: 0 })
})

test('worker 연결은 정기 실행에서 최신과 이력을 함께 저장하고 수동 실행에서는 최신 테이블만 저장한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: start + 5_000 })
  const executed: { transactional: boolean; sql: string }[] = []
  const fakeClient = {
    $executeRaw: async (strings: TemplateStringsArray) => {
      executed.push({ transactional: false, sql: strings.join(' ') })

      return 2
    },
    $transaction: async (
      run: (tx: {
        $executeRaw: (strings: TemplateStringsArray) => Promise<number>
      }) => Promise<number>
    ) =>
      run({
        $executeRaw: async (strings: TemplateStringsArray) => {
          executed.push({ transactional: true, sql: strings.join(' ') })

          return 2
        }
      })
  } as unknown as DatabaseClient

  const jobs = createWorkerJobs(fakeClient, {
    waitUntilAvailable: async () => {},
    fetchItemDetails: async () => new Map(),
    market: {
      findId: async (name) => (name === AWAKENING.items['awakening-bundle'] ? 'bundle' : null),
      fetchPrices: async () => ({
        listing: { status: 'ok', unitPrice: 30_000_000 },
        sales: { status: 'no_sales' }
      })
    }
  })

  const packageJob = jobs.find((item) => item.name === 'package-market')
  assert.ok(packageJob)

  await packageJob.run({}, scheduleContext)

  assert.equal(executed.length, 2)
  assert.equal(executed[0].transactional, true)
  assert.match(executed[0].sql, /INSERT INTO package_market_quotes\b/)
  assert.equal(executed[1].transactional, true)
  assert.match(executed[1].sql, /INSERT INTO package_market_quote_history\b/)

  executed.length = 0
  t.mock.timers.setTime(start + 15 * 60_000)
  await packageJob.run({}, manualContext)

  assert.equal(executed.length, 1)
  assert.equal(executed[0].transactional, false)
  assert.match(executed[0].sql, /INSERT INTO package_market_quotes\b/)
  assert.doesNotMatch(executed[0].sql, /package_market_quote_history/)
})
