import type { PackageAction, PackageDefinition } from '@dfragon/lib/package-analysis'
import type { BlogPost } from './index'
import type { PackageArticle, PackageItemData } from './package-analysis'

const prices = {
  bundle: {
    marketId: 'e974d2eac46f0c8b23b83d4da389fa57',
    name: '숲속의 유랑악단 패키지',
    lowest: 32_888_888,
    sold: 33_000_000
  },
  avatar: {
    marketId: '702d33e99edb55d23cac4c9970ef44ee',
    name: '숲속의 유랑악단 아바타 풀세트 상자',
    lowest: 9_080_000,
    sold: 8_663_971
  },
  title: {
    marketId: '329338e9ac307d34de71a48b314b19a0',
    name: '숲속의 유랑악단 칭호 상자',
    lowest: 6_665_555,
    sold: 6_189_944
  },
  creature: {
    marketId: 'a295bdbb26984dcb946eb3a3044dcfe5',
    name: '숲속의 유랑악단 크리쳐 상자',
    lowest: 8_570_000,
    sold: 8_599_450
  },
  aura: {
    marketId: '33776306aa3fa6fead55ced8656be444',
    name: '숲속의 유랑악단 오라 상자',
    lowest: 6_700_000,
    sold: 6_320_000
  },
  sera: {
    marketId: 'b971992f2529a494215fdf9368cfa0dd',
    name: '숲속의 유랑악단 세라 상자',
    lowest: 4_388_888,
    sold: 4_300_000
  },
  card: {
    marketId: 'b62cd7a12de35f28cc1332b1ef609eb8',
    name: '실반 멜로디 카드',
    lowest: 4_328_888,
    sold: 4_348_840
  },
  finalTitle: {
    marketId: '41914178e78f02589b8e2760788a9da8',
    name: '종이달 오르골 칭호 선택 상자',
    sold: 36_000_000
  },
  finalCreature: {
    marketId: '3e4f1a4b2bc623c582b9845e0bcc9033',
    name: '플로럴 스태그 플래티넘 크리쳐 알 선택 상자',
    sold: 33_445_000
  }
}

const boxes = ['avatar', 'title', 'creature', 'aura', 'sera'] as const
const coins = { avatar: 4, title: 3, creature: 4, aura: 3, sera: 2 }
const contents = boxes.map((itemId) => ({ itemId, quantity: 1 }))
const boxTrades = Object.fromEntries(
  boxes.map((itemId) => [
    itemId,
    { cost: { itemId, quantity: 1 }, reward: { itemId: 'coin', quantity: coins[itemId] } }
  ])
)

const bonuses = [
  { name: '계정귀속 찬란한 엠블렘 2개 선택 상자', quantity: 1 },
  { name: '숲속의 유랑악단 무기 아바타 상자', quantity: 2 },
  { name: '숲속의 유랑악단 아바타 풀세트 상자[E/F타입]', quantity: 2 },
  { name: '숲속의 유랑악단 오라 상자', quantity: 2 },
  { name: '숲속의 유랑악단 데미지 폰트 선택 상자', quantity: 2 },
  { name: '애니멀라이즈 언더웨어 아바타 세트 상자', quantity: 2 },
  { name: '교환불가 레어 무기 클론 아바타 선택 상자', quantity: 3 },
  { name: '종이달 오르골 칭호 선택 상자', quantity: 3 },
  { name: '실반 소네트 페어리 크리쳐 선택 상자', quantity: 3 }
]

const premiumRewards = bonuses.map(({ quantity }, index) => {
  const purchase = index + 2

  return { purchase, items: [{ itemId: 'premium', quantity }] }
})

const definition: PackageDefinition = {
  packageId: 'bundle',
  priceSera: 39_200,
  items: {
    bundle: { kind: 'tradable', marketId: prices.bundle.marketId, contents },
    avatar: { kind: 'tradable', marketId: prices.avatar.marketId },
    title: { kind: 'tradable', marketId: prices.title.marketId },
    creature: { kind: 'tradable', marketId: prices.creature.marketId },
    aura: { kind: 'tradable', marketId: prices.aura.marketId },
    sera: { kind: 'tradable', marketId: prices.sera.marketId },
    card: { kind: 'tradable', marketId: prices.card.marketId },
    coin: { kind: 'material' },
    premium: { kind: 'material' },
    finalTitle: { kind: 'boundReward', equivalentMarketId: prices.finalTitle.marketId },
    finalCreature: { kind: 'boundReward', equivalentMarketId: prices.finalCreature.marketId }
  },
  rewards: [
    ...premiumRewards,
    { purchase: 9, items: [{ itemId: 'finalTitle', quantity: 1 }] },
    { purchase: 10, items: [{ itemId: 'finalCreature', quantity: 1 }] },
    { purchase: 11, repeatFromHere: true, items: [{ itemId: 'premium', quantity: 1 }] }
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

const iconRoot = 'https://bbscdn.df.nexon.com/pg/forestbandpkg/img/'
const bundle: PackageItemData = {
  name: prices.bundle.name,
  iconUrl: iconRoot + 'ico_pkg.png',
  typeDetail: '패키지',
  status: [
    { name: '판매가', value: '39,200세라' },
    { name: '판매 종료', value: '2026-12-31 점검 전' },
    { name: '첫 구매', value: '플로럴 스태그 크리쳐 확정 변경권' }
  ]
}

const card: PackageItemData = {
  name: prices.card.name,
  iconUrl: iconRoot + 'ico_draw_00.png',
  typeDetail: '카드',
  status: [
    { name: '패키지 코인', value: '2개' },
    { name: '프리미엄 코인', value: '2개, 계정당 50회' }
  ]
}

const coin: PackageItemData = {
  name: '숲속의 유랑악단 패키지 코인',
  iconUrl: iconRoot + 'ico_cs_00.png',
  typeDetail: '코인',
  status: [
    { name: '상자 5종 교환', value: '16개' },
    { name: '거래', value: '계정귀속' }
  ]
}

function box(id: (typeof boxes)[number], label: string, iconUrl: string, content: string) {
  const item: PackageItemData = {
    name: prices[id].name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '구성품', value: content },
      { name: '패키지 코인', value: coins[id] + '개' }
    ]
  }

  return { ...prices[id], label, item }
}

const avatar = box(
  'avatar',
  '아바타 상자',
  'https://bbscdn.df.nexon.com/inpage/pkg_icon/ico_ava.png',
  '아바타 9부위'
)

const market = [
  { ...prices.bundle, label: '패키지', item: bundle },
  avatar,
  box('title', '칭호 상자', iconRoot + 'ico_tit.png', '칭호 2종 중 1종'),
  box('creature', '크리쳐 상자', iconRoot + 'ico_cre.png', '크리쳐 알 또는 선택 상자'),
  box('aura', '오라 상자', iconRoot + 'ico_aura.png', '오라 2종 중 1종'),
  box('sera', '세라 상자', iconRoot + 'ico_cera.png', '소켓 생성기, 계약, 변경권'),
  { ...prices.card, label: prices.card.name, item: card }
]

const open: PackageAction = { kind: 'open', itemId: 'bundle', quantity: 1 }
const sellBoxes = contents.map<PackageAction>((item) => ({ kind: 'sell', ...item }))
const tradeBoxes = boxes.map<PackageAction>((exchangeId) => ({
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

const routes: PackageArticle['routes'] = [
  {
    value: 'whole',
    label: '통판매',
    item: bundle,
    actions: [{ kind: 'sell', itemId: 'bundle', quantity: 1 }]
  },
  { value: 'split', label: '상자 분리 판매', item: avatar.item, actions: [open, ...sellBoxes] },
  {
    value: 'exchange',
    label: '코인 교환',
    item: coin,
    actions: [...exchange, { kind: 'sell', itemId: 'card', quantity: 'all' }]
  },
  {
    value: 'keep',
    label: '카드 10장 보유',
    item: card,
    actions: [...exchange, { kind: 'sell', itemId: 'card', quantity: 8 }]
  }
]

const bonusBoxes = bonuses.map(({ name: reward, quantity }, index) => {
  const name = '숲속의 유랑악단 주고 또주고 상자 No.' + (index + 1)
  const iconUrl = iconRoot + 'ico_bonus_0' + (index + 1) + '.png'
  const purchaseCount = index + 2 + '개'
  const coinCount = quantity + '개'

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '구매 수량', value: purchaseCount },
      { name: '보상', value: reward },
      { name: '프리미엄 코인', value: coinCount },
      { name: '거래', value: '계정귀속' }
    ]
  }
})

const analysis: PackageArticle = {
  revision: '2026-12-27.1',
  // 점검 시작 시각이 공지되기 전까지는 구성품 삭제 시각에 과거 분석으로 전환한다.
  saleEndsAt: '2026-12-31T06:00:00+09:00',
  fetchedAt: '2026-12-27T20:56:24.248+09:00',
  definition,
  tiers: [{ discount: 6, limit: 200_000 }],
  rate: 1_000,
  fee: 3,
  defaultRoute: 'exchange',
  routes,
  market,
  rewards: [
    { id: 'finalTitle', label: '종이달 오르골', item: bonusBoxes[7], gold: prices.finalTitle.sold },
    {
      id: 'finalCreature',
      label: '실반 소네트 페어리',
      item: bonusBoxes[8],
      gold: prices.finalCreature.sold
    }
  ],
  purchaseItems: [bundle, ...bonusBoxes]
}

export const forestBandPost: BlogPost = {
  slug: 'forest-band',
  published: true,
  publishedAt: analysis.fetchedAt,
  title: '숲속의 유랑악단 패키지 주또주 분석',
  lead: '39,200세라 × 10개, 2026년 12월 31일 점검 전까지',
  sections: [
    {
      id: 'cards',
      title: '실반 멜로디 카드 90장을 팔면',
      body: (
        <>
          <p>
            세라샵에서 패키지 10개를 사면 상자 5종을 패키지 코인 160개로 바꿔 카드 80장을 얻습니다.
            주또주 프리미엄 코인 20개로 카드 10장을 더 교환해 모두 팔면 최저 등록가 기준으로 수수료
            3%를 뺀 377,911,922골드를 회수합니다.
          </p>
          <p>
            상품권으로 월 20만 원까지 6% 할인받으면 실결제액은 38만 원입니다. 100만 골드를
            1,000원으로 잡으면 10개 구매에 드는 실질 부담액은 2,088원입니다.
          </p>
          <p>
            통판매와 상자 분리 판매는 프리미엄 코인 20개를 남깁니다. 이 코인도 카드 10장으로 바꿔
            팔면 최저 등록가 기준으로는 상자 분리 판매가, 최근 거래가 기준으로는 카드 90장 판매가
            가장 많은 골드를 돌려줍니다. 최근 거래가는 아이템별로 최근 7일 이내 거래 중 최신
            30건까지의 단가 중앙값입니다.
          </p>
        </>
      )
    },
    {
      id: 'equivalents',
      title: '9회차 칭호와 10회차 크리쳐',
      body: (
        <>
          <p>
            최근 거래가는 {prices.finalTitle.name}가 8건 기준 36,000,000골드,{' '}
            {prices.finalCreature.name}가 30건 기준 33,445,000골드입니다. 두 보상이 모두 필요하면
            대체 가치는 69,445,000골드입니다. 귀속 보상은 판매 수입에서 뺐습니다.
          </p>
          <p>
            첫 구매 변경권은 부화한 페이퍼 폭스나 페이퍼 래빗에만 쓸 수 있습니다. 8회차 레어 무기
            클론 아바타는 거래 가능한 상품과 교환, 해체 조건이 달라 두 보상 모두 대체 가치에서
            뺐습니다.
          </p>
        </>
      )
    }
  ],
  analysis
}
