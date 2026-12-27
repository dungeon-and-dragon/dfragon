import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createNeopleClientForTest,
  createNeopleImageClientForTest,
  startNeopleCallCounter
} from '@dfragon/neople'

const apiKey = 'synthetic-neople-key'
const identity = { serverId: 'cain', characterId: 'synthetic-character' }
const signal = new AbortController().signal

test('이름과 itemId 매물 조회는 합산하고 거래 내역은 별도로 집계한다', async (t) => {
  const lines = []
  const calls = startNeopleCallCounter((line) => lines.push(JSON.parse(line)))
  t.after(calls.stop)

  const neople = createNeopleClientForTest(apiKey, {
    recordCall: calls.record,
    fetch: async () => Response.json({ rows: [] })
  })

  await neople.auction({ itemName: '상자', wordType: 'match', sort: 'unitPrice:asc', limit: 10 })
  await neople.auctionByItemId({ itemId: 'box', sort: 'unitPrice:asc', limit: 10 })
  await neople.auctionSold({ itemId: 'box', limit: 100 })
  calls.stop()

  assert.deepEqual(lines, [
    { code: 'NEOPLE_API_CALLS', operation: 'auction', count: 2 },
    { code: 'NEOPLE_API_CALLS', operation: 'auctionSold', count: 1 }
  ])
})

test('호출량은 요청 성공, 실패를 합쳐 10초마다 operation별 건수만 기록한다', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const lines = []
  const calls = startNeopleCallCounter((line) => lines.push(JSON.parse(line)))
  t.after(calls.stop)
  let sent = 0
  const neople = createNeopleClientForTest(apiKey, {
    recordCall: calls.record,
    fetch: async (request) => {
      sent++
      if (request.url.includes('synthetic-failed-item')) {
        throw new TypeError('fetch failed')
      }

      if (request.url.includes('synthetic-unavailable-item')) {
        return Response.json({ error: { code: 'API002' } }, { status: 429 })
      }

      return Response.json({ itemGradeValue: 50 })
    }
  })
  const images = createNeopleImageClientForTest({
    fetch: async () =>
      new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })
  })

  await images.characterImage(identity, signal)
  await neople.itemShop('synthetic-successful-item', signal)
  await assert.rejects(neople.itemShop('synthetic-failed-item', signal), { kind: 'api' })
  await assert.rejects(neople.itemShop('synthetic-unavailable-item', signal), {
    kind: 'unavailable'
  })
  assert.equal(sent, 3)
  t.mock.timers.tick(9_999)
  assert.deepEqual(lines, [])

  t.mock.timers.tick(1)
  assert.deepEqual(lines, [{ code: 'NEOPLE_API_CALLS', operation: 'itemShop', count: 3 }])

  t.mock.timers.tick(10_000)
  assert.equal(lines.length, 1)

  await neople.itemShop('synthetic-successful-item', signal)
  calls.stop()
  t.mock.timers.tick(10_000)
  assert.deepEqual(lines.slice(1), [{ code: 'NEOPLE_API_CALLS', operation: 'itemShop', count: 1 }])
})

test('fetch 전에 취소된 요청은 세지 않고 이미 시작한 요청은 한 번만 센다', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const lines = []
  const calls = startNeopleCallCounter((line) => lines.push(JSON.parse(line)))
  t.after(calls.stop)
  const controller = new AbortController()
  const neople = createNeopleClientForTest(apiKey, {
    recordCall: calls.record,
    fetch: async (request) => {
      request.signal.throwIfAborted()
      controller.abort()
      request.signal.throwIfAborted()
      throw new Error('Expected an aborted signal')
    }
  })

  const alreadyAborted = AbortSignal.abort()
  await assert.rejects(neople.itemShop('synthetic-item', alreadyAborted), { kind: 'api' })
  assert.equal(controller.signal.aborted, false)
  await assert.rejects(neople.character(identity, 'status', controller.signal), { kind: 'api' })

  calls.stop()
  assert.deepEqual(lines, [{ code: 'NEOPLE_API_CALLS', operation: 'character', count: 1 }])
})

test('응답 timeout이 나도 이미 시작한 요청은 한 번만 센다', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  const lines = []
  const calls = startNeopleCallCounter((line) => lines.push(JSON.parse(line)))
  t.after(calls.stop)
  const { promise: started, resolve: markStarted } = Promise.withResolvers()
  const neople = createNeopleClientForTest(apiKey, {
    recordCall: calls.record,
    fetch: (request) =>
      new Promise((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason), {
          once: true
        })
        markStarted()
      })
  })

  const failure = assert.rejects(neople.itemShop('synthetic-item', signal), { kind: 'timeout' })
  await started
  t.mock.timers.tick(10_000)
  await failure

  calls.stop()
  assert.deepEqual(lines, [{ code: 'NEOPLE_API_CALLS', operation: 'itemShop', count: 1 }])
})

test('stdout 쓰기에 실패한 집계가 다른 operation의 출력이나 다음 집계를 막지 않는다', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const lines = []
  let rejectWrite = true
  const calls = startNeopleCallCounter((line) => {
    if (rejectWrite) {
      rejectWrite = false
      throw new Error('Synthetic stdout failure')
    }
    lines.push(JSON.parse(line))
  })
  t.after(calls.stop)

  calls.record('character')
  calls.record('characterTimeline')
  t.mock.timers.tick(10_000)
  assert.deepEqual(lines, [{ code: 'NEOPLE_API_CALLS', operation: 'characterTimeline', count: 1 }])

  calls.record('character')
  t.mock.timers.tick(10_000)
  assert.deepEqual(lines.slice(1), [{ code: 'NEOPLE_API_CALLS', operation: 'character', count: 1 }])
})
