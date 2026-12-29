import { type JobStatus, jobStatusOf } from '@dfragon/lib/job-status'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import { formatStatValue } from './character-detail-display'

const attackNames = { physical: '물리', magical: '마법', independent: '독립' }
const elements = ['화', '수', '명', '암']
const speeds = [
  { label: '공격 속도', cap: 200 },
  { label: '캐스팅 속도', cap: 300 },
  { label: '이동 속도', cap: 300 }
] as const
const EMPTY_QUICK_SLOTS_PATTERN = /^(?:- *)?스킬 퀵슬롯의 빈 슬롯이 ([1-9]\d*)개 이상일 때 .+발동$/u
const OPTION_SPEED_PATTERN =
  /^(?:- *)?(던전 입장 시 *)?(모든|공격|캐스팅|캐스트|이동) *속도 *\+(\d+(?:\.\d+)?)%$/u
const LINE_BREAK = /\r?\n/
const allStats: Omit<JobStatus, 'role'> = {
  mainStat: ['힘', '지능', '체력', '정신력'],
  attackType: ['physical', 'magical', 'independent'],
  critType: ['physical', 'magical']
}
const PURIFY_SET_ID = '11f7d203a05ea6f13300c0facb39f11e'
const PURIFY_SECTION_PATTERN = /\[정화\]([\s\S]*?)(?=\n\[|$)/
const CORRUPT_SECTION_PATTERN = /\[타락\]([\s\S]*?)(?=\n\[|$)/
const SKILL_COOLDOWN_REDUCE_PATTERN = /스킬\s*쿨타임\s*(\d+(?:\.\d+)?)%\s*감소/
const COOLDOWN_CAP = 70
const ELEMENT_DAMAGE_BASE = 5
const ELEMENT_DAMAGE_PER_POINT = 0.45
const ELEMENT_BASE_DIVISOR = (100 + ELEMENT_DAMAGE_BASE) / ELEMENT_DAMAGE_PER_POINT
const elementDamageNumber = numberFormatter({
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

type Stats = ReadonlyMap<string, number>
type Line = { label: string; value: string }
type DetailLine = Line & { dungeon?: boolean }
type HeroStat = Line & {
  gain?: { solo: number | null; party: number | null } | null
  buffScoreGain?: number | null
  dungeonElement?: number | null
}
type Gauge = { label: string; value: number; cap: number }
type SpeedName = (typeof speeds)[number]['label']
type SpeedCondition = { slotId: string; label: string; bonus: Record<SpeedName, number> }
type CooldownMode = Readonly<{ label: '정화' | '타락'; value: number }>
export type StatusLayout = {
  hero: HeroStat[]
  crits: Gauge[]
  cooldown: (Gauge & { detail?: string; modes?: readonly CooldownMode[] }) | null
  speeds: (Gauge & { label: SpeedName })[]
  speedConditions: SpeedCondition[]
  detailsTitle: string
  details: DetailLine[]
}

function lines(stats: Stats, names: readonly string[], unit = ''): Line[] {
  return names.flatMap((label) => {
    const value = stats.get(label)

    if (value == null) {
      return []
    }

    const formatted = formatStatValue(value) + unit

    return [{ label, value: formatted }]
  })
}

function combined(rows: Line[], gain: HeroStat['gain'], suffix = ''): HeroStat[] {
  if (!rows.length) {
    return []
  }

  const label = rows.map((row) => row.label.replace(suffix, '')).join(' / ') + suffix
  const value = rows.map((row) => row.value).join(' / ')

  return [{ label, value, gain }]
}

export function elementGainPercent(dungeonElement: number, delta: number): number {
  if (!Number.isFinite(delta) || delta <= 0) {
    return 0
  }

  return (100 * delta) / (dungeonElement + ELEMENT_BASE_DIVISOR)
}

function strongestElement(stats: Stats, dungeonElement: number | null | undefined) {
  const values = elements.map((element) => stats.get(`${element}속성 강화`))
  const highest = Math.max(...values.filter((value) => value != null))
  const strongest = elements.filter((_, index) => values[index] === highest)

  if (!strongest.length) {
    return { enhancement: [], damage: [] }
  }

  const name = strongest.length === elements.length ? '모든 속성' : `${strongest.join(', ')}속성`
  const enhancementValue = formatStatValue(highest)
  const enhancement = [{ label: `${name} 강화`, value: enhancementValue }]

  if (dungeonElement != null) {
    const percent = ELEMENT_DAMAGE_BASE + dungeonElement * ELEMENT_DAMAGE_PER_POINT
    const value = `${elementDamageNumber.format(percent)}%`
    const label = `${name} 피해`

    return {
      enhancement,
      damage: [{ label, value, dungeon: true }]
    }
  }

  const damage = lines(
    stats,
    strongest.map((element) => `${element}속성 피해`),
    '%'
  )

  const sameDamage =
    damage.length === strongest.length && damage.every((row) => row.value === damage[0].value)

  const damageRows = sameDamage ? [{ label: `${name} 피해`, value: damage[0].value }] : damage

  return {
    enhancement,
    damage: damageRows
  }
}

function extractCooldownReduction(explain: string, sectionPattern: RegExp): number | null {
  const section = sectionPattern.exec(explain)

  if (section == null) {
    return null
  }

  const match = SKILL_COOLDOWN_REDUCE_PATTERN.exec(section[1])

  if (match == null) {
    return null
  }

  const rate = Number(match[1])

  if (!Number.isFinite(rate) || rate <= 0 || rate >= 100) {
    return null
  }

  return rate
}

function applyCooldownReduction(remainingCooldown: number, extraReduction: number): number {
  const remaining = remainingCooldown * (1 - extraReduction / 100)
  const clamped = Math.min(COOLDOWN_CAP, Math.max(0, (1 - remaining) * 100))

  // 남은 비율을 퍼센트로 바꿀 때 49.95가 49.949999999999996이 되는 오차를 보정한다.
  const tolerance = 100 * Number.EPSILON

  return Math.round((clamped + tolerance) * 10) / 10
}

function purifyCooldownModes(
  equipment: CharacterDetailView['equipment'],
  remainingCooldown: number
): readonly CooldownMode[] | undefined {
  const purifySet = equipment.setItemInfo.find(
    (set) => set.setItemId === PURIFY_SET_ID || set.setItemName?.startsWith('칠흑의 정화') === true
  )
  const explain = purifySet?.active?.explainDetail?.trim() || purifySet?.active?.explain

  if (explain == null) {
    return undefined
  }

  const purifyRate = extractCooldownReduction(explain, PURIFY_SECTION_PATTERN)
  const corruptRate = extractCooldownReduction(explain, CORRUPT_SECTION_PATTERN)
  const modes: CooldownMode[] = []

  if (purifyRate != null) {
    const value = applyCooldownReduction(remainingCooldown, purifyRate)
    modes.push({ label: '정화', value })
  }

  if (corruptRate != null) {
    const value = applyCooldownReduction(remainingCooldown, corruptRate)
    modes.push({ label: '타락', value })
  }

  if (modes.length === 0) {
    return undefined
  }

  return modes
}

function cooldownGauge(
  stats: Stats,
  equipment: CharacterDetailView['equipment']
): StatusLayout['cooldown'] {
  const label = '최종 쿨타임 감소율'
  const value = stats.get(label)

  if (value == null) {
    return null
  }

  const reduction = stats.get('쿨타임 감소')
  const recovery = stats.get('쿨타임 회복속도')
  const showDetail = (reduction != null && reduction !== value) || (recovery ?? 0) > 0
  const parts = []

  if (reduction != null) {
    parts.push(`쿨타임 감소 ${formatStatValue(reduction)}%`)
  }

  if (recovery != null) {
    parts.push(`회복속도 ${formatStatValue(recovery)}%`)
  }

  const detail = showDetail ? parts.join(', ') : undefined
  const remainingCooldown =
    reduction != null && recovery != null
      ? (1 - reduction / 100) / (1 + recovery / 100)
      : 1 - value / 100
  const modes = purifyCooldownModes(equipment, remainingCooldown)

  if (modes === undefined) {
    return { label, value, cap: COOLDOWN_CAP, detail }
  }

  return { label, value, cap: COOLDOWN_CAP, detail, modes }
}

function dungeonSpeedBonus(explain: string) {
  // 마을에 이미 반영된 기본 옵션을 제외하고 던전 입장, 장비 발동 효과만 읽는다.
  const bonus = { '공격 속도': 0, '캐스팅 속도': 0, '이동 속도': 0 }
  let activated = false
  let requiredSlots: string | undefined
  let slotCondition: string | undefined

  for (const raw of explain.split(LINE_BREAK)) {
    const line = raw.trim()

    if (!line || line.startsWith('[')) {
      activated = line.includes('[장비 발동 옵션]')
      requiredSlots = undefined
      continue
    }

    const quickSlots = EMPTY_QUICK_SLOTS_PATTERN.exec(line)

    if (quickSlots) {
      requiredSlots = quickSlots[1]
      continue
    }

    const match = OPTION_SPEED_PATTERN.exec(line)

    if (!match || (!activated && !requiredSlots && !match[1])) {
      continue
    }

    const amount = Number(match[3])

    if (!Number.isFinite(amount) || amount <= 0) {
      continue
    }

    if (requiredSlots && !match[1]) {
      slotCondition = requiredSlots
    }

    const type = match[2] === '캐스트' ? '캐스팅' : match[2]

    for (const { label } of speeds) {
      if (type === '모든' || label === `${type} 속도`) {
        bonus[label] += amount
      }
    }
  }

  return { bonus, slotCondition }
}

function equipmentSpeedConditions(equipment: CharacterDetailView['equipment']): SpeedCondition[] {
  const conditions: SpeedCondition[] = []

  for (const item of equipment.equipment) {
    if (!item.slotId || !item.itemId) {
      continue
    }

    const data = item.itemDetail?.data
    const explain = data?.itemExplainDetail?.trim() || data?.itemExplain?.trim()

    if (!explain || !item.itemName) {
      continue
    }

    const { bonus, slotCondition } = dungeonSpeedBonus(explain)

    if (!Object.values(bonus).some((value) => value > 0)) {
      continue
    }

    const label = slotCondition
      ? `${item.itemName} (빈 퀵슬롯 ${formatNumber(slotCondition)}개 이상)`
      : item.itemName

    conditions.push({ slotId: item.slotId, label, bonus })
  }

  return conditions
}

function numericStats(rows: CharacterDetailView['status']['status']): Stats {
  const stats = new Map<string, number>()

  for (const { name, value } of rows) {
    if (name == null || value == null || (typeof value === 'string' && !value.trim())) {
      continue
    }

    const number = Number(value)

    if (Number.isFinite(number)) {
      stats.set(name, number)
    }
  }

  return stats
}

export function toStatusLayout({
  character,
  card,
  equipment,
  status,
  statusAnalysis
}: CharacterDetailView): StatusLayout {
  const stats = numericStats(status.status)
  const efficiency = statusAnalysis?.efficiency
  const role = card?.role === 'synergy' ? null : card?.role
  const job = jobStatusOf(
    character.jobId ?? '',
    character.jobGrowId ?? '',
    role ?? efficiency?.role
  )

  const profile = job ?? allStats
  const main = lines(stats, profile.mainStat)
  const attacks = lines(
    stats,
    profile.attackType.map((type) => `${attackNames[type]} 공격`)
  )

  const isBuffer = (job?.role ?? role ?? efficiency?.role) === 'buffer'
  const dealer = !isBuffer && efficiency?.role === 'dealer' ? efficiency : null
  const { enhancement, damage } = strongestElement(stats, dealer?.dungeonElement)
  const increases = lines(stats, ['공격력 증가', '공격력 증폭'], '%')
  const hero: HeroStat[] = []
  const details: DetailLine[] = []
  const detailsTitle = isBuffer ? '솔플 공격 지표' : '공격 지표'

  if (isBuffer) {
    for (const stat of main) {
      const selected = efficiency?.role === 'buffer' && efficiency.mainStat === stat.label
      const buffScoreGain = selected ? efficiency.buffScoreGain : null
      hero.push({ ...stat, buffScoreGain })
    }

    hero.push(...lines(stats, ['버프력']), ...lines(stats, ['버프력 증폭'], '%'))
    details.push(...attacks, ...enhancement, ...damage, ...increases)
  } else if (job) {
    hero.push(
      ...combined(main, dealer?.mainStatGain),
      ...combined(attacks, dealer?.attackGain, ' 공격')
    )
    hero.push(...enhancement.map((row) => ({ ...row, dungeonElement: dealer?.dungeonElement })))
    details.push(...increases, ...damage)
  } else {
    hero.push(...main)
    details.push(...attacks, ...enhancement, ...increases, ...damage)
  }

  details.push(...lines(stats, ['특수 오브젝트 데미지', '최종 데미지 증가'], '%'))

  const crits = profile.critType.flatMap((type) => {
    const label = `${attackNames[type]} 크리티컬`
    const value = statusAnalysis?.dungeonCrit?.[type] ?? stats.get(label)

    if (value == null) {
      return []
    }

    return [{ label, value, cap: 100 }]
  })

  const speedGauges = speeds.flatMap(({ label, cap }) => {
    const value = stats.get(label)

    if (value == null) {
      return []
    }

    return [{ label, value, cap }]
  })

  const cooldown = cooldownGauge(stats, equipment)
  const speedConditions = equipmentSpeedConditions(equipment)

  return {
    hero,
    crits,
    cooldown,
    speeds: speedGauges,
    speedConditions,
    detailsTitle,
    details
  }
}
