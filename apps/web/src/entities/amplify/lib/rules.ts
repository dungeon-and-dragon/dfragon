export const UPGRADE_KINDS = ['amplify', 'reinforce'] as const
export const GEAR_TYPES = ['weapon', 'other'] as const
export const METHODS = ['normal', 'safe'] as const

export type UpgradeKind = (typeof UPGRADE_KINDS)[number]
export type Gear = (typeof GEAR_TYPES)[number]
export type Method = (typeof METHODS)[number]
export type Slot = { gear: Gear; current: number; target: number }
export type Cost = { gold: number; quantity: number }
export type Material =
  | 'contradiction'
  | 'harmony'
  | 'clearCube'
  | 'ryanCore'
  | 'amplifyProtection'
  | 'reinforceProtection'
  | 'purifier'
  | 'replacement'

export const MAX_LEVEL = 15
export const MAX_SLOTS = 12

// 표의 인덱스는 목표 단계에서 1을 뺀 값이다.
const BASE_CHANCES = {
  reinforce: [100, 100, 100, 100, 80, 70, 60, 50, 40, 30, 25, 15, 14, 13, 12],
  amplify: [100, 100, 100, 100, 80, 70, 60, 70, 60, 50, 40, 30, 20, 20, 20]
}

const AMPLIFY_GOLD = { weapon: 739200, other: 258720 }
const REINFORCE_GOLD = {
  weapon: [
    177300, 177300, 177300, 177300, 354600, 390060, 425520, 460980, 496440, 531900, 531900, 886500,
    2836800, 4255200, 6028200
  ],
  other: [
    147750, 147750, 147750, 147750, 295500, 325050, 354600, 384150, 413700, 443250, 443250, 738750,
    2364000, 3546000, 5023500
  ]
}
const CLEAR_CUBES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200]

// 안전 강화는 선계 업데이트에서 변경된 비용과 성공률을 적용한다.
const SAFE_REINFORCE = [
  [124448, 40, 100, 0],
  [124448, 41, 100, 0],
  [124448, 43, 100, 0],
  [124448, 44, 100, 0],
  [247893, 81, 80, 5],
  [276207, 91, 70, 5],
  [298734, 99, 60, 5],
  [332572, 110, 50, 5],
  [377149, 124, 40, 5],
  [436960, 145, 30, 5],
  [1485598, 491, 10, 2],
  [4626036, 1529, 6, 2]
]
const SAFE_AMPLIFY = [
  [430100, 36, 189860, 16, 100, 0],
  [490600, 41, 250360, 21, 100, 0],
  [551100, 46, 310860, 26, 100, 0],
  [611600, 51, 371360, 31, 100, 0],
  [876652, 55, 490750, 46, 70, 10],
  [1072098, 67, 615450, 58, 60, 10],
  [1730400, 109, 1043132, 98, 50, 10],
  [1932679, 122, 1157283, 109, 50, 5],
  [3656400, 230, 2246200, 212, 40, 5],
  [5084870, 320, 2937440, 277, 30, 5]
]

export function validSlot({ gear, current, target }: Slot) {
  return (
    GEAR_TYPES.includes(gear) &&
    Number.isInteger(current) &&
    Number.isInteger(target) &&
    current >= 0 &&
    target >= current &&
    target <= MAX_LEVEL
  )
}

export function normalRule(kind: UpgradeKind, gear: Gear, target: number) {
  const chance = BASE_CHANCES[kind][target - 1]
  const current = target - 1
  if (kind === 'amplify') {
    if (target > 10) {
      return { chance, failure: 'break' as const }
    }
    const drop = target > 7 ? 3 : 1

    return { chance, failure: Math.max(0, current - drop) }
  }

  if (target <= 10) {
    return { chance, failure: current }
  }

  if (gear === 'weapon' && target <= 12) {
    return { chance, failure: current - 3 }
  }

  return { chance, failure: 'break' as const }
}

export function normalCost(kind: UpgradeKind, gear: Gear, target: number): Cost {
  if (kind === 'amplify') {
    return { gold: AMPLIFY_GOLD[gear], quantity: target }
  }

  return { gold: REINFORCE_GOLD[gear][target - 1], quantity: CLEAR_CUBES[target - 1] }
}

export function safeRule(kind: UpgradeKind, gear: Gear, target: number) {
  if (kind === 'amplify' && target <= SAFE_AMPLIFY.length) {
    const [weaponGold, weaponCount, otherGold, otherCount, chance, increment] =
      SAFE_AMPLIFY[target - 1]
    const gold = gear === 'weapon' ? weaponGold : otherGold
    const quantity = gear === 'weapon' ? weaponCount : otherCount

    return { gold, quantity, chance, increment }
  }

  if (kind === 'reinforce' && gear === 'weapon' && target <= SAFE_REINFORCE.length) {
    const [gold, quantity, chance, increment] = SAFE_REINFORCE[target - 1]

    return { gold, quantity, chance, increment }
  }

  return undefined
}
