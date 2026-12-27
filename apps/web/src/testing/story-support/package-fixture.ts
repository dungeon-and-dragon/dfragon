import type { PackageAction, PackageDefinition } from '@dfragon/lib/package-analysis'
import type { BlogPost, PackageArticle, PackageItemData } from '#entities/blog'
import { itemIconUrl } from '#entities/character'

const boxIds = ['avatar', 'title', 'creature', 'aura', 'sera'] as const
const priceIds = ['bundle', ...boxIds, 'card'] as const
type PriceId = (typeof priceIds)[number]
type Prices = Record<PriceId, number>
const routeOptions = [
  { value: 'whole', label: '통판매' },
  { value: 'split', label: '상자 분리 판매' },
  { value: 'exchange', label: '코인 교환' },
  { value: 'keep', label: '카드 10장 보유' }
] as const

type Route = (typeof routeOptions)[number]['value']

const lowest: Prices = {
  bundle: 30_500_000,
  avatar: 12_500_000,
  title: 8_200_000,
  creature: 6_300_000,
  aura: 4_100_000,
  sera: 2_100_000,
  card: 3_850_000
}

const sold: Prices = {
  bundle: 30_000_000,
  avatar: 12_000_000,
  title: 8_000_000,
  creature: 6_000_000,
  aura: 4_000_000,
  sera: 2_000_000,
  card: 3_800_000
}

export const latest: Prices = {
  ...lowest,
  avatar: 12_100_000,
  aura: 4_000_000,
  card: 3_900_000
}

const contents = boxIds.map((itemId) => ({ itemId, quantity: 1 }))
const premiumCoins = [1, 2, 2, 2, 2, 2, 3, 3, 3]
const premiums = premiumCoins.map((quantity, index) => {
  const purchase = index + 2

  return { purchase, items: [{ itemId: 'premium', quantity }] }
})

const boxCoins = { avatar: 4, title: 3, creature: 4, aura: 3, sera: 2 }
const boxTrades = Object.fromEntries(
  boxIds.map((itemId) => {
    const cost = { itemId, quantity: 1 }
    const reward = { itemId: 'coin', quantity: boxCoins[itemId] }

    return [itemId, { cost, reward }]
  })
)

const definition: PackageDefinition = {
  packageId: 'bundle',
  priceSera: 39_200,
  items: {
    bundle: { kind: 'tradable', marketId: 'bundle', contents },
    avatar: { kind: 'tradable', marketId: 'avatar' },
    title: { kind: 'tradable', marketId: 'title' },
    creature: { kind: 'tradable', marketId: 'creature' },
    aura: { kind: 'tradable', marketId: 'aura' },
    sera: { kind: 'tradable', marketId: 'sera' },
    card: { kind: 'tradable', marketId: 'card' },
    coin: { kind: 'material' },
    premium: { kind: 'material' },
    finalTitle: { kind: 'boundReward', equivalentMarketId: 'finalTitle' },
    finalCreature: { kind: 'boundReward', equivalentMarketId: 'finalCreature' }
  },
  rewards: [
    ...premiums,
    { purchase: 9, items: [{ itemId: 'finalTitle', quantity: 1 }] },
    { purchase: 10, items: [{ itemId: 'finalCreature', quantity: 1 }] }
  ],
  exchanges: {
    ...boxTrades,
    card: { cost: { itemId: 'coin', quantity: 2 }, reward: { itemId: 'card', quantity: 1 } },
    bonus: {
      cost: { itemId: 'premium', quantity: 2 },
      reward: { itemId: 'card', quantity: 1 },
      limit: 50
    }
  }
}

const open: PackageAction = { kind: 'open', itemId: 'bundle', quantity: 1 }
const sellBoxes = boxIds.map<PackageAction>((itemId) => ({ kind: 'sell', itemId, quantity: 1 }))
const tradeBoxes = boxIds.map<PackageAction>((exchangeId) => ({
  kind: 'exchange',
  exchangeId,
  quantity: 1
}))
const exchange: PackageAction[] = [
  open,
  ...tradeBoxes,
  { kind: 'exchange', exchangeId: 'card', quantity: 'all' },
  { kind: 'exchange', exchangeId: 'bonus', quantity: 'all' }
]
const actions: Record<Route, PackageAction[]> = {
  whole: [{ kind: 'sell', itemId: 'bundle', quantity: 1 }],
  split: [open, ...sellBoxes],
  exchange: [...exchange, { kind: 'sell', itemId: 'card', quantity: 'all' }],
  keep: [...exchange, { kind: 'sell', itemId: 'card', quantity: 8 }]
}

const ICON_ROOT = 'https://bbscdn.df.nexon.com/pg/forestbandpkg/img/'

const SALE_END = '2026-12-31 06:00'
const BUNDLE_ICON = ICON_ROOT + 'ico_pkg.png'
const CARD_ICON = ICON_ROOT + 'ico_draw_00.png'
const COIN_ICON = ICON_ROOT + 'ico_cs_00.png'

const bundle: PackageItemData = {
  name: '숲속의 유랑악단 패키지',
  iconUrl: BUNDLE_ICON,
  typeDetail: '패키지',
  status: [
    { name: '판매가', value: '39,200세라' },
    { name: '구성품', value: '상자 5종' },
    { name: '판매 종료', value: SALE_END }
  ]
}

function box(label: string, iconUrl: string, contents: string, coins: number): PackageItemData {
  const name = '숲속의 유랑악단 ' + label + ' 상자'
  const coinCount = coins + '개'

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '거래', value: '교환가능' },
      { name: '구성품', value: contents },
      { name: '패키지 코인', value: coinCount },
      { name: '삭제 일시', value: SALE_END }
    ]
  }
}

const avatar = box(
  '아바타 풀세트',
  'https://bbscdn.df.nexon.com/inpage/pkg_icon/ico_ava.png',
  '아바타 9부위',
  boxCoins.avatar
)
const title = box('칭호', ICON_ROOT + 'ico_tit.png', '칭호 2종 중 1종', boxCoins.title)
const creature = box(
  '크리쳐',
  ICON_ROOT + 'ico_cre.png',
  '크리쳐 알 또는 선택 상자',
  boxCoins.creature
)
const aura = box('오라', ICON_ROOT + 'ico_aura.png', '오라 2종 중 1종', boxCoins.aura)
const sera = box('세라', ICON_ROOT + 'ico_cera.png', '소켓 생성기, 계약, 변경권', boxCoins.sera)

const boxes = { avatar, title, creature, aura, sera }

const card: PackageItemData = {
  name: '실반 멜로디 카드',
  iconUrl: CARD_ICON,
  typeDetail: '카드',
  status: [
    { name: '거래', value: '교환가능' },
    { name: '사용처', value: '실반 하모니 박스' },
    { name: '필요 패키지 코인', value: '2개' },
    { name: '삭제 일시', value: SALE_END }
  ]
}

const coin: PackageItemData = {
  name: '숲속의 유랑악단 패키지 코인',
  iconUrl: COIN_ICON,
  typeDetail: '코인',
  status: [
    { name: '거래', value: '계정귀속' },
    { name: '교환처', value: '실반 소네트 페어리 상점' },
    { name: '삭제 일시', value: SALE_END }
  ]
}

const bonuses = [
  '찬란한 엠블렘 2개 선택 상자',
  '무기 아바타 상자',
  '아바타 풀세트 상자 [E/F타입]',
  '오라 상자',
  '데미지 폰트 선택 상자',
  '언더웨어 아바타 세트 상자',
  '레어 무기 클론 아바타 선택 상자',
  '종이달 오르골 칭호 선택 상자',
  '실반 소네트 페어리 크리쳐 선택 상자'
]

const bonusBoxes = bonuses.map((reward, index) => {
  const coins = premiumCoins[index]
  const number = index + 1
  const name = '숲속의 유랑악단 주고 또주고 상자 No.' + number
  const iconUrl = ICON_ROOT + 'ico_bonus_0' + number + '.png'
  const purchaseCount = index + 2 + '개'
  const coinCount = coins + '개'

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '거래', value: '계정귀속' },
      { name: '구매 수량', value: purchaseCount },
      { name: '보상', value: reward },
      { name: '프리미엄 코인', value: coinCount }
    ]
  }
})

const purchaseItems = [bundle, ...bonusBoxes]

const titleIcon = itemIconUrl('1c2ffe9906955ae738e416f032bb2914')

const titleReward: PackageItemData = {
  name: '종이달 오르골[30Lv]',
  iconUrl: titleIcon,
  typeDetail: '칭호',
  rarity: '레어',
  availableLevel: 1,
  status: [
    { name: '공격력 증폭', value: '+20%' },
    { name: '버프력 증폭', value: '+2%' },
    { name: '모든 속성 강화', value: '+10' },
    { name: '30레벨 액티브 스킬 공격력', value: '+15%' }
  ]
}

const creatureIcon = itemIconUrl('caec92a4c22341c2a46b18e9f4cbb763')

const creatureReward: PackageItemData = {
  name: '실반 소네트 페어리[30Lv]',
  iconUrl: creatureIcon,
  typeDetail: '크리쳐',
  rarity: '레어',
  availableLevel: 1,
  status: [
    { name: '공격력 증폭', value: '+40%' },
    { name: '버프력 증폭', value: '+10%' },
    { name: '모든 속성 강화', value: '+40' },
    { name: '30레벨 액티브 스킬 공격력', value: '+15%' }
  ]
}

const items = {
  bundle: { item: bundle, label: '패키지' },
  avatar: { item: boxes.avatar, label: '아바타 상자' },
  title: { item: boxes.title, label: '칭호 상자' },
  creature: { item: boxes.creature, label: '크리쳐 상자' },
  aura: { item: boxes.aura, label: '오라 상자' },
  sera: { item: boxes.sera, label: '세라 상자' },
  card: { item: card, label: '실반 멜로디 카드' }
}
const routeItems = { whole: bundle, split: boxes.avatar, exchange: coin, keep: card }

const routes = routeOptions.map(({ value, label }) => ({
  value,
  label,
  item: routeItems[value],
  actions: actions[value]
}))

const market = priceIds.map((marketId) => ({
  marketId,
  ...items[marketId],
  lowest: lowest[marketId],
  sold: sold[marketId]
}))

export const analysis: PackageArticle = {
  revision: 'example-1',
  saleEndsAt: '2099-12-31T06:00:00+09:00',
  fetchedAt: '2026-12-24T12:00:00+09:00',
  definition,
  tiers: [{ discount: 7, limit: 150_000 }],
  rate: 720,
  fee: 5,
  defaultRoute: 'exchange',
  routes,
  market,
  rewards: [
    { id: 'finalTitle', item: titleReward, label: '종이달 오르골', gold: 14_500_000 },
    { id: 'finalCreature', item: creatureReward, label: '실반 소네트 페어리', gold: 8_500_000 }
  ],
  purchaseItems
}

export const packagePost: BlogPost = {
  slug: 'forest-band',
  published: true,
  publishedAt: analysis.fetchedAt,
  title: '숲속의 유랑악단 패키지 주또주 분석',
  lead: '39,200세라 × 10개',
  sections: [],
  analysis
}

export const checkedAt = '2026-12-27T06:00:00.000Z'
const snapshotPrices = Object.fromEntries(
  priceIds.map((id) => [id, { lowestListingGold: latest[id], recentSaleGold: sold[id] }])
)

export const latestSnapshot = { fetchedAt: checkedAt, prices: snapshotPrices }

const prices = Object.fromEntries(
  priceIds.map((id) => [
    id,
    {
      listing: { status: 'ok', unitPrice: latest[id], checkedAt },
      sales: {
        status: 'ok',
        medianUnitPrice: sold[id],
        checkedAt,
        sampleCount: 3,
        lastSoldAt: checkedAt
      }
    }
  ])
)

export const packagePrices = { slug: packagePost.slug, revision: analysis.revision, prices }
