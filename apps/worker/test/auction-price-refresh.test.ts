import assert from 'node:assert/strict'
import test from 'node:test'
import { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import { createAuctionPriceJob } from '../src/application/auction-prices/index.js'

// 이름은 지금은 지운 마법부여 등급표에 있던 카드 이름이다. 경매장 조회, 아이템 검색과 가격 저장은 fake이며,
// 고르는 규칙은 server-core, 저장 SQL은 @dfragon/database의 테스트가 확인한다.
const targets = [
  { itemName: '거짓의 베리디쿠스 카드', exchanged: false, categories: ['WEAPON'] },
  { itemName: '허망한 맹신, 호스디그 카드', exchanged: true, categories: ['WEAPON'] }
]

test('경매장 가격 job은 실험실 아이템 가격을 모두 저장한 뒤 180일 지난 이력을 지우고 받은 이름 수를 남긴다', async () => {
  const operations: (string | Date)[] = []
  const job = createAuctionPriceJob(
    {
      readPriceTargets: async () => targets,
      deleteHistoryBefore: async (before) => {
        operations.push(before)

        return 4
      }
    },
    new AuctionPriceService(
      {
        record: async ({ itemName }) => {
          operations.push(itemName)
        }
      },
      async () => null,
      async () => null,
      async () => null
    ),
    () => new Date('2026-11-28T12:00:00.000Z')
  )
  const progress: [number, number | undefined][] = []

  const summary = await job.run(
    {},
    { reportProgress: (done, total) => progress.push([done, total]) }
  )

  assert.deepEqual(summary, { checked: 2 })
  assert.deepEqual(operations, [
    ...targets.map(({ itemName }) => itemName),
    new Date('2026-06-01T12:00:00.000Z')
  ])
  assert.deepEqual(progress.at(-1), [2, 2])
})

test('경매장 가격 job에서 조회가 실패하면 앞서 저장한 가격을 남기고 이력을 지우지 않는다', async () => {
  const operations: (string | Date)[] = []
  const lookupError = new Error('item lookup failed')
  const job = createAuctionPriceJob(
    {
      readPriceTargets: async () => targets,
      deleteHistoryBefore: async (before) => {
        operations.push(before)

        return 0
      }
    },
    new AuctionPriceService(
      {
        record: async ({ itemName }) => {
          operations.push(itemName)
        }
      },
      async () => null,
      async () => null,
      async (itemName) => {
        if (itemName === targets[1].itemName) {
          throw lookupError
        }

        return null
      }
    )
  )

  await assert.rejects(job.run({}, { reportProgress: () => undefined }), lookupError)
  assert.deepEqual(operations, [targets[0].itemName])
})

test('경매장 가격 job은 매일 낮 12시에 한 번 돌고 놓친 실행은 보충하지 않으며 경매장과 아이템 검색 API를 쓴다', () => {
  const job = createAuctionPriceJob(
    { readPriceTargets: async () => [], deleteHistoryBefore: async () => 0 },
    { refresh: async () => 0 }
  )

  assert.equal(job.displayName, '실험실 등록 아이템 경매장 최저가 갱신')
  assert.equal(job.schedule, '0 12 * * *')
  assert.equal(job.catchup, false)
  assert.deepEqual(job.neopleApi, {
    group: '경매장, 아이템 검색',
    endpoints: ['/df/auction', '/df/items']
  })
})
