import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type { CatalogDetailCache } from '../src/application/character-catalog/ports.js'
import { CatalogService } from '../src/application/character-catalog/service.js'

const signal = new AbortController().signal
const HOUR_MS = 60 * 60 * 1000

function catalogPayload(itemId: string) {
  return { itemId, itemName: '합성 아이템 ' + itemId }
}

function deferred() {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })

  return { gate, release }
}

function recordingCatalog() {
  const calls: string[][] = []
  const service = new CatalogService(async (itemIds) => {
    calls.push(itemIds)

    return new Map(itemIds.map((itemId) => [itemId, catalogPayload(itemId)]))
  })

  return { calls, service }
}

test('같은 아이템을 다시 조회하면 공급자를 부르지 않고 처음 받은 시각을 그대로 준다', async () => {
  const { calls, service } = recordingCatalog()
  const first = await service.load(['item-a'], signal)
  const second = await service.load(['item-a'], signal)

  assert.deepEqual(calls, [['item-a']])
  assert.deepEqual(second.get('item-a'), first.get('item-a'))
  assert.equal(second.get('item-a')!.status, 'fresh')
})

test('동시에 들어온 두 요청의 아이템을 중복 없이 한 번의 묶음 호출로 조회한다', async () => {
  const { calls, service } = recordingCatalog()
  const [left, right] = await Promise.all([
    service.load(['item-a', 'item-b'], signal),
    service.load(['item-b', 'item-c'], signal)
  ])

  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0]!.toSorted(), ['item-a', 'item-b', 'item-c'])
  assert.deepEqual(left.get('item-b'), right.get('item-b'))
  for (const result of [left, right]) {
    for (const detail of result.values()) {
      assert.equal(detail.status, 'fresh')
    }
  }
})

test('조회에 실패했거나 응답에 없던 아이템은 저장하지 않고 다음 요청이 다시 조회한다', async () => {
  const calls: string[][] = []
  let failing = true
  const service = new CatalogService(async (itemIds) => {
    calls.push(itemIds)
    if (failing) {
      throw new Error('failure')
    }

    return new Map([['item-a', catalogPayload('item-a')]])
  })

  const failed = await service.load(['item-a'], signal)
  failing = false
  const missing = await service.load(['item-a', 'item-b'], signal)
  const retried = await service.load(['item-a', 'item-b'], signal)

  assert.equal(failed.get('item-a')!.status, 'unavailable')
  assert.equal(missing.get('item-a')!.status, 'fresh')
  for (const result of [missing, retried]) {
    assert.deepEqual(result.get('item-b'), { data: null, fetchedAt: null, status: 'unavailable' })
  }
  assert.deepEqual(
    calls.map((itemIds) => itemIds.toSorted()),
    [['item-a'], ['item-a', 'item-b'], ['item-b']]
  )
})

test('하루 안에는 저장한 값을 쓰고 하루가 지나면 다시 조회해 새 시각을 준다', async (t) => {
  const now = Date.parse('2026-10-29T00:00:00Z')
  t.mock.timers.enable({ apis: ['Date'], now })
  const { calls, service } = recordingCatalog()

  const first = await service.load(['item-a'], signal)
  t.mock.timers.tick(23 * HOUR_MS)
  const withinDay = await service.load(['item-a'], signal)
  t.mock.timers.tick(2 * HOUR_MS)
  const nextDay = await service.load(['item-a'], signal)

  assert.equal(calls.length, 2)
  assert.deepEqual(withinDay.get('item-a'), first.get('item-a'))
  assert.equal(nextDay.get('item-a')!.status, 'fresh')
  assert.equal(nextDay.get('item-a')!.fetchedAt, '2026-10-30T01:00:00.000Z')
})

test('한 요청이 취소돼도 함께 기다리던 요청은 결과를 받고 공유 조회는 저장된다', async () => {
  const calls: string[][] = []
  const started = deferred()
  const release = deferred()
  const service = new CatalogService(async (itemIds) => {
    calls.push(itemIds)
    started.release()
    await release.gate

    return new Map(itemIds.map((itemId) => [itemId, catalogPayload(itemId)]))
  })
  const canceled = new AbortController()

  const abandoned = service.load(['item-a'], canceled.signal)
  const waiting = service.load(['item-a'], signal)
  await started.gate
  canceled.abort()
  await assert.rejects(abandoned, { name: 'AbortError' })
  release.release()
  const result = await waiting
  const cached = await service.load(['item-a'], signal)

  assert.deepEqual(result.get('item-a')!.data, catalogPayload('item-a'))
  assert.deepEqual(cached.get('item-a'), result.get('item-a'))
  assert.deepEqual(calls, [['item-a']])
})

test('DB에 받은 상세만 저장하고 새 인스턴스에서 같은 상세와 시각을 재사용한다', async () => {
  const entries = new Map<string, { itemId: string; data: unknown; fetchedAt: Date }>()
  const cache: CatalogDetailCache = {
    async read(itemIds, since) {
      return [...entries.values()].filter(
        (entry) => itemIds.includes(entry.itemId) && entry.fetchedAt > since
      )
    },
    async record(items) {
      for (const item of items) {
        entries.set(item.itemId, item)
      }
    }
  }
  const data = { ...catalogPayload('item-a'), option: { value: '3%' } }
  const service = new CatalogService(async () => new Map([['item-a', data]]), cache)
  const original = await service.load(['item-a', 'missing'], signal)
  await service.close()

  const calls: string[][] = []
  const restarted = new CatalogService(async (itemIds) => {
    calls.push(itemIds)

    return new Map()
  }, cache)
  const reused = await restarted.load(['item-a', 'missing'], signal)

  assert.deepEqual(calls, [['missing']])
  assert.deepEqual(reused.get('item-a')?.data, data)
  assert.deepEqual(reused.get('item-a'), original.get('item-a'))
  assert.equal(reused.get('item-a')?.fetchedAt, entries.get('item-a')?.fetchedAt.toISOString())
  assert.equal(reused.get('missing')?.status, 'unavailable')
  assert.deepEqual([...entries.keys()], ['item-a'])
})

test('메모리에 없는 아이템을 DB에서 묶어 읽고 만료되거나 잘못된 상세만 Neople로 조회한다', async (t) => {
  const now = Date.parse('2026-10-30T00:00:00Z')
  t.mock.timers.enable({ apis: ['Date'], now })
  const readCalls: string[][] = []
  const stored: string[] = []
  const fresh = new Date('2026-10-29T23:00:00Z')
  const cache: CatalogDetailCache = {
    async read(itemIds, since) {
      readCalls.push([...itemIds])
      assert.equal(since.toISOString(), '2026-10-29T00:00:00.000Z')

      const hit = catalogPayload('hit')
      const expired = catalogPayload('expired')
      const other = catalogPayload('other')

      return [
        { itemId: 'hit', data: hit, fetchedAt: fresh },
        { itemId: 'expired', data: expired, fetchedAt: since },
        { itemId: 'wrong-id', data: other, fetchedAt: fresh },
        { itemId: 'bad-name', data: { itemId: 'bad-name', itemName: '  ' }, fetchedAt: fresh }
      ]
    },
    async record(items) {
      stored.push(...items.map(({ itemId }) => itemId))
    }
  }
  const calls: string[][] = []
  const service = new CatalogService(async (itemIds) => {
    calls.push(itemIds)

    return new Map(itemIds.map((itemId) => [itemId, catalogPayload(itemId)]))
  }, cache)
  const misses = [
    'expired',
    'wrong-id',
    'bad-name',
    ...Array.from({ length: 28 }, (_, i) => `item-${i}`)
  ]
  const itemIds = ['hit', ...misses]
  const results = await service.load(itemIds, signal)

  assert.deepEqual(readCalls, [itemIds])
  assert.deepEqual(
    calls.map((group) => group.length).toSorted((a, b) => a - b),
    [1, 15, 15]
  )
  assert.deepEqual(calls.flat().toSorted(), misses.toSorted())
  assert.deepEqual(stored.toSorted(), misses.toSorted())
  assert.equal(results.get('hit')?.fetchedAt, fresh.toISOString())
  for (const itemId of misses) {
    const data = catalogPayload(itemId)
    assert.deepEqual(results.get(itemId), {
      data,
      fetchedAt: '2026-10-30T00:00:00.000Z',
      status: 'fresh'
    })
  }
})

test('DB 상세를 메모리에서 재사용해도 처음 받은 시각부터 하루가 지나면 다시 조회한다', async (t) => {
  const now = Date.parse('2026-10-30T00:00:00Z')
  t.mock.timers.enable({ apis: ['Date'], now })
  const fetchedAt = new Date('2026-10-29T01:00:00Z')
  const cache: CatalogDetailCache = {
    async read(itemIds, since) {
      if (fetchedAt <= since) {
        return []
      }

      return itemIds.map((itemId) => {
        const data = catalogPayload(itemId)

        return { itemId, data, fetchedAt }
      })
    },
    async record() {}
  }
  const calls: string[][] = []
  const service = new CatalogService(async (itemIds) => {
    calls.push(itemIds)

    return new Map(itemIds.map((itemId) => [itemId, catalogPayload(itemId)]))
  }, cache)
  const fromDb = await service.load(['item-a'], signal)
  t.mock.timers.tick(30 * 60 * 1000)
  const fromMemory = await service.load(['item-a'], signal)
  t.mock.timers.tick(30 * 60 * 1000)
  const refreshed = await service.load(['item-a'], signal)

  assert.deepEqual(calls, [['item-a']])
  assert.equal(fromDb.get('item-a')?.fetchedAt, fetchedAt.toISOString())
  assert.deepEqual(fromMemory, fromDb)
  assert.equal(refreshed.get('item-a')?.fetchedAt, '2026-10-30T01:00:00.000Z')
})

test('DB 읽기와 저장이 실패해도 Neople 상세를 반환해 메모리에서 재사용한다', async () => {
  let writes = 0
  let calls = 0
  const service = new CatalogService(
    async (itemIds) => {
      calls++

      return new Map(itemIds.map((itemId) => [itemId, catalogPayload(itemId)]))
    },
    {
      async read() {
        throw new Error('read failed')
      },
      async record() {
        writes++
        throw new Error('write failed')
      }
    }
  )
  const lookedUp = await service.load(['item-a'], signal)
  const fromMemory = await service.load(['item-a'], signal)

  assert.equal(calls, 1)
  assert.equal(writes, 1)
  assert.deepEqual(lookedUp.get('item-a')?.data, catalogPayload('item-a'))
  assert.deepEqual(fromMemory, lookedUp)
})

test('종료할 때 진행 중인 DB 읽기를 기다리고 이후 Neople 요청을 시작하지 않는다', async () => {
  const reading = deferred()
  const release = deferred()
  let calls = 0
  let closed = false
  const service = new CatalogService(
    async () => {
      calls++

      return new Map()
    },
    {
      async read() {
        reading.release()
        await release.gate

        return []
      },
      async record() {}
    }
  )
  const loading = service.load(['item-a'], signal)
  await reading.gate
  const closing = service.close().then(() => {
    closed = true
  })
  await setImmediate()
  const closedWhileReading = closed
  release.release()
  const result = await loading
  await closing

  assert.equal(closedWhileReading, false)
  assert.equal(calls, 0)
  assert.equal(result.get('item-a')?.status, 'unavailable')
})
