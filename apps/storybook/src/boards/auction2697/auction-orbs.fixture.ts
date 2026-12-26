import type { AuctionOrbItem } from '#widgets/auction-orb-choice'

export const contents = [
  { value: 'michaela', label: '미카엘라' },
  { value: 'diregie', label: '디레지에' },
  { value: 'apocalypse', label: '아포칼립스' }
] as const
export type Content = (typeof contents)[number]['value']

// 실험실의 2026년 12월 16일 카드 최저가 예시다.
export const orbs: AuctionOrbItem[] = [
  {
    id: 1,
    icon: './boards/auction2697/diregie.png',
    name: '제6사도 디레지에 보주',
    slot: 'AMULET',
    role: 'dealer',
    effect: {
      display: [
        { name: '모든 속성 강화', value: 35 },
        { name: '최종 데미지 증가', value: '2%' }
      ],
      skillLevel: null
    },
    unitPrice: 19300000
  },
  {
    id: 2,
    icon: './boards/auction2697/blood.png',
    name: '더러운 피를 흘리는 자 보주',
    slot: 'AMULET',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 120 }], skillLevel: 1 },
    unitPrice: 16400000
  },
  {
    id: 3,
    icon: './boards/auction2697/mahnabal.png',
    name: '붕괴한 광신, 마흐나발 보주',
    slot: 'EARRING',
    role: 'dealer',
    effect: {
      display: [
        { name: '모든 속성 강화', value: 25 },
        { name: '올스탯', value: 100 }
      ],
      skillLevel: null
    },
    unitPrice: 7000000
  },
  {
    id: 4,
    icon: './boards/auction2697/largo.png',
    name: '만개한 불신, 라르고 보주',
    slot: 'EARRING',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 250 }], skillLevel: null },
    unitPrice: 10500000
  },
  {
    id: 5,
    icon: './boards/auction2697/pictum.png',
    name: '정직한 픽툼 보주',
    slot: 'JACKET',
    role: 'dealer',
    effect: {
      display: [
        { name: '최종 데미지 증가', value: '2%' },
        { name: '공격력', value: 110 },
        { name: '올스탯', value: 90 }
      ],
      skillLevel: null
    },
    unitPrice: 2500000
  },
  {
    id: 6,
    icon: './boards/auction2697/bliss.png',
    name: '눈물짓는 블리스 보주',
    slot: 'JACKET',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 125 }], skillLevel: 4 },
    unitPrice: 1000000
  },
  {
    id: 7,
    icon: './boards/auction2697/ika.png',
    name: '자유로운 이카 보주',
    slot: 'SUPPORT',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 200 }], skillLevel: null },
    unitPrice: 19300000
  },
  {
    id: 8,
    icon: './boards/auction2697/lopez.png',
    name: '종말의 칼날 로페즈 보주',
    slot: 'JACKET',
    role: 'dealer',
    effect: {
      display: [
        { name: '올스탯', value: 90 },
        { name: '공격력', value: 110 },
        { name: '최종 데미지 증가', value: '3%' }
      ],
      skillLevel: null
    },
    unitPrice: 145888888
  },
  {
    id: 9,
    icon: './boards/auction2697/sokors.png',
    name: '신실한 소코르스 보주',
    slot: 'JACKET',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 210 }], skillLevel: null },
    unitPrice: 70000000
  },
  {
    id: 10,
    icon: './boards/auction2697/michaela.png',
    name: '무너진 성자 미카엘라 보주',
    slot: 'WRIST',
    role: 'dealer',
    effect: {
      display: [
        { name: '모든 속성 강화', value: 35 },
        { name: '최종 데미지 증가', value: '2%' }
      ],
      skillLevel: null
    },
    unitPrice: 26300000
  },
  {
    id: 11,
    icon: './boards/auction2697/michael.png',
    name: '가려진 정의 미카엘 보주',
    slot: 'WRIST',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 120 }], skillLevel: 1 },
    unitPrice: 21500000
  },
  {
    id: 12,
    icon: './boards/auction2697/uriel.png',
    name: '진리의 불꽃 우리엘 보주',
    slot: 'SHOES',
    role: 'dealer',
    effect: {
      display: [
        { name: '올스탯', value: 50 },
        { name: '공격력', value: 15 },
        { name: '최종 데미지 증가', value: '3%' },
        { name: '크리티컬', value: '3%' }
      ],
      skillLevel: null
    },
    unitPrice: 34000000
  },
  {
    id: 13,
    icon: './boards/auction2697/raphael.png',
    name: '치유의 손길 라파엘 보주',
    slot: 'SHOES',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 170 }], skillLevel: null },
    unitPrice: 36999999
  },
  {
    id: 14,
    icon: './boards/auction2697/truth.png',
    name: '진실을 꿰뚫어 보는 자 보주',
    slot: 'EARRING',
    role: 'dealer',
    effect: {
      display: [
        { name: '모든 속성 강화', value: 35 },
        { name: '올스탯', value: 120 }
      ],
      skillLevel: null
    },
    unitPrice: null
  },
  {
    id: 15,
    icon: './boards/auction2697/fallen.png',
    name: '타락한 사도 미카엘라 보주',
    slot: 'EARRING',
    role: 'buffer',
    effect: { display: [{ name: '올스탯', value: 300 }], skillLevel: null },
    unitPrice: null
  }
]

export const groups: Record<Content, number[]> = {
  diregie: [1, 2, 3, 4],
  apocalypse: [5, 6, 7, 8, 9],
  michaela: [10, 11, 12, 13, 14, 15, 1, 2]
}
