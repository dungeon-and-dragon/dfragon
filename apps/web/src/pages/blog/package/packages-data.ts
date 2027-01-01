import {
  AWAKENING,
  type PackageDefinition,
  type PackageAction
} from '@dfragon/lib/package-analysis'
import { formatNumber } from '@dfragon/lib/number-format'
import { forestBandAnalysis, type PackageItemData } from '#entities/blog'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'
import type { ChargeTierSpec, PackageBlogSpec } from './package-types'

const ICON_BASE = '/media/package'

function standardTiers(nexon: { discount: number; limit: number }): readonly ChargeTierSpec[] {
  return [
    { label: '넥슨캐시', ...nexon },
    { label: '지류 상품권', discount: 0, limit: null }
  ]
}

function packageIcon(packageId: '656' | '677', name: string) {
  return `${ICON_BASE}/${packageId}/${name}.png`
}

const FOREST_BAND_ROUTE_LABELS: Readonly<Record<string, string>> = {
  whole: '통판매',
  split: '상자 분리 판매',
  exchange: '코인 교환',
  keep: '실반 멜로디 카드 10장 보유'
}

const FOREST_BAND_ROUTE_COMPOSITIONS: Readonly<Record<string, string>> = {
  whole: '숲속의 유랑악단 패키지 10개',
  split: '거래가능 상자 5종 × 10개',
  exchange: '실반 멜로디 카드 90장',
  keep: '실반 멜로디 카드 80장 판매, 실반 멜로디 카드 10장 보유'
}

const FOREST_BAND_MARKET_ICONS: Readonly<Record<string, string>> = {
  패키지: packageIcon('656', 'bundle'),
  '아바타 상자': packageIcon('656', 'avatar'),
  '칭호 상자': packageIcon('656', 'title'),
  '크리쳐 상자': packageIcon('656', 'creature'),
  '오라 상자': packageIcon('656', 'aura'),
  '세라 상자': packageIcon('656', 'sera'),
  '실반 멜로디 카드': packageIcon('656', 'card')
}

const FOREST_BAND_MARKET_DETAILS: Readonly<Record<string, string>> = {
  패키지: '거래가능, 상자 5종',
  '아바타 상자': '아바타 9부위, 숲속의 유랑악단 패키지 코인 4개',
  '칭호 상자': '칭호 2종 중 1종, 숲속의 유랑악단 패키지 코인 3개',
  '크리쳐 상자': '크리쳐 알 또는 선택 상자, 숲속의 유랑악단 패키지 코인 4개',
  '오라 상자': '오라 2종 중 1종, 숲속의 유랑악단 패키지 코인 3개',
  '세라 상자': '숲속의 유랑악단 패키지 코인 2개',
  '실반 멜로디 카드': '숲속의 유랑악단 패키지 코인 2개 또는 프리미엄 코인 2개'
}

const FOREST_BAND_FIRST_ITEM: PackageItemData = {
  name: '[EVENT]플로럴 스태그 크리쳐 확정 변경권',
  iconUrl: packageIcon('656', 'first'),
  typeDetail: '변경권',
  status: [
    { name: '지급 조건', value: '첫 구매 확정 지급' },
    { name: '거래', value: '계정귀속' }
  ]
}

const FOREST_BAND_BONUS_REWARDS = [
  { rewardName: '[EVENT]계정귀속 찬란한 엠블렘 2개 선택 상자', premiumCoins: 1 },
  { rewardName: '[EVENT]숲속의 유랑악단 무기 아바타 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]숲속의 유랑악단 아바타 풀세트 상자[E/F타입]', premiumCoins: 2 },
  { rewardName: '[EVENT]숲속의 유랑악단 오라 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]숲속의 유랑악단 데미지 폰트 선택 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]애니멀라이즈 언더웨어 아바타 세트 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]교환불가 레어 무기 클론 아바타 선택 상자', premiumCoins: 3 },
  {
    rewardName: '[EVENT]종이달 오르골 칭호 선택 상자',
    premiumCoins: 3,
    milestoneBadge: { label: '종결', tone: 'signal' as const }
  },
  {
    rewardName: '[EVENT]실반 소네트 페어리 크리쳐 선택 상자',
    premiumCoins: 3,
    milestoneBadge: { label: '종결', tone: 'signal' as const }
  }
] as const

function withIcon(item: PackageItemData, iconUrl: string): PackageItemData {
  return { ...item, iconUrl }
}

const forestBandBonusItems = FOREST_BAND_BONUS_REWARDS.map(({ rewardName }, index) => {
  const item = forestBandAnalysis.purchaseItems[index + 1]
  const status = item.status.map((entry) =>
    entry.name === '보상' ? { ...entry, value: rewardName } : entry
  )

  return { ...item, status, iconUrl: packageIcon('656', `bonus-${index + 2}`) }
})

const FOREST_BAND_ROUTE_ICONS: Readonly<Record<string, string>> = {
  whole: packageIcon('656', 'bundle'),
  split: packageIcon('656', 'avatar'),
  exchange: packageIcon('656', 'coin'),
  keep: packageIcon('656', 'card')
}

export const FOREST_BAND_PACKAGE: PackageBlogSpec = {
  id: '656',
  slug: 'forest-band',
  title: '숲속의 유랑악단 패키지 주또주 분석',
  lead: '39,200세라 × 10개, 2026-12-31 점검 전 판매 종료',
  publishedAt: forestBandAnalysis.fetchedAt,
  salePeriod: '2026-08-27 ~ 2026-12-31 점검 전',
  statusLabel: '판매 종료',
  statusTone: 'neutral',
  marketReference: `시세 기준 ${formatSeoulFullDateTime(forestBandAnalysis.fetchedAt)}`,
  priceSera: forestBandAnalysis.definition.priceSera,
  purchaseCount: 10,
  tiers: standardTiers(forestBandAnalysis.tiers[0]),
  rate: forestBandAnalysis.rate,
  fee: forestBandAnalysis.fee,
  definition: forestBandAnalysis.definition,
  fetchedAt: forestBandAnalysis.fetchedAt,
  milestones: [
    {
      tag: '첫 구매',
      rewardName: '[EVENT]플로럴 스태그 크리쳐 확정 변경권',
      meta: '1회 확정 지급',
      item: FOREST_BAND_FIRST_ITEM,
      replacementGold: null
    },
    {
      tag: '9회',
      rewardName: '[EVENT]종이달 오르골 칭호 선택 상자',
      meta: '프리미엄 코인 3개',
      item: forestBandBonusItems[7],
      replacementGold: forestBandAnalysis.rewards[0].gold
    },
    {
      tag: '10회',
      rewardName: '[EVENT]실반 소네트 페어리 크리쳐 선택 상자',
      meta: '프리미엄 코인 3개',
      item: forestBandBonusItems[8],
      replacementGold: forestBandAnalysis.rewards[1].gold
    }
  ],
  routes: forestBandAnalysis.routes.map((route) => ({
    value: route.value,
    label: FOREST_BAND_ROUTE_LABELS[route.value] ?? route.label,
    iconLabel: route.value === 'keep' ? '10장 보유' : undefined,
    composition: FOREST_BAND_ROUTE_COMPOSITIONS[route.value] ?? '',
    item: withIcon(
      route.item,
      FOREST_BAND_ROUTE_ICONS[route.value] ?? packageIcon('656', 'bundle')
    ),
    actions: route.actions
  })),
  market: forestBandAnalysis.market.map((entry) => ({
    marketId: entry.marketId,
    label: entry.item.name,
    detail: FOREST_BAND_MARKET_DETAILS[entry.label] ?? entry.item.typeDetail,
    item: withIcon(
      entry.item,
      FOREST_BAND_MARKET_ICONS[entry.label] ?? packageIcon('656', 'bundle')
    ),
    lowest: entry.lowest,
    sold: entry.sold
  })),
  rounds: [
    {
      purchase: 1,
      rewardName: '[EVENT]플로럴 스태그 크리쳐 확정 변경권',
      premiumCoins: null,
      item: FOREST_BAND_FIRST_ITEM,
      milestoneBadge: { label: '첫 구매', tone: 'neutral' }
    },
    ...FOREST_BAND_BONUS_REWARDS.map((bonus, index) => ({
      purchase: index + 2,
      rewardName: bonus.rewardName,
      premiumCoins: bonus.premiumCoins,
      item: forestBandBonusItems[index],
      milestoneBadge: 'milestoneBadge' in bonus ? bonus.milestoneBadge : undefined
    }))
  ],
  repeatRound: {
    label: '11회+',
    premiumCoins: 1
  },
  rewards: [
    {
      id: 'finalTitle',
      purchase: 9,
      label: '[EVENT]종이달 오르골 칭호 선택 상자',
      item: forestBandBonusItems[7],
      gold: forestBandAnalysis.rewards[0].gold
    },
    {
      id: 'finalCreature',
      purchase: 10,
      label: '[EVENT]실반 소네트 페어리 크리쳐 선택 상자',
      item: forestBandBonusItems[8],
      gold: forestBandAnalysis.rewards[1].gold
    }
  ],
  basis: [
    {
      label: '공식 출처',
      value: '세리아샵 공지 656',
      links: [
        {
          label: '세리아샵 공지 656',
          href: 'https://df.nexon.com/community/news/seriashop/656?category=2'
        }
      ]
    },
    { label: '판매 기간', value: '2026-08-27 ~ 2026-12-31 점검 전' },
    { label: '패키지 정가', value: `${formatNumber(forestBandAnalysis.definition.priceSera)}세라` },
    { label: '경매장 수수료', value: `${forestBandAnalysis.fee}%` },
    {
      label: '시세 기준',
      value: `${formatSeoulFullDateTime(forestBandAnalysis.fetchedAt)} 최저 등록가, 대체 시세 최근 거래가`
    },
    {
      label: '코인 교환',
      value:
        '10세트 기준 숲속의 유랑악단 패키지 코인 160개로 실반 멜로디 카드 80장, 프리미엄 코인 20개로 실반 멜로디 카드 10장'
    },
    { label: '프리미엄 코인', value: '2~10회 합계 20개, 11회부터 매회 1개' }
  ]
}

const awakeningBundle: PackageItemData = {
  name: AWAKENING.items['awakening-bundle'],
  iconUrl: packageIcon('677', 'bundle'),
  typeDetail: '패키지',
  status: [
    { name: '판매가', value: '36,800세라' },
    { name: '판매 기간', value: '2027-01-01 ~ 2027-01-28 점검 전' },
    { name: '거래', value: '미개봉 통판매 가능' },
    { name: '첫 구매', value: '[EVENT]모험가의 의지 칭호 세트 상자' }
  ]
}

const awakeningFirstItem: PackageItemData = {
  name: '[EVENT]모험가의 의지 칭호 세트 상자',
  iconUrl: packageIcon('677', 'first'),
  typeDetail: '상자',
  status: [
    { name: '지급 조건', value: '첫 구매 확정 지급' },
    { name: '칭호', value: '모험가의 의지 칭호 선택 상자' },
    { name: '보주', value: '모험가의 의지 +2 레벨 칭호 보주 선택 상자' },
    { name: '거래', value: '계정귀속' }
  ]
}

const awakeningCoin: PackageItemData = {
  name: '2027 각성의 서 패키지 코인',
  iconUrl: packageIcon('677', 'coin'),
  typeDetail: '코인',
  status: [
    { name: '상자 5종 교환', value: '15개' },
    { name: '교환 상품', value: '황금빛 장비 증폭권[골고라이언] 상자 (20개)' },
    { name: '거래', value: '계정귀속' }
  ]
}

function awakeningBox(
  name: string,
  iconUrl: string,
  coins: number,
  extraStatus?: { name: string; value: string }
): PackageItemData {
  const status = [
    { name: '거래', value: '거래가능' },
    { name: '2027 각성의 서 패키지 코인', value: `${coins}개` }
  ]

  if (extraStatus) {
    status.push(extraStatus)
  }

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status
  }
}

const awakeningAvatar = awakeningBox(
  AWAKENING.items['awakening-avatar'],
  packageIcon('677', 'avatar'),
  4,
  {
    name: '특이사항',
    value: '직업 선택 후에도 거래 가능'
  }
)
const awakeningTitle = awakeningBox(
  AWAKENING.items['awakening-title'],
  packageIcon('677', 'title'),
  2
)
const awakeningAura = awakeningBox(AWAKENING.items['awakening-aura'], packageIcon('677', 'aura'), 3)
const awakeningCreature = awakeningBox(
  AWAKENING.items['awakening-creature'],
  packageIcon('677', 'creature'),
  2
)
const awakeningSera = awakeningBox(
  AWAKENING.items['awakening-sera'],
  packageIcon('677', 'sera'),
  4,
  {
    name: '개봉 확률',
    value: '+7~+10 장비 증폭권[골고라이언]'
  }
)

const awakeningAmplifyBox: PackageItemData = {
  name: AWAKENING.items['awakening-amplify-box'],
  iconUrl: packageIcon('677', 'amplify'),
  typeDetail: '상자',
  status: [
    { name: '거래', value: '거래가능' },
    { name: '교환 비용', value: '2027 각성의 서 패키지 코인 20개' }
  ]
}

const AWAKENING_BONUSES = [
  { rewardName: '[EVENT]계정귀속 찬란한 엠블렘 2개 선택 상자', premiumCoins: 1 },
  { rewardName: '[EVENT]2027 각성의 서 오라 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]2027 각성의 서 무기 아바타 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]2027 각성의 서 크리쳐 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]2차 각성 8비트 가면 아바타 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]언더웨어 코튼 아바타 세트 상자', premiumCoins: 2 },
  { rewardName: '[EVENT]교환불가 레어 무기 클론 아바타 선택 상자', premiumCoins: 3 },
  {
    rewardName: '[EVENT]극한을 다스린 자 오라 상자',
    premiumCoins: 3,
    milestoneBadge: { label: '종결', tone: 'signal' as const }
  },
  {
    rewardName: '[EVENT]SD 시란 크리쳐 선택 상자',
    premiumCoins: 3,
    milestoneBadge: { label: '종결', tone: 'signal' as const }
  }
] as const

const awakeningBonusItems: PackageItemData[] = AWAKENING_BONUSES.map(
  ({ rewardName, premiumCoins }, index) => ({
    name: `2027 각성의 서 주고 또주고 상자 No.${index + 1}`,
    iconUrl: packageIcon('677', `bonus-${index + 2}`),
    typeDetail: '상자',
    status: [
      { name: '구매 수량', value: `${index + 2}개` },
      { name: '보상', value: rewardName },
      { name: '프리미엄 코인', value: `${premiumCoins}개` }
    ]
  })
)

const boxCoins = {
  'awakening-avatar': 4,
  'awakening-title': 2,
  'awakening-aura': 3,
  'awakening-creature': 2,
  'awakening-sera': 4
}
const boxIds = Object.keys(boxCoins)
const bundleId = 'awakening-bundle'
const amplifyId = 'awakening-amplify-box'
const openBundle: PackageAction = { kind: 'open', itemId: bundleId, quantity: 1 }
const awakeningDefinition: PackageDefinition = {
  packageId: bundleId,
  priceSera: 36_800,
  items: {
    [bundleId]: {
      kind: 'tradable',
      marketId: bundleId,
      contents: boxIds.map((itemId) => ({ itemId, quantity: 1 }))
    },
    ...Object.fromEntries(
      boxIds.map((marketId) => [marketId, { kind: 'tradable', marketId } as const])
    ),
    [amplifyId]: { kind: 'tradable', marketId: amplifyId },
    coins: { kind: 'material' },
    awakeningAura: { kind: 'boundReward', equivalentMarketId: 'awakeningAura' },
    awakeningCreature: { kind: 'boundReward', equivalentMarketId: 'awakeningCreature' }
  },
  rewards: [
    { purchase: 9, items: [{ itemId: 'awakeningAura', quantity: 1 }] },
    { purchase: 10, items: [{ itemId: 'awakeningCreature', quantity: 1 }] }
  ],
  exchanges: {
    ...Object.fromEntries(
      Object.entries(boxCoins).map(([itemId, quantity]) => [
        itemId,
        {
          cost: { itemId, quantity: 1 },
          reward: { itemId: 'coins', quantity }
        }
      ])
    ),
    amplify: { cost: { itemId: 'coins', quantity: 20 }, reward: { itemId: amplifyId, quantity: 1 } }
  }
}

export const AWAKENING_2027_PACKAGE: PackageBlogSpec = {
  id: '677',
  slug: AWAKENING.slug,
  definition: awakeningDefinition,
  title: '2027 각성의 서 패키지 주또주 분석',
  lead: '36,800세라 × 10개, 2027-01-01 ~ 2027-01-28 점검 전',
  publishedAt: '2027-01-01T09:00:00+09:00',
  salePeriod: '2027-01-01 ~ 2027-01-28 점검 전',
  statusLabel: '판매 중',
  statusTone: 'success',
  marketReference: '경매장 시세 미확인',
  priceSera: awakeningDefinition.priceSera,
  purchaseCount: 10,
  tiers: standardTiers({ discount: 6, limit: 200_000 }),
  rate: 1_000,
  fee: 3,
  milestones: [
    {
      tag: '첫 구매',
      rewardName: '[EVENT]모험가의 의지 칭호 세트 상자',
      meta: '1회 확정 지급',
      item: awakeningFirstItem,
      replacementGold: null
    },
    {
      tag: '9회',
      rewardName: '[EVENT]극한을 다스린 자 오라 상자',
      meta: '프리미엄 코인 3개',
      item: awakeningBonusItems[7],
      replacementGold: null,
      replacementPending: true
    },
    {
      tag: '10회',
      rewardName: '[EVENT]SD 시란 크리쳐 선택 상자',
      meta: '프리미엄 코인 3개',
      item: awakeningBonusItems[8],
      replacementGold: null,
      replacementPending: true
    }
  ],
  routes: [
    {
      value: 'whole',
      label: '통판매',
      composition: '2027 각성의 서 패키지 10개',
      item: awakeningBundle,
      actions: [{ kind: 'sell', itemId: bundleId, quantity: 1 }]
    },
    {
      value: 'split',
      label: '상자 분리 판매',
      composition: '거래가능 상자 5종 × 10개',
      item: awakeningAvatar,
      actions: [
        openBundle,
        ...boxIds.map((itemId): PackageAction => ({ kind: 'sell', itemId, quantity: 1 }))
      ]
    },
    {
      value: 'exchange',
      label: '코인 교환',
      composition: '황금빛 장비 증폭권[골고라이언] 상자 7개, 2027 각성의 서 패키지 코인 10개 잔여',
      item: awakeningCoin,
      actions: [
        openBundle,
        ...boxIds.map(
          (exchangeId): PackageAction => ({ kind: 'exchange', exchangeId, quantity: 1 })
        ),
        { kind: 'exchange', exchangeId: 'amplify', quantity: 'all' },
        { kind: 'sell', itemId: amplifyId, quantity: 'all' }
      ]
    }
  ],
  market: [
    {
      marketId: 'awakening-bundle',
      label: awakeningBundle.name,
      detail: '미개봉 통판매 가능, 상자 5종',
      item: awakeningBundle,
      lowest: null,
      sold: null
    },
    {
      marketId: 'awakening-avatar',
      label: awakeningAvatar.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 4개',
      item: awakeningAvatar,
      lowest: null,
      sold: null,
      traits: [{ label: '직업 선택 후에도 거래 가능', tone: 'neutral' }]
    },
    {
      marketId: 'awakening-title',
      label: awakeningTitle.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 2개',
      item: awakeningTitle,
      lowest: null,
      sold: null
    },
    {
      marketId: 'awakening-aura',
      label: awakeningAura.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 3개',
      item: awakeningAura,
      lowest: null,
      sold: null
    },
    {
      marketId: 'awakening-creature',
      label: awakeningCreature.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 2개',
      item: awakeningCreature,
      lowest: null,
      sold: null
    },
    {
      marketId: 'awakening-sera',
      label: awakeningSera.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 4개',
      item: awakeningSera,
      lowest: null,
      sold: null,
      traits: [{ label: '개봉 시 확률 +7~+10 장비 증폭권[골고라이언]', tone: 'warning' }]
    },
    {
      marketId: 'awakening-amplify-box',
      label: awakeningAmplifyBox.name,
      detail: '거래가능, 2027 각성의 서 패키지 코인 20개 교환',
      item: awakeningAmplifyBox,
      lowest: null,
      sold: null
    }
  ],
  rounds: [
    {
      purchase: 1,
      rewardName: '[EVENT]모험가의 의지 칭호 세트 상자',
      premiumCoins: null,
      item: awakeningFirstItem,
      milestoneBadge: { label: '첫 구매', tone: 'neutral' }
    },
    ...AWAKENING_BONUSES.map((bonus, index) => ({
      purchase: index + 2,
      rewardName: bonus.rewardName,
      premiumCoins: bonus.premiumCoins,
      item: awakeningBonusItems[index],
      milestoneBadge: 'milestoneBadge' in bonus ? bonus.milestoneBadge : undefined
    }))
  ],
  repeatRound: {
    label: '11회+',
    premiumCoins: 1
  },
  rewards: [
    {
      id: 'awakeningAura',
      purchase: 9,
      label: '[EVENT]극한을 다스린 자 오라 상자',
      item: awakeningBonusItems[7],
      gold: null
    },
    {
      id: 'awakeningCreature',
      purchase: 10,
      label: '[EVENT]SD 시란 크리쳐 선택 상자',
      item: awakeningBonusItems[8],
      gold: null
    }
  ],
  basis: [
    {
      label: '공식 출처',
      value: '세리아샵 공지 677, 공식 이벤트 페이지',
      links: [
        {
          label: '세리아샵 공지 677',
          href: 'https://df.nexon.com/community/news/seriashop/677?category=1'
        },
        {
          label: '2027 각성의 서 이벤트',
          href: 'https://df.nexon.com/pg/2ndawakening2027'
        }
      ]
    },
    { label: '판매 기간', value: '2027-01-01 ~ 2027-01-28 점검 전' },
    { label: '패키지 정가', value: '36,800세라' },
    { label: '경매장 수수료', value: '3%' },
    { label: '시세 기준', value: '시세 미확인', statusTone: 'warning' },
    {
      label: '코인 교환',
      value:
        '10세트 기준 2027 각성의 서 패키지 코인 150개, 20개당 황금빛 장비 증폭권[골고라이언] 상자 1개 (황금빛 장비 증폭권[골고라이언] 상자 7개, 2027 각성의 서 패키지 코인 10개 잔여)'
    },
    { label: '프리미엄 코인', value: '2~10회 합계 20개, 11회부터 매회 1개' }
  ]
}
