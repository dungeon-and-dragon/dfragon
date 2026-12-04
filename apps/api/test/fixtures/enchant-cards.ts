import type { EnchantCardRow } from '../../src/domain/equipment-simulation/index.js'

// 테스트 캐릭터가 착용한 카드와 테스트가 고르는 카드만 담은 마법부여 카드 명성 표다. 운영 표는 스킬 계산 모듈이 준다.
// 같은 옵션에 명성이 다른 카드(반지 모든 속성 강화 25, 26 등)는 그대로 여러 행으로 둔다.
export const TEST_ENCHANT_CARDS: readonly EnchantCardRow[] = [
  {
    name: null,
    slots: ['AMULET'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 130
  },
  {
    name: null,
    slots: ['AMULET'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: '검은 마물의 편린 카드',
    slots: ['AMULET'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['AMULET'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 }
    ],
    skillLevels: [1, 1, 1, 1, 1],
    fame: 221
  },
  {
    name: null,
    slots: ['EARRING'],
    status: [
      { name: '모든 속성 강화', value: 11 },
      { name: '힘', value: 50 },
      { name: '지능', value: 50 },
      { name: '체력', value: 50 },
      { name: '정신력', value: 50 }
    ],
    skillLevels: [],
    fame: 178
  },
  {
    name: null,
    slots: ['EARRING'],
    status: [
      { name: '힘', value: 250 },
      { name: '지능', value: 250 },
      { name: '체력', value: 250 },
      { name: '정신력', value: 250 }
    ],
    skillLevels: [],
    fame: 240
  },
  {
    name: null,
    slots: ['JACKET'],
    status: [
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 },
      { name: '힘', value: 90 },
      { name: '지능', value: 90 },
      { name: '최종 데미지 증가', value: '2%' }
    ],
    skillLevels: [],
    fame: 240
  },
  {
    name: null,
    slots: ['JACKET'],
    status: [
      { name: '물리 공격력', value: 50 },
      { name: '마법 공격력', value: 50 },
      { name: '독립 공격력', value: 50 },
      { name: '힘', value: 20 },
      { name: '지능', value: 20 }
    ],
    skillLevels: [],
    fame: 130
  },
  {
    name: null,
    slots: ['JACKET'],
    status: [
      { name: '최종 데미지 증가', value: '2%' },
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 },
      { name: '힘', value: 90 },
      { name: '지능', value: 90 }
    ],
    skillLevels: [],
    fame: 240
  },
  {
    name: '정직한 픽툼 카드',
    slots: ['JACKET'],
    status: [
      { name: '최종 데미지 증가', value: '2%' },
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 },
      { name: '힘', value: 90 },
      { name: '지능', value: 90 }
    ],
    skillLevels: [],
    fame: 240
  },
  {
    name: '폭주하는 욕망의 현신 카드',
    slots: ['JACKET'],
    status: [
      { name: '최종 데미지 증가', value: '2%' },
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 },
      { name: '힘', value: 90 },
      { name: '지능', value: 90 }
    ],
    skillLevels: [],
    fame: 240
  },
  {
    name: null,
    slots: ['JACKET'],
    status: [
      { name: '힘', value: 125 },
      { name: '지능', value: 125 },
      { name: '체력', value: 125 },
      { name: '정신력', value: 125 }
    ],
    skillLevels: [4, 4, 4, 4, 4],
    fame: 240
  },
  {
    name: null,
    slots: ['MAGIC_STON'],
    status: [{ name: '모든 속성 강화', value: 25 }],
    skillLevels: [],
    fame: 178
  },
  {
    name: null,
    slots: ['MAGIC_STON'],
    status: [
      { name: '힘', value: 190 },
      { name: '지능', value: 190 },
      { name: '체력', value: 190 },
      { name: '정신력', value: 190 }
    ],
    skillLevels: [],
    fame: 278
  },
  {
    name: null,
    slots: ['PANTS'],
    status: [
      { name: '물리 공격력', value: 50 },
      { name: '마법 공격력', value: 50 },
      { name: '독립 공격력', value: 50 },
      { name: '힘', value: 20 },
      { name: '지능', value: 20 }
    ],
    skillLevels: [],
    fame: 130
  },
  {
    name: null,
    slots: ['PANTS'],
    status: [
      { name: '힘', value: 125 },
      { name: '지능', value: 125 },
      { name: '체력', value: 125 },
      { name: '정신력', value: 125 }
    ],
    skillLevels: [4, 4, 4, 4, 4],
    fame: 240
  },
  {
    name: '검은 마물의 편린 카드',
    slots: ['RING'],
    status: [{ name: '모든 속성 강화', value: 25 }],
    skillLevels: [],
    fame: 130
  },
  {
    name: '모사꾼 체셔 카드',
    slots: ['RING'],
    status: [{ name: '모든 속성 강화', value: 25 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['RING'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 130
  },
  {
    name: null,
    slots: ['RING'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: '검은 마물의 편린 카드',
    slots: ['RING'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['RING'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 }
    ],
    skillLevels: [1, 1, 1, 1, 1],
    fame: 221
  },
  {
    name: null,
    slots: ['SHOES'],
    status: [
      { name: '힘', value: 100 },
      { name: '지능', value: 100 },
      { name: '체력', value: 100 },
      { name: '정신력', value: 100 }
    ],
    skillLevels: [3, 3, 3, 3, 3],
    fame: 210
  },
  {
    name: null,
    slots: ['SHOES'],
    status: [
      { name: '힘', value: 35 },
      { name: '지능', value: 35 },
      { name: '물리 크리티컬 히트', value: '5%' },
      { name: '마법 크리티컬 히트', value: '5%' }
    ],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['SHOULDER'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 }
    ],
    skillLevels: [3, 3, 3, 3, 3],
    fame: 221
  },
  {
    name: null,
    slots: ['SHOULDER'],
    status: [
      { name: '힘', value: 35 },
      { name: '지능', value: 35 },
      { name: '물리 크리티컬 히트', value: '5%' },
      { name: '마법 크리티컬 히트', value: '5%' }
    ],
    skillLevels: [],
    fame: 156
  },
  {
    name: '폭투 드랙스 카드',
    slots: ['SUPPORT'],
    status: [{ name: '독립 공격력', value: 42 }],
    skillLevels: [],
    fame: 106
  },
  {
    name: null,
    slots: ['SUPPORT'],
    status: [
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 }
    ],
    skillLevels: [],
    fame: 178
  },
  {
    name: '장막 속의 클라디스 카드',
    slots: ['SUPPORT'],
    status: [
      { name: '물리 공격력', value: 110 },
      { name: '마법 공격력', value: 110 },
      { name: '독립 공격력', value: 110 }
    ],
    skillLevels: [],
    fame: 178
  },
  {
    name: null,
    slots: ['SUPPORT'],
    status: [
      { name: '힘', value: 100 },
      { name: '지능', value: 100 },
      { name: '체력', value: 100 },
      { name: '정신력', value: 100 }
    ],
    skillLevels: [3, 3, 3, 3, 3],
    fame: 221
  },
  {
    name: null,
    slots: ['TITLE'],
    status: [
      { name: '모든 속성 강화', value: 4 },
      { name: '힘', value: 25 },
      { name: '지능', value: 25 },
      { name: '체력', value: 25 },
      { name: '정신력', value: 25 }
    ],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['WAIST'],
    status: [
      { name: '물리 공격력', value: 30 },
      { name: '마법 공격력', value: 30 },
      { name: '독립 공격력', value: 30 },
      { name: '최종 데미지 증가', value: '1%' },
      { name: '물리 크리티컬 히트', value: '3%' },
      { name: '마법 크리티컬 히트', value: '3%' }
    ],
    skillLevels: [],
    fame: 196
  },
  {
    name: null,
    slots: ['WAIST'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 },
      { name: '물리 크리티컬 히트', value: '7%' },
      { name: '마법 크리티컬 히트', value: '7%' }
    ],
    skillLevels: [3, 3, 3, 3, 3],
    fame: 221
  },
  {
    name: null,
    slots: ['WAIST'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 },
      { name: '물리 크리티컬 히트', value: '7%' },
      { name: '마법 크리티컬 히트', value: '7%' }
    ],
    skillLevels: [3, 3, 3, 3, 3],
    fame: 278
  },
  {
    name: null,
    slots: ['WEAPON'],
    status: [{ name: '암속성강화', value: 13 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['WEAPON'],
    status: [
      { name: '힘', value: 110 },
      { name: '지능', value: 110 },
      { name: '체력', value: 110 },
      { name: '정신력', value: 110 },
      { name: '캐스트속도', value: '7%' }
    ],
    skillLevels: [],
    fame: 210
  },
  {
    name: null,
    slots: ['WRIST'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 130
  },
  {
    name: null,
    slots: ['WRIST'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: '검은 마물의 편린 카드',
    slots: ['WRIST'],
    status: [{ name: '모든 속성 강화', value: 26 }],
    skillLevels: [],
    fame: 156
  },
  {
    name: null,
    slots: ['WRIST'],
    status: [
      { name: '힘', value: 120 },
      { name: '지능', value: 120 },
      { name: '체력', value: 120 },
      { name: '정신력', value: 120 }
    ],
    skillLevels: [1, 1, 1, 1, 1],
    fame: 221
  }
]
