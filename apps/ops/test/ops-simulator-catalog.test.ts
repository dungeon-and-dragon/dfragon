import assert from 'node:assert/strict'
import test from 'node:test'
import {
  type SimulatorCatalogItemInput,
  simulatorArtifactDefaults,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'
import { createOpsHttpApp } from '../src/runtime/ops-app.js'

const artifact = {
  kind: 'artifact',
  itemId: null,
  itemName: '합성 아티팩트',
  itemRarity: '레전더리',
  enabled: true,
  status: 'pending',
  scopes: [{ slotColor: 'GREEN' }]
}

async function start(t: test.TestContext) {
  const unused = () => assert.fail('다른 운영 기능을 호출했습니다.')
  const store = new Proxy({}, { get: () => unused }) as never
  const items = new Map<string, SimulatorCatalogItemInput>()
  const app = createOpsHttpApp({
    jobs: store,
    readQueueCounts: unused,
    collection: store,
    searchFilters: store,
    professionRecipes: store,
    contentClearSettings: store,
    labCurrencies: store,
    labCandidates: store,
    labItemDetails: store,
    patchSkills: store,
    labItems: store,
    auctionOrbs: store,
    simulatorCatalog: {
      list: async () => [...items.values()],
      save: async (item) => {
        items.set(item.id, item)

        return item.id
      },
      seed: async (entries) => {
        const added = entries.filter(({ id }) => !items.has(id))
        for (const entry of added) {
          items.set(entry.id, entry)
        }

        return added.length
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const url = (await app.getUrl()) + '/api/simulator-catalog'
  const post = (body: unknown, path = '') =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })

  async function list(query = '?includeRareArtifacts=true') {
    const response = await fetch(url + query)
    assert.equal(response.status, 200)
    const body = (await response.json()) as { items: SimulatorCatalogItemInput[] }

    return body.items
  }

  return { list, post }
}

test('이전 운영 화면에는 기본 레어 아티팩트와 저장한 레어 아티팩트를 빼고 레어 엠블렘은 보낸다', async (t) => {
  const { list, post } = await start(t)
  const initial = await list()
  const rare = initial.find((item) => item.itemRarity === '레어')
  assert.ok(rare)
  const hidden = { ...rare, enabled: false }
  const added = { ...rare, id: 'added', itemId: 'b'.repeat(32), itemName: '합성 아티팩트' }
  const emblem = { ...rare, id: 'emblem', kind: 'emblem', scopes: [{ slotColor: '다색' }] }
  for (const item of [hidden, added, emblem]) {
    assert.equal((await post(item)).status, 200)
  }
  const current = await list()
  assert.deepEqual(
    current.find(({ id }) => id === hidden.id),
    hidden
  )
  assert.deepEqual(
    current.find(({ id }) => id === added.id),
    added
  )
  const legacy = await list('')
  assert.deepEqual(await list('?includeRareArtifacts=false'), legacy)
  assert.ok(legacy.some((item) => item.id === emblem.id))
  assert.deepEqual(
    legacy.filter(({ kind }) => kind === 'artifact'),
    initial.filter(({ itemRarity }) => itemRarity === '유니크')
  )
})

test('기본 아티팩트 54개를 처음부터 표시하고 색상별로 레어와 유니크 한 개씩 숨겼다가 다시 표시한다', async (t) => {
  const { list, post } = await start(t)
  const initial = await list()
  assert.equal(initial.length, 54)
  assert.equal(new Set(initial.map(({ id }) => id)).size, 54)
  assert.ok(initial.every((item) => item.enabled && item.kind === 'artifact'))
  for (const color of ['RED', 'BLUE', 'GREEN']) {
    for (const rarity of ['레어', '유니크']) {
      const target = initial.find(
        (item) => item.itemRarity === rarity && item.scopes[0]?.slotColor === color
      )
      assert.ok(target)
      const hidden = { ...target, enabled: false }
      assert.equal((await post(hidden)).status, 200)
      assert.deepEqual(
        await list(),
        initial.map((item) => (item === target ? hidden : item))
      )
      assert.equal((await post(target)).status, 200)
      assert.deepEqual(await list(), initial)
    }
  }
})

test('수치 미정 아티팩트를 추가하고 상세를 채우면서 색상과 공개 상태를 바꾼다', async (t) => {
  const { list, post } = await start(t)
  const response = await post(artifact)
  assert.equal(response.status, 200)
  const { id } = (await response.json()) as { id: string }
  assert.ok(id)

  const initial = (await list()).find((item) => item.id === id)
  assert.equal(initial?.status, 'pending')
  assert.equal(initial?.itemId, null)

  const updated = {
    ...artifact,
    id,
    itemId: 'a'.repeat(32),
    enabled: false,
    status: 'ready',
    scopes: [{ slotColor: 'BLUE' }]
  }
  assert.equal((await post(updated)).status, 200)
  assert.deepEqual(await list(), [
    {
      ...updated,
      scopes: [
        {
          ...updated.scopes[0],
          usage: null,
          jobId: null,
          jobGrowId: null,
          role: null,
          mainStat: null
        }
      ]
    },
    ...simulatorArtifactDefaults()
  ])
})

test('운영 카탈로그가 잘못된 항목, 범위, 중복 범위를 저장하지 않는다', async (t) => {
  const { list, post } = await start(t)
  for (const patch of [
    { kind: 'other' },
    { status: 'unknown' },
    { status: 'ready' },
    { itemRarity: '에픽' },
    { itemId: 'a'.repeat(32), status: 'ready', itemName: null },
    { scopes: [] },
    { scopes: [{ slotColor: '다색' }] },
    { scopes: [{ slotColor: 'GREEN', usage: 'buff' }] },
    { scopes: [{ slotColor: 'GREEN' }, { slotColor: 'GREEN' }] },
    { kind: 'emblem', scopes: [{ slotColor: 'RED' }] },
    { kind: 'platinum', scopes: [{ usage: 'wrong' }] }
  ]) {
    assert.equal((await post({ ...artifact, ...patch })).status, 400, JSON.stringify(patch))
  }
  assert.deepEqual(await list(), simulatorArtifactDefaults())
})

test('16KiB가 넘는 JSON으로 카탈로그 범위 120개를 저장한다', async (t) => {
  const { list, post } = await start(t)
  const item = {
    id: 'many-scopes',
    kind: 'platinum',
    itemId: 'a'.repeat(32),
    itemName: '합성 플래티넘 엠블렘',
    itemRarity: '유니크',
    enabled: true,
    status: 'ready',
    scopes: Array.from({ length: 120 }, (_, index) => ({
      slotColor: null,
      usage: 'normal',
      jobId: 'b'.repeat(32),
      jobGrowId: index.toString(16).padStart(32, '0'),
      role: 'dealer',
      mainStat: '힘'
    }))
  }
  assert.ok(Buffer.byteLength(JSON.stringify(item)) > 16 * 1024)

  const response = await post(item)

  assert.equal(response.status, 200)
  const saved = (await list()).find(({ id }) => id === item.id)
  assert.deepEqual(saved, item)
})

test('초기 시드를 다시 적재해도 운영자가 숨기거나 수정한 항목은 유지된다', async (t) => {
  const { list, post } = await start(t)
  const [first, ...rest] = simulatorCatalogSeed()
  assert.ok(first)
  const edited = { ...first, enabled: false, itemName: '운영자가 지정한 엠블렘' }
  assert.equal((await post(edited)).status, 200)
  const seeded = await post({}, '/seed')
  assert.equal(seeded.status, 200)
  assert.deepEqual(await seeded.json(), { added: rest.length })
  assert.deepEqual(await (await post({}, '/seed')).json(), { added: 0 })
  const items = await list()
  assert.equal(items.length, rest.length + 1 + simulatorArtifactDefaults().length)
  assert.deepEqual(
    items.find(({ id }) => id === edited.id),
    edited
  )
})
