import type { EnchantRole } from '@dfragon/lib/enchant-options'
import type { LabItemCategory, LabItemTier } from '@dfragon/lib/lab-items'
import { CHARACTER_SERVER_NAMES } from '#entities/character'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import type { RosterCharacter } from '#widgets/character-table'

export type BoardCurrencyCost = Readonly<{
  currencyName: string
  count: number
}>

export type BoardLastSale = Readonly<{
  unitPrice: number
  soldDate: string
}>

export type BoardCard = {
  slots: string[]
  enchants: {
    upgrade: number
    status: { name: string; value: string }[]
    reinforceSkill: { jobName: string; skills: { name: string; value: string }[] }[]
  }[]
}

export type BoardLabItem = Readonly<{
  itemName: string
  itemId: string | null
  itemRarity: string | null
  fame: number | null
  unitPrice: number | null
  lastSale: BoardLastSale | null
  cost: BoardCurrencyCost | null
  performanceKey: string | null
  performanceLabel?: string
  card?: BoardCard
}>

export type BoardItemGroup = Readonly<{
  category: LabItemCategory
  role: EnchantRole | 'all'
  tier: LabItemTier
  items: readonly BoardLabItem[]
}>

function cardOf(
  slot: string,
  status: readonly Readonly<{ name: string; value: string }>[]
): BoardCard {
  return {
    slots: [slot],
    enchants: [
      {
        upgrade: 0,
        status: status.map(({ name, value }) => ({ name, value })),
        reinforceSkill: []
      }
    ]
  }
}

export const BOARD_LAST_CHECKED_AT = '2026-12-31T08:47:52.000Z'

export type BoardCharacterSlotState = Readonly<{
  tier: LabItemTier | null
  currentLabel: string | null
}>

export type BoardCharacterProfile = Readonly<{
  roster: RosterCharacter
  id: string
  name: string
  serverName: string
  jobName: string
  role: EnchantRole
  fame: number
  isMine: boolean
  slots: Partial<Record<LabItemCategory, BoardCharacterSlotState>>
}>

const DEALER_SLOTS_PRESET_A: Partial<Record<LabItemCategory, BoardCharacterSlotState>> = {
  SHOULDER: { tier: '종결', currentLabel: '최종 데미지 증가 +3%' },
  JACKET: { tier: '준종결', currentLabel: '최종 데미지 증가 +2%' },
  PANTS: { tier: '종결', currentLabel: '최종 데미지 증가 +3%' },
  WAIST: { tier: '종결', currentLabel: '최종 데미지 증가 +3%' },
  SHOES: { tier: '준종결', currentLabel: '최종 데미지 증가 +2%' },
  WEAPON: { tier: '종결', currentLabel: '모든 속성 강화 +15' },
  WRIST: { tier: null, currentLabel: null },
  AMULET: { tier: '종결', currentLabel: '최종 데미지 증가 +2%' },
  RING: { tier: '종결', currentLabel: '최종 데미지 증가 +2%' },
  SUPPORT: { tier: '준종결', currentLabel: '공격력 증폭 +3%' },
  MAGIC_STON: { tier: '종결', currentLabel: '모든 속성 강화 +45' },
  EARRING: { tier: '준종결', currentLabel: '모든 속성 강화 +25' },
  TITLE: { tier: '종결', currentLabel: '군자의 사계' },
  CREATURE: { tier: '종결', currentLabel: '플로럴 스태그 알' },
  AURA: { tier: '준종결', currentLabel: '초월한 폭풍의 기세' }
}

const DEALER_SLOTS_PRESET_B: Partial<Record<LabItemCategory, BoardCharacterSlotState>> = {
  SHOULDER: { tier: '준종결', currentLabel: '최종 데미지 증가 +2%' },
  JACKET: { tier: '배럭', currentLabel: '최종 데미지 증가 +1%' },
  PANTS: { tier: '준종결', currentLabel: '최종 데미지 증가 +2%' },
  WAIST: { tier: '준종결', currentLabel: '최종 데미지 증가 +2%' },
  SHOES: { tier: '배럭', currentLabel: '최종 데미지 증가 +1%' },
  WEAPON: { tier: '준종결', currentLabel: '모든 속성 강화 +15' },
  WRIST: { tier: '배럭', currentLabel: '모든 속성 강화 +33' },
  AMULET: { tier: '배럭', currentLabel: '모든 속성 강화 +33' },
  RING: { tier: '배럭', currentLabel: '모든 속성 강화 +33' },
  SUPPORT: { tier: '배럭', currentLabel: '최종 데미지 증가 +2%' },
  MAGIC_STON: { tier: '준종결', currentLabel: '모든 속성 강화 +40' },
  EARRING: { tier: null, currentLabel: null },
  TITLE: { tier: '배럭', currentLabel: '세리아의 풍성한 선물 Ver.2' },
  CREATURE: { tier: '준종결', currentLabel: '멍멍이 잠수함' },
  AURA: { tier: null, currentLabel: null }
}

const BUFFER_SLOTS_PRESET: Partial<Record<LabItemCategory, BoardCharacterSlotState>> = {
  SHOULDER: { tier: '종결', currentLabel: '올스탯 +120' },
  JACKET: { tier: '준종결', currentLabel: '올스탯 +125' },
  PANTS: { tier: '종결', currentLabel: '올스탯 +210' },
  WAIST: { tier: '종결', currentLabel: '올스탯 +120' },
  SHOES: { tier: '준종결', currentLabel: '올스탯 +120' },
  WEAPON: { tier: '준종결', currentLabel: '올스탯 +100' },
  WRIST: { tier: '종결', currentLabel: '올스탯 +120' },
  AMULET: { tier: '종결', currentLabel: '올스탯 +120' },
  RING: { tier: '종결', currentLabel: '올스탯 +120' },
  SUPPORT: { tier: '준종결', currentLabel: '올스탯 +150' },
  MAGIC_STON: { tier: '종결', currentLabel: '올스탯 +190' },
  EARRING: { tier: '준종결', currentLabel: '올스탯 +220' },
  TITLE: { tier: '종결', currentLabel: '프로스트의 전설' },
  CREATURE: { tier: '준종결', currentLabel: '멍멍이 잠수함' },
  AURA: { tier: null, currentLabel: null }
}

export function boardCharacterProfileOf(
  roster: RosterCharacter,
  index: number,
  isMine = true
): BoardCharacterProfile {
  const role: EnchantRole = roster.role === 'buffer' ? 'buffer' : 'dealer'
  let slots = DEALER_SLOTS_PRESET_A
  if (role === 'buffer') {
    slots = BUFFER_SLOTS_PRESET
  } else if (index % 2 === 1) {
    slots = DEALER_SLOTS_PRESET_B
  }

  const jobName = roster.jobGrowName ?? roster.jobName ?? ''
  const fame = roster.fame ?? 0

  return {
    roster,
    id: `${roster.serverId}/${roster.characterId}`,
    name: roster.characterName,
    serverName: CHARACTER_SERVER_NAMES[roster.serverId],
    jobName,
    role,
    fame,
    isMine,
    slots
  }
}

export const BOARD_ADVENTURE_NAME = '모험단1'

export const enchantsBoardRoster: readonly RosterCharacter[] = storyRankedCharacters(26).map(
  (character) => ({
    ...character,
    adventureName: BOARD_ADVENTURE_NAME
  })
)

export const enchantsBoardCharacters: readonly BoardCharacterProfile[] = enchantsBoardRoster.map(
  (roster, index) => boardCharacterProfileOf(roster, index, true)
)

export const enchantsBoardGroups: readonly BoardItemGroup[] = [
  // === DEALER: 종결 ===
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '폭음 크래시머 카드',
        itemId: '9f765670c9fdefeec6a7b31571748d04',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 1_750_000,
        lastSale: null,
        cost: null,
        performanceKey: 'c45859bb3a83f130',
        card: cardOf('머리어깨', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' },
          { name: '물리 크리티컬 히트', value: '5%' }
        ])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '종말의 칼날 로페즈 카드',
        itemId: 'da6e39a296bdad132d58958b1aadab63',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: null,
        lastSale: { unitPrice: 159_999_999, soldDate: '2026-12-28' },
        cost: null,
        performanceKey: '2afd01d69a2e7856',
        card: cardOf('상의', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '90' }
        ])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '마법 같은 행운 엘리브 카드',
        itemId: '7483aac25864738f6fe621612cedda2a',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 22_500_000,
        lastSale: null,
        cost: null,
        performanceKey: 'ebf5cf453f487a0a',
        card: cardOf('하의', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '90' }
        ])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '종언을 고하는 본능 카드',
        itemId: '050b5060a003e81df20b1446d5e0ef1d',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 3_500_000,
        lastSale: null,
        cost: null,
        performanceKey: 'ca7e7c0631bd0f7a',
        card: cardOf('벨트', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '15' },
          { name: '힘', value: '50' },
          { name: '물리 크리티컬 히트', value: '3%' }
        ])
      },
      {
        itemName: '연구소장 엘디르 카드',
        itemId: '2e2f841e760d7d14feb08f0cc5791b65',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 4_344_444,
        lastSale: null,
        cost: null,
        performanceKey: 'ca7e7c0631bd0f7a',
        card: cardOf('벨트', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '15' },
          { name: '힘', value: '50' },
          { name: '물리 크리티컬 히트', value: '3%' }
        ])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '진리의 불꽃 우리엘 카드',
        itemId: '106f84309e51308c7ff364f2b9a3ad21',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 40_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '644bc554d6fe4d08',
        card: cardOf('신발', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '물리 공격력', value: '15' },
          { name: '힘', value: '50' },
          { name: '물리 크리티컬 히트', value: '3%' }
        ])
      }
    ]
  },
  {
    category: 'WEAPON',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '더 파이퍼 카드',
        itemId: 'aefd43bba0bdfee5203fde4a954b6e59',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 3_400_000,
        lastSale: null,
        cost: null,
        performanceKey: '3a40df99f3c2918f',
        card: cardOf('무기', [
          { name: '모든 속성 강화', value: '15' },
          { name: '물리 공격력', value: '30' }
        ])
      },
      {
        itemName: '멸절의 폭룡왕 바칼 카드',
        itemId: '42ee831ce6b283ecd8b06969caad7894',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 5_480_000,
        lastSale: null,
        cost: null,
        performanceKey: '3a40df99f3c2918f',
        card: cardOf('무기', [
          { name: '모든 속성 강화', value: '15' },
          { name: '물리 공격력', value: '30' }
        ])
      },
      {
        itemName: '기억과 안개의 신, 무 카드',
        itemId: '2e59d40e70bd397a7712d9aaf46f7403',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 6_400_000,
        lastSale: null,
        cost: null,
        performanceKey: '3a40df99f3c2918f',
        card: cardOf('무기', [
          { name: '모든 속성 강화', value: '15' },
          { name: '물리 공격력', value: '30' }
        ])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '무너진 성자 미카엘라 카드',
        itemId: '31beba4a3b0942f2632ea0cfaff2f520',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 31_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '234d6aaa2b2a26b4',
        card: cardOf('팔찌', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      },
      {
        itemName: '구속의 공작 유리스 카드',
        itemId: 'd869a5f5a2f5d9ae636763285a29a78d',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 31_888_888,
        lastSale: null,
        cost: null,
        performanceKey: '234d6aaa2b2a26b4',
        card: cardOf('팔찌', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '제6사도 디레지에 카드',
        itemId: '6c4341d152241ab589c664937d98b807',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 20_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '254bcb41526dc564',
        card: cardOf('목걸이', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'RING',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '인공신 3호 나벨 카드',
        itemId: 'c1e30babd14b79cb3af085049475563c',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 3_759_999,
        lastSale: null,
        cost: null,
        performanceKey: 'ccdbe5c40472c27a',
        card: cardOf('반지', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      },
      {
        itemName: '비명을 머금은 분노 카드',
        itemId: '3e35d98c4bcbba4ba074a969c333e213',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 3_999_999,
        lastSale: null,
        cost: null,
        performanceKey: 'ccdbe5c40472c27a',
        card: cardOf('반지', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '조율의 기록자 오르테르 카드',
        itemId: 'e16b819c7fc536ec49d9c0529ffdb844',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 40_195_722,
        lastSale: null,
        cost: null,
        performanceKey: 'orter-dealer',
        card: cardOf('보조장비', [
          { name: '최종 데미지 증가', value: '3%' },
          { name: '모든 속성 강화', value: '12' },
          { name: '물리 크리티컬 히트', value: '3%' }
        ])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '거짓의 베리디쿠스 카드',
        itemId: 'd764ad320566b4ecff5931574a148bb7',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 3_977_777,
        lastSale: null,
        cost: null,
        performanceKey: '365cecbb47bdf42f',
        card: cardOf('마법석', [{ name: '모든 속성 강화', value: '45' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'dealer',
    tier: '종결',
    items: [
      {
        itemName: '진실을 꿰뚫어 보는 자 카드',
        itemId: '5f32b1f449302f13924a4a2d4405de65',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: null,
        lastSale: { unitPrice: 518_000_000, soldDate: '2026-12-31' },
        cost: null,
        performanceKey: 'ba9a19351fa2fd1e',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '35' },
          { name: '힘', value: '120' }
        ])
      }
    ]
  },

  // === DEALER: 준종결 ===
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '사라 웨인 카드',
        itemId: '3c1bce0ed6eb3fd39f16b5a0ee04c01b',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 699_999,
        lastSale: null,
        cost: null,
        performanceKey: 'f0f2b6ec3b23cd23',
        performanceLabel: '경매장 카드',
        card: cardOf('머리어깨', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      },
      {
        itemName: '베누스 딜러 머리어깨 보주',
        itemId: null,
        itemRarity: '유니크',
        fame: 210,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '흩어지는 찬사의 비단', count: 135 },
        performanceKey: '9435300be2c5ad01',
        performanceLabel: '재화 교환 보주',
        card: cardOf('머리어깨', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '정직한 픽툼 카드',
        itemId: '8a4cb5d8c2aadcaa84bc433f5aa7933b',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 5_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '1d652ee94b6a5aa4',
        card: cardOf('상의', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '90' }
        ])
      },
      {
        itemName: '폭주하는 욕망의 현신 카드',
        itemId: '6f48ce12a44f3234635573a6ba0615d8',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: null,
        lastSale: null,
        cost: null,
        performanceKey: '1d652ee94b6a5aa4',
        card: cardOf('상의', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '90' }
        ])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '백금의 행운, 엘리브 카드',
        itemId: 'd9b8fb2e0aaeead63f6ab2c99b8bb3ae',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 3_300_000,
        lastSale: null,
        cost: null,
        performanceKey: '4c56c284f1af3b6b',
        card: cardOf('하의', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '90' }
        ])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '무관심한 카리타 카드',
        itemId: 'c055fd564f4d5d5460d242fcb590995b',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 18_000,
        lastSale: null,
        cost: null,
        performanceKey: 'f084d0609479f97a',
        card: cardOf('벨트', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      },
      {
        itemName: '적아 울라드 카드',
        itemId: '782eed72c6ce2a015b7b9d08516a6dc4',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 518_900,
        lastSale: null,
        cost: null,
        performanceKey: 'f084d0609479f97a',
        card: cardOf('벨트', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '왜곡된 욕신, 루브라 카드',
        itemId: 'fa303a20ed4b974f754728a37a542b58',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 770_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd77f28782a78f808',
        card: cardOf('신발', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      },
      {
        itemName: '요기를 머금은 요무무 카드',
        itemId: '0bab2072ca12e18547df3de7e6967aa0',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 800_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd77f28782a78f808',
        card: cardOf('신발', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' },
          { name: '힘', value: '40' }
        ])
      }
    ]
  },
  {
    category: 'WEAPON',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '허망한 맹신, 호스디그 카드',
        itemId: 'cceb886a8e28517bb3dce05ddb85c2e7',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 25_501,
        lastSale: null,
        cost: null,
        performanceKey: 'bdd3faaf1658bf20',
        performanceLabel: '모든 속성 강화 +15',
        card: cardOf('무기', [{ name: '모든 속성 강화', value: '15' }])
      },
      {
        itemName: '상공인협의회 무기 보주 선택 상자 (딜러)',
        itemId: null,
        itemRarity: '유니크',
        fame: 196,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '상공인협의회 은화', count: 5 },
        performanceKey: '22fba7bd3d6179d6',
        performanceLabel: '단일 속성 강화 +15',
        card: cardOf('무기', [{ name: '단일 속성 강화', value: '15' }])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '불길한 사벨리 카드',
        itemId: '752294fe685f17b9ce90aeb2391e14d5',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 644_444,
        lastSale: null,
        cost: null,
        performanceKey: 'ab8de30e4a804ed5',
        card: cardOf('팔찌', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      },
      {
        itemName: '결백의 페카토르 카드',
        itemId: '637941150225591ae4bd46cf5d79e048',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 690_000,
        lastSale: null,
        cost: null,
        performanceKey: 'ab8de30e4a804ed5',
        card: cardOf('팔찌', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '인공신 프로토타입 카드',
        itemId: '09a601253762209fe85a1ada1e12319e',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 2_444_444,
        lastSale: null,
        cost: null,
        performanceKey: '710aafe28570de41',
        card: cardOf('목걸이', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      },
      {
        itemName: '첫 기억을 간직한 자 카드',
        itemId: '60d949ca73fe7451d909668aeb6cbc02',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 4_880_000,
        lastSale: null,
        cost: null,
        performanceKey: '710aafe28570de41',
        card: cardOf('목걸이', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'RING',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '숲의 전언자 카밀라 카드',
        itemId: '4bc42411ce4b675bdb4569016c7c744b',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 630_000,
        lastSale: null,
        cost: null,
        performanceKey: '696186a7fda53f8f',
        card: cardOf('반지', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      },
      {
        itemName: '침묵의 카라 카드',
        itemId: 'f829d309706d6475e3547239f0d4a33e',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 650_000,
        lastSale: null,
        cost: null,
        performanceKey: '696186a7fda53f8f',
        card: cardOf('반지', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모든 속성 강화', value: '35' }
        ])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '선별자 룬디어 카드',
        itemId: '012982b7a8ac64c1254465f4b4a2df5f',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 4_790_000,
        lastSale: null,
        cost: null,
        performanceKey: '5453e0d1260c413e',
        card: cardOf('보조장비', [
          { name: '공격력 증폭', value: '3%' },
          { name: '모든 속성 강화', value: '12' }
        ])
      },
      {
        itemName: '아홉 꼬리 블로나 카드',
        itemId: 'ab9dbde7dbdcc928b59b2e61be3eb772',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 5_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '5453e0d1260c413e',
        card: cardOf('보조장비', [
          { name: '공격력 증폭', value: '3%' },
          { name: '모든 속성 강화', value: '12' }
        ])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '무결한 죽음 비시마 카드',
        itemId: '82860b0263f402ba27985cbf66e634ef',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 696_528,
        lastSale: null,
        cost: null,
        performanceKey: 'b080f9bfb48fce0e',
        card: cardOf('마법석', [{ name: '모든 속성 강화', value: '40' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'dealer',
    tier: '준종결',
    items: [
      {
        itemName: '붕괴한 광신, 마흐나발 카드',
        itemId: 'a01482575969f1e08bfab52f11ca477c',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 7_400_000,
        lastSale: null,
        cost: null,
        performanceKey: '4d33ef2b34a8b5fc',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '25' },
          { name: '힘', value: '100' }
        ])
      },
      {
        itemName: '무지의 악 나벨 카드',
        itemId: '3586914de44ed2371ae76d7424e1fe17',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 9_800_000,
        lastSale: null,
        cost: null,
        performanceKey: '4d33ef2b34a8b5fc',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '25' },
          { name: '힘', value: '100' }
        ])
      }
    ]
  },

  // === DEALER: 배럭 ===
  {
    category: 'SHOULDER',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '벌목꾼 그레일로 카드',
        itemId: 'ddb540124b10dfeb013a17654835e081',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 30_000,
        lastSale: null,
        cost: null,
        performanceKey: 'ebc232e7d630e722',
        card: cardOf('머리어깨', [
          { name: '최종 데미지 증가', value: '1.5%' },
          { name: '힘', value: '40' }
        ])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '황금의 광채 베누스 카드',
        itemId: '6c45d5c14e109bd8a3202f0d245cd619',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 550_000,
        lastSale: null,
        cost: null,
        performanceKey: '563068e7a2cf740c',
        performanceLabel: '경매장 카드',
        card: cardOf('상의', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '물리 공격력', value: '110' }
        ])
      },
      {
        itemName: '아포칼립스 딜러 상의 보주',
        itemId: null,
        itemRarity: '유니크',
        fame: 221,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '안개의 소명', count: 120 },
        performanceKey: '164419a814fbff56',
        performanceLabel: '재화 교환 보주',
        card: cardOf('상의', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '물리 공격력', value: '110' }
        ])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '땅지기 스크리본 카드',
        itemId: '2ef06fb638a19164998a97d54aeeed51',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 20_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd5410c88c69b1760',
        performanceLabel: '경매장 카드',
        card: cardOf('하의', [
          { name: '물리 공격력', value: '110' },
          { name: '힘', value: '80' }
        ])
      },
      {
        itemName: '미카엘라 딜러 하의 보주',
        itemId: null,
        itemRarity: '유니크',
        fame: 221,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '여명의 빛망울', count: 240 },
        performanceKey: 'e4d81caab4284537',
        performanceLabel: '재화 교환 보주',
        card: cardOf('하의', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '물리 공격력', value: '110' }
        ])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '무관심한 카리타 카드',
        itemId: 'c055fd564f4d5d5460d242fcb590995b',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 18_000,
        lastSale: null,
        cost: null,
        performanceKey: 'f084d0609479f97a',
        card: cardOf('벨트', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '물리 공격력', value: '10' }
        ])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '참혹의 트라우마트 카드',
        itemId: 'd8e7d035af52463ff01b22176029b222',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 34_444,
        lastSale: null,
        cost: null,
        performanceKey: 'fe3d1b7fb0818d57',
        performanceLabel: '경매장 카드',
        card: cardOf('신발', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '힘', value: '40' }
        ])
      },
      {
        itemName: '깨어난 숲 딜러 신발 보주',
        itemId: null,
        itemRarity: '유니크',
        fame: 196,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '잊혀진 빛', count: 40 },
        performanceKey: '6c17cd5df0808e84',
        performanceLabel: '재화 교환 보주',
        card: cardOf('신발', [
          { name: '최종 데미지 증가', value: '1%' },
          { name: '힘', value: '40' }
        ])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '닻 내리는 훌리즈 카드',
        itemId: 'a89abf30aead907737317589b63a7764',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 39_000,
        lastSale: null,
        cost: null,
        performanceKey: '5bae32462b2a95af',
        card: cardOf('팔찌', [{ name: '모든 속성 강화', value: '33' }])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '둥지짓는 베로로 카드',
        itemId: 'df90f9db0399aea50bd171fff4157fee',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 34_000,
        lastSale: null,
        cost: null,
        performanceKey: '8b4abe64a758fb22',
        card: cardOf('목걸이', [{ name: '모든 속성 강화', value: '33' }])
      }
    ]
  },
  {
    category: 'RING',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '모사꾼 체셔 카드',
        itemId: '67891761385adf1d932526e98ddbdf65',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 45_005,
        lastSale: null,
        cost: null,
        performanceKey: '4a9afcf6c63520c5',
        card: cardOf('반지', [{ name: '모든 속성 강화', value: '33' }])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '희망의 속삭임 레미엘 카드',
        itemId: '8745d6c19285f33c027cd76d1b43891d',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 31_111,
        lastSale: null,
        cost: null,
        performanceKey: '2c462283c14e05f2',
        card: cardOf('보조장비', [
          { name: '최종 데미지 증가', value: '2%' },
          { name: '모든 속성 강화', value: '8' }
        ])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '큰 어른 루톤 카드',
        itemId: '4b1f9f44f294a0f93588dea0d39a80ac',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 777_777,
        lastSale: null,
        cost: null,
        performanceKey: '2bbe913592affd95',
        card: cardOf('마법석', [{ name: '모든 속성 강화', value: '35' }])
      },
      {
        itemName: '요격대 테아스 카드',
        itemId: 'a05c3f54258c5347fa4b7f43ebd7a0a6',
        itemRarity: '유니크',
        fame: 221,
        unitPrice: null,
        lastSale: { unitPrice: 700_000, soldDate: '2026-12-31' },
        cost: null,
        performanceKey: '2bbe913592affd95',
        card: cardOf('마법석', [{ name: '모든 속성 강화', value: '35' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'dealer',
    tier: '배럭',
    items: [
      {
        itemName: '뒤얽힌 사념 : 재앙 카드',
        itemId: '427293f14fd3f45522898e5f66ade0e3',
        itemRarity: '유니크',
        fame: 178,
        unitPrice: 26_000,
        lastSale: null,
        cost: null,
        performanceKey: '065b49c7cb5df2ae',
        performanceLabel: '모든 속성 강화 +11',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '11' },
          { name: '힘', value: '50' }
        ])
      },
      {
        itemName: '역병을 담은 눈, 옴마 카드',
        itemId: 'fabcd3a01597550d74739baca0cd60d3',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 795_067,
        lastSale: null,
        cost: null,
        performanceKey: '2cdb44ee129908c8',
        performanceLabel: '모든 속성 강화 +15',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '15' },
          { name: '힘', value: '70' }
        ])
      },
      {
        itemName: '무의식의 테르미누스 카드',
        itemId: 'f1b324e2b3ce1f13edf79147b95c7b5a',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 1_500_000,
        lastSale: null,
        cost: null,
        performanceKey: '2cdb44ee129908c8',
        performanceLabel: '모든 속성 강화 +15',
        card: cardOf('귀걸이', [
          { name: '모든 속성 강화', value: '15' },
          { name: '힘', value: '70' }
        ])
      }
    ]
  },

  // === BUFFER: 종결 ===
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '일각수 크라켄 카드',
        itemId: '23bc91d20f0640bff7056bb9fc1a9f28',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 690_315,
        lastSale: null,
        cost: null,
        performanceKey: 'b019150ef5b6094f',
        card: cardOf('머리어깨', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '신실한 소코르스 카드',
        itemId: 'c356034de6089f6599be09e0305fd5ea',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 106_500_000,
        lastSale: null,
        cost: null,
        performanceKey: '76848028009ec48d',
        card: cardOf('상의', [{ name: '지능', value: '210' }])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '마법을 품은 배니부 카드',
        itemId: '2abf4a1103ef88fde63cf9b0a110422d',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 2_540_000,
        lastSale: null,
        cost: null,
        performanceKey: '3c8685ea700010cd',
        card: cardOf('하의', [{ name: '지능', value: '210' }])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '최후의 테아나 카드',
        itemId: '809f27840312af5097094cf9a09548f6',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 4_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd6d80c99b6d81e6b',
        card: cardOf('벨트', [
          { name: '지능', value: '120' },
          { name: '마법 크리티컬 히트', value: '7%' }
        ])
      },
      {
        itemName: '재앙을 일으키는 육신 카드',
        itemId: 'af298490c509cf7411d2e5728dd8d6d6',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 4_887_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd6d80c99b6d81e6b',
        card: cardOf('벨트', [
          { name: '지능', value: '120' },
          { name: '마법 크리티컬 히트', value: '7%' }
        ])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '치유의 손길 라파엘 카드',
        itemId: 'e3a3309fb7f49c465a78466e28d5b994',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 43_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '24f8743af5b8ef0b',
        card: cardOf('신발', [{ name: '지능', value: '170' }])
      }
    ]
  },
  {
    category: 'WEAPON',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '영혼의 안내자 사리엘 카드',
        itemId: 'c6eff9fae931a04e0cee7027f2d6a046',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 525_555,
        lastSale: null,
        cost: null,
        performanceKey: 'a082ccb3885b2d0c',
        card: cardOf('무기', [
          { name: '지능', value: '110' },
          { name: '캐스트속도', value: '7%' }
        ])
      },
      {
        itemName: '안개신의 무의식 카드',
        itemId: '0239b1478c2a8214e70eac57581cddd2',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 589_999,
        lastSale: null,
        cost: null,
        performanceKey: 'a082ccb3885b2d0c',
        card: cardOf('무기', [
          { name: '지능', value: '110' },
          { name: '캐스트속도', value: '7%' }
        ])
      },
      {
        itemName: '뒤쫓는 자 제논 카드',
        itemId: '12a4a6ce6c34b550563f9fc9bf2ec3e6',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 777_777,
        lastSale: null,
        cost: null,
        performanceKey: 'a082ccb3885b2d0c',
        card: cardOf('무기', [
          { name: '지능', value: '110' },
          { name: '캐스트속도', value: '7%' }
        ])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '가려진 정의 미카엘 카드',
        itemId: '54ca23697b18f72eca1a3bc8c4c8b442',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 30_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'dbf09c5ad5e70968',
        card: cardOf('팔찌', [{ name: '지능', value: '120' }])
      },
      {
        itemName: '광포의 마흐나발 카드',
        itemId: '8385f8e92ee9413839b84703f68271db',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: null,
        lastSale: { unitPrice: 26_999_999, soldDate: '2026-12-29' },
        cost: null,
        performanceKey: 'dbf09c5ad5e70968',
        card: cardOf('팔찌', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '더러운 피를 흘리는 자 카드',
        itemId: '3493ade40cfe2c70e8afaf7ad7aeca73',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 14_200_000,
        lastSale: null,
        cost: null,
        performanceKey: '9d010e8378b80b09',
        card: cardOf('목걸이', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'RING',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '3대대 부관 철편자 카르케오 카드',
        itemId: '783a58949707168439e96189662f5783',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 2_700_000,
        lastSale: null,
        cost: null,
        performanceKey: '18e5c3c8c0cf18b4',
        card: cardOf('반지', [{ name: '지능', value: '120' }])
      },
      {
        itemName: '인공신 2호 아니마 카드',
        itemId: '078630e1f610eee7c724e477d13425b2',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 2_799_999,
        lastSale: null,
        cost: null,
        performanceKey: '18e5c3c8c0cf18b4',
        card: cardOf('반지', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '자유로운 이카 카드',
        itemId: 'b04b0dba9140a05fe1efe5b132a32be9',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 15_480_000,
        lastSale: null,
        cost: null,
        performanceKey: 'b70490949f1016c7',
        card: cardOf('보조장비', [{ name: '지능', value: '200' }])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '해방된 비올렌티아 카드',
        itemId: 'e9e6e8a494598dc2a54b48bb70b8f34f',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 700_000,
        lastSale: null,
        cost: null,
        performanceKey: 'c52ef2cfcf35e485',
        card: cardOf('마법석', [{ name: '지능', value: '190' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'buffer',
    tier: '종결',
    items: [
      {
        itemName: '타락한 사도 미카엘라 카드',
        itemId: '94759f60b71abea7e535bdd3d2aa9e21',
        itemRarity: '레전더리',
        fame: 278,
        unitPrice: 310_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'cd87f43736ee6c88',
        card: cardOf('귀걸이', [{ name: '지능', value: '300' }])
      }
    ]
  },

  // === BUFFER: 준종결 (대표 핵심 부위 포함) ===
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '코드네임 게이볼그 카드',
        itemId: 'c09eac574c6fb330c8ef3795d54d2371',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 700_000,
        lastSale: null,
        cost: null,
        performanceKey: '1665e76dbb04f07e',
        card: cardOf('머리어깨', [{ name: '지능', value: '100' }])
      },
      {
        itemName: '베누스 버퍼 머리어깨 보주',
        itemId: null,
        itemRarity: '유니크',
        fame: 210,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '흩어지는 찬사의 비단', count: 135 },
        performanceKey: 'cf29115787b3034b',
        card: cardOf('머리어깨', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '눈물짓는 블리스 카드',
        itemId: '933c9d25ae56e94cca60586a76da64dc',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 888_888,
        lastSale: null,
        cost: null,
        performanceKey: '9a607c230444322e',
        card: cardOf('상의', [{ name: '지능', value: '125' }])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '배낭지기 배니부 카드',
        itemId: 'a78228f65b4fb154e210d0d4b84a5508',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 700_000,
        lastSale: null,
        cost: null,
        performanceKey: 'fd875a62adc616f1',
        card: cardOf('하의', [{ name: '지능', value: '125' }])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '추락한 크리테스 카드',
        itemId: 'aa5a7fba1ad7ac02921e2af27c0acd34',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 30_000,
        lastSale: null,
        cost: null,
        performanceKey: '78f046af26b3ed59',
        card: cardOf('벨트', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '불타는 신수, 세미아니 카드',
        itemId: 'fa303a20ed4b974f754728a37a542b58',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 1_200_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-shoes-semi',
        card: cardOf('신발', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'WEAPON',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '뒤얽힌 사념 : 종언 카드',
        itemId: 'b8a176f8d5c0f0805e4a6320b312688f',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 24_999,
        lastSale: null,
        cost: null,
        performanceKey: '08d54af935cdfd4f',
        card: cardOf('무기', [{ name: '지능', value: '100' }])
      },
      {
        itemName: '상공인협의회 무기 보주 선택 상자 (버퍼)',
        itemId: null,
        itemRarity: '유니크',
        fame: 196,
        unitPrice: null,
        lastSale: null,
        cost: { currencyName: '상공인협의회 은화', count: 5 },
        performanceKey: '7a3bb06e2f12d546',
        card: cardOf('무기', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '안개 속의 감시자 카드',
        itemId: '752294fe685f17b9ce90aeb2391e14d5',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 950_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-wrist-semi',
        card: cardOf('팔찌', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '침묵하는 기록자 카드',
        itemId: '09a601253762209fe85a1ada1e12319e',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 1_100_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-amulet-semi',
        card: cardOf('목걸이', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'RING',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '안개의 서약 카드',
        itemId: '4bc42411ce4b675bdb4569016c7c744b',
        itemRarity: '레전더리',
        fame: 210,
        unitPrice: 820_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-ring-semi',
        card: cardOf('반지', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '조율자 메리 카드',
        itemId: '012982b7a8ac64c1254465f4b4a2df5f',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 2_300_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-support-semi',
        card: cardOf('보조장비', [{ name: '지능', value: '150' }])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '고요한 성녀 카드',
        itemId: '82860b0263f402ba27985cbf66e634ef',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 650_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-magic-semi',
        card: cardOf('마법석', [{ name: '지능', value: '150' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'buffer',
    tier: '준종결',
    items: [
      {
        itemName: '속삭이는 사도 카드',
        itemId: 'a01482575969f1e08bfab52f11ca477c',
        itemRarity: '레전더리',
        fame: 240,
        unitPrice: 6_714_442,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-earring-semi',
        card: cardOf('귀걸이', [{ name: '지능', value: '220' }])
      }
    ]
  },

  // === BUFFER: 배럭 ===
  {
    category: 'SHOULDER',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '파종하는 머크 카드',
        itemId: 'a3c38153157ed2ca6d4c5a5ab6e18b3d',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 50_000,
        lastSale: null,
        cost: null,
        performanceKey: 'b7ece523e2bf6d5e',
        card: cardOf('머리어깨', [{ name: '지능', value: '110' }])
      }
    ]
  },
  {
    category: 'JACKET',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '미의 여신 베누스 카드',
        itemId: '6cd16e3b592a40fda19657a39ff951c0',
        itemRarity: '레전더리',
        fame: 221,
        unitPrice: 589_999,
        lastSale: null,
        cost: null,
        performanceKey: '06c1601e34eb0f83',
        card: cardOf('상의', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'PANTS',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '지혜를 간직한 그레이슨 카드',
        itemId: 'f8b7511e7f6370cbf43324cd5f5fea33',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 24_998,
        lastSale: null,
        cost: null,
        performanceKey: '8cc82dd6ea6b5303',
        card: cardOf('하의', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'WAIST',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '추락한 크리테스 카드',
        itemId: 'aa5a7fba1ad7ac02921e2af27c0acd34',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 30_000,
        lastSale: null,
        cost: null,
        performanceKey: '78f046af26b3ed59',
        card: cardOf('벨트', [{ name: '지능', value: '100' }])
      }
    ]
  },
  {
    category: 'SHOES',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '유랑하는 치유사 카드',
        itemId: 'd8e7d035af52463ff01b22176029b222',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 40_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-shoes-alt',
        card: cardOf('신발', [{ name: '지능', value: '90' }])
      }
    ]
  },
  {
    category: 'WRIST',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '순례자의 기도 카드',
        itemId: 'a89abf30aead907737317589b63a7764',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 35_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-wrist-alt',
        card: cardOf('팔찌', [{ name: '지능', value: '90' }])
      }
    ]
  },
  {
    category: 'AMULET',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '은빛 축복 카드',
        itemId: 'df90f9db0399aea50bd171fff4157fee',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 32_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-amulet-alt',
        card: cardOf('목걸이', [{ name: '지능', value: '90' }])
      }
    ]
  },
  {
    category: 'RING',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '성당의 종소리 카드',
        itemId: '67891761385adf1d932526e98ddbdf65',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 38_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-ring-alt',
        card: cardOf('반지', [{ name: '지능', value: '90' }])
      }
    ]
  },
  {
    category: 'SUPPORT',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '빛의 인도자 카드',
        itemId: '8745d6c19285f33c027cd76d1b43891d',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 45_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-support-alt',
        card: cardOf('보조장비', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'MAGIC_STON',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '기원의 수호자 카드',
        itemId: '4b1f9f44f294a0f93588dea0d39a80ac',
        itemRarity: '유니크',
        fame: 210,
        unitPrice: 68_000,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-magic-alt',
        card: cardOf('마법석', [{ name: '지능', value: '120' }])
      }
    ]
  },
  {
    category: 'EARRING',
    role: 'buffer',
    tier: '배럭',
    items: [
      {
        itemName: '여명의 메아리 카드',
        itemId: '427293f14fd3f45522898e5f66ade0e3',
        itemRarity: '유니크',
        fame: 196,
        unitPrice: 59_970,
        lastSale: null,
        cost: null,
        performanceKey: 'buffer-earring-alt',
        card: cardOf('귀걸이', [{ name: '지능', value: '150' }])
      }
    ]
  },

  // === ALL: 칭호, 크리쳐, 오라 ===
  {
    category: 'TITLE',
    role: 'all',
    tier: '종결',
    items: [
      {
        itemName: '군자의 사계',
        itemId: 'efef96c0ebc3ace0a7aed5bb82b4ff67',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 20_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'c731bbe28a5433e4',
        performanceLabel: '일반 칭호'
      },
      {
        itemName: '프로스트의 전설',
        itemId: '42fd3d4144f788b37ed19c70281dcda6',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 21_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'c731bbe28a5433e4',
        performanceLabel: '일반 칭호'
      },
      {
        itemName: '천공의 지배자',
        itemId: '157903e48399874bc18b35d276b3ef1b',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 25_000_000,
        lastSale: null,
        cost: null,
        performanceKey: 'c731bbe28a5433e4',
        performanceLabel: '일반 칭호'
      },
      {
        itemName: '프로스트의 전설 플래티넘',
        itemId: '9107075ce3274db4ebf2de9db4f68465',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 23_000_001,
        lastSale: null,
        cost: null,
        performanceKey: '78fb573ca47c9f9c',
        performanceLabel: '플래티넘 칭호'
      },
      {
        itemName: '군자의 사계 플래티넘',
        itemId: '6dc63c5bd10f0831602085fca75816da',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 26_555_555,
        lastSale: null,
        cost: null,
        performanceKey: '78fb573ca47c9f9c',
        performanceLabel: '플래티넘 칭호'
      },
      {
        itemName: '천공의 지배자 플래티넘',
        itemId: 'eb390b33bfa5d2a59048c1d55338fd60',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 27_980_000,
        lastSale: null,
        cost: null,
        performanceKey: '78fb573ca47c9f9c',
        performanceLabel: '플래티넘 칭호'
      },
      {
        itemName: '종이달 오르골',
        itemId: '4f27c256bdd71c9653677f583f6e43c0',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: 43_950_000,
        lastSale: null,
        cost: null,
        performanceKey: '78fb573ca47c9f9c',
        performanceLabel: '플래티넘 칭호'
      },
      {
        itemName: '황홀한 여름밤 바캉스',
        itemId: 'a51b96291e43d3f8c0ff7e5d49aae610',
        itemRarity: '레어',
        fame: 1123,
        unitPrice: null,
        lastSale: { unitPrice: 39_850_000, soldDate: '2026-12-29' },
        cost: null,
        performanceKey: '78fb573ca47c9f9c',
        performanceLabel: '플래티넘 칭호'
      }
    ]
  },
  {
    category: 'TITLE',
    role: 'all',
    tier: '준종결',
    items: [
      {
        itemName: '소년의 기억을 담은 책',
        itemId: '10247e34b69431114205e81b7a45b2fc',
        itemRarity: '레어',
        fame: 849,
        unitPrice: null,
        lastSale: { unitPrice: 8_506_077, soldDate: '2026-12-02' },
        cost: null,
        performanceKey: 'ba6e3b01eadb4b3a'
      },
      {
        itemName: '진정한 각성을 이룬 자',
        itemId: 'c89a01593a155a3cbaaf272084d8fb57',
        itemRarity: '레어',
        fame: 849,
        unitPrice: null,
        lastSale: null,
        cost: null,
        performanceKey: 'ba6e3b01eadb4b3a'
      },
      {
        itemName: '페스타의 추억',
        itemId: 'bccb3751f41a346966b8ac7dc6afc492',
        itemRarity: '레어',
        fame: 849,
        unitPrice: null,
        lastSale: null,
        cost: null,
        performanceKey: '26591ea00b0dca75'
      }
    ]
  },
  {
    category: 'TITLE',
    role: 'all',
    tier: '배럭',
    items: [
      {
        itemName: '세리아의 풍성한 선물 Ver.2',
        itemId: '29f088750881775babb636fdfda1d705',
        itemRarity: '레어',
        fame: 790,
        unitPrice: 7_290_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd6e6116cee578529'
      }
    ]
  },
  {
    category: 'CREATURE',
    role: 'all',
    tier: '종결',
    items: [
      {
        itemName: '플로럴 스태그 알',
        itemId: 'c0309a930045660131eeaa702ebd0b41',
        itemRarity: '레어',
        fame: 1261,
        unitPrice: 23_750_000,
        lastSale: null,
        cost: null,
        performanceKey: 'fa65e97d70350e8b',
        performanceLabel: '일반 크리쳐'
      },
      {
        itemName: '운명을 담는 재단사 알',
        itemId: 'bf04e5b415fea3989e8607efb4987d14',
        itemRarity: '레어',
        fame: 1261,
        unitPrice: 26_999_999,
        lastSale: null,
        cost: null,
        performanceKey: 'fa65e97d70350e8b',
        performanceLabel: '일반 크리쳐'
      },
      {
        itemName: '플로럴 스태그 플래티넘 알',
        itemId: 'ee6db6da549e14f4c0144c42a867d961',
        itemRarity: '레어',
        fame: 1261,
        unitPrice: 36_999_999,
        lastSale: null,
        cost: null,
        performanceKey: '1cd7cf2adbc9a352',
        performanceLabel: '플래티넘 크리쳐'
      },
      {
        itemName: '치어리더 티아 알',
        itemId: '9bfd6012e67d201af7da3f75d97f9de0',
        itemRarity: '레어',
        fame: 1261,
        unitPrice: 53_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '1cd7cf2adbc9a352',
        performanceLabel: '플래티넘 크리쳐'
      },
      {
        itemName: '트로피컬 가이드 운디네 알',
        itemId: '161ce34497f84534a40c7968e2e6a043',
        itemRarity: '레어',
        fame: 1261,
        unitPrice: 89_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '1cd7cf2adbc9a352',
        performanceLabel: '플래티넘 크리쳐'
      },
      {
        itemName: '운명을 담는 재단사 플래티넘 알',
        itemId: 'a24417947c0090ee56347b7d3d25d940',
        itemRarity: '레어',
        fame: null,
        unitPrice: 59_999_999,
        lastSale: null,
        cost: null,
        performanceKey: null,
        performanceLabel: '기타'
      }
    ]
  },
  {
    category: 'CREATURE',
    role: 'all',
    tier: '준종결',
    items: [
      {
        itemName: '멍멍이 잠수함',
        itemId: '53a4b9b1aca90ddc05f01995d1a88170',
        itemRarity: '레어',
        fame: 991,
        unitPrice: 17_999_999,
        lastSale: null,
        cost: null,
        performanceKey: '80db8881823e51f7'
      },
      {
        itemName: '베테랑 해상구조대 달이',
        itemId: '35ceaaa32c000f7c1eb4c8392376c1be',
        itemRarity: '레어',
        fame: 991,
        unitPrice: 18_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '80db8881823e51f7'
      },
      {
        itemName: 'SD 흰 구름 전령 에를리히',
        itemId: 'b2358abfe3ea375267720b1a9d3dd598',
        itemRarity: '레어',
        fame: 991,
        unitPrice: 40_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '80db8881823e51f7'
      }
    ]
  },
  {
    category: 'CREATURE',
    role: 'all',
    tier: '배럭',
    items: [
      {
        itemName: '다정한 SD 세리아 Ver.2',
        itemId: 'b883afb4ffba0b57056f77c6b9f903f1',
        itemRarity: '레어',
        fame: 810,
        unitPrice: 7_799_999,
        lastSale: null,
        cost: null,
        performanceKey: 'ae1df0cc89b082a2',
        performanceLabel: '명성 810'
      },
      {
        itemName: '페이퍼 래빗',
        itemId: '8182195f35e23c5fd30e05766a4ef907',
        itemRarity: '레어',
        fame: 889,
        unitPrice: 7_850_000,
        lastSale: null,
        cost: null,
        performanceKey: 'd227675f4d333069',
        performanceLabel: '명성 889'
      },
      {
        itemName: '축제의 여왕 페리아',
        itemId: '9b6765f640a4fab4184311a8d628ad1f',
        itemRarity: '레어',
        fame: 889,
        unitPrice: 7_888_887,
        lastSale: null,
        cost: null,
        performanceKey: 'd227675f4d333069',
        performanceLabel: '명성 889'
      }
    ]
  },
  {
    category: 'AURA',
    role: 'all',
    tier: '종결',
    items: [
      {
        itemName: '열대야의 추억',
        itemId: 'c6ca900e513cccb177890939de234227',
        itemRarity: '레어',
        fame: 845,
        unitPrice: 39_997_444,
        lastSale: null,
        cost: null,
        performanceKey: '39e5f07989b712d1'
      },
      {
        itemName: '종이숲 디오라마',
        itemId: '92f56794f27566eff4c6e345fc4105fb',
        itemRarity: '레어',
        fame: 845,
        unitPrice: 65_000_000,
        lastSale: null,
        cost: null,
        performanceKey: '39e5f07989b712d1'
      }
    ]
  },
  {
    category: 'AURA',
    role: 'all',
    tier: '준종결',
    items: [
      {
        itemName: '초월한 폭풍의 기세',
        itemId: '6997321d175648e99eb75adf5c8e2625',
        itemRarity: '레어',
        fame: null,
        unitPrice: 46_999_999,
        lastSale: null,
        cost: null,
        performanceKey: null,
        performanceLabel: '현재 매물'
      },
      {
        itemName: '고결한 영혼의 잔상',
        itemId: '25e7652de779ccea0d8559a3e5bf7e01',
        itemRarity: '레어',
        fame: 645,
        unitPrice: null,
        lastSale: { unitPrice: 14_999_999, soldDate: '2026-12-25' },
        cost: null,
        performanceKey: '228ca26fa5ab616b',
        performanceLabel: '최근 거래'
      }
    ]
  }
]
