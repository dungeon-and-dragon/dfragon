import type { LabItem, LabItemGroup } from './api/useLabItems'

type EnchantSample = Pick<LabItemGroup, 'category' | 'role' | 'tier'> &
  Pick<LabItem, 'itemName' | 'itemId' | 'itemRarity' | 'fame' | 'unitPrice'>

const enchantSamples: readonly EnchantSample[] = [
  {
    category: 'WEAPON',
    role: 'dealer',
    tier: '종결',
    itemName: '더 파이퍼 카드',
    itemId: 'aefd43bba0bdfee5203fde4a954b6e59',
    itemRarity: '레전더리',
    fame: 210,
    unitPrice: 3_850_000
  },
  {
    category: 'WEAPON',
    role: 'dealer',
    tier: '준종결',
    itemName: '허망한 맹신, 호스디그 카드',
    itemId: 'cceb886a8e28517bb3dce05ddb85c2e7',
    itemRarity: '유니크',
    fame: 196,
    unitPrice: 27_700
  },
  {
    category: 'WEAPON',
    role: 'buffer',
    tier: '종결',
    itemName: '영혼의 안내자 사리엘 카드',
    itemId: 'c6eff9fae931a04e0cee7027f2d6a046',
    itemRarity: '레전더리',
    fame: 210,
    unitPrice: 530_000
  },
  {
    category: 'WEAPON',
    role: 'buffer',
    tier: '준종결',
    itemName: '뒤얽힌 사념 : 종언 카드',
    itemId: 'b8a176f8d5c0f0805e4a6320b312688f',
    itemRarity: '유니크',
    fame: 196,
    unitPrice: 27_777
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '종결',
    itemName: '종말의 칼날 로페즈 카드',
    itemId: 'da6e39a296bdad132d58958b1aadab63',
    itemRarity: '레전더리',
    fame: 278,
    unitPrice: 129_999_999
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '준종결',
    itemName: '정직한 픽툼 카드',
    itemId: '8a4cb5d8c2aadcaa84bc433f5aa7933b',
    itemRarity: '레전더리',
    fame: 240,
    unitPrice: 2_200_000
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '배럭',
    itemName: '황금의 광채 베누스 카드',
    itemId: '6c45d5c14e109bd8a3202f0d245cd619',
    itemRarity: '레전더리',
    fame: 221,
    unitPrice: 544_444
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '종결',
    itemName: '신실한 소코르스 카드',
    itemId: 'c356034de6089f6599be09e0305fd5ea',
    itemRarity: '레전더리',
    fame: 278,
    unitPrice: null
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '준종결',
    itemName: '눈물짓는 블리스 카드',
    itemId: '933c9d25ae56e94cca60586a76da64dc',
    itemRarity: '레전더리',
    fame: 240,
    unitPrice: 800_000
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '배럭',
    itemName: '미의 여신 베누스 카드',
    itemId: '6cd16e3b592a40fda19657a39ff951c0',
    itemRarity: '레전더리',
    fame: 221,
    unitPrice: 590_000
  },
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '종결',
    itemName: '폭음 크래시머 카드',
    itemId: '9f765670c9fdefeec6a7b31571748d04',
    itemRarity: '레전더리',
    fame: 221,
    unitPrice: 1_877_777
  },
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '준종결',
    itemName: '사라 웨인 카드',
    itemId: '3c1bce0ed6eb3fd39f16b5a0ee04c01b',
    itemRarity: '레전더리',
    fame: 210,
    unitPrice: 600_000
  },
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '배럭',
    itemName: '벌목꾼 그레일로 카드',
    itemId: 'ddb540124b10dfeb013a17654835e081',
    itemRarity: '유니크',
    fame: 196,
    unitPrice: 39_900
  },
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '종결',
    itemName: '일각수 크라켄 카드',
    itemId: '23bc91d20f0640bff7056bb9fc1a9f28',
    itemRarity: '레전더리',
    fame: 221,
    unitPrice: 690_000
  },
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '준종결',
    itemName: '코드네임 게이볼그 카드',
    itemId: 'c09eac574c6fb330c8ef3795d54d2371',
    itemRarity: '레전더리',
    fame: 210,
    unitPrice: 590_000
  },
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '배럭',
    itemName: '파종하는 머크 카드',
    itemId: 'a3c38153157ed2ca6d4c5a5ab6e18b3d',
    itemRarity: '유니크',
    fame: 196,
    unitPrice: 40_000
  }
]

export const developmentEnchantGroups: LabItemGroup[] = enchantSamples.map(
  ({ category, role, tier, ...item }) => ({
    category,
    role,
    tier,
    items: [
      {
        ...item,
        iconUrl: null,
        description: null,
        checkedAt: null,
        cost: null,
        tooltip: null,
        performanceKey: null
      }
    ]
  })
)
