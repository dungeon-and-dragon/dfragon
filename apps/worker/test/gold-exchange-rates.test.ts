import assert from 'node:assert/strict'
import test from 'node:test'
import { AWAKENING } from '@dfragon/lib/package-analysis'
import { createGoldExchangeRateJob } from '../src/application/gold-exchange-rates/index.js'
import { summarizeGoldExchangeRates } from '../src/domain/gold-exchange-rates/index.js'
import { readGoldSaleListings } from '../src/infrastructure/gold-exchange-rates/index.js'
import { createJobSchedule } from '../src/infrastructure/jobs/scheduler.js'

const slot = Date.parse('2027-01-05T12:00:00+09:00')
const checkedAt = slot + 4_000
const end = Date.parse(AWAKENING.saleEndsAt)
const context = { trigger: 'schedule' as const, reportProgress: () => {} }

function sale(
  articleId: number,
  subject: string,
  item: {
    writeDateTimestamp?: number
    writerInfo?: unknown
    blindArticle?: boolean
    menuId?: number
  } = {}
) {
  return {
    type: 'ARTICLE',
    item: {
      articleId,
      subject,
      writeDateTimestamp: checkedAt - 1_000,
      writerInfo: { memberKey: 'member-' + articleId },
      blindArticle: false,
      menuId: 35,
      ...item
    }
  }
}

function listing(articleList: unknown[]) {
  return { result: { articleList } }
}

const validSales = [
  sale(1, '581:1 2억판매'),
  sale(2, '600 대 1 1억 팝니다', { writerInfo: { memberId: 2 } }),
  sale(3, '550 : 1 4천만골 ㅍㅍㅍ', { writerInfo: { nickName: 'seller-3' } }),
  sale(4, '６１０：１ 1.5억 팝니다'),
  sale(5, '605:1 8000만 판매')
]

test('최근 24시간의 유효한 판매글에서 작성자별 최신 글로 100만 골드당 원화 중앙값을 계산한다', () => {
  const samples = listing([
    ...validSales,
    sale(6, '450:1 2억 판매', {
      writerInfo: { memberKey: 'member-2' },
      writeDateTimestamp: checkedAt - 24 * 60 * 60 * 1000
    }),
    sale(7, '450:1 2억 판매', { writeDateTimestamp: checkedAt - 24 * 60 * 60 * 1000 - 1 }),
    sale(8, '451:1 2억 팝니다', { writeDateTimestamp: checkedAt + 1 }),
    sale(9, '450:1 2억 팝니다', {
      writerInfo: { memberId: 2 },
      writeDateTimestamp: checkedAt - 2_000
    }),
    sale(10, '1:650 8000만 판매'),
    sale(11, '450:1 2억 판매완료'),
    sale(12, '450:1 2억 구매'),
    sale(13, '450:1 2억 패키지 팝니다'),
    sale(14, '450:1 팝니다'),
    sale(15, '450:1억 팝니다'),
    sale(16, '450:1 또는 800:1 2억 판매'),
    sale(17, '450:1 2억 판매', { writerInfo: {} }),
    sale(18, '450:1 2억 판매', { blindArticle: true }),
    sale(19, '450:1 2억 판매', { menuId: 36 }),
    { ...sale(20, '450:1 2억 판매'), type: 'NOTICE' },
    sale(21, '100000:1 2억 판매'),
    sale(22, '1,450:1 2억 판매')
  ])

  assert.deepEqual(summarizeGoldExchangeRates(samples, checkedAt), {
    wonPerMillionGold: 591,
    sampleCount: 6,
    checkedAt: '2027-01-05T03:00:04.000Z'
  })
  assert.deepEqual(summarizeGoldExchangeRates(listing(validSales), checkedAt), {
    wonPerMillionGold: 600,
    sampleCount: 5,
    checkedAt: '2027-01-05T03:00:04.000Z'
  })
  assert.equal(summarizeGoldExchangeRates(listing(validSales.slice(0, 4)), checkedAt), null)
})

test('골드 환산 시세는 서울 시각 0시, 6시, 12시, 18시에만 보충 없이 실행된다', async () => {
  const never = () => assert.fail()
  let at = slot
  const job = createGoldExchangeRateJob(
    { readListings: never, reserve: never, save: never },
    () => at
  )
  assert.equal(job.catchup, false)
  assert.equal(job.neopleApi, null)
  assert.ok(job.schedule)
  const schedule = createJobSchedule(job.schedule)
  let previous = new Date('2027-01-04T23:59:59+09:00')
  for (const time of [
    '2027-01-05T00:00:00+09:00',
    '2027-01-05T06:00:00+09:00',
    '2027-01-05T12:00:00+09:00',
    '2027-01-05T18:00:00+09:00',
    '2027-01-06T00:00:00+09:00'
  ]) {
    const next = schedule.nextRun(previous)
    assert.equal(next?.toISOString(), new Date(time).toISOString())
    assert.ok(next)
    previous = next
  }
  const unsupportedCatchup = /보충 실행/u
  await assert.rejects(job.run({}, { ...context, trigger: 'catchup' }), unsupportedCatchup)
  for (const time of [
    slot - 1,
    slot + 60_000,
    Date.parse(AWAKENING.saleStartsAt) - 6 * 60 * 60 * 1000,
    end
  ]) {
    at = time
    assert.deepEqual(await job.run({}, context), { updated: 0 })
  }
})

test('첫 수동 요청은 현재 회차를 사용하고 이미 선점했다면 다시 조회하지 않는다', async (t) => {
  const at = slot + 4 * 60 * 60 * 1000
  const readListings = t.mock.fn(async () => listing(validSales))
  const save = t.mock.fn(async () => 1)
  let available = true
  const job = createGoldExchangeRateJob(
    {
      readListings,
      reserve: async (slug, scheduledAt, trigger) => {
        assert.equal(slug, AWAKENING.slug)
        assert.deepEqual(scheduledAt, new Date(slot))
        assert.equal(trigger, 'manual')

        return available
      },
      save
    },
    () => at
  )
  const manual = { ...context, trigger: 'manual' as const }
  assert.deepEqual(await job.run({}, manual), { updated: 1, sampleCount: 5 })
  assert.deepEqual(save.mock.calls[0].arguments, [
    AWAKENING.slug,
    new Date(slot),
    { wonPerMillionGold: 600, sampleCount: 5, checkedAt: new Date(at).toISOString() }
  ])
  available = false
  assert.deepEqual(await job.run({}, manual), { updated: 0 })
  assert.equal(readListings.mock.callCount(), 1)
  assert.equal(save.mock.callCount(), 1)
})

test('동시에 실행하거나 조회에 실패해도 같은 시각에는 요청을 한 번만 보낸다', async (t) => {
  const reserved = new Set<number>()
  let payload: unknown = { invalid: 'synthetic' }
  let at = slot
  const readListings = t.mock.fn(async () => payload)
  const save = t.mock.fn(async () => 1)
  const job = createGoldExchangeRateJob(
    {
      readListings,
      reserve: async (slug, scheduledAt, trigger) => {
        assert.equal(trigger, 'schedule')
        assert.equal(slug, AWAKENING.slug)
        const timestamp = scheduledAt.getTime()
        if (reserved.has(timestamp)) {
          return false
        }
        reserved.add(timestamp)

        return true
      },
      save
    },
    () => at
  )

  const attempts = await Promise.allSettled([job.run({}, context), job.run({}, context)])
  assert.deepEqual(
    attempts.map(({ status }) => status),
    ['rejected', 'fulfilled']
  )
  assert.equal(readListings.mock.callCount(), 1)
  assert.equal(save.mock.callCount(), 0)
  assert.deepEqual(await job.run({}, context), { updated: 0 })
  assert.equal(readListings.mock.callCount(), 1)

  at = Date.parse('2027-01-05T18:00:00+09:00')
  payload = listing(validSales)
  assert.deepEqual(await job.run({}, context), { updated: 1, sampleCount: 5 })
  assert.deepEqual(save.mock.calls[0].arguments, [
    AWAKENING.slug,
    new Date('2027-01-05T09:00:00Z'),
    { wonPerMillionGold: 600, sampleCount: 5, checkedAt: '2027-01-05T09:00:00.000Z' }
  ])
})

test('선점하는 동안 정각 1분을 넘기거나 응답 전에 판매가 끝나면 갱신하지 않는다', async () => {
  let at = slot + 59_999
  const delayed = createGoldExchangeRateJob(
    {
      readListings: () => assert.fail(),
      reserve: async () => {
        at = slot + 60_000

        return true
      },
      save: () => assert.fail()
    },
    () => at
  )
  assert.deepEqual(await delayed.run({}, context), { updated: 0 })

  at = end - 6 * 60 * 60 * 1000
  const expired = createGoldExchangeRateJob(
    {
      readListings: async () => {
        at = end

        return listing(validSales)
      },
      reserve: async () => true,
      save: () => assert.fail()
    },
    () => at
  )
  assert.deepEqual(await expired.run({}, context), { updated: 0 })
})

test('공개 목록 한 페이지를 제한 시간 안에 조회하고 리다이렉트와 재시도를 막는다', async (t) => {
  const timeout = t.mock.method(AbortSignal, 'timeout')
  const request = t.mock.fn<typeof fetch>(
    async () => new Response('synthetic redirect', { status: 302 })
  )

  await assert.rejects(readGoldSaleListings(request), {
    message: '골드 환산 시세 목록을 조회할 수 없습니다.'
  })
  assert.equal(request.mock.callCount(), 1)
  const [input, options] = request.mock.calls[0].arguments
  assert(typeof input === 'string')
  const url = new URL(input)
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    page: '1',
    pageSize: '50',
    sortBy: 'TIME',
    viewType: 'L'
  })
  assert.equal(options?.credentials, 'omit')
  assert.equal(options?.headers, undefined)
  assert.equal(options?.redirect, 'error')
  assert.deepEqual(timeout.mock.calls[0].arguments, [10_000])
  assert.equal(options.signal, timeout.mock.calls[0].result)
})
