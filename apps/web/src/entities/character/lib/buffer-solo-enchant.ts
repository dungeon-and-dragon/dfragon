import { ENCHANT_MAIN_STATS, type EnchantMainStat } from '@dfragon/lib/enchant-grades'
import { buffSkillLevel } from '@dfragon/lib/enchant-options'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'

type Equipment = CharacterDetailView['equipment']['equipment']
type Enchant = NonNullable<Equipment[number]['enchant']>
type Rule = {
  main?: readonly EnchantMainStat[]
  values: readonly number[]
  passive?: number
  critical?: number
  move?: number
  cast?: number
  soloCritical: number
  magicalOnly?: boolean
}

// 부위와 일반 옵션이 같아도 솔플 수치가 다른 마법부여는 제외한다.
// 예를 들어 신발 올스탯 100, 패시브 +1은 솔플 크리티컬이 3% 또는 7%다.
const slotRules: Readonly<Record<string, readonly Rule[]>> = {
  WEAPON: [
    { values: [100], cast: 5, soloCritical: 0 },
    { values: [105], cast: 6, soloCritical: 0 },
    { values: [110], cast: 7, soloCritical: 0 }
  ],
  SHOULDER: [
    { values: [75, 95, 100, 105, 110], soloCritical: 5 },
    { values: [80, 90, 100, 105, 110, 120], passive: 3, soloCritical: 5 }
  ],
  WAIST: [
    { values: [75, 110], soloCritical: 5 },
    { values: [90], soloCritical: 6 },
    { values: [90, 95, 100, 105, 110], critical: 7, soloCritical: 5 },
    { values: [100, 110, 120], critical: 7, passive: 3, soloCritical: 3 }
  ],
  SHOES: [
    { values: [75], soloCritical: 5 },
    { values: [90], soloCritical: 6 },
    { values: [150, 160, 170], soloCritical: 3 },
    { values: [80, 85, 90, 95], passive: 1, soloCritical: 3 },
    { values: [80, 90, 100], passive: 3, soloCritical: 3 },
    { values: [60, 65], move: 8, soloCritical: 5 },
    { values: [70, 75], move: 9, soloCritical: 5 },
    { values: [80], move: 10, soloCritical: 6 },
    { values: [90], move: 11, soloCritical: 6 },
    { values: [100], move: 12, soloCritical: 7 },
    { main: ['힘', '지능'], values: [90], soloCritical: 6, magicalOnly: true }
  ],
  SUPPORT: [
    { values: [80, 85, 90, 95, 100], passive: 2, soloCritical: 3 },
    { values: [80, 90, 100], passive: 3, soloCritical: 3 },
    { values: [170, 185, 200], soloCritical: 3 }
  ]
}

const armorRules: readonly Rule[] = [
  { main: ['지능'], values: [35], soloCritical: 4, magicalOnly: true },
  { main: ['지능'], values: [30, 40, 45, 50, 60, 70], soloCritical: 5, magicalOnly: true },
  { main: ['지능'], values: [80, 90], soloCritical: 6, magicalOnly: true },
  { main: ['지능'], values: [100], soloCritical: 7, magicalOnly: true },
  { main: ['체력'], values: [8, 9], soloCritical: 1, magicalOnly: true },
  {
    main: ['체력'],
    values: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
    soloCritical: 2,
    magicalOnly: true
  },
  {
    main: ['체력'],
    values: [20, 21, 22, 23, 24, 25, 26, 27, 28, 29],
    soloCritical: 3,
    magicalOnly: true
  },
  { main: ['체력'], values: [30, 31, 32, 33, 34, 36, 38, 39], soloCritical: 4, magicalOnly: true },
  { main: ['체력'], values: [50, 55, 65, 70], soloCritical: 5, magicalOnly: true },
  { main: ['체력'], values: [80, 90], soloCritical: 6, magicalOnly: true },
  { main: ['체력'], values: [100], soloCritical: 7, magicalOnly: true },
  { main: ['정신력'], values: [8, 9], soloCritical: 1, magicalOnly: true },
  {
    main: ['정신력'],
    values: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
    soloCritical: 2,
    magicalOnly: true
  },
  { main: ['정신력'], values: [20, 21, 22, 23, 24, 25], soloCritical: 3, magicalOnly: true },
  { main: ['정신력'], values: [35, 36, 38, 39], soloCritical: 4, magicalOnly: true },
  { main: ['정신력'], values: [40, 50, 55, 65, 70], soloCritical: 5, magicalOnly: true },
  { main: ['정신력'], values: [80, 90], soloCritical: 6 },
  { main: ['정신력'], values: [100], soloCritical: 7 },
  { main: ['체력', '정신력'], values: [25], soloCritical: 3 },
  { main: ['체력', '정신력'], values: [30], soloCritical: 4 },
  { main: ['체력', '정신력'], values: [50, 60], soloCritical: 5, magicalOnly: true },
  { main: ['체력', '정신력'], values: [55, 70, 75], soloCritical: 5 },
  { main: ['체력', '정신력'], values: [80, 90], soloCritical: 6 },
  { main: ['지능', '체력', '정신력'], values: [70], soloCritical: 5 }
]

const percentSuffix = /%$/
const passives = new Set([
  '수호의 은총',
  '계시 : 아리아',
  '퍼페티어',
  '센세이션',
  'apius::전장정보();'
])

type Conversion = Pick<Rule, 'critical' | 'soloCritical' | 'magicalOnly' | 'cast'>

function enchantRule(slot: string, enchant: Enchant): Conversion | undefined {
  if (!Object.hasOwn(slotRules, slot)) {
    return undefined
  }

  const values = new Map<string, number>()

  for (const { name, value } of enchant.status) {
    if (name === '모험가 명성') {
      continue
    }

    if (!name || value == null || values.has(name)) {
      return undefined
    }

    const amount = Number(String(value).trim().replace(percentSuffix, ''))

    if (!Number.isFinite(amount) || amount <= 0) {
      return undefined
    }

    values.set(name, amount)
  }

  const passive = buffSkillLevel(enchant) ?? 0

  for (const group of enchant.reinforceSkill) {
    if (
      group.skills.length === 0 ||
      group.skills.some(
        (skill) => !skill.name || !passives.has(skill.name) || skill.value !== passive
      )
    ) {
      return undefined
    }
  }

  const critical = values.get('마법 크리티컬 히트')

  if (critical !== values.get('물리 크리티컬 히트')) {
    return undefined
  }

  const cast = values.get('캐스트속도')
  const move = values.get('이동속도')
  const mainCount = values.size - (critical ? 2 : 0) - (cast ? 1 : 0) - (move ? 1 : 0)

  function matches(rule: Rule) {
    const main = rule.main ?? ENCHANT_MAIN_STATS
    const amount = values.get(main[0])

    return (
      main.length === mainCount &&
      amount != null &&
      rule.values.includes(amount) &&
      main.every((name) => values.get(name) === amount) &&
      passive === (rule.passive ?? 0) &&
      critical === rule.critical &&
      cast === rule.cast &&
      move === rule.move
    )
  }

  const match = slotRules[slot].find(matches)

  if (match || (slot !== 'SHOULDER' && slot !== 'WAIST' && slot !== 'SHOES')) {
    return match
  }

  if (
    values.size === 2 &&
    values.get('체력') === 35 &&
    values.get('정신력') === 30 &&
    passive === 0
  ) {
    return { soloCritical: 4, magicalOnly: true }
  }

  return armorRules.find(matches)
}

export function soloEnchantDelta(equipment: Equipment) {
  const delta = { physical: 0, magical: 0, casting: 0 }
  const seen = new Set<string>()

  for (const { slotId, enchant } of equipment) {
    if (!slotId || !enchant || seen.has(slotId)) {
      continue
    }

    seen.add(slotId)
    const rule = enchantRule(slotId, enchant)

    if (!rule) {
      continue
    }

    // 마을 수치에 포함된 일반 옵션을 솔플 옵션으로 교체한다. 이동속도는 전환 전후가 같다.
    const critical = rule.soloCritical - (rule.critical ?? 0)
    delta.magical += critical

    if (!rule.magicalOnly) {
      delta.physical += critical
    }

    delta.casting -= rule.cast ?? 0
  }

  return delta
}
