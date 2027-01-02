import {
  type SimulatorCatalog,
  simulatorCatalogItemSchema,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'
import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type {
  DatabaseClient,
  LabItemPriceCandidate,
  LabItemPriceDetail,
  LabItemPriceRow
} from '@dfragon/database'
import { createNeopleClientForTest } from '@dfragon/neople'
import { AuctionPriceService } from '@dfragon/server-core/application/auction-prices/index.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { FetchCatalog } from '@dfragon/server-core/application/character-catalog/ports.js'
import { LabItemService, emptyLabItemRepository } from '../src/application/lab-items/index.js'
import type {
  AuctionSale,
  FetchLastAuctionSale,
  FindGameItem
} from '../src/application/lab-items/ports.js'
import type { LabItemRepository } from '../src/application/lab-items/repository.js'
import { DatabaseLabItemRepository } from '../src/infrastructure/database/lab-items.js'
import { createNeopleLastAuctionSale } from '../src/infrastructure/neople/index.js'
import type {
  LabEnchantOptionsResponse,
  LabItemsResponse
} from '../src/presentation/http/lab-items/dto.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

const unusedProvider = async () =>
  assert.fail('실험실 아이템 경로에서 캐릭터나 상점 등급을 조회하면 안 된다')
const noCatalog: FetchCatalog = async () => new Map()

const CHECKED_AT = '2026-11-26T00:00:00.000Z'
const EMPTY_DETAIL: LabItemPriceDetail = {
  description: null,
  itemRarity: null,
  iconUpdatedAt: null,
  itemTypeDetail: null,
  availableLevel: null,
  fame: null,
  card: null
}

const EMPTY_CANDIDATE: LabItemPriceCandidate = {
  ...EMPTY_DETAIL,
  itemName: '합성 후보',
  options: [],
  buffLines: []
}

// 아이템 이름은 모두 지어낸 이름이다.
function row(
  category: string,
  role: string,
  tier: string,
  itemName: string,
  unitPrice: number | null,
  checked = true
): LabItemPriceRow {
  if (!checked) {
    return {
      category,
      role,
      tier,
      itemName,
      itemId: null,
      itemRarity: null,
      unitPrice: null,
      checkedAt: null,
      cost: null,
      detail: null,
      candidate: null
    }
  }

  const listed = unitPrice !== null
  const itemId = listed ? 'synthetic-item' : null
  const itemRarity = listed ? '레전더리' : null

  return {
    category,
    role,
    tier,
    itemName,
    itemId,
    itemRarity,
    unitPrice,
    checkedAt: new Date(CHECKED_AT),
    cost: null,
    detail: null,
    candidate: null
  }
}

async function startApi(
  t: test.TestContext,
  rows: LabItemPriceRow[],
  readCurrencyIcon: LabItemRepository['readCurrencyIcon'] = async () => null,
  readItemIcon: LabItemRepository['readItemIcon'] = async () => null,
  fetchCatalog: FetchCatalog = noCatalog,
  findGameItem: FindGameItem = async () => null,
  readMostWornItemIds: LabItemRepository['readMostWornItemIds'] = async () => [],
  fetchLabItemSale?: FetchLastAuctionSale,
  readSimulatorCatalogItems?: NonNullable<LabItemRepository['readSimulatorCatalogItems']>
) {
  const labItems: LabItemRepository = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon,
    readItemIcon,
    readMostWornItemIds,
    ...(readSimulatorCatalogItems !== undefined ? { readSimulatorCatalogItems } : {})
  }
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unusedProvider },
    details: { fetchDetails: unusedProvider, catalog: new CatalogService(fetchCatalog) },
    todayGrade: { fetchShopGrade: unusedProvider },
    labItems,
    findGameItem,
    fetchLabItemSale,
    writeAccessLog: () => undefined
  })

  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return (path: string, init?: RequestInit) => fetch(`${origin}${path}`, init)
}

async function requestLabItems(
  t: test.TestContext,
  rows: LabItemPriceRow[],
  fetchCatalog: FetchCatalog = noCatalog
) {
  const request = await startApi(t, rows, undefined, undefined, fetchCatalog)

  return request('/lab/items')
}

test('묶음은 마법부여 부위, 딜러와 버퍼, 종결과 준종결 순서이고 칭호 묶음은 뒤에 role all로 온다', async (t) => {
  const response = await requestLabItems(t, [
    row('TITLE', 'all', '종결', '합성 칭호 A', 500),
    row('JACKET', 'dealer', '종결', '합성 카드 D', 400),
    row('WEAPON', 'buffer', '종결', '합성 카드 C', 300),
    row('WEAPON', 'dealer', '준종결', '합성 카드 B', 200),
    row('WEAPON', 'dealer', '종결', '합성 카드 A', 100)
  ])

  assert.equal(response.status, 200)
  const { groups } = (await response.json()) as {
    groups: { category: string; role: string; tier: string }[]
  }

  assert.deepEqual(
    groups.map(({ category, role, tier }) => [category, role, tier]),
    [
      ['WEAPON', 'dealer', '종결'],
      ['WEAPON', 'dealer', '준종결'],
      ['WEAPON', 'buffer', '종결'],
      ['JACKET', 'dealer', '종결'],
      ['TITLE', 'all', '종결']
    ]
  )
})

test('묶음 안은 가격이 낮은 순이고, 가격이 없는 아이템은 뒤에 이름순이며 가격 행이 없으면 가격 열이 모두 null이다', async (t) => {
  const response = await requestLabItems(t, [
    row('WEAPON', 'dealer', '종결', '합성 카드 다', null),
    row('WEAPON', 'dealer', '종결', '합성 카드 가', null, false),
    row('WEAPON', 'dealer', '종결', '합성 카드 비싼', 3_000_000_000),
    row('WEAPON', 'dealer', '종결', '합성 카드 싼', 900),
    row('WEAPON', 'dealer', '종결', '합성 카드 중간', 10_000),
    row('TITLE', 'all', '종결', '합성 칭호 A', null, false)
  ])

  assert.deepEqual(await response.json(), {
    groups: [
      {
        category: 'WEAPON',
        role: 'dealer',
        tier: '종결',
        items: [
          {
            itemName: '합성 카드 싼',
            itemId: 'synthetic-item',
            itemRarity: '레전더리',
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: 900,
            checkedAt: CHECKED_AT,
            cost: null,
            performanceKey: null
          },
          {
            itemName: '합성 카드 중간',
            itemId: 'synthetic-item',
            itemRarity: '레전더리',
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: 10_000,
            checkedAt: CHECKED_AT,
            cost: null,
            performanceKey: null
          },
          {
            itemName: '합성 카드 비싼',
            itemId: 'synthetic-item',
            itemRarity: '레전더리',
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: 3_000_000_000,
            checkedAt: CHECKED_AT,
            cost: null,
            performanceKey: null
          },
          {
            itemName: '합성 카드 가',
            itemId: null,
            itemRarity: null,
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: null,
            checkedAt: null,
            cost: null,
            performanceKey: null
          },
          {
            itemName: '합성 카드 다',
            itemId: null,
            itemRarity: null,
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: null,
            checkedAt: CHECKED_AT,
            cost: null,
            performanceKey: null
          }
        ]
      },
      {
        category: 'TITLE',
        role: 'all',
        tier: '종결',
        items: [
          {
            itemName: '합성 칭호 A',
            itemId: null,
            itemRarity: null,
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: null,
            checkedAt: null,
            cost: null,
            performanceKey: null
          }
        ]
      }
    ]
  })
})

test('같은 이름이 두 묶음에 있으면 묶음마다 따로 나온다', async (t) => {
  const response = await requestLabItems(t, [
    row('WEAPON', 'dealer', '종결', '합성 카드 A', 1200),
    row('WEAPON', 'buffer', '종결', '합성 카드 A', 1200)
  ])

  const { groups } = (await response.json()) as {
    groups: { role: string; items: { itemName: string; unitPrice: number | null }[] }[]
  }

  assert.deepEqual(
    groups.map(({ role, items }) => [
      role,
      items.map(({ itemName, unitPrice }) => [itemName, unitPrice])
    ]),
    [
      ['dealer', [['합성 카드 A', 1200]]],
      ['buffer', [['합성 카드 A', 1200]]]
    ]
  )
})

test('고른 아이템이 없으면 200과 빈 groups로 답한다', async (t) => {
  const response = await requestLabItems(t, [])

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { groups: [] })
})

function cardCandidate(
  fame: number,
  lowValue: string,
  topValue: string,
  slots = ['무기']
): LabItemPriceCandidate {
  const enchants = [
    { upgrade: 1, status: [{ name: '힘', value: topValue }] },
    { upgrade: 0, status: [{ name: '힘', value: lowValue }] }
  ]

  return { ...EMPTY_CANDIDATE, fame, card: { slots, enchants } }
}

function exchangedRow(itemName: string, currencyId: number): LabItemPriceRow {
  const cost = {
    currencyId,
    currencyName: `합성 재화 ${currencyId}`,
    currencyDescription: null,
    currencyUpdatedAt: new Date(CHECKED_AT),
    count: 3
  }

  return {
    ...row('WEAPON', 'dealer', '종결', itemName, null, false),
    candidate: cardCandidate(210, '90', '100'),
    cost
  }
}

async function performanceKeys(
  t: test.TestContext,
  rows: LabItemPriceRow[]
): Promise<Map<string, string | null>> {
  const response = await requestLabItems(t, rows)
  const { groups } = (await response.json()) as {
    groups: { items: { itemName: string; performanceKey: string | null }[] }[]
  }
  const items = groups.flatMap(({ items }) => items)

  return new Map(items.map(({ itemName, performanceKey }) => [itemName, performanceKey]))
}

test('마법부여 카드는 부위, 가장 높은 강화 단계 옵션, 명성, 구매 방법이 같으면 같은 performanceKey이고 낮은 단계 옵션과 후보 옵션 열은 보지 않는다', async (t) => {
  const card = (itemName: string, candidate: LabItemPriceCandidate | null) => ({
    ...row('WEAPON', 'dealer', '종결', itemName, 1_000),
    candidate
  })
  const keys = await performanceKeys(t, [
    card('합성 기준', cardCandidate(210, '90', '100')),
    card('합성 낮은 단계만 다름', cardCandidate(210, '80', '100')),
    card('합성 높은 단계 다름', cardCandidate(210, '90', '110')),
    card('합성 명성 다름', cardCandidate(220, '90', '100')),
    card('합성 부위 다름', cardCandidate(210, '90', '100', ['무기', '상의'])),
    card('합성 후보 옵션 있음', {
      ...cardCandidate(210, '90', '100'),
      options: [{ name: '지능', value: '50' }]
    }),
    exchangedRow('합성 재화 1', 1),
    exchangedRow('합성 재화 2', 2),
    card('합성 옵션 없음', null)
  ])

  const base = keys.get('합성 기준')
  assert.equal(typeof base, 'string')
  assert.equal(keys.get('합성 낮은 단계만 다름'), base)
  assert.equal(keys.get('합성 후보 옵션 있음'), base)
  const differents = ['합성 높은 단계 다름', '합성 명성 다름', '합성 부위 다름', '합성 재화 1']

  for (const itemName of differents) {
    assert.notEqual(keys.get(itemName), base, itemName)
  }
  assert.notEqual(keys.get('합성 재화 1'), keys.get('합성 재화 2'))
  assert.equal(keys.get('합성 옵션 없음'), null)
})

test('칭호는 후보 옵션, 버프 줄, 명성이 같으면 같은 performanceKey이고 소유자 상세 옵션이 있으면 그 값으로 비교하며, 버프 줄만 있으면 null이다', async (t) => {
  const titleCandidate = (
    options: { name: string; value: string }[],
    buffLines = ['합성 스킬 Lv +1'],
    fame = 700
  ) => ({ ...EMPTY_CANDIDATE, fame, options, buffLines })
  const strength = { name: '힘', value: '100' }
  const intelligence = { name: '지능', value: '100' }
  const ownerDetail = {
    ...EMPTY_DETAIL,
    card: { slots: [], enchants: [{ upgrade: 0, status: [{ name: '힘', value: '200' }] }] }
  }
  const title = (itemName: string) => row('TITLE', 'all', '종결', itemName, 1_000)
  const keys = await performanceKeys(t, [
    { ...title('합성 칭호 A'), candidate: titleCandidate([strength, intelligence]) },
    { ...title('합성 칭호 B'), candidate: titleCandidate([intelligence, strength]) },
    {
      ...title('합성 칭호 버프 다름'),
      candidate: titleCandidate([strength, intelligence], ['합성 스킬 Lv +2'])
    },
    {
      ...title('합성 칭호 명성 다름'),
      candidate: titleCandidate([strength, intelligence], undefined, 800)
    },
    { ...title('합성 칭호 버프만'), candidate: titleCandidate([]) },
    {
      ...title('합성 칭호 소유자 A'),
      candidate: titleCandidate([strength, intelligence]),
      detail: ownerDetail
    },
    { ...title('합성 칭호 소유자 B'), candidate: titleCandidate([strength]), detail: ownerDetail }
  ])

  assert.equal(typeof keys.get('합성 칭호 A'), 'string')
  assert.equal(keys.get('합성 칭호 B'), keys.get('합성 칭호 A'))
  assert.notEqual(keys.get('합성 칭호 버프 다름'), keys.get('합성 칭호 A'))
  assert.notEqual(keys.get('합성 칭호 명성 다름'), keys.get('합성 칭호 A'))
  assert.equal(keys.get('합성 칭호 버프만'), null)
  assert.notEqual(keys.get('합성 칭호 소유자 A'), keys.get('합성 칭호 A'))
  assert.equal(keys.get('합성 칭호 소유자 B'), keys.get('합성 칭호 소유자 A'))
})

test('크리쳐는 칭호처럼 옵션 줄로 가르고, 이름의 플래티넘 꼬리표는 보지 않는다', async (t) => {
  const strength = { name: '힘', value: '100' }
  const platinumGradeLines = [
    { name: '인벤토리 무게 한도', value: '5000g' },
    { name: '최종 데미지 증가', value: '1.5%' }
  ]
  const creature = (itemName: string, options: { name: string; value: string }[]) => ({
    ...row('CREATURE', 'all', '종결', itemName, 1_000),
    candidate: { ...EMPTY_CANDIDATE, fame: 1261, options }
  })
  const keys = await performanceKeys(t, [
    creature('합성 크리쳐 알', [strength]),
    creature('합성 다른 크리쳐 알', [strength]),
    creature('합성 크리쳐 플래티넘 알', [strength, ...platinumGradeLines]),
    creature('합성 꼬리표 없는 크리쳐 알', [strength, ...platinumGradeLines])
  ])

  assert.equal(typeof keys.get('합성 크리쳐 알'), 'string')
  assert.equal(keys.get('합성 다른 크리쳐 알'), keys.get('합성 크리쳐 알'))
  assert.notEqual(keys.get('합성 크리쳐 플래티넘 알'), keys.get('합성 크리쳐 알'))
  assert.equal(keys.get('합성 꼬리표 없는 크리쳐 알'), keys.get('합성 크리쳐 플래티넘 알'))
})

test('재화 비용을 붙인 아이템은 경매장 가격 없이 재화 이름, 설명, 개수와 바꾼 시각이 든 아이콘 경로를 낸다', async (t) => {
  const currencyUpdatedAt = new Date('2026-11-27T01:02:03.004Z')
  const exchanged: LabItemPriceRow = {
    ...row('WEAPON', 'dealer', '준종결', '합성 보주', 5_000),
    itemRarity: '유니크',
    cost: {
      currencyId: 7,
      currencyName: '합성 재화',
      currencyDescription: '합성 설명',
      currencyUpdatedAt,
      count: 5
    }
  }

  const response = await requestLabItems(t, [exchanged])

  assert.deepEqual(await response.json(), {
    groups: [
      {
        category: 'WEAPON',
        role: 'dealer',
        tier: '준종결',
        items: [
          {
            itemName: '합성 보주',
            itemId: 'synthetic-item',
            itemRarity: '유니크',
            iconPath: null,
            description: null,
            tooltip: null,
            fame: null,
            unitPrice: null,
            checkedAt: CHECKED_AT,
            cost: {
              currencyName: '합성 재화',
              description: '합성 설명',
              count: 5,
              iconPath: `/lab/currencies/7/icon?v=${currencyUpdatedAt.getTime()}`
            },
            performanceKey: null
          }
        ]
      }
    ]
  })
})

test('재화 아이콘은 저장한 형식으로 오래 캐시하게 내고, 없는 재화와 잘못된 id는 404로 답한다', async (t) => {
  // 합성 바이트다.
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
  const requested: number[] = []
  const request = await startApi(t, [], async (id) => {
    requested.push(id)

    if (id !== 7) {
      return null
    }

    return { bytes, contentType: 'image/png' }
  })

  const icon = await request('/lab/currencies/7/icon?v=1')

  assert.equal(icon.status, 200)
  assert.equal(icon.headers.get('content-type'), 'image/png')
  assert.equal(icon.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(icon.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(new Uint8Array(await icon.arrayBuffer()), bytes)
  assert.equal((await request('/lab/currencies/8/icon')).status, 404)
  assert.equal((await request('/lab/currencies/0/icon')).status, 404)
  assert.equal((await request('/lab/currencies/x/icon')).status, 404)
  assert.deepEqual(requested, [7, 8])
})

test('소유자가 넣은 등급, 설명, 아이콘은 Neople 등급보다 먼저 쓰고, 넣지 않은 값은 Neople 값을 쓴다', async (t) => {
  const iconUpdatedAt = new Date('2026-11-27T03:04:05.006Z')
  const itemName = '합성 상자 (보주, 선택)'
  const noTooltip = { itemTypeDetail: null, availableLevel: null, fame: null, card: null }
  const response = await requestLabItems(t, [
    {
      ...row('TITLE', 'all', '종결', itemName, null, false),
      detail: { description: '합성 설명', itemRarity: '태초', iconUpdatedAt, ...noTooltip }
    },
    {
      ...row('TITLE', 'all', '종결', '합성 칭호', 900),
      detail: { description: null, itemRarity: null, iconUpdatedAt: null, ...noTooltip }
    }
  ])

  const { groups } = (await response.json()) as {
    groups: { items: Record<string, unknown>[] }[]
  }
  const looks = groups[0]?.items.map(({ itemName, itemId, itemRarity, iconPath, description }) => ({
    itemName,
    itemId,
    itemRarity,
    iconPath,
    description
  }))
  const iconUrl = new URL(String(looks?.[1]?.iconPath), 'http://api.test')

  assert.deepEqual(looks, [
    {
      itemName: '합성 칭호',
      itemId: 'synthetic-item',
      itemRarity: '레전더리',
      iconPath: null,
      description: null
    },
    {
      itemName,
      itemId: null,
      itemRarity: '태초',
      iconPath: looks?.[1]?.iconPath,
      description: '합성 설명'
    }
  ])
  assert.equal(iconUrl.pathname, '/lab/item-icon')
  assert.equal(iconUrl.searchParams.get('itemName'), itemName)
  assert.equal(iconUrl.searchParams.get('v'), String(iconUpdatedAt.getTime()))
})

test('소유자가 넣은 tooltip 값은 아이템 상세와 같은 이름과 카드 모양으로 내고, 상세가 없는 아이템은 null로 낸다', async (t) => {
  const stages = [
    { upgrade: 0, status: [{ name: '힘', value: '90' }] },
    { upgrade: 1, status: [{ name: '힘', value: '100' }] }
  ]
  const response = await requestLabItems(t, [
    {
      ...row('TITLE', 'all', '종결', '합성 상자', null, false),
      detail: {
        description: null,
        itemRarity: null,
        iconUpdatedAt: null,
        itemTypeDetail: '합성 재료',
        availableLevel: 115,
        fame: 232,
        card: { slots: ['상의'], enchants: stages }
      }
    },
    {
      ...row('TITLE', 'all', '종결', '합성 칭호', null, false),
      detail: {
        description: '합성 설명',
        itemRarity: null,
        iconUpdatedAt: null,
        itemTypeDetail: null,
        availableLevel: null,
        fame: null,
        card: null
      }
    },
    row('TITLE', 'all', '종결', '합성 카드', null, false)
  ])

  const { groups } = (await response.json()) as {
    groups: { items: { itemName: string; tooltip: unknown }[] }[]
  }
  const tooltips = groups[0]?.items.map(({ itemName, tooltip }) => ({ itemName, tooltip }))

  assert.deepEqual(tooltips, [
    {
      itemName: '합성 상자',
      tooltip: {
        typeDetail: '합성 재료',
        availableLevel: 115,
        fame: 232,
        card: {
          slots: ['상의'],
          enchants: [
            { upgrade: 0, status: [{ name: '힘', value: '90' }], reinforceSkill: [] },
            { upgrade: 1, status: [{ name: '힘', value: '100' }], reinforceSkill: [] }
          ]
        }
      }
    },
    {
      itemName: '합성 칭호',
      tooltip: { typeDetail: null, availableLevel: null, fame: null, card: null }
    },
    { itemName: '합성 카드', tooltip: null }
  ])
})

test('후보는 비어 있는 등급, 아이콘, 설명을 채우고 tooltip은 소유자 상세가 없을 때 후보 상세로 만든다', async (t) => {
  const candidate: LabItemPriceCandidate = {
    ...EMPTY_CANDIDATE,
    itemRarity: '유니크',
    iconUpdatedAt: new Date(1000),
    description: '합성 후보 설명',
    itemTypeDetail: '카드',
    availableLevel: 115,
    fame: 210,
    card: {
      slots: ['무기'],
      enchants: [{ upgrade: 0, status: [{ name: '힘', value: '90' }] }]
    }
  }
  const response = await requestLabItems(t, [
    { ...row('WEAPON', 'dealer', '종결', 'candidate', 300), candidate },
    {
      ...row('WEAPON', 'dealer', '종결', 'owner', 200),
      candidate,
      detail: {
        ...EMPTY_DETAIL,
        itemRarity: '태초',
        iconUpdatedAt: new Date(2000),
        description: '합성 소유자 설명',
        itemTypeDetail: '보주',
        availableLevel: 110,
        fame: 220
      }
    },
    {
      ...row('WEAPON', 'dealer', '종결', 'partial', 100),
      candidate,
      detail: { ...EMPTY_DETAIL, description: '합성 소유자 설명' }
    }
  ])
  const { groups } = (await response.json()) as { groups: { items: Record<string, unknown>[] }[] }
  const looks = Object.fromEntries(
    groups[0]!.items.map(({ itemName, itemRarity, iconPath, description, tooltip }) => [
      String(itemName),
      { itemRarity, iconPath, description, tooltip }
    ])
  )

  assert.deepEqual(looks, {
    candidate: {
      itemRarity: '유니크',
      iconPath: '/lab/item-icon?itemName=candidate&v=1000',
      description: '합성 후보 설명',
      tooltip: {
        typeDetail: '카드',
        availableLevel: 115,
        fame: 210,
        card: {
          slots: ['무기'],
          enchants: [{ upgrade: 0, status: [{ name: '힘', value: '90' }], reinforceSkill: [] }]
        }
      }
    },
    owner: {
      itemRarity: '태초',
      iconPath: '/lab/item-icon?itemName=owner&v=2000',
      description: '합성 소유자 설명',
      tooltip: { typeDetail: '보주', availableLevel: 110, fame: 220, card: null }
    },
    partial: {
      itemRarity: '유니크',
      iconPath: '/lab/item-icon?itemName=partial&v=1000',
      description: '합성 소유자 설명',
      tooltip: { typeDetail: null, availableLevel: null, fame: null, card: null }
    }
  })
})

test('아이템 아이콘은 이름으로 찾아 오래 캐시하게 내고, 없는 이름과 빠진 이름은 404로 답한다', async (t) => {
  // 합성 바이트다.
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 9])
  const itemName = '합성 상자 (보주, 선택)'
  const requested: string[] = []
  const request = await startApi(t, [], undefined, async (name) => {
    requested.push(name)

    if (name !== itemName) {
      return null
    }

    return { bytes, contentType: 'image/png' }
  })

  const icon = await request(`/lab/item-icon?${new URLSearchParams({ itemName, v: '1' })}`)

  assert.equal(icon.status, 200)
  assert.equal(icon.headers.get('content-type'), 'image/png')
  assert.equal(icon.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(icon.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(new Uint8Array(await icon.arrayBuffer()), bytes)
  assert.equal((await request('/lab/item-icon?itemName=%ED%95%A9%EC%84%B1')).status, 404)
  assert.equal((await request('/lab/item-icon')).status, 404)
  assert.deepEqual(requested, [itemName, '합성'])
})

test('같은 이름과 v의 아이템 아이콘은 DB를 다시 읽지 않고, v가 바뀌면 새로 읽는다', async (t) => {
  // 합성 바이트다.
  const icons = [new Uint8Array([1]), new Uint8Array([2])]
  const requested: string[] = []
  const request = await startApi(t, [], undefined, async (name) => {
    requested.push(name)

    return { bytes: icons[requested.length - 1]!, contentType: 'image/png' }
  })

  const first = await request('/lab/item-icon?itemName=icon&v=1')
  const repeated = await request('/lab/item-icon?itemName=icon&v=1')
  const changed = await request('/lab/item-icon?itemName=icon&v=2')

  assert.deepEqual(new Uint8Array(await first.arrayBuffer()), icons[0])
  assert.deepEqual(new Uint8Array(await repeated.arrayBuffer()), icons[0])
  assert.deepEqual(new Uint8Array(await changed.arrayBuffer()), icons[1])
  assert.deepEqual(requested, ['icon', 'icon'])
})

test('같은 아이템 아이콘을 동시에 요청하면 DB를 한 번만 읽는다', async () => {
  // 합성 바이트다.
  const icon = { bytes: new Uint8Array([5]), contentType: 'image/png' }
  const requested: string[] = []
  const service = new LabItemService(
    {
      readAuctionOrbs: async () => [],
      readLabItemPrices: async () => [],
      readMostWornItemIds: async () => [],
      readCurrencyIcon: async () => null,
      readItemIcon: async (name) => {
        requested.push(name)

        return icon
      }
    },
    async () => new Map(),
    async () => null
  )

  const icons = await Promise.all([
    service.readItemIcon('icon', '1'),
    service.readItemIcon('icon', '1')
  ])

  assert.deepEqual(icons, [icon, icon])
  assert.deepEqual(requested, ['icon'])
})

test('없는 아이템 아이콘은 기억하지 않아 나중에 넣은 아이콘을 낸다', async (t) => {
  // 합성 바이트다.
  const bytes = new Uint8Array([7])
  let stored = false
  const request = await startApi(t, [], undefined, async () =>
    stored ? { bytes, contentType: 'image/png' } : null
  )

  const missing = await request('/lab/item-icon?itemName=icon&v=1')
  stored = true
  const added = await request('/lab/item-icon?itemName=icon&v=1')

  assert.equal(missing.status, 404)
  assert.equal(added.status, 200)
  assert.deepEqual(new Uint8Array(await added.arrayBuffer()), bytes)
})

test('아이템 아이콘은 소유자 아이콘이 비어 있을 때 후보 아이콘을 낸다', async (t) => {
  type IconQuery = { where: { itemName: string } }

  const ownerIcon = { icon: new Uint8Array([1]), iconContentType: 'image/png' }
  const candidateIcon = { icon: new Uint8Array([2]), iconContentType: 'image/webp' }
  const otherCandidateIcon = { icon: new Uint8Array([3]), iconContentType: 'image/webp' }
  const ownerIcons = new Map<string, { icon: Uint8Array | null; iconContentType: string | null }>([
    ['owner', ownerIcon],
    ['candidate', { icon: null, iconContentType: null }]
  ])
  const candidateIcons = new Map([
    ['owner', otherCandidateIcon],
    ['candidate', candidateIcon]
  ])
  const client = {
    labItemDetail: {
      findUnique: async ({ where }: IconQuery) => ownerIcons.get(where.itemName) ?? null
    },
    labCandidate: {
      findUnique: async ({ where }: IconQuery) => candidateIcons.get(where.itemName) ?? null,
      findMany: async () => []
    }
  } as unknown as DatabaseClient
  const repository = new DatabaseLabItemRepository(client)
  const request = await startApi(t, [], undefined, (itemName) => repository.readItemIcon(itemName))

  const candidate = await request('/lab/item-icon?itemName=candidate&v=1000')
  const owner = await request('/lab/item-icon?itemName=owner&v=2000')
  const missing = await request('/lab/item-icon?itemName=missing&v=1000')

  assert.equal(candidate.status, 200)
  assert.equal(candidate.headers.get('content-type'), 'image/webp')
  assert.equal(candidate.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.deepEqual(new Uint8Array(await candidate.arrayBuffer()), new Uint8Array([2]))
  assert.equal(owner.status, 200)
  assert.equal(owner.headers.get('content-type'), 'image/png')
  assert.deepEqual(new Uint8Array(await owner.arrayBuffer()), new Uint8Array([1]))
  assert.equal(missing.status, 404)
})

test('벨트 버퍼 준종결 묶음도 아이템이 있으면 응답에 낸다', async (t) => {
  const response = await requestLabItems(t, [
    row('WAIST', 'buffer', '준종결', '합성 벨트 카드', 300)
  ])

  const { groups } = (await response.json()) as {
    groups: { category: string; role: string; tier: string; items: { itemName: string }[] }[]
  }

  assert.deepEqual(
    groups.map(({ category, role, tier, items }) => [
      category,
      role,
      tier,
      items.map(({ itemName }) => itemName)
    ]),
    [['WAIST', 'buffer', '준종결', ['합성 벨트 카드']]]
  )
})

test('배럭 묶음은 같은 부위와 역할에서 종결, 준종결 뒤에 온다', async (t) => {
  const response = await requestLabItems(t, [
    row('WEAPON', 'dealer', '배럭', '합성 배럭 카드', 100),
    row('TITLE', 'all', '배럭', '합성 배럭 칭호', 50),
    row('WEAPON', 'dealer', '준종결', '합성 카드 B', 200),
    row('WEAPON', 'dealer', '종결', '합성 카드 A', 300)
  ])

  const { groups } = (await response.json()) as {
    groups: { category: string; role: string; tier: string }[]
  }

  assert.deepEqual(
    groups.map(({ category, role, tier }) => [category, role, tier]),
    [
      ['WEAPON', 'dealer', '종결'],
      ['WEAPON', 'dealer', '준종결'],
      ['WEAPON', 'dealer', '배럭'],
      ['TITLE', 'all', '배럭']
    ]
  )
})

// Neople 카드 상세의 cardInfo 모양이고, 마지막 단계의 모험가 명성이 카드 명성이다.
function cardPayload(stageFames: number[]) {
  return {
    itemName: '합성 카드',
    cardInfo: {
      slots: [{ slotName: '무기' }],
      enchant: stageFames.map((fame, upgrade) => ({
        upgrade,
        status: [{ name: '모험가 명성', value: fame }]
      }))
    }
  }
}

function cardRow(itemName: string, itemId: string, unitPrice: number | null): LabItemPriceRow {
  return { ...row('WEAPON', 'dealer', '종결', itemName, unitPrice), itemId }
}

const fameOfCard: Readonly<Record<string, number[]>> = {
  'card-high': [200, 232],
  'card-high-cheap': [232],
  'card-low': [196, 210]
}

const cardCatalog: FetchCatalog = async (itemIds) =>
  new Map(
    itemIds.flatMap((itemId) => {
      const fames = fameOfCard[itemId]

      if (fames === undefined) {
        return []
      }

      return [[itemId, cardPayload(fames)] as const]
    })
  )

test('마법부여 명성은 소유자, Neople 카드, 후보 순으로 쓰고, 같은 명성에서는 경매장 가격이 낮은 순, 재화 비용, 가격 없음 순으로 정렬한다', async (t) => {
  const exchanged: LabItemPriceRow = {
    ...row('WEAPON', 'dealer', '종결', '합성 교환 카드', null, false),
    itemId: 'card-low',
    cost: {
      currencyId: 1,
      currencyName: '합성 재화',
      currencyDescription: null,
      currencyUpdatedAt: new Date(CHECKED_AT),
      count: 10
    },
    detail: { ...EMPTY_DETAIL, fame: 232 },
    candidate: { ...EMPTY_CANDIDATE, fame: 300 }
  }
  const response = await requestLabItems(
    t,
    [
      {
        ...cardRow('합성 낮은 명성', 'card-low', 100),
        candidate: { ...EMPTY_CANDIDATE, fame: 300 }
      },
      cardRow('합성 명성 없음', 'card-missing', 50),
      {
        ...cardRow('합성 후보 카드', 'candidate-only', 500),
        candidate: { ...EMPTY_CANDIDATE, fame: 205 }
      },
      {
        ...row('WEAPON', 'dealer', '종결', '합성 후보 보주', null, false),
        candidate: { ...EMPTY_CANDIDATE, fame: 200 }
      },
      cardRow('합성 비싼 카드', 'card-high', 9_000),
      exchanged,
      cardRow('합성 싼 카드', 'card-high-cheap', 1_000),
      { ...row('WEAPON', 'dealer', '종결', '합성 가격 없음', null), itemId: 'card-high' },
      row('TITLE', 'all', '종결', '합성 칭호 비싼', 900),
      row('TITLE', 'all', '종결', '합성 칭호 싼', 100)
    ],
    cardCatalog
  )

  const { groups } = (await response.json()) as {
    groups: { items: { itemName: string; fame: number | null }[] }[]
  }
  const items = groups.map(({ items }) => items.map(({ itemName, fame }) => [itemName, fame]))

  assert.deepEqual(items, [
    [
      ['합성 싼 카드', 232],
      ['합성 비싼 카드', 232],
      ['합성 교환 카드', 232],
      ['합성 가격 없음', 232],
      ['합성 낮은 명성', 210],
      ['합성 후보 카드', 205],
      ['합성 후보 보주', 200],
      ['합성 명성 없음', null]
    ],
    [
      ['합성 칭호 싼', null],
      ['합성 칭호 비싼', null]
    ]
  ])
})

test('칭호, 크리쳐, 오라는 소유자 명성을 먼저 쓰고 칭호 묶음은 후보 명성이 높은 순으로 정렬한다', async (t) => {
  const response = await requestLabItems(t, [
    {
      ...row('TITLE', 'all', '종결', '합성 저가 칭호', 100),
      candidate: { ...EMPTY_CANDIDATE, fame: 700 }
    },
    {
      ...row('TITLE', 'all', '종결', '합성 고가 칭호', 900),
      candidate: { ...EMPTY_CANDIDATE, fame: 900 }
    },
    {
      ...row('CREATURE', 'all', '종결', '합성 크리쳐', 500),
      candidate: { ...EMPTY_CANDIDATE, fame: 750 },
      detail: { ...EMPTY_DETAIL, fame: 800 }
    },
    {
      ...row('AURA', 'all', '종결', '합성 오라', 600),
      candidate: { ...EMPTY_CANDIDATE, fame: 550 },
      detail: EMPTY_DETAIL
    }
  ])
  const { groups } = (await response.json()) as {
    groups: { items: { itemName: string; fame: number | null }[] }[]
  }

  assert.deepEqual(
    groups.map(({ items }) => items.map(({ itemName, fame }) => [itemName, fame])),
    [
      [
        ['합성 고가 칭호', 900],
        ['합성 저가 칭호', 700]
      ],
      [['합성 크리쳐', 800]],
      [['합성 오라', 550]]
    ]
  )
})

test('카드가 한 번에 읽는 상한보다 많아도 모든 카드의 명성을 낸다', async (t) => {
  const itemIds = Array.from({ length: 130 }, (_, index) => `card-${index}`)
  const catalog: FetchCatalog = async (ids) => new Map(ids.map((id) => [id, cardPayload([210])]))
  const response = await requestLabItems(
    t,
    itemIds.map((itemId) => cardRow(`합성 카드 ${itemId}`, itemId, 100)),
    catalog
  )

  const { groups } = (await response.json()) as { groups: { items: { fame: number | null }[] }[] }
  const fames = groups.flatMap(({ items }) => items.map(({ fame }) => fame))

  assert.equal(fames.length, 130)
  assert.ok(fames.every((fame) => fame === 210))
})

type EnchantOptionsBody = {
  simulatorCatalog: SimulatorCatalog
  slots: {
    slotId: string
    role: string
    tiers: {
      tier: string
      options: {
        id: string
        display: { name: string; value: number | string }[]
        skillLevel: number | null
        cards: { itemName: string; unitPrice: number | null }[]
      }[]
    }[]
  }[]
}

// Neople 카드 상세의 cardInfo 모양이고, 값은 아이템 상세처럼 문자열이다.
function enchantCardPayload(topStatus: { name: string; value: string }[]) {
  return {
    itemName: '합성 카드',
    itemRarity: '레전더리',
    cardInfo: {
      slots: [{ slotName: '무기' }],
      enchant: [
        { upgrade: 0, status: [{ name: '모험가 명성', value: '100' }] },
        { upgrade: 1, status: [...topStatus, { name: '모험가 명성', value: '200' }] }
      ]
    }
  }
}

const ELEMENT_15 = [{ name: '모든 속성 강화', value: '15' }]
const ATTACK_30 = [
  { name: '물리 공격력', value: '30' },
  { name: '마법 공격력', value: '30' },
  { name: '독립 공격력', value: '30' }
]

function enchantCatalog(cards: Readonly<Record<string, { name: string; value: string }[]>>) {
  const fetchCatalog: FetchCatalog = async (itemIds) =>
    new Map(
      itemIds.flatMap((itemId) => {
        const status = cards[itemId]

        if (status === undefined) {
          return []
        }

        return [[itemId, enchantCardPayload(status)] as const]
      })
    )

  return fetchCatalog
}

function enchantRow(
  category: string,
  role: string,
  tier: string,
  itemName: string,
  itemId: string,
  unitPrice: number | null
): LabItemPriceRow {
  return { ...row(category, role, tier, itemName, unitPrice), itemId }
}

function ownerRow(
  category: string,
  role: string,
  tier: string,
  itemName: string,
  status: { name: string; value: string }[]
): LabItemPriceRow {
  return {
    ...row(category, role, tier, itemName, null, false),
    detail: {
      description: null,
      itemRarity: '유니크',
      iconUpdatedAt: null,
      itemTypeDetail: null,
      availableLevel: null,
      fame: null,
      card: { slots: [], enchants: [{ upgrade: 0, status }] }
    }
  }
}

async function requestEnchantOptions(
  t: test.TestContext,
  rows: LabItemPriceRow[],
  fetchCatalog: FetchCatalog = noCatalog
): Promise<EnchantOptionsBody> {
  const request = await startApi(t, rows, undefined, undefined, fetchCatalog)
  const response = await request('/lab/enchant-options')

  assert.equal(response.status, 200)

  return (await response.json()) as EnchantOptionsBody
}

test('개발 배포의 실험실 목록과 장비 선택지는 아이콘 주소를 운영과 구분하고 같은 갱신 시각으로 읽는다', async (t) => {
  const itemName = '합성 보주 (1)'
  const itemUpdatedAt = new Date(1_000)
  const currencyUpdatedAt = new Date(2_000)
  const owner = ownerRow('WEAPON', 'dealer', '종결', itemName, ATTACK_30)
  const currencyCost = {
    currencyId: 7,
    currencyName: '합성 재화',
    currencyDescription: null,
    currencyUpdatedAt,
    count: 5
  }
  const rows: LabItemPriceRow[] = [
    {
      ...owner,
      detail: { ...EMPTY_DETAIL, ...owner.detail, iconUpdatedAt: itemUpdatedAt },
      cost: currencyCost
    },
    {
      ...row('TITLE', 'all', '종결', '합성 칭호', null),
      detail: { ...EMPTY_DETAIL, iconUpdatedAt: itemUpdatedAt },
      cost: currencyCost
    }
  ]
  const icon = { bytes: Buffer.from('synthetic icon'), contentType: 'image/png' }

  for (const deployment of [undefined, 'dev']) {
    await t.test(deployment ?? '기본 배포', async (t) => {
      const configuration = await readRuntimeConfiguration({
        PORT: '3000',
        NEOPLE_API_KEY: 'synthetic-key',
        DFRAGON_DEPLOYMENT: deployment,
        DB_HOST: '127.0.0.1',
        DB_PORT: '5432',
        DB_NAME: 'dfragon_dev',
        DB_USERNAME: 'dfragon_dev_api',
        DB_PASSWORD: 'synthetic'
      })
      const { app } = await createApiHttpApp({
        ...createApiRuntimeOptions(configuration, testNeopleBudget()),
        createLabPrices: undefined,
        details: { fetchDetails: unusedProvider, catalog: new CatalogService(noCatalog) },
        labItems: {
          ...emptyLabItemRepository,
          readLabItemPrices: async () => rows,
          readCurrencyIcon: async (id) => (id === 7 ? icon : null),
          readItemIcon: async (name) => (rows.some((row) => row.itemName === name) ? icon : null)
        },
        findGameItem: async () => ({ itemId: 'synthetic-title', itemRarity: '유니크' }),
        writeAccessLog: () => undefined
      })
      t.after(() => app.close())
      await app.listen(0, '127.0.0.1')
      const origin = await app.getUrl()
      const request = (path: string) => fetch(new URL(path, origin))
      const itemsResponse = await request('/lab/items')
      assert.equal(itemsResponse.status, 200)
      const { groups } = (await itemsResponse.json()) as LabItemsResponse
      const optionsResponse = await request('/lab/enchant-options')
      assert.equal(optionsResponse.status, 200)
      const { slots, slotItems } = (await optionsResponse.json()) as LabEnchantOptionsResponse
      const items = groups.flatMap(({ items }) => items)
      const cards = [...slots, ...slotItems].flatMap(({ tiers }) =>
        tiers.flatMap(({ options }) => options.flatMap(({ cards }) => cards))
      )
      const iconPaths = (entries: readonly ((typeof items)[number] | (typeof cards)[number])[]) =>
        entries.map(({ itemName, iconPath, cost }) => [itemName, iconPath, cost?.iconPath])
      const scope = deployment === 'dev' ? '&cacheScope=dev' : ''
      const expected = rows.map(({ itemName }) => [
        itemName,
        `/lab/item-icon?${new URLSearchParams({ itemName, v: '1000' })}${scope}`,
        `/lab/currencies/7/icon?v=2000${scope}`
      ])
      assert.deepEqual(iconPaths(items), expected)
      assert.deepEqual(iconPaths(cards), expected)

      for (const path of expected[0]!.slice(1)) {
        const response = await request(path)
        assert.equal(response.status, 200)
        assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable')
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), icon.bytes)
      }
    })
  }
})

function cardNamesOf(body: EnchantOptionsBody) {
  return body.slots.map(({ slotId, role, tiers }) => ({
    slotId,
    role,
    tiers: tiers.map(({ tier, options }) => ({
      tier,
      options: options.map(({ cards }) => cards.map(({ itemName }) => itemName))
    }))
  }))
}

test('마법부여 선택지는 옵션이 같은 카드를 하나로 묶어 카드를 가격 낮은 순으로 두고, 카드에는 실험실 목록과 같은 가격 칸을 낸다', async (t) => {
  const body = await requestEnchantOptions(
    t,
    [
      enchantRow('WEAPON', 'dealer', '종결', '합성 비싼 카드', 'card-expensive', 9_000),
      enchantRow('WEAPON', 'dealer', '종결', '합성 가격 없는 카드', 'card-unpriced', null),
      enchantRow('WEAPON', 'dealer', '종결', '합성 싼 카드', 'card-cheap', 1_000)
    ],
    enchantCatalog({
      'card-expensive': [...ELEMENT_15, ...ATTACK_30],
      'card-unpriced': [...ELEMENT_15, ...ATTACK_30],
      'card-cheap': [...ATTACK_30, ...ELEMENT_15]
    })
  )

  const [option] = body.slots[0]!.tiers[0]!.options

  assert.equal(body.slots[0]!.tiers[0]!.options.length, 1)
  assert.deepEqual(option!.display, [
    { name: '공격력', value: 30 },
    { name: '모든 속성 강화', value: 15 }
  ])
  assert.equal(option!.skillLevel, null)
  assert.deepEqual(option!.cards, [
    {
      itemName: '합성 싼 카드',
      itemId: 'card-cheap',
      itemRarity: '레전더리',
      iconPath: null,
      unitPrice: 1_000,
      cost: null
    },
    {
      itemName: '합성 비싼 카드',
      itemId: 'card-expensive',
      itemRarity: '레전더리',
      iconPath: null,
      unitPrice: 9_000,
      cost: null
    },
    {
      itemName: '합성 가격 없는 카드',
      itemId: 'card-unpriced',
      itemRarity: null,
      iconPath: null,
      unitPrice: null,
      cost: null
    }
  ])
})

test('마법부여 선택지는 부위 순서, 딜러 다음 버퍼, 종결, 준종결, 배럭 순이고 두 등급에 걸친 옵션은 높은 등급에만 둔다', async (t) => {
  const body = await requestEnchantOptions(
    t,
    [
      enchantRow('WAIST', 'dealer', '배럭', '합성 배럭 카드', 'card-element', 100),
      enchantRow('WAIST', 'dealer', '배럭', '합성 배럭 공격력 카드', 'card-attack', 50),
      enchantRow('WAIST', 'dealer', '준종결', '합성 준종결 카드', 'card-element', 300),
      enchantRow('WEAPON', 'buffer', '종결', '합성 버퍼 카드', 'card-attack', 100),
      enchantRow('WEAPON', 'dealer', '배럭', '합성 무기 배럭 카드', 'card-attack', 100),
      row('TITLE', 'all', '종결', '합성 칭호', 100)
    ],
    enchantCatalog({ 'card-element': ELEMENT_15, 'card-attack': ATTACK_30 })
  )

  assert.deepEqual(cardNamesOf(body), [
    {
      slotId: 'WEAPON',
      role: 'dealer',
      tiers: [{ tier: '배럭', options: [['합성 무기 배럭 카드']] }]
    },
    { slotId: 'WEAPON', role: 'buffer', tiers: [{ tier: '종결', options: [['합성 버퍼 카드']] }] },
    {
      slotId: 'WAIST',
      role: 'dealer',
      tiers: [
        { tier: '준종결', options: [['합성 배럭 카드', '합성 준종결 카드']] },
        { tier: '배럭', options: [['합성 배럭 공격력 카드']] }
      ]
    }
  ])
})

test('소유자가 넣은 단일 속성 강화 항목은 모든 속성 강화 카드와 묶이고, 버프 패시브 스킬 항목은 skillLevel을 낸다', async (t) => {
  const body = await requestEnchantOptions(
    t,
    [
      ownerRow('WEAPON', 'dealer', '종결', '합성 보주', [{ name: '단일 속성 강화', value: '15' }]),
      enchantRow('WEAPON', 'dealer', '종결', '합성 카드', 'card-element', 1_000),
      ownerRow('WAIST', 'buffer', '배럭', '합성 선택 상자', [
        { name: '버프 패시브 스킬', value: '3' },
        { name: '힘', value: '30' },
        { name: '지능', value: '30' },
        { name: '체력', value: '30' },
        { name: '정신력', value: '30' }
      ])
    ],
    enchantCatalog({ 'card-element': ELEMENT_15 })
  )

  assert.deepEqual(cardNamesOf(body), [
    {
      slotId: 'WEAPON',
      role: 'dealer',
      tiers: [{ tier: '종결', options: [['합성 카드', '합성 보주']] }]
    },
    { slotId: 'WAIST', role: 'buffer', tiers: [{ tier: '배럭', options: [['합성 선택 상자']] }] }
  ])

  const buffer = body.slots[1]!.tiers[0]!.options[0]!

  assert.equal(buffer.skillLevel, 3)
  assert.deepEqual(buffer.display, [{ name: '올스탯', value: 30 }])
})

test('아이템 상세를 받지 못한 카드와 옵션이 없는 항목은 선택지에서 빠지고 나머지 선택지는 그대로 내며, 같은 목록이면 id가 같다', async (t) => {
  const rows = [
    enchantRow('WEAPON', 'dealer', '종결', '합성 상세 없는 카드', 'card-missing', 100),
    row('WEAPON', 'dealer', '종결', '합성 옵션 없는 항목', null, false),
    enchantRow('WEAPON', 'dealer', '종결', '합성 카드', 'card-element', 1_000)
  ]
  const catalog = enchantCatalog({ 'card-element': ELEMENT_15 })
  const request = await startApi(t, rows, undefined, undefined, catalog)
  const first = (await (await request('/lab/enchant-options')).json()) as EnchantOptionsBody
  const second = (await (await request('/lab/enchant-options')).json()) as EnchantOptionsBody

  assert.deepEqual(cardNamesOf(first), [
    { slotId: 'WEAPON', role: 'dealer', tiers: [{ tier: '종결', options: [['합성 카드']] }] }
  ])
  assert.equal(first.slots[0]!.tiers[0]!.options[0]!.id, second.slots[0]!.tiers[0]!.options[0]!.id)
})

test('기본 카탈로그는 엠블렘과 플래티넘을 제공하고 레어 아티팩트는 요청한 웹에만 보낸다', async (t) => {
  const body = await requestEnchantOptions(t, [row('TITLE', 'all', '종결', '합성 칭호', 100)])

  const { simulatorCatalog, ...options } = body
  assert.deepEqual(options, { slots: [], slotItems: [] })
  assert.ok(simulatorCatalog.emblems.붉은빛.length > 0)
  assert.ok(simulatorCatalog.platinum.normal.length > 0)
  assert.ok(simulatorCatalog.platinum.buff.length > 0)
  const request = await startApi(t, [])
  const response = await request('/lab/enchant-options?includeRareArtifacts=true')
  const { simulatorCatalog: current } = (await response.json()) as EnchantOptionsBody
  for (const color of ['RED', 'BLUE', 'GREEN'] as const) {
    const legacy = simulatorCatalog.artifacts[color]
    assert.ok(legacy.some((option) => option.itemRarity === '유니크'))
    assert.ok(legacy.every((option) => option.itemRarity !== '레어'))
    assert.ok(current.artifacts[color].some((option) => option.itemRarity === '레어'))
  }
})

test('기본 엠블렘 하나를 숨겨도 나머지 기본 엠블렘과 전체 플래티넘을 돌려준다', async (t) => {
  const defaults = (await requestEnchantOptions(t, [])).simulatorCatalog
  const [red] = defaults.emblems.붉은빛
  const entry = simulatorCatalogSeed().find(({ id }) => id === red?.id)
  assert.ok(entry)
  const request = await startApi(
    t,
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    async () => [{ ...entry, enabled: false }]
  )

  const response = await request('/lab/enchant-options')
  assert.equal(response.status, 200)
  const { simulatorCatalog } = (await response.json()) as EnchantOptionsBody
  assert.deepEqual(simulatorCatalog.platinum, defaults.platinum)
  assert.deepEqual(
    simulatorCatalog.emblems,
    Object.fromEntries(
      Object.entries(defaults.emblems).map(([color, options]) => [
        color,
        options.filter(({ id }) => id !== entry.id)
      ])
    )
  )
})

test('엠블렘 선택지는 같은 색에 등록한 직업, 역할, 주스탯 범위를 모두 돌려준다', async (t) => {
  const dealer = {
    jobId: 'a'.repeat(32),
    jobGrowId: 'b'.repeat(32),
    role: 'dealer',
    mainStat: '힘'
  }
  const buffer = {
    jobId: 'c'.repeat(32),
    jobGrowId: 'd'.repeat(32),
    role: 'buffer',
    mainStat: '정신력'
  }
  const option = {
    id: 'emblem-red',
    itemId: 'e'.repeat(32),
    itemName: '합성 붉은빛 엠블렘',
    itemRarity: '유니크',
    status: 'ready'
  }
  const entry = simulatorCatalogItemSchema.parse({
    ...option,
    kind: 'emblem',
    enabled: true,
    scopes: [
      { slotColor: '붉은빛', ...dealer },
      { slotColor: '붉은빛', ...buffer }
    ]
  })
  const request = await startApi(
    t,
    [],
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    async () => [entry]
  )
  const response = await request('/lab/enchant-options')
  assert.equal(response.status, 200)
  const { simulatorCatalog } = (await response.json()) as EnchantOptionsBody

  assert.deepEqual(
    simulatorCatalog.emblems.붉은빛.filter(({ id }) => id === entry.id),
    [
      { ...option, ...dealer },
      { ...option, ...buffer }
    ]
  )
})

type SlotItemOptionsBody = {
  slotItems: {
    category: string
    tiers: {
      tier: string
      options: {
        id: string
        cards: { itemName: string; gameItemName: string; itemId: string | null }[]
      }[]
    }[]
  }[]
}

function slotItemRow(
  category: string,
  tier: string,
  itemName: string,
  unitPrice: number | null,
  candidate: Partial<LabItemPriceCandidate> = {}
): LabItemPriceRow {
  return {
    ...row(category, 'all', tier, itemName, unitPrice),
    candidate: { ...EMPTY_CANDIDATE, itemName, ...candidate }
  }
}

// 지어낸 게임 아이템 이름마다 지어낸 Neople id를 돌려주고, 찾은 이름을 남긴다.
function gameItems(names: readonly string[]) {
  const searched: string[] = []
  const findGameItem: FindGameItem = async (itemName) => {
    searched.push(itemName)

    if (!names.includes(itemName)) {
      return null
    }

    return { itemId: `neople-${itemName}`, itemRarity: '레어' }
  }

  return { searched, findGameItem }
}

async function requestSlotItemOptions(
  t: test.TestContext,
  rows: LabItemPriceRow[],
  findGameItem: FindGameItem,
  readMostWornItemIds: LabItemRepository['readMostWornItemIds'] = async () => []
) {
  const request = await startApi(
    t,
    rows,
    undefined,
    undefined,
    noCatalog,
    findGameItem,
    readMostWornItemIds
  )

  return async () => {
    const response = await request('/lab/enchant-options')
    assert.equal(response.status, 200)

    return ((await response.json()) as SlotItemOptionsBody).slotItems
  }
}

function slotItemNamesOf(slotItems: SlotItemOptionsBody['slotItems']) {
  return slotItems.map(({ category, tiers }) => ({
    category,
    tiers: tiers.map(({ tier, options }) => ({
      tier,
      options: options.map(({ cards }) =>
        cards.map(({ itemName, gameItemName, itemId }) => [itemName, gameItemName, itemId])
      )
    }))
  }))
}

test('칭호, 크리쳐, 오라 선택지는 옵션이 같은 아이템을 가격 낮은 순으로 묶어 높은 등급에 두고, 등급 안은 명성이 높은 순이다', async (t) => {
  const strength = [{ name: '힘', value: '100' }]
  const intelligence = [{ name: '지능', value: '100' }]
  const { findGameItem } = gameItems([
    '합성 칭호 비싼',
    '합성 칭호 싼',
    '합성 칭호 높은 명성',
    '합성 크리쳐',
    '합성 오라'
  ])
  const options = await requestSlotItemOptions(
    t,
    [
      slotItemRow('AURA', '종결', '합성 오라', 500, { fame: 800, options: strength }),
      slotItemRow('TITLE', '준종결', '합성 칭호 비싼', 9_000, { fame: 700, options: strength }),
      slotItemRow('TITLE', '종결', '합성 칭호 싼', 1_000, { fame: 700, options: strength }),
      slotItemRow('TITLE', '종결', '합성 칭호 높은 명성', 5_000, {
        fame: 900,
        options: intelligence
      }),
      slotItemRow('CREATURE', '배럭', '합성 크리쳐', 300, { fame: 600, options: strength })
    ],
    findGameItem
  )

  assert.deepEqual(slotItemNamesOf(await options()), [
    {
      category: 'title',
      tiers: [
        {
          tier: '종결',
          options: [
            [['합성 칭호 높은 명성', '합성 칭호 높은 명성', 'neople-합성 칭호 높은 명성']],
            [
              ['합성 칭호 싼', '합성 칭호 싼', 'neople-합성 칭호 싼'],
              ['합성 칭호 비싼', '합성 칭호 비싼', 'neople-합성 칭호 비싼']
            ]
          ]
        }
      ]
    },
    {
      category: 'creature',
      tiers: [{ tier: '배럭', options: [[['합성 크리쳐', '합성 크리쳐', 'neople-합성 크리쳐']]] }]
    },
    {
      category: 'aura',
      tiers: [{ tier: '종결', options: [[['합성 오라', '합성 오라', 'neople-합성 오라']]] }]
    }
  ])
})

test('오라 상자, 크리쳐 알은 이은 후보의 게임 아이템 이름으로 Neople 아이템을 찾고, 찾지 못한 아이템은 혼자 선택지가 되지 않으며 찾은 이름은 다시 찾지 않는다', async (t) => {
  const strength = [{ name: '힘', value: '100' }]
  const { searched, findGameItem } = gameItems(['합성 오라', '합성 크리쳐'])
  const options = await requestSlotItemOptions(
    t,
    [
      slotItemRow('AURA', '종결', '합성 오라 상자', 500, {
        itemName: '합성 오라',
        options: strength
      }),
      slotItemRow('CREATURE', '종결', '합성 크리쳐 알', 300, {
        itemName: '합성 크리쳐',
        options: strength
      }),
      slotItemRow('CREATURE', '종결', '합성 같은 옵션 못 찾은 크리쳐', 100, { options: strength }),
      slotItemRow('CREATURE', '준종결', '합성 혼자 못 찾은 크리쳐', 100, {
        options: [{ name: '지능', value: '1' }]
      })
    ],
    findGameItem
  )

  const first = await options()
  const second = await options()

  assert.deepEqual(slotItemNamesOf(first), [
    {
      category: 'creature',
      tiers: [
        {
          tier: '종결',
          options: [
            [
              ['합성 같은 옵션 못 찾은 크리쳐', '합성 같은 옵션 못 찾은 크리쳐', null],
              ['합성 크리쳐 알', '합성 크리쳐', 'neople-합성 크리쳐']
            ]
          ]
        }
      ]
    },
    {
      category: 'aura',
      tiers: [{ tier: '종결', options: [[['합성 오라 상자', '합성 오라', 'neople-합성 오라']]] }]
    }
  ])
  assert.deepEqual(second, first)
  assert.deepEqual(
    searched.filter((name) => name === '합성 오라' || name === '합성 크리쳐').toSorted(),
    ['합성 오라', '합성 크리쳐']
  )
})

test('Neople 아이템 검색이 실패한 이름은 그 요청에서 빼고 다음 요청에서 다시 찾는다', async (t) => {
  let fails = true
  const findGameItem: FindGameItem = async (itemName) => {
    if (fails) {
      throw new Error('합성 Neople 실패')
    }

    return { itemId: `neople-${itemName}`, itemRarity: '레어' }
  }
  const options = await requestSlotItemOptions(
    t,
    [slotItemRow('TITLE', '종결', '합성 칭호', 1_000, { options: [{ name: '힘', value: '1' }] })],
    findGameItem
  )

  assert.deepEqual(await options(), [])
  fails = false
  assert.deepEqual(slotItemNamesOf(await options()), [
    {
      category: 'title',
      tiers: [{ tier: '종결', options: [[['합성 칭호', '합성 칭호', 'neople-합성 칭호']]] }]
    }
  ])
})

test('칭호, 크리쳐, 오라는 운영 캐릭터가 착용한 Neople id를 먼저 쓰고, 아무도 끼지 않은 이름만 Neople 아이템 검색으로 찾는다', async (t) => {
  const strength = [{ name: '힘', value: '100' }]
  const { searched, findGameItem } = gameItems(['합성 안 낀 칭호'])
  const options = await requestSlotItemOptions(
    t,
    [
      slotItemRow('CREATURE', '종결', '합성 크리쳐 알', 300, {
        itemName: '합성 크리쳐',
        options: strength
      }),
      slotItemRow('TITLE', '종결', '합성 안 낀 칭호', 100, { options: strength })
    ],
    findGameItem,
    async (itemNames) => {
      if (!itemNames.includes('합성 크리쳐')) {
        return []
      }

      return [{ itemName: '합성 크리쳐', itemId: 'worn-합성 크리쳐' }]
    }
  )

  const slotItems = await options()
  assert.deepEqual(slotItemNamesOf(slotItems), [
    {
      category: 'title',
      tiers: [
        {
          tier: '종결',
          options: [[['합성 안 낀 칭호', '합성 안 낀 칭호', 'neople-합성 안 낀 칭호']]]
        }
      ]
    },
    {
      category: 'creature',
      tiers: [{ tier: '종결', options: [[['합성 크리쳐 알', '합성 크리쳐', 'worn-합성 크리쳐']]] }]
    }
  ])
  assert.deepEqual(searched, ['합성 안 낀 칭호'])
})

test('착용 id를 읽지 못한 요청은 그 이름을 빼고, 다음 요청에서 다시 읽는다', async (t) => {
  let fails = true
  const options = await requestSlotItemOptions(
    t,
    [slotItemRow('AURA', '종결', '합성 오라', 100, { options: [{ name: '힘', value: '1' }] })],
    async () => null,
    async (itemNames) => {
      if (fails) {
        throw new Error('합성 DB 실패')
      }

      return itemNames.map((itemName) => ({ itemName, itemId: `worn-${itemName}` }))
    }
  )

  assert.deepEqual(await options(), [])
  fails = false
  const retried = await options()
  assert.deepEqual(slotItemNamesOf(retried), [
    {
      category: 'aura',
      tiers: [{ tier: '종결', options: [[['합성 오라', '합성 오라', 'worn-합성 오라']]] }]
    }
  ])
})

test('실험실 목록의 칭호, 크리쳐, 오라 itemId는 후보 게임 아이템 이름의 착용 id나 검색한 id로 내고, 둘 다 없으면 경매장 매물의 itemId를 그대로 낸다', async (t) => {
  const { findGameItem } = gameItems(['합성 검색 칭호'])
  const request = await startApi(
    t,
    [
      slotItemRow('AURA', '종결', '합성 오라', 300),
      slotItemRow('TITLE', '종결', '합성 검색 칭호', 200),
      slotItemRow('CREATURE', '종결', '합성 크리쳐 알', 100, { itemName: '합성 크리쳐' }),
      slotItemRow('CREATURE', '종결', '합성 빈 알', 150, { itemName: '합성 없는 크리쳐' }),
      row('WEAPON', 'dealer', '종결', '합성 무기 카드', 400)
    ],
    undefined,
    undefined,
    noCatalog,
    findGameItem,
    async () => [
      { itemName: '합성 오라', itemId: 'worn-합성 오라' },
      { itemName: '합성 크리쳐', itemId: 'worn-합성 크리쳐' }
    ]
  )

  const response = await request('/lab/items')
  assert.equal(response.status, 200)
  const body = (await response.json()) as {
    groups: { items: { itemName: string; itemId: string | null }[] }[]
  }
  const itemIds = Object.fromEntries(
    body.groups.flatMap(({ items }) => items.map(({ itemName, itemId }) => [itemName, itemId]))
  )

  assert.deepEqual(itemIds, {
    '합성 무기 카드': 'synthetic-item',
    '합성 검색 칭호': 'neople-합성 검색 칭호',
    '합성 크리쳐 알': 'worn-합성 크리쳐',
    '합성 빈 알': 'synthetic-item',
    '합성 오라': 'worn-합성 오라'
  })
})

async function startPriceApi(t: test.TestContext, now = () => new Date(CHECKED_AT)) {
  const card = row('WEAPON', 'dealer', '종결', '합성 무기 카드', null, false)
  const title = row('TITLE', 'all', '종결', '합성 칭호', null, false)
  const rows = [card, title]
  const requests: string[] = []
  const createLabPrices = (reportSaveFailure: () => void) =>
    new AuctionPriceService(
      {
        readTargets: async () =>
          rows.map(({ itemName, category, checkedAt }) => ({
            itemName,
            categories: [category],
            checkedAt,
            exchanged: false
          })),
        record: async (entry) => {
          const target = rows.find(({ itemName }) => itemName === entry.itemName)
          assert.ok(target)
          Object.assign(target, entry)
        }
      },
      async (itemName) => {
        requests.push(itemName)
        const unitPrice = itemName === card.itemName ? 100 : 200

        return { itemId: 'a'.repeat(32), itemRarity: '레어', unitPrice }
      },
      unusedProvider,
      unusedProvider,
      reportSaveFailure,
      now
    )
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unusedProvider },
    details: { fetchDetails: unusedProvider, catalog: new CatalogService(noCatalog) },
    todayGrade: { fetchShopGrade: unusedProvider },
    labItems: {
      ...emptyLabItemRepository,
      readLabItemPrices: async () => structuredClone(rows),
      readAuctionOrbs: async () => [
        {
          id: 1,
          name: '합성 보주',
          itemId: null,
          icon: null,
          slot: 'WEAPON',
          role: 'dealer',
          cardName: card.itemName,
          sources: [
            { content: 'michaela', kind: 'special', stage: 'max', startsOn: null, endsOn: null }
          ]
        }
      ]
    },
    createLabPrices,
    findGameItem: async () => null,
    writeAccessLog: () => undefined
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  return { origin, requests, card, title }
}

test('시뮬레이터는 세 부위만 최근 거래를 조회하고 실험실과 조회 결과를 공유한다', async (t) => {
  const clock = t.mock.method(performance, 'now', () => 1)
  const title: LabItemPriceRow = {
    ...row('TITLE', 'all', '종결', '합성 칭호', null),
    itemId: 'title-auction',
    auctionItemIds: ['title-auction', 'title-variant']
  }
  const rows = [
    title,
    { ...row('WEAPON', 'dealer', '종결', '합성 카드', null), auctionItemIds: ['card'] },
    { ...row('WEAPON', 'buffer', '종결', '합성 카드', null), auctionItemIds: ['card'] },
    { ...row('JACKET', 'dealer', '종결', '매물 있음', 50), auctionItemIds: ['listed'] },
    { ...row('JACKET', 'dealer', '종결', '미조회', null, false), auctionItemIds: ['unchecked'] },
    { ...row('JACKET', 'dealer', '종결', '기록 없음', null), auctionItemIds: ['empty'] },
    { ...row('JACKET', 'dealer', '종결', '조회 실패', null), auctionItemIds: ['failed'] },
    {
      ...exchangedRow('재화 교환', 1),
      checkedAt: new Date(CHECKED_AT),
      auctionItemIds: ['exchanged']
    }
  ]
  const other = { itemId: 'other', count: 1, unitPrice: 1, soldDate: '2026-12-28 19:00:00' }
  const auctions = new Map([
    ['title-auction', { count: 1, unitPrice: 100, soldDate: '2026-12-08 23:59:59' }],
    ['title-variant', { count: 5, unitPrice: 700, soldDate: '2026-12-09 00:01:34' }],
    ['card', { count: 2, unitPrice: 150, soldDate: '2026-12-02 00:12' }]
  ])
  const calls: [string | null, string | null][] = []
  const neople = createNeopleClientForTest('synthetic-key', {
    origin: 'http://neople.test',
    fetch: async (request) => {
      const url = new URL(request.url)
      assert.equal(url.pathname, '/df/auction-sold')
      const itemId = url.searchParams.get('itemId')
      calls.push([itemId, url.searchParams.get('limit')])
      if (itemId === 'failed') {
        throw new Error('합성 거래 조회 실패')
      }

      const sale = auctions.get(itemId ?? '')

      const body = JSON.stringify({ rows: sale === undefined ? [other] : [{ itemId, ...sale }] })

      // Hono가 바꾼 Response의 json은 ky가 덮어쓸 수 없어 fetch로 네이티브 응답을 받는다.

      return fetch(`data:application/json,${encodeURIComponent(body)}`)
    }
  })
  const request = await startApi(
    t,
    rows,
    undefined,
    undefined,
    undefined,
    undefined,
    async () => [{ itemName: title.itemName, itemId: 'title-worn' }],
    createNeopleLastAuctionSale(neople)
  )
  const options = await request('/lab/enchant-options')
  assert.equal(options.status, 200)
  const { slotItems } = (await options.json()) as LabEnchantOptionsResponse
  const card = slotItems[0]?.tiers[0]?.options[0]?.cards[0]
  assert.equal(card?.itemId, 'title-worn')
  assert.equal(card?.unitPrice, null)
  assert.deepEqual(card?.lastSale, { unitPrice: 700, soldAt: '2026-12-09T00:01:34' })
  assert.deepEqual(calls.sort(), [
    ['title-auction', '1'],
    ['title-variant', '1']
  ])

  const responses = await Promise.all([request('/lab/items'), request('/lab/items')])

  for (const response of responses) {
    assert.equal(response.status, 200)
    const { groups } = (await response.json()) as LabItemsResponse
    const items = groups.flatMap(({ items }) => items)
    const titles = items.filter(({ itemName }) => itemName === title.itemName)
    assert.deepEqual(
      titles.map(({ itemId, unitPrice, lastSale }) => [itemId, unitPrice, lastSale]),
      [['title-worn', null, { unitPrice: 700, soldDate: '2026-12-09' }]]
    )
    const sales = items.filter(
      ({ itemName }) => itemName !== title.itemName && itemName !== '합성 카드'
    )
    assert.ok(sales.every((item) => !Object.hasOwn(item, 'lastSale')))
    assert.deepEqual(
      items.filter(({ itemName }) => itemName === '합성 카드').map(({ lastSale }) => lastSale),
      [
        { unitPrice: 150, soldDate: '2026-12-02' },
        { unitPrice: 150, soldDate: '2026-12-02' }
      ]
    )
  }

  title.unitPrice = 80
  clock.mock.mockImplementation(() => 31_000)
  const previous = await request('/lab/items')
  assert.equal(previous.status, 200)
  const response = await request('/lab/items')
  assert.equal(response.status, 200)
  const { groups } = (await response.json()) as LabItemsResponse
  const updated = groups
    .flatMap(({ items }) => items)
    .find(({ itemName }) => itemName === title.itemName)
  assert.equal(updated?.unitPrice, 80)
  assert.equal(updated?.lastSale, undefined)
  assert.deepEqual(
    calls.sort(),
    ['card', 'empty', 'failed', 'title-auction', 'title-variant'].map((id) => [id, '1'])
  )
})

test('경매 ID가 없는 칭호는 착용 ID와 레벨별 ID의 거래 중 가장 늦은 단가를 표시한다', async (t) => {
  const title = { ...slotItemRow('TITLE', '준종결', '페스타의 추억', null), auctionItemIds: [] }
  const calls: string[] = []
  const request = await startApi(
    t,
    [title],
    undefined,
    undefined,
    noCatalog,
    undefined,
    async () => [{ itemName: title.itemName, itemId: 'bccb3751f41a346966b8ac7dc6afc492' }],
    async (id) => {
      calls.push(id)
      if (id === 'bccb3751f41a346966b8ac7dc6afc492') {
        return { unitPrice: 200, soldAt: '2026-12-30 12:00' }
      }

      if (id === '151d82bac3ce25efb067632f03acdf6f') {
        return { unitPrice: 500, soldAt: '2026-12-30 13:00' }
      }

      return null
    }
  )

  const response = await request('/lab/enchant-options')
  const { slotItems } = (await response.json()) as LabEnchantOptionsResponse
  assert.deepEqual(slotItems[0]?.tiers[0]?.options[0]?.cards[0]?.lastSale, {
    unitPrice: 500,
    soldAt: '2026-12-30T13:00'
  })
  assert.equal(new Set(calls).size, calls.length)
})

test('2027 각성의 서는 매물이 없으면 칭호 상자와 공용 오라 상자의 마지막 거래가를 표시한다', async (t) => {
  const rows = [
    { ...row('TITLE', 'all', '준종결', '2027 한계를 정복한 자', null), auctionItemIds: ['title'] },
    { ...row('AURA', 'all', '준종결', '극한을 꿰뚫은 자', null), auctionItemIds: [] },
    { ...row('AURA', 'all', '준종결', '극한을 돌파한 자', null), auctionItemIds: [] }
  ]
  const ids = new Map([
    ['2027 각성의 서 칭호 상자', 'title-box'],
    ['2027 각성의 서 오라 상자', 'aura-box']
  ])
  const findItem: FindGameItem = async (name) => {
    const itemId = ids.get(name)

    if (itemId === undefined) {
      return null
    }

    return { itemId, itemRarity: '레어' }
  }
  const calls: string[] = []
  const request = await startApi(
    t,
    rows,
    undefined,
    undefined,
    noCatalog,
    findItem,
    undefined,
    async (id) => {
      calls.push(id)

      const unitPrice = id === 'title-box' ? 500 : 700

      return { unitPrice, soldAt: '2026-12-31 12:00' }
    }
  )
  const response = await request('/lab/items')
  const { groups } = (await response.json()) as LabItemsResponse
  const prices = Object.fromEntries(
    groups.flatMap(({ items }) =>
      items.map(({ itemName, lastSale }) => [itemName, lastSale?.unitPrice])
    )
  )

  assert.deepEqual(prices, {
    '2027 한계를 정복한 자': 500,
    '극한을 꿰뚫은 자': 700,
    '극한을 돌파한 자': 700
  })
  assert.deepEqual(calls.sort(), ['aura-box', 'title-box'])
})

test('오라와 크리쳐의 본체에 매물이 없으면 상자와 알의 거래 내역도 확인한다', async (t) => {
  const rows = [
    { ...row('AURA', 'all', '종결', '합성 빛', null), auctionItemIds: [] },
    { ...row('CREATURE', 'all', '종결', '합성 용', null), auctionItemIds: ['creature'] }
  ]
  const ids = new Map([
    ['합성 빛 오라 상자', 'box'],
    ['합성 용의 알', 'egg']
  ])
  const findItem: FindGameItem = async (name) => {
    const itemId = ids.get(name)
    if (itemId === undefined) {
      return null
    }

    return { itemId, itemRarity: '레전더리' }
  }
  const calls: string[] = []
  const request = await startApi(
    t,
    rows,
    undefined,
    undefined,
    noCatalog,
    findItem,
    undefined,
    async (id) => {
      calls.push(id)
      if (id === 'creature') {
        return null
      }

      const unitPrice = id === 'box' ? 500 : 700

      return { unitPrice, soldAt: '2026-12-28 12:00' }
    }
  )
  const response = await request('/lab/items')
  const { groups } = (await response.json()) as LabItemsResponse
  const prices = Object.fromEntries(
    groups.flatMap(({ items }) =>
      items.map(({ itemName, lastSale }) => [itemName, lastSale?.unitPrice])
    )
  )

  assert.deepEqual(prices, { '합성 빛': 500, '합성 용': 700 })
  assert.deepEqual(calls.sort(), ['box', 'creature', 'egg'])
})

test('늦은 거래 조회를 기다리지 않고 먼저 완료한 결과를 내며 다음 요청은 남은 조회를 공유한다', async (t) => {
  const clock = t.mock.method(performance, 'now', () => 1)
  let finishSale!: (sale: AuctionSale) => void
  const delayed = new Promise<AuctionSale>((resolve) => {
    finishSale = resolve
  })
  const calls: string[] = []
  const rows = [
    { ...row('WEAPON', 'dealer', '종결', '합성 먼저', null), auctionItemIds: ['ready'] },
    { ...row('WEAPON', 'dealer', '종결', '합성 나중', null), auctionItemIds: ['delayed'] }
  ]
  const request = await startApi(
    t,
    rows,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    async (itemId) => {
      calls.push(itemId)

      if (itemId === 'ready') {
        return { unitPrice: 30, soldAt: '2026-12-08 00:00' }
      }

      return delayed
    }
  )
  const sales = async (response: Response) => {
    assert.equal(response.status, 200)
    const { groups } = (await response.json()) as LabItemsResponse

    return Object.fromEntries(
      groups.flatMap(({ items }) => items.map(({ itemName, lastSale }) => [itemName, lastSale]))
    )
  }

  try {
    const response = await request('/lab/items', { signal: AbortSignal.timeout(5_000) })
    assert.deepEqual(await sales(response), {
      '합성 먼저': { unitPrice: 30, soldDate: '2026-12-08' },
      '합성 나중': undefined
    })
  } finally {
    finishSale({ unitPrice: 50, soldAt: '2026-12-09 00:00' })
  }

  clock.mock.mockImplementation(() => 31_000)
  assert.equal((await sales(await request('/lab/items')))['합성 나중'], undefined)
  assert.deepEqual(await sales(await request('/lab/items')), {
    '합성 먼저': { unitPrice: 30, soldDate: '2026-12-08' },
    '합성 나중': { unitPrice: 50, soldDate: '2026-12-09' }
  })
  assert.deepEqual(calls.sort(), ['delayed', 'ready'])
})

test('목록이 만료되면 갱신 한 건을 공유하고 실패해도 이전 목록으로 응답한다', async (t) => {
  let now = 1
  t.mock.method(performance, 'now', () => now)
  let failRead!: (error: Error) => void
  const pending = new Promise<LabItemPriceRow[]>((_, reject) => {
    failRead = reject
  })
  const read = t.mock.fn(async () => [row('WEAPON', 'dealer', '종결', '합성 카드', 100)])
  const service = new LabItemService(
    { ...emptyLabItemRepository, readLabItemPrices: read },
    async () => new Map(),
    async () => null
  )
  const signal = t.signal
  const first = await service.get(signal)
  assert.equal(first.groups[0]?.items[0]?.unitPrice, 100)
  assert.deepEqual(await service.get(signal), first)
  assert.equal(read.mock.callCount(), 1)

  now += 31_000
  read.mock.mockImplementationOnce(() => pending)
  assert.deepEqual(await service.get(signal), first)
  assert.deepEqual(await service.get(signal), first)
  assert.equal(read.mock.callCount(), 2)
  failRead(new Error('목록 조회 실패'))
  await setImmediate()

  read.mock.mockImplementation(async () => [])
  assert.deepEqual(await service.get(signal), first)
  await setImmediate()
  assert.deepEqual(await service.get(signal), { groups: [] })
  assert.equal(read.mock.callCount(), 3)
})

test('실험실 목록을 처음 열면 미조회 가격을 갱신하고 확인 시각과 함께 응답한다', async (t) => {
  const { origin, requests, card, title } = await startPriceApi(t)
  const response = await fetch(new URL('/lab/items', origin))
  assert.equal(response.status, 200)
  const { groups } = (await response.json()) as LabItemsResponse
  assert.deepEqual(requests, [card.itemName, title.itemName])
  assert.deepEqual(
    groups.flatMap(({ items }) =>
      items.map(({ itemName, unitPrice, checkedAt }) => [itemName, unitPrice, checkedAt])
    ),
    [
      [card.itemName, 100, CHECKED_AT],
      [title.itemName, 200, CHECKED_AT]
    ]
  )
})

test('실험실 목록은 확인한 가격을 1시간 동안 재사용하고 만료 시점에 다시 조회한다', async (t) => {
  let now = Date.parse(CHECKED_AT)
  t.mock.method(performance, 'now', () => now)
  const { origin, requests, card, title } = await startPriceApi(t, () => new Date(now))
  const url = new URL('/lab/items', origin)
  assert.equal((await fetch(url)).status, 200)
  assert.deepEqual(requests, [card.itemName, title.itemName])

  now += 3_540_000
  assert.equal((await fetch(url)).status, 200)
  assert.deepEqual(requests, [card.itemName, title.itemName])

  now += 60_000
  const stale = await fetch(url)
  const previous = (await stale.json()) as LabItemsResponse
  assert.deepEqual(
    previous.groups.flatMap(({ items }) => items.map(({ checkedAt }) => checkedAt)),
    [CHECKED_AT, CHECKED_AT]
  )
  const response = await fetch(url)
  assert.equal(response.status, 200)
  const { groups } = (await response.json()) as LabItemsResponse
  assert.deepEqual(requests, [card.itemName, title.itemName, card.itemName, title.itemName])
  assert.deepEqual(
    groups.flatMap(({ items }) => items.map(({ checkedAt }) => checkedAt)),
    [new Date(now).toISOString(), new Date(now).toISOString()]
  )
})

test('경매 보주는 연결된 카드만 갱신하고, 실험실 목록과 시뮬레이터는 확인한 가격을 공유한다', async (t) => {
  const { origin, requests, card, title } = await startPriceApi(t)
  const orbs = await fetch(new URL('/lab/auction-orbs', origin))
  assert.equal(orbs.status, 200)
  assert.deepEqual(requests, [card.itemName])
  const { orbs: active } = (await orbs.json()) as { orbs: { unitPrice: number }[] }
  assert.equal(active[0]?.unitPrice, 100)
  const options = await fetch(new URL('/lab/enchant-options', origin))
  assert.equal(options.status, 200)
  assert.deepEqual(requests, [card.itemName, title.itemName])
  const response = await fetch(new URL('/lab/items', origin))
  const { groups } = (await response.json()) as LabItemsResponse
  assert.deepEqual(
    groups.flatMap(({ items }) => items.map(({ unitPrice, checkedAt }) => [unitPrice, checkedAt])),
    [
      [100, CHECKED_AT],
      [200, CHECKED_AT]
    ]
  )
  assert.deepEqual(requests, [card.itemName, title.itemName])
})
