import { NeopleMaintenance } from '@dfragon/server-core/application/neople-maintenance.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { startNeopleRequestLog } from '@dfragon/neople'
import { TodayGradeService } from '../src/application/today-grade/service.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const environment = { PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' }

test('두 요청이 함께 기다린 상점 조회와 이후 캐시 적중은 실제 전송 11건만 남긴다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 0 })
  const lines: unknown[] = []
  const log = startNeopleRequestLog('api', (line) => lines.push(JSON.parse(line)))
  t.after(log.stop)
  const requests: string[] = []
  let release!: () => void
  const allStarted = new Promise<void>((resolve) => {
    release = resolve
  })
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    requests.push(request.url)

    if (requests.length === 11) {
      release()
    }

    await allStarted

    return Response.json({ itemGradeValue: 88 })
  })
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration(environment),
    testNeopleBudget(),
    log
  )
  const service = new TodayGradeService(options.todayGrade.fetchShopGrade)
  const [left, right] = await Promise.all([service.get(t.signal), service.get(t.signal)])
  assert.equal(left.percent, 88)
  assert.deepEqual(right, left)
  assert.deepEqual(await service.get(t.signal), left)
  await service.close()
  log.stop()

  assert.equal(new Set(requests).size, 11)
  assert.equal(requests.length, 11)
  assert.deepEqual(lines, [
    { code: 'NEOPLE_API_CALLS', operation: 'itemShop', count: 11 },
    {
      code: 'NEOPLE_API_REQUESTS',
      service: 'api',
      second: 0,
      starts: 11,
      peakInFlight: 11,
      inFlight: 0,
      requests: [
        {
          feature: 'todayGrade',
          operation: 'itemShop',
          starts: 11,
          waitMs: 0,
          maxWaitMs: 0,
          results: { success: 11 },
          rejected: {}
        }
      ]
    }
  ])
})

test('개발 API에서 초상화가 큐를 차지하면 대기 취소와 큐 초과만 남긴다', async (t) => {
  const configuration = await readRuntimeConfiguration({
    ...environment,
    DFRAGON_DEPLOYMENT: 'dev',
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'dfragon_dev',
    DB_USERNAME: 'dfragon_dev_api',
    DB_PASSWORD: 'synthetic'
  })
  t.mock.timers.enable({ apis: ['Date', 'setInterval', 'setTimeout'], now: 0 })
  const lines: unknown[] = []
  const log = startNeopleRequestLog('api-dev', (line) => lines.push(JSON.parse(line)))
  t.after(log.stop)
  const options = createApiRuntimeOptions(
    configuration,
    { ...testNeopleBudget(), maintenance: new NeopleMaintenance() },
    log
  )
  t.after(() => options.closeDatabase?.())
  assert(options.fetchCharacterImage)
  const sent: string[] = []
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    sent.push(new URL(request.url).hostname)

    return new Response('image', { headers: { 'Content-Type': 'image/png' } })
  })
  await options.fetchCharacterImage({ serverId: 'cain', characterId: 'synthetic' }, t.signal)
  const waiting = new AbortController()
  const fetchGrade = options.todayGrade.fetchShopGrade
  const queued = Array.from({ length: 32 }, () => fetchGrade('synthetic', waiting.signal))
  const settled = Promise.allSettled(queued)
  await assert.rejects(fetchGrade('synthetic', t.signal), { kind: 'unavailable' })
  t.mock.timers.tick(50)
  waiting.abort()
  assert((await settled).every(({ status }) => status === 'rejected'))
  log.stop()
  assert.deepEqual(sent, ['img-api.neople.co.kr'])
  assert.deepEqual(lines, [
    {
      code: 'NEOPLE_API_REQUESTS',
      service: 'api-dev',
      second: 0,
      starts: 0,
      peakInFlight: 0,
      inFlight: 0,
      requests: [
        {
          feature: 'todayGrade',
          operation: 'itemShop',
          starts: 0,
          waitMs: 1600,
          maxWaitMs: 50,
          results: {},
          rejected: { queueFull: 1, cancelled: 32 }
        }
      ]
    }
  ])
})
