import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzePackage, comparePackageMarkets } from '@dfragon/lib/package-analysis'

const item = (itemId, quantity = 1) => ({ itemId, quantity })
const tradable = (marketId) => ({ kind: 'tradable', marketId })
const bound = (equivalentMarketId) => ({ kind: 'boundReward', equivalentMarketId })
const open = (itemId) => ({ kind: 'open', itemId, quantity: 1 })
const sell = (itemId, quantity = 1) => ({ kind: 'sell', itemId, quantity })
const exchange = (exchangeId, quantity = 1) => ({ kind: 'exchange', exchangeId, quantity })
const boxes = ['avatar', 'creature', 'title', 'aura', 'sera']
const definition = {
  packageId: '656',
  priceSera: 39_200,
  items: {
    656: { ...tradable('package'), contents: boxes.map((id) => item(id)) },
    avatar: tradable('avatar'),
    creature: tradable('creature'),
    title: { ...tradable('titleBox'), contents: [item('openedTitle')] },
    openedTitle: tradable('openedTitle'),
    aura: tradable('aura'),
    sera: tradable('sera'),
    coin: { kind: 'material' },
    premium: { kind: 'material' },
    card: tradable('card'),
    finalTitle: bound('similarTitle'),
    finalCreature: bound('similarCreature')
  },
  rewards: [
    ...[1, 2, 2, 2, 2, 2, 3, 3, 3].map((quantity, index) => ({
      purchase: index + 2,
      items: [item('premium', quantity)]
    })),
    { purchase: 9, items: [item('finalTitle')] },
    { purchase: 10, items: [item('finalCreature')] },
    { purchase: 11, repeatFromHere: true, items: [item('premium')] }
  ],
  exchanges: {
    avatar: { cost: item('avatar'), reward: item('coin', 4) },
    creature: { cost: item('creature'), reward: item('coin', 4) },
    title: { cost: item('title'), reward: item('coin', 3) },
    aura: { cost: item('aura'), reward: item('coin', 3) },
    sera: { cost: item('sera'), reward: item('coin', 2) },
    card: { cost: item('coin', 2), reward: item('card') },
    premiumCard: { cost: item('premium', 2), reward: item('card'), limit: 50 }
  }
}

const prices = (lowestListingGold, recentSaleGold) => ({ lowestListingGold, recentSaleGold })
const market = {
  fetchedAt: '2026-12-01T00:00:00Z',
  prices: {
    package: prices(100_000_000, 90_000_000),
    card: prices(1_000_000, 800_000),
    avatar: prices(10, 20),
    creature: prices(20, 30),
    titleBox: prices(30, 40),
    aura: prices(40, 50),
    sera: prices(100, 200),
    openedTitle: prices(50, 60),
    similarTitle: prices(1, 200_000_000),
    similarCreature: prices(2, 100_000_000)
  }
}
const whole = { id: 'whole', actions: [sell('656')] }
const coins = [open('656'), ...boxes.map((id) => exchange(id))]
const cards = [
  ...coins,
  exchange('card', 'all'),
  exchange('premiumCard', 'all'),
  sell('card', 'all')
]
const options = {
  discountBps: 1000,
  auctionFeeBps: 500,
  wonPerMillionGold: 300,
  scenarios: [whole]
}

function rounds(actions, settings = {}) {
  const result = analyzePackage(definition, market, {
    ...options,
    scenarios: [{ id: 'route', actions }],
    ...settings
  })

  return result.scenarios[0].rounds
}

test('656 패키지의 누적 세라와 8~11회차 프리미엄 코인을 계산한다', () => {
  const purchases = rounds(whole.actions, { purchases: 12 })
  assert.equal(purchases[0].totalSera, 39_200)
  assert.equal(purchases[9].totalSera, 392_000)
  assert.deepEqual(
    purchases.slice(7).map(({ held }) => held.find(({ itemId }) => itemId === 'premium').quantity),
    [14, 17, 20, 21, 22]
  )
})

test('상자 5종에서 16코인으로 카드 8장을 얻고 10회차에는 기본 80장과 주또주 10장을 판다', () => {
  assert.deepEqual(rounds(coins)[0].held, [item('coin', 16)])
  const basic = rounds([...coins, exchange('card', 'all'), sell('card', 'all')])
  assert.deepEqual(basic[0].sold, [item('card', 8)])
  assert.deepEqual(basic[9].sold, [item('card', 80)])

  const all = rounds(cards)
  assert.deepEqual(all[2].sold, [item('card', 25)])
  assert.deepEqual(all[9].sold, [item('card', 90)])
  assert.equal(all[9].listing.netGold, 85_500_000)
  assert.equal(all[9].recentSale.netGold, 68_400_000)
  assert.equal(all[9].listing.listPrice.burdenWon, 366_350)
  assert.equal(all[9].listing.listPrice.additionalBurdenWon, 36_350)
  assert.equal(all[9].listing.discounted.additionalBurdenWon, 32_430)
})

test('통판매 1~10회차의 정가와 할인 결제액, 회수 지표, 부담액을 구분한다', () => {
  const purchases = rounds(whole.actions)
  assert.equal(purchases.length, 10)
  const first = purchases[0].listing
  assert.equal(first.netGold, 95_000_000)
  assert.equal(first.goldPerTenThousandSera, 24_234_694)
  assert.deepEqual(first.listPrice, {
    paymentWon: 39_200,
    wonPerMillionGold: 413,
    recoveryBps: 7270,
    burdenWon: 10_700,
    additionalBurdenWon: 10_700,
    savingsAllWon: -10_700,
    savingsNeededWon: -10_700
  })
  assert.deepEqual(first.discounted, {
    paymentWon: 35_280,
    wonPerMillionGold: 371,
    recoveryBps: 8078,
    burdenWon: 6780,
    additionalBurdenWon: 6780,
    savingsAllWon: -6780,
    savingsNeededWon: -6780
  })
  assert.deepEqual(
    purchases.map((round) => round.listing.discounted.burdenWon),
    [6780, 13560, 20340, 27120, 33900, 40680, 47460, 54240, 61020, 67800]
  )
})

test('상자 분리 판매, 개봉 결과 판매와 일부 보유를 구분한다', () => {
  const split = rounds([open('656'), ...boxes.map((id) => sell(id))])
  assert.equal(split[0].listing.netGold, 190)
  const partial = rounds([open('656'), open('title'), sell('openedTitle'), sell('aura')])
  assert.equal(partial[0].listing.netGold, 85)
  assert.deepEqual(partial[0].held, [item('avatar'), item('creature'), item('sera')])
  const delayed = rounds([{ ...sell('656', 2), purchase: 2 }])
  assert.equal(delayed[0].listing.netGold, 0)
  assert.equal(delayed[1].listing.discounted.additionalBurdenWon, -21_720)
})

test('귀속 보상의 최근 거래가에서 이미 보유한 칭호를 빼도 판매액은 같다', () => {
  const { scenarios } = analyzePackage(definition, market, {
    ...options,
    scenarios: [whole, { ...whole, id: 'owned', ownedRewardIds: ['finalTitle'] }]
  })
  const all = scenarios[0].rounds[9]
  const owned = scenarios[1].rounds[9]
  assert.equal(all.replacementNeededGold, 300_000_000)
  assert.equal(owned.replacementAllGold, 300_000_000)
  assert.equal(owned.replacementNeededGold, 100_000_000)
  assert.equal(owned.listing.netGold, 950_000_000)
  assert.equal(owned.listing.netGold, all.listing.netGold)
  assert.equal(owned.listing.discounted.savingsAllWon, 22_200)
  assert.equal(owned.listing.discounted.savingsNeededWon, -37_800)
  assert.throws(() => rounds([{ ...sell('finalTitle'), purchase: 9 }]), /허용되지/)
})

test('교환 단가에 못 미치는 잔액은 다음 회차에 합쳐 쓴다', () => {
  const purchases = rounds([
    open('656'),
    exchange('title'),
    exchange('card'),
    exchange('card', 'all')
  ])
  assert.ok(purchases[0].held.some(({ itemId, quantity }) => itemId === 'coin' && quantity === 1))
  assert.ok(purchases[1].held.some(({ itemId, quantity }) => itemId === 'card' && quantity === 3))
})

test('상자 중복 소비와 이전 회차를 합쳐 교환 한도를 넘긴 경우를 거절한다', () => {
  assert.throws(() => rounds([open('656'), sell('title'), exchange('title')]), /보유 수량/)
  assert.throws(() => rounds([open('656'), exchange('title'), sell('title', 'all')]), /이미 소비/)
  assert.throws(() => rounds([open('656'), open('title'), sell('title')]), /보유 수량/)
  assert.throws(() => rounds([sell('656'), open('656')]), /보유 수량/)
  const trade = [exchange('premiumCard', 'all')]
  assert.deepEqual(
    rounds(trade, { purchases: 90 })[89].held.filter(({ itemId }) => itemId === 'card'),
    [item('card', 50)]
  )
  assert.throws(() => rounds(trade, { purchases: 92 }), /교환 횟수/)
})

test('필수 가격이 없으면 해당 기준만 합계를 비우고 확인된 0골드는 유지한다', () => {
  const split = { id: 'split', actions: [open('656'), sell('avatar'), sell('creature')] }
  const { scenarios } = analyzePackage(
    definition,
    {
      ...market,
      prices: { avatar: prices(100, 100), creature: prices(null, 100), package: prices(0, null) }
    },
    { ...options, scenarios: [split, whole] }
  )
  const first = scenarios[0].rounds[0]
  assert.equal(first.listing.netGold, null)
  assert.equal(first.listing.listPrice.burdenWon, null)
  assert.equal(first.recentSale.netGold, 190)
  const last = scenarios[1].rounds[9]
  assert.equal(last.listing.netGold, 0)
  assert.equal(last.listing.listPrice.wonPerMillionGold, null)
  assert.equal(last.listing.listPrice.recoveryBps, 0)
  assert.equal(last.listing.listPrice.burdenWon, 392_000)
  assert.equal(last.replacementAllGold, null)
  assert.equal(last.listing.listPrice.savingsAllWon, null)
  assert.equal(last.recentSale.netGold, null)
})

test('발행 스냅샷을 JSON으로 옮겨도 최신 시세만으로 증감을 계산한다', () => {
  const published = analyzePackage(definition, market, options)
  const saved = JSON.parse(JSON.stringify(published))
  const latest = {
    fetchedAt: '2026-12-02T00:00:00Z',
    prices: { package: prices(110_000_000, null) }
  }
  const { current, changes } = comparePackageMarkets(saved, latest)
  assert.deepEqual(current, analyzePackage(definition, latest, options))
  assert.deepEqual(saved, published)
  const last = changes[0].rounds[9]
  assert.equal(last.listing.netGold, 95_000_000)
  assert.equal(last.listing.discounted.burdenWon, -28_500)
  assert.equal(last.listing.listPrice.additionalBurdenWon, -2850)
  assert.equal(last.recentSale.netGold, null)
  assert.equal(last.replacementNeededGold, null)
})

test('분석에 쓴 원본을 수정해도 발행 시점의 시세와 계산 조건을 유지한다', () => {
  const inputs = structuredClone({ definition, market, options })
  const published = analyzePackage(inputs.definition, inputs.market, inputs.options)
  inputs.definition.items['656'].marketId = 'card'
  inputs.market.prices.package.lowestListingGold = 0
  inputs.options.discountBps = 0
  inputs.options.scenarios[0].actions.length = 0

  assert.equal(published.market.prices.package.lowestListingGold, 100_000_000)
  assert.equal(published.options.discountBps, 1000)
  const { changes } = comparePackageMarkets(published, market)
  assert.equal(changes[0].rounds[9].listing.discounted.burdenWon, 0)
})

test('거래 중앙값의 반 골드와 큰 금액을 정수로 계산하고 잘못된 입력은 거절한다', () => {
  const large = { ...market, prices: { package: prices(8_000_000_000_001, 1.5) } }
  const { scenarios } = analyzePackage(definition, large, options)
  assert.equal(scenarios[0].rounds[0].listing.netGold, 7_600_000_000_000)
  assert.equal(scenarios[0].rounds[9].recentSale.netGold, 19)
  assert.throws(() => rounds([sell('656', -1)]), RangeError)
  assert.throws(() => rounds([sell('656', 0.5)]), RangeError)
  assert.throws(() => rounds([], { discountBps: 10_001 }), RangeError)
  assert.throws(() => rounds([], { auctionFeeBps: -1 }), RangeError)
})
