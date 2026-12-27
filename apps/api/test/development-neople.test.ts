import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

function gate() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

test('개발 검색과 초상화는 요청 간격과 본문을 받는 동시 호출 수, 대기열을 공유한다', {
  timeout: 5_000
}, async (t) => {
  const firstBodies = gate()
  const releaseBodies = gate()
  const starts: number[] = []
  let reading = 0
  const mockFetch: typeof fetch = async (request) => {
    assert(request instanceof Request)
    const { hostname } = new URL(request.url)
    assert(['api.neople.co.kr', 'img-api.neople.co.kr'].includes(hostname))
    const isImage = hostname === 'img-api.neople.co.kr'
    starts.push(Date.now())
    const body = new ReadableStream(
      {
        async pull(controller) {
          reading += 1
          if (reading === 2) {
            firstBodies.resolve()
          }
          await releaseBodies.promise
          controller.enqueue(new TextEncoder().encode(isImage ? 'fixture image' : '{"rows":[]}'))
          controller.close()
        }
      },
      { highWaterMark: 0 }
    )

    return new Response(body, {
      headers: { 'Content-Type': isImage ? 'image/png' : 'application/json' }
    })
  }
  t.mock.method(globalThis, 'fetch', mockFetch)
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic-key'
  })

  const options = createApiRuntimeOptions({ ...configuration, development: true })
  assert(options.fetchCharacterImage)
  const image = options.fetchCharacterImage
  const search = options.search.searchCharacters
  const identity = { serverId: 'cain', characterId: 'development-fixture' }
  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  const initial = [search(query), image(identity, t.signal)]
  const waiting = new AbortController()
  try {
    await firstBodies.promise
    const queued = Array.from({ length: 32 }, () => image(identity, waiting.signal))
    const settling = Promise.allSettled(queued)
    await assert.rejects(search(query), { kind: 'unavailable' })
    // 두 응답의 본문을 막아 둔 채 다음 요청을 보낼 수 있는 시간이 지나도록 기다린다.
    await delay(250, undefined, { signal: t.signal })
    assert.equal(starts.length, 2)
    waiting.abort()
    assert((await settling).every(({ status }) => status === 'rejected'))
    // 기존 본문을 받는 동안에도 취소된 대기 요청의 자리는 즉시 돌아온다.
    const resumed = Array.from({ length: 6 }, () => search(query))
    releaseBodies.resolve()
    await Promise.all([...initial, ...resumed])
    assert.equal(starts.length, 8)
    assert(starts[7] - starts[2] >= 990, '연속한 여섯 호출의 시작은 약 1초 이상 벌어져야 한다')
  } finally {
    waiting.abort()
    releaseBodies.resolve()
    await Promise.allSettled(initial)
    await options.closeDatabase?.()
  }
})

test('DNF980 이후 검색과 가격 조회를 막아도 이미지 요청은 계속 보낸다', async (t) => {
  const hosts: string[] = []
  const mockFetch: typeof fetch = async (input) => {
    assert(input instanceof Request)
    const { hostname } = new URL(input.url)
    hosts.push(hostname)

    if (hostname === 'img-api.neople.co.kr') {
      return new Response('image', { headers: { 'Content-Type': 'image/png' } })
    }

    return Response.json({ error: { code: 'DNF980' } })
  }

  t.mock.method(globalThis, 'fetch', mockFetch)
  const options = createApiRuntimeOptions(
    await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'synthetic-key' })
  )

  const query = { serverId: 'cain', characterName: '합성', limit: 10 }
  const search = options.search.searchCharacters

  await assert.rejects(search(query), { kind: 'unavailable' })
  await assert.rejects(search(query), { kind: 'unavailable' })
  assert(options.soulPrices)
  await assert.rejects(options.soulPrices.fetchLowestListing('레어 소울 결정'), {
    kind: 'unavailable'
  })
  assert(options.fetchCharacterImage)
  const characterId = 'a'.repeat(32)
  const image = await options.fetchCharacterImage({ serverId: 'cain', characterId }, t.signal)

  assert.deepEqual(image, Buffer.from('image'))
  assert.deepEqual(hosts, ['api.neople.co.kr', 'img-api.neople.co.kr'])
})
