import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { AvatarPricesService } from '../src/application/avatar-prices/index.js'
import { createNeopleAvatarPrices } from '../src/infrastructure/neople/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'

const NativeResponse = globalThis.Response
const identity = { serverId: 'siroco', characterId: 'avatar-price-fixture' }
const base = 'a'.repeat(32)
const hat = 'b'.repeat(32)
const aura = 'c'.repeat(32)
const auraSkin = 'd'.repeat(32)
const noListing = 'e'.repeat(32)
const broken = 'f'.repeat(32)
const unrelated = '1'.repeat(32)
const rare = '2'.repeat(32)
const avatars = [
  {
    slotId: 'HEADGEAR',
    itemId: base,
    itemName: '레어 모자 클론 아바타',
    itemRarity: '레어',
    clone: { itemId: hat, itemName: '모자 외형' }
  },
  { slotId: 'AURORA', itemId: aura, itemName: '오라 효과', itemRarity: '레어' },
  { slotId: 'AURA_SKIN', itemId: auraSkin, itemName: '오라 외형', itemRarity: '상급' },
  { slotId: 'SHOES', itemId: noListing, itemName: '신발 외형', itemRarity: '상급' },
  { slotId: 'HAIR', itemId: broken, itemName: '머리 외형', itemRarity: '상급' },
  { slotId: 'FACE', itemId: base, clone: { itemId: rare, itemName: '레어 외형' } }
]

const basic = { ...identity, characterName: '합성 캐릭터' }
const payloads: CharacterPayloads = {
  basic,
  status: { status: [], buff: [] },
  equipment: { equipment: [], setItemInfo: [] },
  avatar: { avatar: avatars },
  creature: { creature: null },
  oath: { oath: null },
  mist_assimilation: { mistAssimilation: null },
  skill_style: { skill: { style: { active: [] } } },
  buff_equipment: { skill: { buff: null } },
  buff_avatar: { skill: { buff: null } },
  buff_creature: { skill: { buff: null } }
}

function listing(itemId: string, unitPrice: number, count = 1) {
  return { itemId, unitPrice, count }
}

test('상세 캐시에서 확인한 룩만 한 번 조회하고 단품 최저가, 미등록, 오류를 구별한다', async (t) => {
  const nativeFetch = globalThis.fetch
  const auctionIds: string[][] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!(input instanceof Request) || new URL(input.url).hostname !== 'api.neople.co.kr') {
      return nativeFetch(input, init)
    }

    const url = new URL(input.url)
    assert.equal(url.pathname, '/df/auction')
    assert.equal(url.searchParams.get('sort'), 'unitPrice:asc')
    auctionIds.push((url.searchParams.get('itemIds') ?? '').split(','))

    return NativeResponse.json({
      rows: [
        listing(hat, 3200),
        listing(hat, 2100),
        listing(hat, 100, 2),
        listing(unrelated, 1),
        listing(auraSkin, 7900),
        { itemId: broken, unitPrice: '잘못 받은 가격', count: 1 }
      ]
    })
  })

  const configuration = await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'test' })
  const options = createApiRuntimeOptions(configuration, testNeopleBudget())
  const { app } = await createApiHttpApp({
    ...options,
    details: {
      fetchDetails: async () => payloads,
      fetchSection: async () => assert.fail('상세 캐시가 있는데 아바타를 다시 조회했다'),
      catalog: new CatalogService(
        async (itemIds) =>
          new Map(
            itemIds.map((itemId) => [
              itemId,
              { itemId, itemName: '합성 아이템', itemRarity: itemId === rare ? '레어' : '상급' }
            ])
          )
      )
    }
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const detailUrl = `${origin}/characters/${identity.serverId}/${identity.characterId}`
  const pricesUrl = `${detailUrl}/avatar-prices`
  const detail = await fetch(detailUrl)
  assert.equal(detail.status, 200)
  await detail.json()

  const malformed = await fetch(`${pricesUrl}?itemIds=not-an-item`)
  const oversized = await fetch(`${pricesUrl}?itemIds=${Array(12).fill(hat).join(',')}`)
  assert.equal(malformed.status, 400)
  assert.equal(oversized.status, 400)
  assert.deepEqual(auctionIds, [])

  const requested = [base, hat, aura, auraSkin, noListing, broken, unrelated, rare, hat]
  const first = await fetch(`${pricesUrl}?itemIds=${requested.join(',')}`)
  const again = await fetch(`${pricesUrl}?itemIds=${requested.join(',')}`)
  const prices = {
    [base]: 'error',
    [hat]: 2100,
    [aura]: 'error',
    [auraSkin]: 7900,
    [noListing]: null,
    [broken]: 'error',
    [unrelated]: 'error',
    [rare]: 'error'
  }

  assert.equal(first.status, 200)
  assert.equal(again.status, 200)
  assert.deepEqual(await first.json(), { prices })
  assert.deepEqual(await again.json(), { prices })
  assert.deepEqual(auctionIds, [[hat, auraSkin, noListing, broken]])
})

test('가격을 바로 요청하면 착용한 룩 중 등급이 필요한 ID만 확인하고 레어와 등급 미확인을 제외한다', async (t) => {
  const nativeFetch = globalThis.fetch
  const unconfirmed = '3'.repeat(32)
  const unrequested = '4'.repeat(32)
  const paths: string[] = []
  const catalogCalls: string[][] = []
  const auctionCalls: string[][] = []
  const upstreamAvatarPath = `/df/servers/${identity.serverId}/characters/${identity.characterId}/equip/avatar`

  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!(input instanceof Request) || new URL(input.url).hostname !== 'api.neople.co.kr') {
      return nativeFetch(input, init)
    }

    const url = new URL(input.url)
    paths.push(url.pathname)
    if (url.pathname === upstreamAvatarPath) {
      return NativeResponse.json({
        ...basic,
        avatar: [
          ...avatars,
          { slotId: 'WAIST', itemId: unconfirmed, itemName: '허리 외형', itemRarity: ' ' },
          { slotId: 'BREAST', itemId: unrequested, itemName: '목가슴 외형' }
        ]
      })
    }

    const ids = url.searchParams.get('itemIds')?.split(',') ?? []
    if (url.pathname === '/df/multi/items') {
      catalogCalls.push(ids)

      return NativeResponse.json({
        rows: [
          { itemId: hat, itemName: '모자 외형', itemRarity: '상급' },
          { itemId: rare, itemName: '레어 외형', itemRarity: '레어' },
          { itemId: unconfirmed, itemName: '허리 외형' }
        ]
      })
    }

    assert.equal(url.pathname, '/df/auction')
    auctionCalls.push(ids)

    return NativeResponse.json({ rows: ids.map((itemId) => listing(itemId, 900)) })
  })

  const configuration = await readRuntimeConfiguration({ PORT: '3000', NEOPLE_API_KEY: 'test' })
  const options = createApiRuntimeOptions(configuration, testNeopleBudget())
  const { app } = await createApiHttpApp({ ...options, writeAccessLog: () => undefined })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const ids = [hat, rare, unconfirmed, unrelated, auraSkin]
  const url = `${origin}/characters/${identity.serverId}/${identity.characterId}/avatar-prices?itemIds=${ids.join(',')}`
  const response = await fetch(url)

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    prices: {
      [hat]: 900,
      [rare]: 'error',
      [unconfirmed]: 'error',
      [unrelated]: 'error',
      [auraSkin]: 900
    }
  })
  assert.deepEqual(paths, [upstreamAvatarPath, '/df/multi/items', '/df/auction'])
  assert.deepEqual(catalogCalls, [[hat, rare, unconfirmed]])
  assert.deepEqual(auctionCalls, [[hat, auraSkin]])
})

test('다른 캐릭터의 조회가 겹쳐도 같은 룩의 진행 중인 가격 조회를 공유한다', async (t) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const calls: string[][] = []
  const catalog = new CatalogService(
    async (ids) =>
      new Map(
        ids.map((itemId) => [itemId, { itemId, itemName: '합성 아이템', itemRarity: '상급' }])
      )
  )
  t.after(() => catalog.close())
  const service = new AvatarPricesService(
    async () => avatars,
    catalog,
    async (ids) => {
      calls.push([...ids])
      await gate

      return new Map(ids.map((id) => [id, 2100]))
    }
  )
  const signal = new AbortController().signal
  const first = service.get(identity, [hat, auraSkin], signal)
  const second = service.get(
    { ...identity, characterId: 'another-character' },
    [hat, broken],
    signal
  )

  await nextTurn()
  assert.equal(calls.length, 2)
  assert.deepEqual(calls.flat().sort(), [hat, auraSkin, broken].sort())
  release()

  assert.deepEqual(await first, { prices: { [hat]: 2100, [auraSkin]: 2100 } })
  assert.deepEqual(await second, { prices: { [hat]: 2100, [broken]: 2100 } })
})

test('경매장 묶음 조회가 행 제한에 닿으면 단품이 안 나온 룩만 다시 확인한다', async () => {
  const calls: Array<{ itemId: string | null; itemIds: string | null }> = []
  const neople = createNeopleClientForTest('test', {
    fetch: async (request) => {
      const { searchParams } = new URL(request.url)
      const itemId = searchParams.get('itemId')
      const itemIds = searchParams.get('itemIds')
      calls.push({ itemId, itemIds })

      if (itemIds !== null) {
        return NativeResponse.json({ rows: Array(400).fill(listing(hat, 400)) })
      }

      if (itemId === auraSkin) {
        return NativeResponse.json({ rows: [listing(auraSkin, 2500)] })
      }

      if (itemId === broken) {
        return NativeResponse.json({ error: { code: 'DNF900' } }, { status: 500 })
      }

      return NativeResponse.json({ rows: [] })
    }
  })

  const ids = [hat, auraSkin, noListing, broken]
  const prices = await createNeopleAvatarPrices(neople)(ids)

  assert.deepEqual(
    prices,
    new Map<string, number | null | 'error'>([
      [hat, 400],
      [auraSkin, 2500],
      [noListing, null],
      [broken, 'error']
    ])
  )
  assert.deepEqual(calls[0], { itemId: null, itemIds: ids.join(',') })
  assert.deepEqual(
    new Set(calls.slice(1).map(({ itemId }) => itemId)),
    new Set([auraSkin, noListing, broken])
  )
  assert.equal(calls.length, 4)
})
