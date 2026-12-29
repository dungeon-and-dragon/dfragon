import { type JobStatus, jobStatusOf } from '@dfragon/lib/job-status'
import { numberFormatter } from '@dfragon/lib/number-format'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import {
  isMaleCrusaderJob,
  MALE_CRUSADER_DEALER_SKILL
} from '#entities/character/model/male-crusader'
import { bufferSoloEffects } from './buffer-solo'
import { soloEnchantDelta } from './buffer-solo-enchant'
import { formatStatValue } from './character-detail-display'

const attackNames = { physical: '물리', magical: '마법', independent: '독립' }
const elements = ['화', '수', '명', '암']
const speeds = [
  { label: '공격 속도', cap: 200 },
  { label: '캐스팅 속도', cap: 300 },
  { label: '이동 속도', cap: 300 }
] as const
const EMPTY_QUICK_SLOTS_PATTERN = /^(?:- *)?스킬 퀵슬롯의 빈 슬롯이 [1-9]\d*개 이상일 때 .+발동$/u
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
const SOLO_COOLDOWN_REDUCTION = 20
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
  buffScoreDelta?: number | null
  dungeonElement?: number | null
}
type Gauge = { label: string; value: number; cap: number }
type SpeedName = (typeof speeds)[number]['label']
type CooldownMode = Readonly<{ label: '정화' | '타락'; value: number }>
type CooldownGauge = Gauge & { detail?: string; modes?: readonly CooldownMode[] }
type CombatStats = {
  crits: Gauge[]
  cooldown: CooldownGauge | null
  speeds: Gauge[]
  hasSpeedBonus: boolean
}
export type StatusLayout = CombatStats & {
  hero: HeroStat[]
  solo:
    | (CombatStats & {
        speedBonus: { normal: number | null; awakening: number | null }
      })
    | null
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
  const reduction = Math.max(0, (1 - remaining) * 100)

  // 남은 비율을 퍼센트로 바꿀 때 49.95가 49.949999999999996이 되는 오차를 보정한다.
  const tolerance = 100 * Number.EPSILON

  return Math.round((reduction + tolerance) * 10) / 10
}

function purifyCooldownModes(
  equipment: CharacterDetailView['equipment'],
  remainingCooldown: number,
  isBuffer: boolean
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
    const rate = applyCooldownReduction(remainingCooldown, purifyRate)
    const value = isBuffer ? rate : Math.min(COOLDOWN_CAP, rate)
    modes.push({ label: '정화', value })
  }

  if (corruptRate != null) {
    const rate = applyCooldownReduction(remainingCooldown, corruptRate)
    const value = isBuffer ? rate : Math.min(COOLDOWN_CAP, rate)
    modes.push({ label: '타락', value })
  }

  if (modes.length === 0) {
    return undefined
  }

  return modes
}

function cooldownGauge(
  stats: Stats,
  equipment: CharacterDetailView['equipment'],
  mode: 'dealer' | 'buffer' | 'solo'
): CooldownGauge | null {
  const label = '최종 쿨타임 감소율'
  const finalRate = stats.get(label)

  if (finalRate == null) {
    return null
  }

  const reduction = stats.get('쿨타임 감소')
  const recovery = stats.get('쿨타임 회복속도')
  const isBuffer = mode !== 'dealer'
  const extraReduction = mode === 'solo' ? SOLO_COOLDOWN_REDUCTION : 0
  const baseRemaining = 1 - finalRate / 100

  // 최종값이 상한에서 잘렸다면 감소율과 회복속도로 상한 적용 전 수치를 복원한다.
  const atCap = isBuffer && finalRate === COOLDOWN_CAP
  const fromParts =
    reduction != null && (recovery != null || atCap)
      ? (1 - reduction / 100) / (1 + (recovery ?? 0) / 100)
      : baseRemaining
  const remaining = atCap ? Math.min(baseRemaining, fromParts) : fromParts
  const value =
    mode === 'solo' || atCap ? applyCooldownReduction(remaining, extraReduction) : finalRate
  const adjustedReduction =
    reduction != null && extraReduction > 0
      ? applyCooldownReduction(1 - reduction / 100, extraReduction)
      : reduction
  const showDetail =
    (adjustedReduction != null && adjustedReduction !== value) || (recovery ?? 0) > 0
  const parts = []

  if (adjustedReduction != null) {
    parts.push(`쿨타임 감소 ${formatStatValue(adjustedReduction)}%`)
  }

  if (recovery != null) {
    parts.push(`회복속도 ${formatStatValue(recovery)}%`)
  }

  const detail = showDetail ? parts.join(', ') : undefined
  const modes = purifyCooldownModes(equipment, remaining * (1 - extraReduction / 100), isBuffer)

  if (modes === undefined) {
    return { label, value, cap: COOLDOWN_CAP, detail }
  }

  return { label, value, cap: COOLDOWN_CAP, detail, modes }
}

function addDungeonSpeedBonus(explain: string, bonus: Record<SpeedName, number>): void {
  // 마을에 이미 반영된 기본 옵션을 제외하고 던전 입장, 장비 발동 효과만 읽는다.
  let activated = false

  for (const raw of explain.split(LINE_BREAK)) {
    const line = raw.trim()

    if (!line || line.startsWith('[')) {
      activated = line.includes('[장비 발동 옵션]')
      continue
    }

    if (EMPTY_QUICK_SLOTS_PATTERN.test(line)) {
      activated = true
      continue
    }

    const match = OPTION_SPEED_PATTERN.exec(line)

    if (!match || (!activated && !match[1])) {
      continue
    }

    const amount = Number(match[3])

    if (!Number.isFinite(amount) || amount <= 0) {
      continue
    }

    const type = match[2] === '캐스트' ? '캐스팅' : match[2]

    for (const { label } of speeds) {
      if (type === '모든' || label === `${type} 속도`) {
        bonus[label] += amount
      }
    }
  }
}

function equipmentSpeedBonus(equipment: CharacterDetailView['equipment']) {
  const bonus = { '공격 속도': 0, '캐스팅 속도': 0, '이동 속도': 0 }

  for (const item of equipment.equipment) {
    if (!item.slotId || !item.itemId) {
      continue
    }

    const data = item.itemDetail?.data
    const explain = data?.itemExplainDetail?.trim() || data?.itemExplain?.trim()

    if (explain) {
      addDungeonSpeedBonus(explain, bonus)
    }
  }

  return bonus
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
  skillStyle,
  status,
  statusAnalysis
}: CharacterDetailView): StatusLayout {
  const stats = numericStats(status.status)
  const efficiency = statusAnalysis?.efficiency
  const cardRole = card?.role === 'synergy' ? null : card?.role
  const role = cardRole ?? efficiency?.role
  const jobId = character.jobId ?? ''
  const jobGrowId = character.jobGrowId ?? ''
  const style = skillStyle?.style
  const isBattleCrusader =
    role == null &&
    isMaleCrusaderJob({ jobId, jobGrowId }) &&
    style != null &&
    [style.active, style.passive].some((skills) =>
      skills.some((skill) => skill.name === MALE_CRUSADER_DEALER_SKILL)
    )
  const job = jobStatusOf(jobId, jobGrowId, isBattleCrusader ? 'dealer' : role)

  const profile = job ?? allStats
  const main = lines(stats, profile.mainStat)
  const isBuffer = (job?.role ?? role) === 'buffer'
  const hero: HeroStat[] = []
  const details: DetailLine[] = []

  if (isBuffer) {
    const score = card?.score?.calculator === 'buff' ? card.score.value : null
    const buffer = efficiency?.role === 'buffer' ? efficiency : null

    for (const stat of main) {
      const gain = buffer?.mainStat === stat.label ? buffer.buffScoreGain : null
      const buffScoreDelta = score != null && gain != null ? Math.round((score * gain) / 100) : null
      hero.push({ ...stat, buffScoreDelta })
    }
  } else {
    const dealer = efficiency?.role === 'dealer' ? efficiency : null
    const attacks = lines(
      stats,
      profile.attackType.map((type) => `${attackNames[type]} 공격`)
    )

    const { enhancement, damage } = strongestElement(stats, dealer?.dungeonElement)

    if (job) {
      hero.push(
        ...combined(main, dealer?.mainStatGain),
        ...combined(attacks, dealer?.attackGain, ' 공격')
      )
      hero.push(...enhancement.map((row) => ({ ...row, dungeonElement: dealer?.dungeonElement })))
    } else {
      hero.push(...main)
      details.push(...attacks, ...enhancement)
    }

    details.push(
      ...lines(stats, ['공격력 증가', '공격력 증폭'], '%'),
      ...damage,
      ...lines(stats, ['특수 오브젝트 데미지', '최종 데미지 증가'], '%')
    )
  }

  const bonus = equipmentSpeedBonus(equipment)

  function combatGauges(delta?: ReturnType<typeof soloEnchantDelta>) {
    const crits = profile.critType.flatMap((type) => {
      const label = `${attackNames[type]} 크리티컬`
      const base = statusAnalysis?.dungeonCrit?.[type] ?? stats.get(label)

      if (base == null) {
        return []
      }

      const value = base + (delta?.[type] ?? 0)

      return [{ label, value, cap: 100 }]
    })

    const speedGauges = speeds.flatMap(({ label, cap }) => {
      const base = stats.get(label)

      if (base == null) {
        return []
      }

      const change = label === '캐스팅 속도' ? (delta?.casting ?? 0) : 0
      const value = base + bonus[label] + change

      return [{ label, value, cap }]
    })

    const hasSpeedBonus = speedGauges.some(({ label, value }) => value !== stats.get(label))

    return { crits, speeds: speedGauges, hasSpeedBonus }
  }

  function soloStats() {
    if (!isBuffer) {
      return null
    }

    const effects = bufferSoloEffects(character.jobId, skillStyle)
    const gauges = combatGauges(soloEnchantDelta(equipment.equipment))
    const cooldown = effects.hasCooldownReduction ? cooldownGauge(stats, equipment, 'solo') : null

    return { ...gauges, cooldown, speedBonus: effects.speedBonus }
  }

  const cooldown = cooldownGauge(stats, equipment, isBuffer ? 'buffer' : 'dealer')
  const solo = soloStats()
  const gauges = combatGauges()

  return {
    hero,
    ...gauges,
    cooldown,
    solo,
    details
  }
}
