import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import type { AuctionPriceEntry, LabItemPriceTarget } from '@dfragon/database'
import { createNeopleClientForTest, NeopleRequestFailure } from '@dfragon/neople'
import { AuctionPriceService } from '../src/application/auction-prices/index.js'
import {
  createNeopleItemSearch,
  createNeopleLowestLevelListing,
  createNeopleLowestListing
} from '../src/infrastructure/neople/index.js'

const SAVES_LOWEST_EXACT_LISTING =
  '이름이 정확히 같은 매물 가운데 가장 낮은 unitPrice와 그 매물의 itemId, itemRarity를 저장하고, 마법부여 카드는 매물이 없으면 앞부분 검색 없이 가격을 비우고 아이템 검색의 itemId, 등급을 저장한다'
const EXCHANGED_SKIPS_AUCTION =
  '재화로 교환하는 아이템은 경매장을 부르지 않고 아이템 검색에서 이름이 같은 아이템의 itemId, 등급만 저장하며, 검색에도 없으면 모두 비운다'
const SAVES_LOWEST_LEVEL_LISTING =
  '이름이 정확히 같은 매물이 있으면 그 매물을 저장하고, 칭호, 크리쳐, 오라는 그 매물이 없을 때만 앞부분 검색에서 아이템 종류가 같은 `이름[숫자Lv]` 매물 가운데 가장 낮은 unitPrice와 그 매물의 itemId, itemRarity를 저장하고, 다른 꼬리표와 다른 종류는 받지 않는다'
const SAVES_MIDDLE_LEVEL_TAG_LISTING =
  '이름 전체의 앞부분 검색에 꼬리표 매물이 없으면 마지막 단어를 뺀 앞부분으로 다시 찾아, `이름[숫자Lv] 알`처럼 꼬리표가 중간에 낀 매물 가운데 꼬리표 하나를 뺀 이름이 같은 것의 최저가를 저장하고, 둘 다 없으면 아이템 검색으로 넘어간다'
const SAVES_CREATURE_EGG_LISTING =
  '크리쳐는 정확한 이름 매물이 없으면 앞부분 검색에서 `이름 알`, `이름의 알`과 꼬리표 없는 이름의 `이름[숫자Lv] 알` 크리쳐 매물 가운데 최저가를 저장하고, 꼬리표가 있는 이름은 같은 꼬리표의 알만, 크리쳐가 아닌 알과 칭호의 알은 받지 않는다'
const SAVES_AURA_BOX_LISTING =
  '오라는 정확한 이름 매물과 꼬리표 매물이 없으면 이름이 정확히 `이름 오라 상자`인 매물 가운데 최저가를 저장하고, 다른 상자와 칭호의 오라 상자는 받지 않으며, 정확한 이름 매물이 있으면 상자를 찾지 않는다'
const KEEPS_SAVED_PRICES_ON_FAILURE =
  '한 이름의 경매장 조회가 실패해도 다른 이름의 가격을 저장하고 실패한 이름은 미조회로 둔다'

// 합성 경매장 응답이다. 아이템 이름은 지금은 지운 마법부여 등급표에 있던 카드 이름이고, itemId와 가격은 지어냈다.
const names = {
  first: '거짓의 베리디쿠스 카드',
  comma: '허망한 맹신, 호스디그 카드',
  unlisted: '광포의 마흐나발 카드'
}
// 레벨 꼬리표가 붙어야만 경매장에 오르는 칭호, 크리쳐, 오라와 정확한 이름으로 오르는 칭호를 흉내 낸 지어낸 이름이다.
const leveledTitle = '합성 칭호 플래티넘'
const leveledAura = '합성 오라'
const leveledCreature = '합성 크리쳐'
const exactTitle = '합성 칭호'
// 꼬리표가 마지막 단어 앞에 끼는 크리쳐 알을 흉내 낸 지어낸 이름이다.
const platinumEgg = '합성 재단사 플래티넘 알'
const plainEgg = '합성 응원단 알'
const unlistedEgg = '합성 빈 알'
// 경매장에 알로만 오르는 크리쳐 본체와 알 매물만 있는 칭호를 흉내 낸 지어낸 이름이다.
const eggCreature = '합성 펭귄'
const leveledEggCreature = '합성 거북'
const taggedCreature = '합성 여우[80Lv]'
const possessiveEggCreature = '합성 고래'
const eggTitle = '합성 표식'
// 경매장에 오라 상자로만 오르는 오라와 오라 상자 매물만 있는 칭호를 흉내 낸 지어낸 이름이다.
const boxedAura = '합성 별빛'
const packagedAura = '합성 달빛'
const exactAura = '합성 햇빛'
const boxTitle = '합성 표지'
const checkedAt = new Date('2026-11-26T12:00:00+09:00')

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

function auctionNeople(
  respond: (itemName: string, wordType: string) => Response,
  respondSearch: (itemName: string) => Response = () => jsonResponse({ rows: [] })
) {
  const requested: string[] = []
  const frontRequested: string[] = []
  const searched: string[] = []
  const neople = createNeopleClientForTest('synthetic-auction-key', {
    fetch: async (request) => {
      const url = new URL(request.url)
      const itemName = url.searchParams.get('itemName') ?? ''

      if (url.pathname === '/df/items') {
        searched.push(itemName)

        return respondSearch(itemName)
      }

      const wordType = url.searchParams.get('wordType') ?? ''

      if (wordType === 'front') {
        frontRequested.push(itemName)
      } else {
        requested.push(itemName)
      }

      return respond(itemName, wordType)
    }
  })

  return { neople, requested, frontRequested, searched }
}

function priceService(
  neople: ReturnType<typeof auctionNeople>['neople'],
  repository: ReturnType<typeof memoryPrices>['repository'],
  targets: LabItemPriceTarget[]
) {
  return new AuctionPriceService(
    { ...repository, readTargets: async () => targets },
    createNeopleLowestListing(neople),
    createNeopleLowestLevelListing(neople),
    createNeopleItemSearch(neople),
    assert.fail,
    () => checkedAt
  )
}

function listed(itemName: string, categories: string[] = ['WEAPON']) {
  return { itemName, exchanged: false, categories, checkedAt: null }
}

function deferred() {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })

  return { gate, release }
}

function memoryPrices() {
  const saved = new Map<string, AuctionPriceEntry>()

  return {
    saved,
    repository: {
      record: async (entry: AuctionPriceEntry) => {
        saved.set(entry.itemName, entry)
      }
    }
  }
}

test('itemId를 지정하면 이름과 ID가 모두 같은 매물 중에서 최저가를 고른다', async () => {
  const itemName = '합성 재료'
  const itemId = 'a'.repeat(32)
  const otherId = 'b'.repeat(32)
  const missingId = 'c'.repeat(32)
  const { neople, requested } = auctionNeople(() =>
    jsonResponse({
      rows: [
        { itemName, itemId: otherId, unitPrice: 10 },
        { itemName: '합성 재료 상자', itemId, unitPrice: 20 },
        { itemName, itemId, unitPrice: 50 },
        { itemName, itemId, unitPrice: 30 }
      ]
    })
  )
  const fetchListing = createNeopleLowestListing(neople)

  assert.deepEqual(await fetchListing(itemName, itemId), {
    itemId,
    itemRarity: null,
    unitPrice: 30
  })
  assert.equal(await fetchListing(itemName, missingId), null)
  assert.deepEqual(requested, [itemName, itemName])
})

test(SAVES_LOWEST_EXACT_LISTING, async () => {
  const rows: Record<string, unknown[]> = {
    [names.first]: [
      { itemId: 'a'.repeat(32), itemName: names.first, itemRarity: '유니크', unitPrice: 9_000 },
      { itemId: 'b'.repeat(32), itemName: names.first, itemRarity: '레전더리', unitPrice: 7_500 },
      {
        itemId: 'c'.repeat(32),
        itemName: `${names.first} 상자`,
        itemRarity: '에픽',
        unitPrice: 100
      }
    ],
    [names.comma]: [
      { itemId: 'd'.repeat(32), itemName: names.comma, itemRarity: '유니크', unitPrice: 42_000 }
    ],
    [names.unlisted]: [
      {
        itemId: 'e'.repeat(32),
        itemName: `${names.unlisted} 상자`,
        itemRarity: '에픽',
        unitPrice: 300
      }
    ]
  }
  const { neople, requested, frontRequested, searched } = auctionNeople(
    (itemName) => jsonResponse({ rows: rows[itemName] ?? [] }),
    (itemName) =>
      jsonResponse({ rows: [{ itemId: 'f'.repeat(32), itemName, itemRarity: '유니크' }] })
  )
  const { saved, repository } = memoryPrices()
  await priceService(
    neople,
    repository,
    Object.values(names).map((name) => listed(name))
  ).refresh()

  assert.deepEqual(requested, Object.values(names))
  assert.deepEqual(frontRequested, [])
  assert.deepEqual(searched, [names.unlisted])
  assert.deepEqual(saved.get(names.first), {
    itemName: names.first,
    itemId: 'b'.repeat(32),
    itemRarity: '레전더리',
    unitPrice: 7_500,
    checkedAt
  })
  assert.deepEqual(saved.get(names.comma), {
    itemName: names.comma,
    itemId: 'd'.repeat(32),
    itemRarity: '유니크',
    unitPrice: 42_000,
    checkedAt
  })
  assert.deepEqual(saved.get(names.unlisted), {
    itemName: names.unlisted,
    itemId: 'f'.repeat(32),
    itemRarity: '유니크',
    unitPrice: null,
    checkedAt
  })
})

test(EXCHANGED_SKIPS_AUCTION, async () => {
  const exchanged = {
    itemName: names.first,
    exchanged: true,
    checkedAt: null,
    categories: ['TITLE']
  }
  const unknown = { itemName: names.comma, exchanged: true, checkedAt: null, categories: ['TITLE'] }
  const { neople, requested, frontRequested, searched } = auctionNeople(
    () => jsonResponse({ rows: [] }),
    (itemName) => {
      if (itemName !== names.first) {
        return jsonResponse({ rows: [] })
      }

      return jsonResponse({
        rows: [
          { itemId: 'c'.repeat(32), itemName: `${names.first} 상자`, itemRarity: '에픽' },
          { itemId: 'a'.repeat(32), itemName: names.first, itemRarity: '유니크' }
        ]
      })
    }
  )
  const { saved, repository } = memoryPrices()

  await priceService(neople, repository, [exchanged, unknown]).refresh()

  assert.deepEqual(requested, [])
  assert.deepEqual(frontRequested, [])
  assert.deepEqual(searched, [names.first, names.comma])
  assert.deepEqual(saved.get(names.first), {
    itemName: names.first,
    itemId: 'a'.repeat(32),
    itemRarity: '유니크',
    unitPrice: null,
    checkedAt
  })
  assert.deepEqual(saved.get(names.comma), {
    itemName: names.comma,
    itemId: null,
    itemRarity: null,
    unitPrice: null,
    checkedAt
  })
})

test(SAVES_LOWEST_LEVEL_LISTING, async () => {
  const listing = (id: string, itemName: string, itemTypeDetail: string, unitPrice: number) => ({
    itemId: id.repeat(32),
    itemName,
    itemRarity: '레어',
    itemTypeDetail,
    unitPrice
  })

  const frontRows: Record<string, unknown[]> = {
    [leveledTitle]: [
      listing('a', `${leveledTitle}[45Lv]`, '칭호', 30_000),
      listing('b', `${leveledTitle}[95Lv]`, '칭호', 27_000),
      listing('c', `${leveledTitle}[100Lv]`, '칭호', 29_000),
      listing('d', `${leveledTitle} 상자`, '칭호', 100),
      listing('e', `${leveledTitle}[95Lv] 상자`, '칭호', 200),
      listing('f', `${leveledTitle}[Lv]`, '칭호', 300),
      listing('1', `${leveledTitle} 2[95Lv]`, '칭호', 400),
      listing('2', `${leveledTitle}[90Lv]`, '오라', 500),
      { itemId: '3'.repeat(32), itemName: `${leveledTitle}[85Lv]`, unitPrice: 600 }
    ],
    [leveledCreature]: [
      listing('6', `${leveledCreature}[80Lv]`, '오라', 900),
      listing('7', `${leveledCreature}[80Lv]`, '크리쳐', 9_000)
    ],
    [leveledAura]: [
      listing('4', `${leveledAura}[90Lv]`, '칭호', 700),
      listing('5', `${leveledAura}[90Lv]`, '오라', 8_000)
    ]
  }

  const { neople, requested, frontRequested, searched } = auctionNeople((itemName, wordType) => {
    if (wordType === 'front') {
      return jsonResponse({ rows: frontRows[itemName] ?? [] })
    }

    if (itemName === exactTitle) {
      return jsonResponse({ rows: [listing('8', exactTitle, '칭호', 50_000)] })
    }

    return jsonResponse({ rows: [] })
  })

  const { saved, repository } = memoryPrices()

  await priceService(neople, repository, [
    listed(leveledTitle, ['TITLE']),
    listed(leveledCreature, ['CREATURE']),
    listed(leveledAura, ['AURA']),
    listed(exactTitle, ['TITLE'])
  ]).refresh()

  assert.deepEqual(requested, [leveledTitle, leveledCreature, leveledAura, exactTitle])
  assert.deepEqual(frontRequested, [leveledTitle, leveledCreature, leveledAura])
  assert.deepEqual(searched, [])
  assert.deepEqual(saved.get(leveledTitle), {
    itemName: leveledTitle,
    itemId: 'b'.repeat(32),
    itemRarity: '레어',
    unitPrice: 27_000,
    checkedAt
  })
  assert.deepEqual(saved.get(leveledCreature), {
    itemName: leveledCreature,
    itemId: '7'.repeat(32),
    itemRarity: '레어',
    unitPrice: 9_000,
    checkedAt
  })
  assert.deepEqual(saved.get(exactTitle), {
    itemName: exactTitle,
    itemId: '8'.repeat(32),
    itemRarity: '레어',
    unitPrice: 50_000,
    checkedAt
  })
  assert.deepEqual(saved.get(leveledAura), {
    itemName: leveledAura,
    itemId: '5'.repeat(32),
    itemRarity: '레어',
    unitPrice: 8_000,
    checkedAt
  })
})

test(SAVES_MIDDLE_LEVEL_TAG_LISTING, async () => {
  const listing = (id: string, itemName: string, unitPrice: number) => ({
    itemId: id.repeat(32),
    itemName,
    itemRarity: '레어',
    itemTypeDetail: '크리쳐',
    unitPrice
  })

  const frontRows: Record<string, unknown[]> = {
    '합성 재단사 플래티넘': [
      listing('a', '합성 재단사 플래티넘[45Lv] 알', 12_000),
      listing('b', '합성 재단사 플래티넘[95Lv] 알', 11_000),
      listing('c', '합성 재단사 플래티넘 알', 50),
      listing('d', '합성 재단사 플래티넘[95Lv] 상자', 100),
      listing('e', '합성 재단사 플래티넘[95Lv] 알 상자', 200),
      listing('f', '합성 재단사 플래티넘[95Lv] 알[95Lv]', 300)
    ],
    '합성 응원단': [
      listing('1', '합성 응원단 2[45Lv] 알', 400),
      listing('2', '합성 응원단[45Lv] 알', 6_000)
    ]
  }

  const { neople, frontRequested, searched } = auctionNeople((itemName, wordType) => {
    if (wordType === 'front') {
      return jsonResponse({ rows: frontRows[itemName] ?? [] })
    }

    return jsonResponse({ rows: [] })
  })

  const { saved, repository } = memoryPrices()

  await priceService(neople, repository, [
    listed(platinumEgg, ['CREATURE']),
    listed(plainEgg, ['CREATURE']),
    listed(unlistedEgg, ['CREATURE'])
  ]).refresh()

  assert.deepEqual(
    frontRequested.toSorted(),
    [platinumEgg, plainEgg, unlistedEgg, '합성 재단사 플래티넘', '합성 응원단', '합성 빈'].sort()
  )
  assert.deepEqual(searched, [unlistedEgg])
  assert.deepEqual(saved.get(platinumEgg), {
    itemName: platinumEgg,
    itemId: 'b'.repeat(32),
    itemRarity: '레어',
    unitPrice: 11_000,
    checkedAt
  })
  assert.deepEqual(saved.get(plainEgg), {
    itemName: plainEgg,
    itemId: '2'.repeat(32),
    itemRarity: '레어',
    unitPrice: 6_000,
    checkedAt
  })
  assert.deepEqual(saved.get(unlistedEgg), {
    itemName: unlistedEgg,
    itemId: null,
    itemRarity: null,
    unitPrice: null,
    checkedAt
  })
})

test(SAVES_CREATURE_EGG_LISTING, async () => {
  const listing = (id: string, itemName: string, itemTypeDetail: string, unitPrice: number) => {
    const itemId = id.repeat(32)
    const itemRarity = id === 'a' ? '에픽' : '레어'

    return { itemId, itemName, itemRarity, itemTypeDetail, unitPrice }
  }

  const frontRows: Record<string, unknown[]> = {
    [eggCreature]: [
      listing('a', `${eggCreature} 알`, '크리쳐', 20_000),
      listing('b', `${eggCreature} 플래티넘[45Lv] 알`, '크리쳐', 100),
      listing('c', `${eggCreature} 상자`, '크리쳐', 200),
      listing('d', `${eggCreature} 알`, '칭호', 300)
    ],
    [leveledEggCreature]: [
      listing('e', `${leveledEggCreature}[30Lv] 알`, '크리쳐', 15_000),
      listing('f', `${leveledEggCreature}[75Lv] 알`, '크리쳐', 13_000)
    ],
    [taggedCreature]: [
      listing('1', `${taggedCreature} 알`, '크리쳐', 40_000),
      listing('2', '합성 여우[30Lv] 알', '크리쳐', 1_000)
    ],
    [possessiveEggCreature]: [listing('3', `${possessiveEggCreature}의 알`, '크리쳐', 7_000)],
    [eggTitle]: [listing('4', `${eggTitle} 알`, '칭호', 500)]
  }

  const { neople, searched } = auctionNeople((itemName, wordType) => {
    if (wordType === 'front') {
      return jsonResponse({ rows: frontRows[itemName] ?? [] })
    }

    return jsonResponse({ rows: [] })
  })

  const { saved, repository } = memoryPrices()

  await priceService(neople, repository, [
    listed(eggCreature, ['CREATURE']),
    listed(leveledEggCreature, ['CREATURE']),
    listed(taggedCreature, ['CREATURE']),
    listed(possessiveEggCreature, ['CREATURE']),
    listed(eggTitle, ['TITLE'])
  ]).refresh()

  assert.deepEqual(searched, [eggTitle])
  assert.deepEqual(saved.get(eggCreature), {
    itemName: eggCreature,
    itemId: 'a'.repeat(32),
    itemRarity: '에픽',
    unitPrice: 20_000,
    checkedAt
  })
  assert.deepEqual(saved.get(leveledEggCreature), {
    itemName: leveledEggCreature,
    itemId: 'f'.repeat(32),
    itemRarity: '레어',
    unitPrice: 13_000,
    checkedAt
  })
  assert.deepEqual(saved.get(taggedCreature), {
    itemName: taggedCreature,
    itemId: '1'.repeat(32),
    itemRarity: '레어',
    unitPrice: 40_000,
    checkedAt
  })
  assert.deepEqual(saved.get(possessiveEggCreature), {
    itemName: possessiveEggCreature,
    itemId: '3'.repeat(32),
    itemRarity: '레어',
    unitPrice: 7_000,
    checkedAt
  })
  assert.deepEqual(saved.get(eggTitle), {
    itemName: eggTitle,
    itemId: null,
    itemRarity: null,
    unitPrice: null,
    checkedAt
  })
})

test('2027 각성의 서 칭호와 오라는 상자별로 한 번씩 조회해 각 착용 이름에 가격을 저장한다', async () => {
  const titleBox = '2027 각성의 서 칭호 상자'
  const auraBox = '2027 각성의 서 오라 상자'
  const { neople, requested, frontRequested } = auctionNeople((itemName) => {
    const unitPrice = itemName === titleBox ? 500 : 700

    return jsonResponse({
      rows: [{ itemName, itemId: 'a'.repeat(32), itemRarity: '레어', unitPrice }]
    })
  })
  const { saved, repository } = memoryPrices()
  const service = priceService(neople, repository, [
    listed('2027 한계를 정복한 자', ['TITLE']),
    listed('극한을 꿰뚫은 자', ['AURA']),
    listed('극한을 돌파한 자', ['AURA'])
  ])

  await Promise.all([service.refresh(), service.refresh()])
  await service.refresh()

  assert.deepEqual(requested.toSorted(), [titleBox, auraBox].sort())
  assert.deepEqual(frontRequested, [])
  assert.equal(saved.get('2027 한계를 정복한 자')?.unitPrice, 500)
  assert.equal(saved.get('극한을 꿰뚫은 자')?.unitPrice, 700)
  assert.equal(saved.get('극한을 돌파한 자')?.unitPrice, 700)
})

test(SAVES_AURA_BOX_LISTING, async () => {
  const listing = (id: string, itemName: string, itemRarity: string, unitPrice: number) => {
    const itemId = id.repeat(32)

    return { itemId, itemName, itemRarity, itemTypeDetail: '오라 상자', unitPrice }
  }

  const matchRows: Record<string, unknown[]> = {
    [`${boxedAura} 오라 상자`]: [
      listing('a', `${boxedAura} 오라 상자`, '에픽', 60_000),
      listing('b', `${boxedAura} 오라 상자`, '레전더리', 55_000),
      listing('c', `${boxedAura} 오라 상자 패키지`, '에픽', 100)
    ],
    [`${packagedAura} 오라 상자`]: [listing('d', `${packagedAura} 오라 상자 패키지`, '에픽', 200)],
    [exactAura]: [listing('e', exactAura, '유니크', 70_000)],
    [`${boxTitle} 오라 상자`]: [listing('f', `${boxTitle} 오라 상자`, '에픽', 300)]
  }

  const { neople, requested, searched } = auctionNeople((itemName, wordType) => {
    if (wordType === 'front') {
      return jsonResponse({ rows: [] })
    }

    return jsonResponse({ rows: matchRows[itemName] ?? [] })
  })

  const { saved, repository } = memoryPrices()

  await priceService(neople, repository, [
    listed(boxedAura, ['AURA']),
    listed(packagedAura, ['AURA']),
    listed(exactAura, ['AURA']),
    listed(boxTitle, ['TITLE'])
  ]).refresh()

  assert.deepEqual(
    requested.toSorted(),
    [
      boxedAura,
      packagedAura,
      exactAura,
      boxTitle,
      `${boxedAura} 오라 상자`,
      `${packagedAura} 오라 상자`
    ].sort()
  )
  assert.deepEqual(searched.toSorted(), [packagedAura, boxTitle].sort())
  assert.deepEqual(saved.get(boxedAura), {
    itemName: boxedAura,
    itemId: 'b'.repeat(32),
    itemRarity: '레전더리',
    unitPrice: 55_000,
    checkedAt
  })
  assert.deepEqual(saved.get(packagedAura), {
    itemName: packagedAura,
    itemId: null,
    itemRarity: null,
    unitPrice: null,
    checkedAt
  })
  assert.deepEqual(saved.get(exactAura), {
    itemName: exactAura,
    itemId: 'e'.repeat(32),
    itemRarity: '유니크',
    unitPrice: 70_000,
    checkedAt
  })
  assert.deepEqual(saved.get(boxTitle), {
    itemName: boxTitle,
    itemId: null,
    itemRarity: null,
    unitPrice: null,
    checkedAt
  })
})

test(KEEPS_SAVED_PRICES_ON_FAILURE, async () => {
  const itemNames = [names.first, names.comma, names.unlisted]
  const { neople } = auctionNeople((itemName) => {
    if (itemName === names.unlisted) {
      return jsonResponse({ error: { code: 'API002' } }, 503)
    }

    return jsonResponse({
      rows: [{ itemId: 'a'.repeat(32), itemName, itemRarity: '유니크', unitPrice: 1_000 }]
    })
  })
  const { saved, repository } = memoryPrices()
  const service = priceService(
    neople,
    repository,
    itemNames.map((name) => listed(name))
  )

  await service.refresh()
  assert.deepEqual([...saved.keys()], [names.first, names.comma])
})

test('DB에서 읽은 가격과 매물 없음은 1시간 동안 재사용하고, 만료와 미조회만 갱신한다', async () => {
  const { saved, repository } = memoryPrices()
  let now = checkedAt.getTime()
  const requested: string[] = []
  const service = new AuctionPriceService(
    {
      ...repository,
      readTargets: async () => [
        { ...listed(names.first), checkedAt },
        { ...listed(names.unlisted), checkedAt },
        { ...listed(names.comma), checkedAt: saved.get(names.comma)?.checkedAt ?? null }
      ]
    },
    async (itemName) => {
      requested.push(itemName)

      return null
    },
    async () => null,
    async () => null,
    assert.fail,
    () => new Date(now)
  )

  now += 3_599_999
  await service.refresh()
  await service.refresh()
  assert.deepEqual(requested, [names.comma])
  now += 1
  await service.refresh()
  assert.deepEqual(requested, [names.comma, names.first, names.unlisted])
  assert.deepEqual(saved.get(names.unlisted)?.checkedAt, new Date(now))
  assert.equal(saved.get(names.unlisted)?.unitPrice, null)
})

test('겹치는 요청은 이름마다 한 번만 조회하고 요청 전체에서 동시에 여덟 개까지만 갱신한다', async () => {
  const targets = Array.from({ length: 20 }, (_, index) => listed(`합성 카드 ${index}`))
  const { saved, repository } = memoryPrices()
  const { gate, release } = deferred()
  const requested: string[] = []
  let active = 0
  let maximum = 0
  const service = new AuctionPriceService(
    { ...repository, readTargets: async () => targets },
    async (name) => {
      requested.push(name)
      active += 1
      maximum = Math.max(active, maximum)
      await gate
      active -= 1

      return { itemId: name, itemRarity: null, unitPrice: 100 }
    },
    async () => null,
    async () => null,
    assert.fail
  )
  const first = service.refresh(({ itemName }) => itemName === targets[0].itemName)
  const second = service.refresh()
  await setImmediate()
  assert.equal(requested.length, 8)
  release()
  await Promise.all([first, second])
  assert.equal(maximum, 8)
  assert.deepEqual(requested.toSorted(), targets.map(({ itemName }) => itemName).sort())
  assert.equal(saved.size, 20)
})

test('점검과 timeout은 저장된 가격과 확인 시각을 유지하고 1분 후 재시도한다', async () => {
  const previous = {
    itemName: names.first,
    itemId: 'a',
    itemRarity: null,
    unitPrice: 100,
    checkedAt
  }
  const { saved, repository } = memoryPrices()
  saved.set(names.first, previous)
  let attempts = 0
  let now = checkedAt.getTime() + 3_600_000
  const service = new AuctionPriceService(
    { ...repository, readTargets: async () => [{ ...listed(names.first), checkedAt }] },
    async () => {
      attempts += 1
      if (attempts === 1) {
        throw new NeopleRequestFailure('unavailable')
      }

      if (attempts === 2) {
        throw new NeopleRequestFailure('timeout')
      }

      return { itemId: 'b', itemRarity: null, unitPrice: 200 }
    },
    async () => null,
    async () => null,
    assert.fail,
    () => new Date(now)
  )

  for (const count of [1, 2]) {
    await service.refresh()
    now += 59_999
    await service.refresh()
    assert.equal(attempts, count)
    assert.deepEqual(saved.get(names.first), previous)
    now += 1
  }
  await service.refresh()
  assert.equal(saved.get(names.first)?.unitPrice, 200)
  assert.deepEqual(saved.get(names.first)?.checkedAt, new Date(now))
})

test('가격 조회가 길어지면 목록은 먼저 응답하고 뒤따른 요청이 같은 조회 결과를 받는다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { saved, repository } = memoryPrices()
  const { gate, release } = deferred()
  let attempts = 0
  const service = new AuctionPriceService(
    { ...repository, readTargets: async () => [listed(names.first)] },
    async () => {
      attempts += 1
      await gate

      return { itemId: 'a', itemRarity: null, unitPrice: 300 }
    },
    async () => null,
    async () => null,
    assert.fail
  )
  const first = service.refresh()
  await setImmediate()
  t.mock.timers.tick(1500)
  await first
  assert.equal(saved.size, 0)
  const second = service.refresh()
  await setImmediate()
  release()
  await second
  assert.equal(attempts, 1)
  assert.equal(saved.get(names.first)?.unitPrice, 300)
})

test('변형만 실패하면 1분 뒤 그 이름만 재시도하고, 기본 이름을 확인한 지 1시간이 되면 변형도 같이 갱신한다', async () => {
  const baseName = '합성 칭호'
  const variant = '합성 칭호[40Lv]'
  const { saved, repository } = memoryPrices()
  const requested: string[] = []
  let now = checkedAt.getTime()
  const service = new AuctionPriceService(
    {
      ...repository,
      readTargets: async () => [
        { ...listed(baseName, ['TITLE']), checkedAt: saved.get(baseName)?.checkedAt ?? null },
        {
          ...listed(variant, ['TITLE']),
          baseName,
          checkedAt: saved.get(variant)?.checkedAt ?? null
        }
      ]
    },
    async (name) => {
      requested.push(name)
      if (name === variant && now === checkedAt.getTime()) {
        throw new NeopleRequestFailure('timeout')
      }
      const unitPrice = name === variant ? 100 : 200

      return { itemId: name, itemRarity: null, unitPrice }
    },
    async () => null,
    async () => null,
    assert.fail,
    () => new Date(now)
  )

  await service.refresh()
  assert.deepEqual(requested, [baseName, variant])
  assert.equal(saved.get(baseName)?.unitPrice, 200)
  assert.equal(saved.has(variant), false)

  requested.length = 0
  now += 60_000
  await service.refresh()
  assert.deepEqual(requested, [variant])
  assert.equal(saved.get(variant)?.unitPrice, 100)

  requested.length = 0
  now = checkedAt.getTime() + 3_600_000
  await service.refresh()
  assert.deepEqual(requested, [baseName, variant])
  assert.deepEqual(saved.get(baseName)?.checkedAt, new Date(now))
  assert.deepEqual(saved.get(variant)?.checkedAt, new Date(now))
})

for (const stage of ['조회', '저장']) {
  test(`만료 1초 전에 시작한 변형 재시도가 ${stage} 중일 때 1시간이 지나 만료된 기본 이름과 함께 비교할 수 있다`, async () => {
    const baseName = '합성 칭호'
    const variant = '합성 칭호[40Lv]'
    const { saved, repository } = memoryPrices()
    const retry = deferred()
    const requested: string[] = []
    let now = checkedAt.getTime()
    const service = new AuctionPriceService(
      {
        readTargets: async () => [
          { ...listed(baseName, ['TITLE']), checkedAt: saved.get(baseName)?.checkedAt ?? null },
          {
            ...listed(variant, ['TITLE']),
            baseName,
            checkedAt: saved.get(variant)?.checkedAt ?? null
          }
        ],
        record: async (entry) => {
          if (entry.itemName === variant && stage === '저장') {
            await retry.gate
          }
          await repository.record(entry)
        }
      },
      async (name) => {
        requested.push(name)
        if (name === variant) {
          if (now === checkedAt.getTime()) {
            throw new NeopleRequestFailure('timeout')
          }

          if (stage === '조회') {
            await retry.gate
          }
        }
        const unitPrice = name === variant ? 100 : 200

        return { itemId: name, itemRarity: null, unitPrice }
      },
      async () => null,
      async () => null,
      assert.fail,
      () => new Date(now)
    )

    await service.refresh()
    assert.equal(saved.has(variant), false)
    requested.length = 0
    now += 3_599_000
    const first = service.refresh()
    await setImmediate()
    assert.deepEqual(requested, [variant])
    now += 1000
    const second = service.refresh()
    await setImmediate()
    retry.release()
    await Promise.all([first, second])

    const base = saved.get(baseName)
    const cheaper = saved.get(variant)
    assert.ok(base && cheaper)
    assert.ok(base.checkedAt.getTime() >= checkedAt.getTime() + 3_599_000)
    assert.equal(cheaper.unitPrice, 100)
    assert.ok(cheaper.checkedAt >= base.checkedAt)
    await service.refresh()
    assert.deepEqual(requested, [variant, baseName])
  })
}

test('변형 저장이 먼저 끝나면 기본 이름의 조회를 기다리는 다른 요청도 그 변형을 재사용한다', async () => {
  const baseName = '합성 칭호'
  const variant = '합성 칭호[40Lv]'
  const { saved, repository } = memoryPrices()
  const write = deferred()
  const requested: string[] = []
  let now = checkedAt.getTime()
  const service = new AuctionPriceService(
    {
      readTargets: async () => [
        listed(baseName, ['TITLE']),
        {
          ...listed(variant, ['TITLE']),
          baseName,
          checkedAt: saved.get(variant)?.checkedAt ?? null
        }
      ],
      record: async (entry) => {
        if (entry.itemName === baseName) {
          await write.gate
        }
        await repository.record(entry)
      }
    },
    async (name) => {
      requested.push(name)

      return { itemId: name, itemRarity: null, unitPrice: 100 }
    },
    async () => null,
    async () => null,
    assert.fail,
    () => new Date(now)
  )

  const first = service.refresh()
  await setImmediate()
  assert.deepEqual([...saved.keys()], [variant])
  now += 1
  const second = service.refresh()
  await setImmediate()
  write.release()
  await Promise.all([first, second])
  assert.deepEqual(requested, [baseName, variant])
  assert.deepEqual(saved.get(baseName)?.checkedAt, saved.get(variant)?.checkedAt)
})

test('다음 요청이 DB에서 이전 가격을 읽는 동안 저장이 끝나도 같은 이름을 다시 조회하지 않는다', async () => {
  const write = deferred()
  const read = deferred()
  const { saved, repository } = memoryPrices()
  let reads = 0
  let calls = 0
  const service = new AuctionPriceService(
    {
      readTargets: async () => {
        const current = saved.get(names.first)?.checkedAt ?? null
        reads += 1
        if (reads === 2) {
          await read.gate
        }

        return [{ ...listed(names.first), checkedAt: current }]
      },
      record: async (entry) => {
        await write.gate
        await repository.record(entry)
      }
    },
    async () => {
      calls += 1

      return { itemId: 'a', itemRarity: null, unitPrice: 100 }
    },
    async () => null,
    async () => null,
    assert.fail
  )

  const first = service.refresh()
  await setImmediate()
  const second = service.refresh()
  assert.equal(reads, 2)
  assert.equal(saved.size, 0)
  write.release()
  await first
  assert.equal(saved.get(names.first)?.unitPrice, 100)
  read.release()
  await second
  assert.equal(calls, 1)
})

for (const delayed of [false, true]) {
  const timing = delayed ? '응답 후' : '응답 전'
  test(`${timing} DB 저장 실패를 보고하고 그 이름만 1분 뒤 다시 갱신한다`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { saved, repository } = memoryPrices()
    const write = deferred()
    const requested: string[] = []
    let failures = 0
    let now = checkedAt.getTime()
    const service = new AuctionPriceService(
      {
        readTargets: async () =>
          [names.first, names.comma].map((name) => ({
            ...listed(name),
            checkedAt: saved.get(name)?.checkedAt ?? null
          })),
        record: async (entry) => {
          if (entry.itemName === names.first && now === checkedAt.getTime()) {
            if (delayed) {
              await write.gate
            }
            throw new Error('synthetic storage failure')
          }
          await repository.record(entry)
        }
      },
      async (itemName) => {
        requested.push(itemName)

        return { itemId: itemName, itemRarity: null, unitPrice: 300 }
      },
      async () => null,
      async () => null,
      () => {
        failures += 1
      },
      () => new Date(now)
    )

    const response = service.refresh()
    if (delayed) {
      await setImmediate()
      t.mock.timers.tick(1500)
      await response
      assert.equal(failures, 0)
      write.release()
      await setImmediate()
    }
    await response
    assert.equal(failures, 1)
    assert.deepEqual([...saved.keys()], [names.comma])
    now += 59_999
    await service.refresh()
    assert.deepEqual(requested, [names.first, names.comma])
    now += 1
    await service.refresh()
    assert.deepEqual(requested, [names.first, names.comma, names.first])
    assert.equal(saved.get(names.first)?.unitPrice, 300)
    assert.equal(failures, 1)
  })
}
