export const levels = [
  { level: 1, character: 20, mastery: 0, tuning: 0, repair: 10000, durability: 300 },
  { level: 2, character: 20, mastery: 20, tuning: 30000, repair: 15000, durability: 300 },
  { level: 3, character: 30, mastery: 133, tuning: 50000, repair: 20000, durability: 300 },
  { level: 4, character: 30, mastery: 246, tuning: 100000, repair: 25000, durability: 300 },
  { level: 5, character: 40, mastery: 359, tuning: 150000, repair: 30000, durability: 300 },
  { level: 6, character: 40, mastery: 472, tuning: 200000, repair: 40000, durability: 300 },
  { level: 7, character: 50, mastery: 585, tuning: 250000, repair: 50000, durability: 300 },
  { level: 8, character: 50, mastery: 698, tuning: 300000, repair: 50000, durability: 400 },
  { level: 9, character: 60, mastery: 811, tuning: 400000, repair: 50000, durability: 500 },
  { level: 10, character: 60, mastery: 939, tuning: 500000, repair: 60000, durability: 600 },
  { level: 11, character: 70, mastery: 1067, tuning: 600000, repair: 60000, durability: 700 }
]

export const tuningTotal = levels.reduce((sum, row) => sum + row.tuning, 0)

type Material = {
  name: string
  itemKey: string
  cubeCost?: number
  npcGold?: number
}

const materials = {
  breath: { name: '생명의 숨결', itemKey: '7f6848416b9145cd706c19558844a967', cubeCost: 20 },
  powder: { name: '황금 가루', itemKey: '4cc04e1414d4840a2c20009bad299651', cubeCost: 2 },
  meat: { name: '두툼한 고기', itemKey: 'bbf315f9cb585aacccfb8d3b1a5c21d7' },
  blueCube: { name: '청색 큐브 조각', itemKey: '7ff2c8e81421ce101f0990ab358ebde9' },
  solution: { name: '전이공간의 빛나는 용액', itemKey: 'unlisted-8b0a2da322fa', npcGold: 500 },
  plain: { name: '평범한 모험가의 영혼', itemKey: 'e927d885a31dfcf70e106f25106a05ec', cubeCost: 1 },
  trained: {
    name: '단련된 모험가의 영혼',
    itemKey: 'ce3ba227b8ac6adc65c9e868d4c817c1',
    cubeCost: 4
  },
  mediumOil: { name: '중급 단백질 오일', itemKey: '06e876c56958aa4835d4b91424c17a29' },
  veteran: {
    name: '노련한 모험가의 영혼',
    itemKey: '09eda84bb69c122ab4fc2ec94df5e072',
    cubeCost: 15
  },
  finestOil: { name: '최상급 단백질 오일', itemKey: 'f90078845974e4c58ec0f725d2bcc128' },
  goldCube: { name: '황금 큐브 조각', itemKey: 'fbdf88559ec0414339d1b4d089b6bd62' },
  strong: {
    name: '강인한 모험가의 영혼',
    itemKey: 'a93f673c7328de61408257ceff3e295c',
    cubeCost: 1
  },
  highOil: { name: '상급 단백질 오일', itemKey: '25cf9067d3c17f1c07e307ec600246eb' },
  solvent: { name: '마력 용해제', itemKey: 'a869b2c835a754af42c5dd617d78ea50' },
  crystal: { name: '하급 원소결정', itemKey: '3738d8271ec853e926cd146623adf952', cubeCost: 1 },
  essence: { name: '평범한 영혼의 정수', itemKey: 'd7869ddbb2a1f579806ba9d802190fa4' },
  card: { name: '묘진의 엽견 카드', itemKey: '8b9d2c763ad8d0744d2248e01a6dce10' }
} satisfies Record<string, Material>

type Recipe = {
  name: string
  iconItemKey?: string
  level: number
  fee: number
  inputs: [Material, number][]
}

const potion: Recipe = {
  name: '전문가용 HP 포션',
  level: 1,
  fee: 0,
  inputs: [
    [materials.breath, 1],
    [materials.powder, 1]
  ]
}
const mediumOil: Recipe = {
  name: '중급 단백질 오일',
  level: 3,
  fee: 40000,
  inputs: [
    [materials.breath, 1],
    [materials.meat, 3]
  ]
}
const highOil: Recipe = {
  name: '상급 단백질 오일',
  level: 6,
  fee: 100000,
  inputs: [
    [materials.breath, 1],
    [materials.meat, 4]
  ]
}
const conversion: Recipe = {
  name: '청색 → 적색 큐브 조각 변환 주문서',
  level: 9,
  fee: 300000,
  inputs: [
    [materials.blueCube, 10],
    [materials.solution, 1]
  ]
}
const elixir: Recipe = {
  name: '고농축 생명력의 비약',
  level: 11,
  fee: 320000,
  inputs: [
    [materials.breath, 5],
    [materials.powder, 7]
  ]
}
const fighter: Recipe = {
  name: '흔한 아라드의 격투가',
  level: 1,
  fee: 0,
  inputs: [[materials.plain, 1]]
}
const knight: Recipe = {
  name: '죽음의 나이트나',
  level: 5,
  fee: 120000,
  inputs: [
    [materials.trained, 4],
    [materials.mediumOil, 1]
  ]
}
const rina: Recipe = {
  name: '리나',
  level: 8,
  fee: 250000,
  inputs: [
    [materials.trained, 5],
    [materials.mediumOil, 1]
  ]
}
const jacky: Recipe = {
  name: '뒷골목의 젝키 청',
  level: 11,
  fee: 320000,
  inputs: [
    [materials.veteran, 11],
    [materials.finestOil, 1],
    [materials.goldCube, 5]
  ]
}
const snow: Recipe = {
  name: '취설',
  level: 4,
  fee: 90000,
  inputs: [
    [materials.trained, 2],
    [materials.mediumOil, 1]
  ]
}
const paris: Recipe = {
  name: '시궁창 공주 패리스',
  level: 7,
  fee: 200000,
  inputs: [
    [materials.strong, 5],
    [materials.highOil, 1]
  ]
}
const rosa: Recipe = {
  name: '로사 블랙',
  level: 10,
  fee: 300000,
  inputs: [
    [materials.strong, 9],
    [materials.highOil, 1],
    [materials.goldCube, 5]
  ]
}
const scroll: Recipe = {
  name: '커먼 몬스터 카드 주문서',
  iconItemKey: materials.card.itemKey,
  level: 1,
  fee: 0,
  inputs: [
    [materials.solvent, 5],
    [materials.crystal, 20],
    [materials.essence, 3],
    [materials.card, 1]
  ]
}

const successPercentByLevelGap = [100, 70, 50]
const dailyExchangeLimit = 100

function step(level: number, recipe: Recipe, successes: number, end: number) {
  const difference = Math.max(0, recipe.level - level)
  const chance = successPercentByLevelGap[difference]
  const attempts = (successes * 100) / chance

  return { level, recipe, successes, end, chance, attempts }
}

const alchemy = [
  step(1, potion, 1, 1.5),
  step(1, mediumOil, 6, 22.5),
  step(2, mediumOil, 45, 135),
  step(3, mediumOil, 74, 246),
  step(4, highOil, 33, 361.5),
  step(5, highOil, 45, 474),
  step(6, highOil, 74, 585),
  step(7, highOil, 1, 585.5),
  step(7, conversion, 33, 701),
  step(8, conversion, 44, 811),
  step(9, conversion, 86, 940),
  step(10, conversion, 253, 1066.5),
  step(10, elixir, 1, 1069),
  step(11, elixir, 84, 1195)
]

const dolls = [
  step(1, fighter, 7, 21),
  step(2, fighter, 224, 133),
  step(3, knight, 17, 252),
  step(4, knight, 22, 362),
  step(5, knight, 37, 473),
  step(6, rina, 16, 585),
  step(7, rina, 23, 700),
  step(8, rina, 37, 811),
  step(9, jacky, 19, 944),
  step(10, jacky, 25, 1069),
  step(11, jacky, 42, 1195)
]

const exchangeDolls = [
  step(1, fighter, 7, 21),
  step(2, fighter, 221, 131.5),
  step(2, snow, 1, 138.5),
  step(3, snow, 22, 248.5),
  step(4, snow, 37, 359.5),
  step(5, paris, 17, 478.5),
  step(6, paris, 22, 588.5),
  step(7, paris, 37, 699.5),
  step(8, paris, 3, 701),
  step(8, rosa, 16, 813),
  step(9, rosa, 26, 943),
  step(10, rosa, 42, 1069),
  step(11, jacky, 42, 1195)
]

const beads = [
  step(1, scroll, 5, 22.5),
  step(2, scroll, 25, 135),
  step(3, scroll, 25, 247.5),
  step(4, scroll, 15, 360),
  step(5, scroll, 15, 472.5),
  step(6, scroll, 15, 585),
  step(7, scroll, 11, 700.5),
  step(8, scroll, 11, 816),
  step(9, scroll, 12, 942),
  step(10, scroll, 10, 1077),
  step(11, scroll, 8, 1195)
]

const magicCrystal = { name: '마력 결정', itemKey: '15162c9cfb07a537c797b1d84f54e08f' }

const averageMasteryPerCraft = 0.5
const cubesPerCraft = 10

function resaleBudget(mastery: number, initial: number, net: number) {
  const attempts = mastery / averageMasteryPerCraft
  const purchases = new Map<Material, number>([[magicCrystal, attempts]])
  const cubes = attempts * cubesPerCraft

  return {
    attempts,
    fee: 30000,
    purchases,
    cubes,
    reference: { initial, net }
  }
}

const checkpoint = resaleBudget(1067, 6901480, 91246)
const master = resaleBudget(1195, 7725800, 98593)

export const resale = {
  product: { name: '무색 마력의 산물', itemKey: '4436d8b35f3f598e4878f754b89c3b87' },
  magicCrystal,
  checkpoint,
  master
}

export type ResaleBudget = ReturnType<typeof resaleBudget>

const builds = [
  {
    name: '연금술사',
    auction: alchemy,
    abello: alchemy,
    reference: {
      auction: { checkpoint: 1462321, master: 1887193 },
      abello: { checkpoint: 1389115, master: 1724275 }
    }
  },
  {
    name: '인형사',
    auction: dolls,
    abello: exchangeDolls,
    reference: {
      auction: { checkpoint: 2204667, master: 2741595 },
      abello: { checkpoint: 1509234, master: 2234492 }
    }
  },
  {
    name: '마법부여가',
    auction: beads,
    abello: beads,
    reference: {
      auction: { checkpoint: 1946592, master: 2054736 },
      abello: { checkpoint: 1482912, master: 1565296 }
    }
  }
]

type Build = (typeof builds)[number]
const methods = ['auction', 'abello'] as const
type Method = (typeof methods)[number]

function requirements(build: Build, method: Method, target: 'checkpoint' | 'master') {
  const quantities = new Map<Material, number>()
  const learned = new Set<Recipe>()
  let attempts = 0
  let fee = 0

  for (const step of build[method]) {
    if (target === 'checkpoint' && step.level === 11) {
      break
    }

    attempts += step.attempts

    if (!learned.has(step.recipe)) {
      learned.add(step.recipe)
      fee += step.recipe.fee
    }

    for (const [material, quantity] of step.recipe.inputs) {
      const total = (quantities.get(material) ?? 0) + quantity * step.attempts
      quantities.set(material, total)
    }
  }

  let cubes = 0
  let days = 0
  const purchases = new Map<Material, number>()

  for (const [material, quantity] of quantities) {
    if (method === 'abello' && material.cubeCost !== undefined) {
      cubes += quantity * material.cubeCost
      days = Math.max(days, Math.ceil(quantity / dailyExchangeLimit))
    } else {
      purchases.set(material, quantity)
    }
  }

  const reference = build.reference[method][target]

  return { fee, attempts, quantities, purchases, cubes, days, reference }
}

export const guides = builds.map((build) => {
  const plans = methods.map((method) => {
    const label = method === 'auction' ? '경매장 즉시 구매' : '아벨로 교환'
    const steps = build[method]
    const checkpoint = requirements(build, method, 'checkpoint')
    const master = requirements(build, method, 'master')

    return { label, steps, checkpoint, master }
  })

  return { name: build.name, plans }
})

export type Guide = (typeof guides)[number]
export type Budget = ReturnType<typeof requirements>
