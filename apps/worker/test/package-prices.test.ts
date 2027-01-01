import assert from 'node:assert/strict'
import test from 'node:test'
import { AWAKENING, type PackageQuote } from '@dfragon/lib/package-analysis'
import { createJobSchedule } from '../src/infrastructure/jobs/scheduler.js'
import { createPackagePriceJob } from '../src/application/package-prices/index.js'

const context = { trigger: 'schedule' as const, reportProgress: () => {} }
const start = Date.parse(AWAKENING.saleStartsAt)
const end = Date.parse(AWAKENING.saleEndsAt)

test('실행 시각을 10분 단위로 맞추고 다음 정각까지 이어간다', () => {
  const job = createPackagePriceJob(
    { findId: () => assert.fail(), fetchPrices: () => assert.fail() },
    () => assert.fail()
  )
  assert.ok(job.schedule)
  const schedule = createJobSchedule(job.schedule)
  let previous = new Date('2027-01-01T12:59:41+09:00')
  for (const minutes of [0, 10, 20, 30, 40, 50, 60]) {
    const next = schedule.nextRun(previous)
    assert.ok(next)
    assert.equal(next.getTime(), Date.parse('2027-01-01T13:00:00+09:00') + minutes * 60_000)
    previous = next
  }
})

test('판매 기간 밖과 점검으로 늦어진 회차는 건너뛴다', async () => {
  for (const at of [start - 1, start + 60_000, end, end + 600_000]) {
    const job = createPackagePriceJob(
      { findId: () => assert.fail(), fetchPrices: () => assert.fail() },
      () => assert.fail(),
      () => at
    )
    assert.equal(job.catchup, false)
    assert.deepEqual(await job.run({}, context), { checked: 0, updated: 0 })
  }
})

test('검색에 실패한 아이템과 실패한 거래가는 갱신하지 않고 등록가와 조회 시각만 저장한다', async () => {
  const at = end - 600_000
  const saved: PackageQuote[] = []
  const searched: string[] = []
  const job = createPackagePriceJob(
    {
      findId: async (name) => {
        searched.push(name)

        if (name === AWAKENING.items['awakening-bundle']) {
          return 'bundle'
        }

        return null
      },
      fetchPrices: async () => ({
        listing: { status: 'ok', unitPrice: 780 },
        sales: { status: 'temporary_failure' }
      })
    },
    async (slug, revision, quotes) => {
      assert.equal(slug, AWAKENING.slug)
      assert.equal(revision, AWAKENING.revision)

      return saved.push(...quotes)
    },
    () => at
  )
  await job.run({}, context)
  assert.equal(searched.length, 7)
  assert.equal(new Set(searched).size, 7)
  assert.ok(!searched.includes('극한을 다스린 자 오라 상자'))
  assert.ok(!searched.includes('SD 시란 크리쳐 선택 상자'))
  assert.deepEqual(saved, [
    {
      marketId: 'awakening-bundle',
      kind: 'listing',
      gold: 780,
      checkedAt: new Date(at).toISOString()
    }
  ])
})

test('아이템 검색 도중 판매가 끝나면 경매장을 조회하지 않는다', async () => {
  let at = end - 600_000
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
  assert.deepEqual(await job.run({}, context), { checked: 1, updated: 0 })
})
