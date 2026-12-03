import {
  CREATURE_SLOT,
  type ItemStats,
  type SetStats,
  TITLE_SLOT,
  WEAPON_AVATAR_SLOT,
  WEAPON_SLOT
} from '#entities/ranking'

// 비율은 #2354 시안의 웨펀마스터 값이고, 패치 후는 합성 값이다. 세트 id와 아이템 이름은 게임 데이터 그대로이고 무기 itemId는 합성 값이다.
const BEFORE_SAMPLE = 4000
const AFTER_SAMPLE = 3200

type Shares = readonly (readonly [string, number, number])[]

const EQUIPMENT_SETS: Shares = [
  ['b92ca7784123b5fea9cea40144925194', 23.8, 28.6],
  ['7f788a703a87d783079b41d0fe6448c9', 22.3, 19.5],
  ['2877466bc2fc8bedf7799d88167c9fe3', 2.6, 0.9],
  ['11f7d203a05ea6f13300c0facb39f11e', 12.3, 12],
  ['3af7c961e7d8cd8b5b42c5f82af2a0ad', 5, 4.6],
  ['7c9c8335b72c2907df20786f8f5b27f0', 3.9, 3.5],
  ['4e65968c4d30898e6879434dc641b6e4', 7.1, 7.4],
  ['854dc8c01b1bc231e132dae5df3c52bc', 3.8, 4],
  ['93e7825053bdec4e0f4c12837cf4f57e', 7.2, 7.3],
  ['4ee7bd5912cda6e2a24c1f36d5202b46', 3.3, 3.2],
  ['e23286107ba4328af86c83aabc347e9e', 5.5, 5.5],
  ['8e9cb65cb6285d7e2f084f440aa18870', 3, 3.3]
]

const OATH_SETS: Shares = [
  ['야망의 용투 서약', 24, 29],
  ['이상이 담긴 황금 서약', 23.3, 20.2],
  ['극복의 한계 서약', 2.6, 0.9],
  ['조화의 여우 서약', 7.4, 6.5],
  ['완전무결한 정화 서약', 10.9, 11.5],
  ['어둠에 잠긴 그림자 서약', 5.1, 4.7],
  ['근원에 닿은 자연 서약', 7.3, 7.6],
  ['영전의 발키리 서약', 3.8, 4],
  ['경계의 마력 서약', 3.3, 3.2],
  ['결속된 무리 서약', 5.9, 5.9],
  ['운명의 행운 서약', 3.8, 3.6],
  ['태고의 페어리 서약', 2.4, 2.7]
]

// 이름, 등급, 레벨, 패치 전 수, 패치 후 수다. 첫 섬광은 지난 시즌 태초, 피의 한은 75레벨 에픽 무기다.
const WEAPONS: readonly (readonly [string, string, string, number, number, number])[] = [
  ['weapon-balmung', '검은 질병의 멸룡검 발뭉', '태초', 115, 3580, 2712],
  ['weapon-dimension', '구속하는 공작의 차원도', '태초', 115, 280, 381],
  ['weapon-black-blood', '요도 : 날뛰는 흑혈', '태초', 115, 52, 45],
  ['weapon-killing-blade', '검은 질병의 역작 금인필살도', '태초', 115, 16, 13],
  ['weapon-first-flash', '첫 섬광', '태초', 110, 1, 0],
  ['weapon-blood', '피의 한', '에픽', 75, 40, 30]
]

// 부위마다 [이름, 패치 전 수, 패치 후 수]이고, 칭호, 크리쳐, 무기 아바타는 모든 캐릭터가 저장된 것으로 둔다.
const LEVEL_ITEMS: readonly (readonly [string, readonly (readonly [string, number, number])[]])[] =
  [
    [
      TITLE_SLOT,
      [
        ['프로스트의 전설 플래티넘[30Lv]', 1212, 858],
        ['프로스트의 전설 플래티넘[75Lv]', 1244, 1139],
        ['프로스트의 전설 플래티넘[100Lv]', 1, 0],
        ['프로스트의 전설', 1543, 1203]
      ]
    ],
    [
      CREATURE_SLOT,
      [
        ['운명을 담는 재단사 플래티넘[30Lv]', 1120, 803],
        ['운명을 담는 재단사', 2880, 2397]
      ]
    ],
    [
      WEAPON_AVATAR_SLOT,
      [
        ['레어 무기 클론 아바타[75Lv]', 2888, 2349],
        ['레어 무기 클론 아바타', 1112, 851]
      ]
    ]
  ]

const OATH_UPGRADES: readonly (readonly (readonly [string, number, number])[])[] = [
  [
    ['강인한 통찰', 702, 661],
    ['고요한 호흡', 298, 336],
    ['깨어난 서약', 0, 3]
  ],
  [
    ['포용의 권능', 689, 704],
    ['자애의 마음', 311, 295],
    ['자비의 맹세', 0, 1]
  ],
  [],
  [],
  [
    ['이어진 걸음', 811, 820],
    ['숭고한 동행', 89, 89],
    ['결의의 공명', 100, 91]
  ]
]

type Side = 0 | 1

function countsOf(shares: Shares, side: Side, total: number): (readonly [string, number])[] {
  const counts = shares.map(
    ([key, ...percents]) => [key, Math.round((percents[side] * total) / 100)] as const
  )
  const counted = counts.reduce((sum, [, count]) => sum + count, 0)

  return [...counts, ['', total - counted]]
}

function setStatsOf(side: Side, total: number, computedAt: string): SetStats {
  const equipmentSets = countsOf(EQUIPMENT_SETS, side, total).map(([key, count]) => {
    const setId = key === '' ? null : key

    return { setId, name: null, count }
  })

  const oathSets = countsOf(OATH_SETS, side, total).map(([key, count], index) => {
    const setId = key === '' ? null : index + 1
    const name = key === '' ? null : key

    return { setId, name, count, options: [{ name: null, count }] }
  })

  return { computedAt, sampleSize: total, equipmentSets, oathSets, combos: [] }
}

function itemStatsOf(side: Side, total: number, computedAt: string): ItemStats {
  const item = (itemId: string, name: string, count: number) => ({
    itemId,
    name,
    typeDetail: null,
    rarity: null,
    level: null,
    count
  })

  const weapons = WEAPONS.map(([itemId, name, rarity, level, ...counts]) => ({
    ...item(itemId, name, counts[side]),
    rarity,
    level
  }))
  const levelSlots = LEVEL_ITEMS.map(([slotId, entries]) => {
    const items = entries.map(([name, ...counts], index) =>
      item(`${slotId}-${index}`, name, counts[side])
    )

    return { slotId, items }
  })

  const oathUpgrades = OATH_UPGRADES.map((entries, index) => {
    const step = index + 1
    const options = entries.map(([name, ...counts]) => ({ name, count: counts[side] }))

    return { step, options }
  }).filter(({ options }) => options.length > 0)

  return {
    computedAt,
    sampleSize: total,
    slots: [{ slotId: WEAPON_SLOT, items: weapons }, ...levelSlots],
    oathUpgrades
  }
}

const BEFORE_AT = '2026-12-01T15:00:00.000Z'
const AFTER_AT = '2026-12-03T07:30:00.000Z'

export const equipmentPatchBeforeItems: ItemStats = itemStatsOf(0, BEFORE_SAMPLE, BEFORE_AT)
export const equipmentPatchAfterItems: ItemStats = itemStatsOf(1, AFTER_SAMPLE, AFTER_AT)
export const equipmentPatchBeforeSets: SetStats = setStatsOf(0, BEFORE_SAMPLE, BEFORE_AT)
export const equipmentPatchAfterSets: SetStats = setStatsOf(1, AFTER_SAMPLE, AFTER_AT)

export const emptyItemStats: ItemStats = {
  computedAt: null,
  sampleSize: 0,
  slots: [],
  oathUpgrades: []
}

export const emptySetStats: SetStats = {
  computedAt: null,
  sampleSize: 0,
  equipmentSets: [],
  oathSets: [],
  combos: []
}

const FEW_SAMPLE = 19

export const fewSampleItemStats: ItemStats = {
  ...emptyItemStats,
  computedAt: AFTER_AT,
  sampleSize: FEW_SAMPLE
}

export const fewSampleSetStats: SetStats = {
  ...emptySetStats,
  computedAt: AFTER_AT,
  sampleSize: FEW_SAMPLE,
  equipmentSets: [{ setId: null, name: null, count: FEW_SAMPLE }],
  oathSets: [
    { setId: null, name: null, count: FEW_SAMPLE, options: [{ name: null, count: FEW_SAMPLE }] }
  ]
}
