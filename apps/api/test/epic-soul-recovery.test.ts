import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createNeopleClientForTest, type FetchTransport } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import {
  type EpicSoulRecoveryDependencies,
  EpicSoulRecoveryService
} from '../src/application/epic-soul-recovery/index.js'
import { createNeopleEpicSoulEquipment } from '../src/infrastructure/neople/epic-soul-equipment.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const NativeResponse = globalThis.Response
const identity = { serverId: 'siroco', characterId: 'fixture-character' }
const characterPath = `/characters/${identity.serverId}/${identity.characterId}`
const path = `${characterPath}/epic-soul-recovery`
const equipmentPath = `/df/servers/${identity.serverId}/characters/${identity.characterId}/equip/equipment`
const oldFetchedAt = new Date('2026-11-27T00:00:00Z')
const emptySouls = { total: 0, slots: [] }
const epicWeaponAndJacketSouls = {
  total: 67,
  slots: [
    {
      slotId: 'WEAPON',
      itemId: '49d73ddb4974cc8ee23c0da2e253cf2a',
      itemName: '제2형 - 수식, 방어의 운검',
      itemRarity: '에픽',
      tune: 3,
      souls: 46
    },
    {
      slotId: 'JACKET',
      itemId: 'd51d0071c181d4fe99b04e19f2fd6a82',
      itemName: '칠흑의 정화 상의',
      itemRarity: '에픽',
      tune: 2,
      souls: 21
    }
  ]
}
const worn = [
  {
    slotId: 'WEAPON',
    itemId: '49d73ddb4974cc8ee23c0da2e253cf2a',
    itemName: '제2형 - 수식, 방어의 운검',
    itemRarity: '에픽',
    tune: [{ level: 3 }]
  },
  {
    slotId: 'JACKET',
    itemId: 'd51d0071c181d4fe99b04e19f2fd6a82',
    itemName: '칠흑의 정화 상의',
    itemRarity: '에픽',
    tune: [{ level: 2 }]
  },
  {
    slotId: 'RING',
    itemId: '3c98b0a19cfc20b86099795425547710',
    itemRarity: '레전더리',
    tune: [{ level: 0 }]
  }
]

function equipmentPayload(equipment: unknown = worn): CharacterPayload {
  return { ...identity, characterName: '합성 캐릭터', equipment, setItemInfo: [] }
}

function equipmentStore(initial: CharacterPayload | null = null) {
  let stored = initial === null ? null : { equipment: initial, fetchedAt: oldFetchedAt }
  let saves = 0
  const read: EpicSoulRecoveryDependencies['read'] = async (requested) => {
    assert.deepEqual(requested, identity)

    return stored
  }
  const save: EpicSoulRecoveryDependencies['save'] = async (requested, equipment, fetchedAt) => {
    assert.deepEqual(requested, identity)
    stored = { equipment, fetchedAt }
    saves++
  }

  return { read, save, saves: () => saves }
}

function neopleEquipment(transport: FetchTransport) {
  const requests: string[] = []
  const fetchEquipment = createNeopleEpicSoulEquipment(
    createNeopleClientForTest('fixture-key', {
      fetch: async (request) => {
        requests.push(new URL(request.url).pathname)

        return transport(request)
      }
    })
  )

  return { fetch: fetchEquipment, requests }
}

async function listen(t: TestContext, epicSoulRecovery: EpicSoulRecoveryDependencies) {
  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    details: {
      fetchDetails: async () => assert.fail('상세 조회를 부르면 안 된다'),
      catalog: new CatalogService(async () => assert.fail('공용 아이템을 조회하면 안 된다'))
    },
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    epicSoulRecovery,
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  return await app.getUrl()
}

async function request(origin: string, method = 'GET') {
  const response = await fetch(new URL(path, origin), { method })

  return { status: response.status, body: await response.json() }
}

test('GET은 저장 장비가 없으면 null을 반환하고 Neople을 부르지 않는다', async (t) => {
  const store = equipmentStore()
  const neople = neopleEquipment(async () => assert.fail('Neople을 부르면 안 된다'))
  const origin = await listen(t, { ...store, ...neople })

  assert.deepEqual(await request(origin), { status: 200, body: null })
  assert.deepEqual(neople.requests, [])
  assert.equal(store.saves(), 0)
})

test('GET은 DB 장비의 3조율 에픽 무기와 2조율 에픽 상의에서 67개를 센다', async (t) => {
  const store = equipmentStore(equipmentPayload())
  const neople = neopleEquipment(async () => assert.fail('Neople을 부르면 안 된다'))
  const origin = await listen(t, { ...store, ...neople })

  assert.deepEqual(await request(origin), { status: 200, body: epicWeaponAndJacketSouls })
  assert.deepEqual(neople.requests, [])
  assert.equal(store.saves(), 0)
})

test('POST는 오래된 DB 장비를 장착 장비 요청 한 번으로 갱신하고 1분 동안 저장값을 재사용한다', async (t) => {
  const store = equipmentStore(equipmentPayload([]))
  const payload = equipmentPayload()
  const neople = neopleEquipment(async () => NativeResponse.json(payload))
  const origin = await listen(t, { ...store, ...neople })

  assert.deepEqual(await request(origin), { status: 200, body: emptySouls })
  assert.deepEqual(neople.requests, [])
  assert.deepEqual(await request(origin, 'POST'), { status: 200, body: epicWeaponAndJacketSouls })
  const stored = await store.read(identity)
  assert.deepEqual(stored?.equipment.equipment, worn)
  assert.ok(stored && stored.fetchedAt > oldFetchedAt)
  assert.deepEqual(await request(origin), { status: 200, body: epicWeaponAndJacketSouls })
  assert.deepEqual(await request(origin, 'POST'), { status: 200, body: epicWeaponAndJacketSouls })
  assert.deepEqual(neople.requests, [equipmentPath])
  assert.equal(store.saves(), 1)
})

test('POST는 미장착 장비를 저장하고 GET은 0개를 반환한다', async (t) => {
  const store = equipmentStore()
  const neople = neopleEquipment(async () => NativeResponse.json(equipmentPayload(null)))
  const origin = await listen(t, { ...store, ...neople })

  assert.deepEqual(await request(origin, 'POST'), { status: 200, body: emptySouls })
  assert.deepEqual(await request(origin), { status: 200, body: emptySouls })
  assert.deepEqual(neople.requests, [equipmentPath])
  assert.equal(store.saves(), 1)
})

const invalidResponses = [
  [
    '캐릭터 ID 불일치',
    { ...equipmentPayload(), characterId: 'another-character' },
    200,
    502,
    'NEOPLE_API_ERROR'
  ],
  ['서버 ID 불일치', { ...equipmentPayload(), serverId: 'cain' }, 200, 502, 'NEOPLE_API_ERROR'],
  ['잘못된 장비 목록', equipmentPayload({}), 200, 502, 'NEOPLE_API_ERROR'],
  ['캐릭터 없음', { error: { code: 'DNF001' } }, 404, 404, 'CHARACTER_NOT_FOUND'],
  ['Neople 점검', { error: { code: 'API002' } }, 503, 503, 'NEOPLE_UNAVAILABLE']
] as const

for (const [name, body, upstreamStatus, expectedStatus, code] of invalidResponses) {
  test(`POST가 ${name} 응답을 받으면 HTTP 오류를 보내고 장비를 보존한다`, async (t) => {
    const store = equipmentStore(equipmentPayload())
    const neople = neopleEquipment(async () =>
      NativeResponse.json(body, { status: upstreamStatus })
    )
    const origin = await listen(t, { ...store, ...neople })

    const response = await request(origin, 'POST')

    assert.equal(response.status, expectedStatus)
    assert.equal(response.body.error.code, code)
    assert.deepEqual(neople.requests, [equipmentPath])
    assert.equal(store.saves(), 0)
    assert.deepEqual(await request(origin), { status: 200, body: epicWeaponAndJacketSouls })
  })
}

test('DB 저장에 실패하면 이전 장비를 보존하고 다음 POST에서 다시 갱신한다', async (t) => {
  const store = equipmentStore(equipmentPayload())
  const neople = neopleEquipment(async () => NativeResponse.json(equipmentPayload([])))
  let shouldFail = true
  const origin = await listen(t, {
    ...store,
    ...neople,
    save: async (...args) => {
      if (shouldFail) {
        throw new Error('장비 저장 실패')
      }
      await store.save(...args)
    }
  })

  const response = await request(origin, 'POST')

  assert.equal(response.status, 500)
  assert.equal(response.body.error.code, 'INTERNAL_SERVER_ERROR')
  assert.deepEqual(await request(origin), { status: 200, body: epicWeaponAndJacketSouls })
  shouldFail = false
  assert.deepEqual(await request(origin, 'POST'), { status: 200, body: emptySouls })
  assert.deepEqual(neople.requests, [equipmentPath, equipmentPath])
  assert.equal(store.saves(), 1)
})

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

test('동시 갱신은 장비를 한 번 조회하고 같은 DB 저장을 기다린다', async (t) => {
  const store = equipmentStore(equipmentPayload([]))
  const neople = neopleEquipment(async () => NativeResponse.json(equipmentPayload()))
  const saveStarted = deferred()
  const releaseSave = deferred()
  const service = new EpicSoulRecoveryService({
    ...store,
    ...neople,
    save: async (...args) => {
      saveStarted.resolve()
      await releaseSave.promise
      await store.save(...args)
    }
  })
  t.after(() => service.close())
  const first = new AbortController()
  const second = new AbortController()
  const firstRefresh = service.refresh(identity, first.signal)
  try {
    await Promise.race([
      saveStarted.promise,
      firstRefresh.then(() => assert.fail('저장 전에 갱신을 마치면 안 된다'))
    ])
    const secondRefresh = service.refresh(identity, second.signal)
    first.abort()
    assert.deepEqual(await service.get(identity), emptySouls)
    assert.deepEqual(neople.requests, [equipmentPath])
    releaseSave.resolve()

    assert.deepEqual(await Promise.all([firstRefresh, secondRefresh]), [
      epicWeaponAndJacketSouls,
      epicWeaponAndJacketSouls
    ])
    assert.deepEqual(neople.requests, [equipmentPath])
    assert.equal(store.saves(), 1)
  } finally {
    releaseSave.resolve()
  }
})
