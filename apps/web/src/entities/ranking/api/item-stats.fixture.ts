import type { ItemStats } from '#entities/ranking/model/item-stats'

// 비율은 #1781 시안의 합성 값이다. 무기와 유일 장비 이름은 게임 데이터 그대로이고 itemId는 합성 값이다.
const SAMPLE_SIZE = 412_380

// 종류는 시안 16B의 묶음을 따랐고, 시안에 없던 무기는 종류를 모르는 경우(null)로 둔다.
const WEAPONS: readonly (readonly [string, string | null, number])[] = [
  ['요도 : 날뛰는 흑혈', '도', 14.8],
  ['재앙의 송곳니', '낫', 6.1],
  ['구속된 공작의 아귀', '둔기', 5.7],
  ['검은 질병의 칠흑의 저주', '빗자루', 5.2],
  ['끝없는 분노의 지팡이', '스탭', 4.9],
  ['오염된 피의 쾌', '리볼버', 4.4],
  ['만 갈래로 뻗어가는 질병', '낫', 4],
  ['검은 질병의 엠프레스 벳즈', '빗자루', 3.6],
  ['검은 질병의 오케아누스 프라이모디어', '스탭', 3.1],
  ['첫 섬광', '도', 2.8],
  ['제2형 - 수식, 방어의 운검', null, 2.4],
  ['그림자를 가르는 일섬', null, 2.1]
]

// 유일 장비는 화면이 itemId로 고정해 두므로 게임 데이터의 itemId를 쓴다.
const UNIQUES: readonly (readonly [string, string, string, number])[] = [
  ['RING', 'aa5273499f19ddba846919dbb6857d82', '광휘를 머금은 눈동자', 72.4],
  ['SUPPORT', '6e1fcf6e59ed8d5a95dc152b84fe93ce', '만병을 잉태한 역병의 심장', 68.9],
  ['MAGIC_STON', 'df77236c51ea1274a3deb79c3e470695', '우아한 기품의 향수', 70.3],
  ['EARRING', '14449881bc371352c250502e7b201506', '영롱한 날씨의 큐브', 66.1]
]

// 플래티넘 칭호, 크리쳐는 이름 끝 [NLv]로 Lv+1을 받는 스킬 레벨을 알린다. 이름은 게임 데이터 그대로다.
const TITLES: readonly (readonly [string, number])[] = [
  ['프로스트의 전설', 31.2],
  ['프로스트의 전설 플래티넘[80Lv]', 14.6],
  ['프로스트의 전설 플래티넘[75Lv]', 11.3],
  ['프로스트의 전설 플래티넘[30Lv]', 9.1],
  ['프로스트의 전설 플래티넘[35Lv]', 6.5],
  ['순백의 눈꽃 결정[75Lv]', 2.9],
  ['프로스트의 전설 플래티넘[40Lv]', 4.1],
  ['운명이 담긴 책[30Lv]', 2.4],
  ['프로스트의 전설 플래티넘[100Lv]', 1.6]
]

const CREATURES: readonly (readonly [string, number])[] = [
  ['운명을 담는 재단사', 38.4],
  ['운명을 담는 재단사 플래티넘[30Lv]', 12.7],
  ['운명을 담는 재단사 플래티넘[75Lv]', 9.8],
  ['운명을 담는 재단사 플래티넘[35Lv]', 7.2],
  ['운명을 담는 재단사 플래티넘[80Lv]', 7],
  ['운명을 담는 여신[30Lv]', 2.8],
  ['운명을 담는 재단사 플래티넘[45Lv]', 3.3]
]

const WEAPON_AVATARS: readonly (readonly [string, number])[] = [
  ['레어 무기 클론 아바타[30Lv]', 18.2],
  ['레어 무기 클론 아바타[75Lv]', 12.4],
  ['레어 무기 클론 아바타[80Lv]', 9.6],
  ['레어 무기 클론 아바타[35Lv]', 6.1],
  ['레어 무기 클론 아바타[60Lv]', 2.3]
]

// 묵언의 진의 선택지 이름은 게임 원천 그대로이고, 비율은 묵언의 진의 시안의 합성 값이다. 단계마다 그 단계까지 고른 캐릭터를 100으로 본 비율이다.
const OATH_UPGRADES: readonly (readonly (readonly [string, number])[])[] = [
  [
    ['강인한 통찰', 62.4],
    ['고요한 호흡', 29.1],
    ['깨어난 서약', 8.5]
  ],
  [
    ['포용의 권능', 58.7],
    ['자애의 마음', 33.6],
    ['자비의 맹세', 7.7]
  ],
  [
    ['내면의 조율', 47.9],
    ['심연의 고동', 44.2],
    ['영혼의 계약', 7.9]
  ],
  [
    ['신념의 대가', 51.3],
    ['경계의 인내', 40.2],
    ['구원의 언약', 8.5]
  ],
  [
    ['숭고한 동행', 64.5],
    ['이어진 걸음', 21.8],
    ['결의의 공명', 13.7]
  ],
  [
    ['불변의 약속', 69],
    ['영원의 궤적', 18.9],
    ['본질의 선언', 12.1]
  ],
  [
    ['바래온 구원', 60.3],
    ['만물의 흐름', 25.4],
    ['자각의 파동', 14.3]
  ],
  [
    ['맞잡은 구원', 58.8],
    ['순례자의 길', 23.1],
    ['남겨진 온기', 18.1]
  ],
  [
    ['완성된 의지', 66.7],
    ['진리 도달', 19.6],
    ['만개하는 빛', 13.7]
  ]
]
// 뒤 단계로 갈수록 그 단계까지 고른 캐릭터가 줄어든다.
const OATH_UPGRADE_REACH = [92, 88, 81, 74, 60, 52, 41, 30, 18]

function countOf(percent: number): number {
  return Math.round((SAMPLE_SIZE * percent) / 100)
}

function namedItems(kind: string, items: readonly (readonly [string, number])[]) {
  return items.map(([name, percent], index) => {
    const count = countOf(percent)

    return {
      itemId: `story-${kind}-${index + 1}`,
      name,
      typeDetail: null,
      rarity: null,
      level: null,
      count
    }
  })
}

export function storyItemStats(computedAt: string): ItemStats {
  const weapons = WEAPONS.map(([name, typeDetail, percent], index) => ({
    itemId: `story-weapon-${index + 1}`,
    name,
    typeDetail,
    rarity: '태초',
    level: 115,
    count: countOf(percent)
  }))
  const uniques = UNIQUES.map(([slotId, itemId, name, percent]) => ({
    slotId,
    items: [{ itemId, name, typeDetail: null, rarity: null, level: null, count: countOf(percent) }]
  }))
  const titles = namedItems('title', TITLES)
  const creatures = namedItems('creature', CREATURES)
  const weaponAvatars = namedItems('weapon-avatar', WEAPON_AVATARS)
  const oathUpgrades = OATH_UPGRADES.map((rates, index) => {
    const step = index + 1
    const reach = OATH_UPGRADE_REACH[index]!
    const options = rates.map(([name, percent]) => {
      const count = countOf((percent * reach) / 100)

      return { name, count }
    })

    return { step, options }
  })

  return {
    computedAt,
    sampleSize: SAMPLE_SIZE,
    slots: [
      { slotId: 'WEAPON', items: weapons },
      { slotId: 'TITLE', items: titles },
      ...uniques,
      { slotId: 'CREATURE', items: creatures },
      { slotId: 'WEAPON_AVATAR', items: weaponAvatars }
    ],
    oathUpgrades,
    oathCombinations: [
      { choices: [4, 0], count: 241 },
      { choices: [3, 1], count: 132 },
      { choices: [2, 2], count: 72 },
      { choices: [1, 3], count: 30 },
      { choices: [0, 4], count: 16 },
      { choices: [0, 5, 0], count: 169 },
      { choices: [5, 0, 0], count: 92 },
      { choices: [2, 3, 0], count: 62 },
      { choices: [3, 2, 0], count: 33 },
      { choices: [1, 4, 0], count: 23 },
      { choices: [4, 1, 0], count: 12 },
      { choices: [0, 4, 1], count: 6 },
      { choices: [0, 0, 5], count: 3 }
    ]
  }
}

// 귀검사(남)가 끼는 종류의 무기로만 채운 통계다. 이름은 게임 데이터 그대로이고 종류는 이름에 든 종류를 따랐다.
const SWORDMAN_WEAPONS: readonly (readonly [string, string, number])[] = [
  ['태초의 별 - 광검', '광검', 9.4],
  ['요도 : 날뛰는 흑혈', '도', 14.8],
  ['태초의 별 - 대검', '대검', 6.2],
  ['구속된 공작의 아귀', '둔기', 5.7],
  ['태초의 별 - 도', '도', 4.1],
  ['태초의 별 - 둔기', '둔기', 3.3],
  ['첫 섬광', '도', 2.8],
  ['태초의 별 - 소검', '소검', 1.9]
]

export function storySwordmanItemStats(computedAt: string): ItemStats {
  const stats = storyItemStats(computedAt)
  const weapons = SWORDMAN_WEAPONS.map(([name, typeDetail, percent], index) => ({
    itemId: `story-swordman-weapon-${index + 1}`,
    name,
    typeDetail,
    rarity: '태초',
    level: 115,
    count: countOf(percent)
  }))
  const slots = stats.slots.map((slot) => {
    if (slot.slotId !== 'WEAPON') {
      return slot
    }

    return { ...slot, items: weapons }
  })

  return { ...stats, slots }
}
