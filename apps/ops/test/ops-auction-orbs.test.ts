import assert from 'node:assert/strict'
import test from 'node:test'
import type { AuctionOrb } from '@dfragon/database'
import { createOpsHttpApp } from '../src/runtime/ops-app.js'

const cardName = '제6사도 디레지에 카드'
const regular = { content: 'diregie', kind: 'hard', stage: 'max', startsOn: null, endsOn: null }
const event = {
  content: 'michaela',
  kind: 'event',
  stage: 'max',
  startsOn: '2026-12-03',
  endsOn: '2026-12-24'
}
const draft = {
  id: null,
  name: '제6사도 디레지에 보주',
  itemId: null,
  slot: 'AMULET',
  role: 'dealer',
  cardName,
  sources: [regular, event]
}

async function start(t: test.TestContext) {
  const unused = () => assert.fail('다른 운영 기능을 호출했습니다.')
  const store = new Proxy({}, { get: () => unused }) as never
  const items = [{ itemName: cardName, cost: null }]
  const orbs: AuctionOrb[] = []
  const app = createOpsHttpApp({
    jobs: store,
    readQueueCounts: unused,
    collection: store,
    searchFilters: { read: unused, change: unused },
    professionRecipes: { read: unused, save: unused },
    contentClearSettings: store,
    labCurrencies: store,
    labCandidates: store,
    labItemDetails: store,
    patchSkills: store,
    labItems: {
      readGroups: async () => [{ category: 'AMULET', role: 'dealer', tier: '종결', items }],
      replaceGroup: unused
    },
    auctionOrbs: {
      read: async () => orbs,
      save: async (id, input) => {
        if (id !== null && id !== 1) {
          return null
        }
        const icon = input.icon ?? orbs[0]?.icon ?? null
        orbs[0] = { ...input, id: 1, icon }

        return 1
      }
    },
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const url = origin + '/api/auction-orbs'
  const save = (body: unknown) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })

  return { url, save }
}

test('경매 보주에 상시 경매와 두 이벤트 기간을 연결하고 미확인 값으로 수정해도 최대 단계와 아이콘이 유지된다', async (t) => {
  const { url, save } = await start(t)
  const icon = 'iVBORw0KGgo='
  const first = { ...event, startsOn: '2026-11-12', endsOn: '2026-11-19' }
  const sources = [regular, first, event]
  const response = await save({ ...draft, sources, icon })
  assert.deepEqual(await response.json(), { id: 1 })
  const updated = [{ ...regular, stage: 'unknown' }, first, event]
  assert.equal((await save({ ...draft, id: 1, sources: updated })).status, 200)
  const result = await fetch(url)
  assert.deepEqual(await result.json(), {
    orbs: [{ ...draft, id: 1, sources, icon: 'data:image/png;base64,' + icon }]
  })
})

test('카드와 맞지 않는 부위와 역할, 중복 경매, 잘못된 기간과 아이콘은 저장하지 않는다', async (t) => {
  const { url, save } = await start(t)
  for (const change of [
    { slot: 'WRIST' },
    { role: 'buffer' },
    { cardName: '다른 카드' },
    { icon: 'AAAA' },
    { sources: [] },
    { sources: [regular, regular] },
    { sources: [{ ...regular, content: 'antienbi' }] },
    { sources: [event, { ...event, startsOn: '2026-12-10' }] },
    { sources: [{ ...event, endsOn: '2026-12-01' }] },
    { sources: [{ ...event, startsOn: '2026-02-30' }] },
    { sources: [{ ...regular, stage: 'unverified' }] }
  ]) {
    const response = await save({ ...draft, ...change })
    assert.equal(response.status, 400, JSON.stringify(change))
  }
  assert.equal((await save({ ...draft, id: 99 })).status, 409)
  const response = await fetch(url)
  assert.deepEqual(await response.json(), { orbs: [] })
})
