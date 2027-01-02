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
        const saved = items.get(item.id)
        if (saved?.kind === 'artifact' && saved.itemRarity === '레어') {
          return null
        }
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

  return { url, post, items }
}

test('레어 아티팩트는 운영 목록에서 제외하고 추가, 수정과 다른 등급으로 덮어쓰기를 거부한다', async (t) => {
  const { url, post, items } = await start(t)
  const rare = simulatorArtifactDefaults().find((item) => item.itemRarity === '레어')
  assert.ok(rare)
  items.set(rare.id, rare)
  const emblem = { ...simulatorCatalogSeed()[0]!, itemRarity: '레어' }
  assert.equal((await post(emblem)).status, 200)
  assert.deepEqual(await (await fetch(url)).json(), { items: [emblem] })

  assert.equal((await post({ ...artifact, itemRarity: '레어' })).status, 400)
  assert.equal((await post({ ...rare, enabled: false })).status, 400)
  assert.equal((await post({ ...rare, itemRarity: '유니크' })).status, 400)
  assert.deepEqual([...items.values()], [rare, emblem])
})

test('수치 미정 아티팩트를 추가하고 상세를 채우면서 색상과 공개 상태를 바꾼다', async (t) => {
  const { url, post } = await start(t)
  const response = await post(artifact)
  assert.equal(response.status, 200)
  const { id } = (await response.json()) as { id: string }
  assert.ok(id)

  const initial = (await (await fetch(url)).json()) as { items: SimulatorCatalogItemInput[] }
  assert.equal(initial.items[0]?.status, 'pending')
  assert.equal(initial.items[0]?.itemId, null)

  const updated = {
    ...artifact,
    id,
    itemId: 'a'.repeat(32),
    enabled: false,
    status: 'ready',
    scopes: [{ slotColor: 'BLUE' }]
  }
  assert.equal((await post(updated)).status, 200)
  assert.deepEqual(await (await fetch(url)).json(), {
    items: [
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
      }
    ]
  })
})

test('운영 카탈로그가 잘못된 항목, 범위, 중복 범위를 저장하지 않는다', async (t) => {
  const { url, post } = await start(t)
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
  assert.deepEqual(await (await fetch(url)).json(), { items: [] })
})

test('16KiB가 넘는 JSON으로 카탈로그 범위 120개를 저장한다', async (t) => {
  const { url, post } = await start(t)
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
  assert.deepEqual(await (await fetch(url)).json(), { items: [item] })
})

test('초기 시드를 다시 적재해도 운영자가 숨기거나 수정한 항목은 유지된다', async (t) => {
  const { url, post } = await start(t)
  const [first, ...rest] = simulatorCatalogSeed()
  assert.ok(first)
  const edited = { ...first, enabled: false, itemName: '운영자가 지정한 엠블렘' }
  assert.equal((await post(edited)).status, 200)
  const seeded = await post({}, '/seed')
  assert.equal(seeded.status, 200)
  assert.deepEqual(await seeded.json(), { added: rest.length })
  assert.deepEqual(await (await post({}, '/seed')).json(), { added: 0 })
  const catalog = (await (await fetch(url)).json()) as { items: SimulatorCatalogItemInput[] }
  assert.equal(catalog.items.length, rest.length + 1)
  assert.deepEqual(
    catalog.items.find(({ id }) => id === edited.id),
    edited
  )
})
