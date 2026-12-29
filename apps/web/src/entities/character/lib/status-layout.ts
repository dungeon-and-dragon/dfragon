import { type JobStatus, jobStatusOf } from '@dfragon/lib/job-status'
import { numberFormatter } from '@dfragon/lib/number-format'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import {
  isMaleCrusaderJob,
  MALE_CRUSADER_DEALER_SKILL
} from '#entities/character/model/male-crusader'
import { formatStatValue } from './character-detail-display'

const attackNames = { physical: '물리', magical: '마법', independent: '독립' }
const elements = ['화', '수', '명', '암']
const speeds = [
  { key: 'attack', label: '공격 속도', cap: 200 },
  { key: 'casting', label: '캐스팅 속도', cap: 300 },
  { key: 'move', label: '이동 속도', cap: 300 }
] as const
const allStats: Omit<JobStatus, 'role'> = {
  mainStat: ['힘', '지능', '체력', '정신력'],
  attackType: ['physical', 'magical', 'independent'],
  critType: ['physical', 'magical']
}
const COOLDOWN_CAP = 70
const elementDamageNumber = numberFormatter({
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})

type Analysis = NonNullable<CharacterDetailView['statusAnalysis']>
type Combat = NonNullable<Analysis['combat']>
type Stats = ReadonlyMap<string, number>
type Line = { label: string; value: string }
type DetailLine = Line & { dungeon?: boolean }
type HeroStat = Line & {
  gain?: { solo: number | null; party: number | null } | null
  buffScoreDelta?: number | null
  dungeonElement?: number | null
  elementGains?: readonly number[] | null
}
type Gauge = { label: string; value: number; cap: number }
type SpeedGauge = Gauge & { normal?: number | null; awakening?: number | null }
type CooldownMode = Readonly<{ label: '정화' | '타락'; value: number }>
type CooldownGauge = Gauge & { detail?: string; modes?: readonly CooldownMode[] }
type CombatStats = {
  crits: Gauge[]
  cooldown: CooldownGauge | null
  speeds: SpeedGauge[]
}
export type StatusLayout = CombatStats & {
  hero: HeroStat[]
  solo: CombatStats | null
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

function townElement(stats: Stats) {
  const values = elements.map((element) => stats.get(`${element}속성 강화`))
  const highest = Math.max(...values.filter((value) => value != null))
  const strongest = elements.filter((_, index) => values[index] === highest)

  if (!strongest.length) {
    return null
  }

  return { names: strongest, value: highest }
}

function elementRows(stats: Stats, element: Analysis['element'], elementDamage?: number | null) {
  const town = element !== undefined ? element : townElement(stats)

  if (!town) {
    return { enhancement: [], damage: [] }
  }

  const { names: strongest, value: highest } = town
  const name = strongest.length === elements.length ? '모든 속성' : `${strongest.join(', ')}속성`
  const enhancementValue = formatStatValue(highest)
  const enhancement = [{ label: `${name} 강화`, value: enhancementValue }]

  if (elementDamage != null) {
    const value = `${elementDamageNumber.format(elementDamage)}%`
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

function townCooldown(stats: Stats): Combat['cooldown'] {
  const value = stats.get('최종 쿨타임 감소율')

  if (value == null) {
    return null
  }

  const reduction = stats.get('쿨타임 감소') ?? null
  const recovery = stats.get('쿨타임 회복속도') ?? null

  return { value, reduction, recovery, purify: null, corrupt: null }
}

function cooldownGauge(cooldown: Combat['cooldown']): CooldownGauge | null {
  if (!cooldown) {
    return null
  }

  const label = '최종 쿨타임 감소율'
  const { value, reduction, recovery, purify, corrupt } = cooldown
  const showDetail = (reduction != null && reduction !== value) || (recovery ?? 0) > 0
  const parts = []

  if (reduction != null) {
    parts.push(`쿨타임 감소 ${formatStatValue(reduction)}%`)
  }

  if (recovery != null) {
    parts.push(`회복속도 ${formatStatValue(recovery)}%`)
  }

  const detail = showDetail ? parts.join(', ') : undefined
  const modes: CooldownMode[] = []

  if (purify != null) {
    modes.push({ label: '정화', value: purify })
  }

  if (corrupt != null) {
    modes.push({ label: '타락', value: corrupt })
  }

  if (!modes.length) {
    return { label, value, cap: COOLDOWN_CAP, detail }
  }

  return { label, value, cap: COOLDOWN_CAP, detail, modes }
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

function statusJobOf(detail: CharacterDetailView) {
  const { character, card, skillStyle, statusAnalysis } = detail
  const cardRole = card?.role === 'synergy' ? null : card?.role
  const role = cardRole ?? statusAnalysis?.efficiency?.role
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
  const resolvedRole = job?.role ?? role

  return { job, role: resolvedRole }
}

function criticalGauges(
  types: JobStatus['critType'],
  crit: Analysis['dungeonCrit'] | undefined,
  dungeonCrit?: Analysis['dungeonCrit'],
  townStats?: Stats
): Gauge[] {
  return types.flatMap((type) => {
    const label = `${attackNames[type]} 크리티컬`
    const value = crit?.[type] ?? dungeonCrit?.[type] ?? townStats?.get(label)

    if (value == null) {
      return []
    }

    return [{ label, value, cap: 100 }]
  })
}

export function dealerCriticalRateOf(detail: CharacterDetailView): number | null {
  const { job, role } = statusJobOf(detail)
  if (role !== 'dealer') {
    return null
  }

  const { status, statusAnalysis } = detail
  const crits = criticalGauges(
    (job ?? allStats).critType,
    statusAnalysis?.combat?.crit,
    statusAnalysis?.dungeonCrit,
    numericStats(status.status)
  )

  if (!crits.length) {
    return null
  }

  return Math.max(...crits.map(({ value }) => value))
}

export function toStatusLayout(detail: CharacterDetailView): StatusLayout {
  const { status, statusAnalysis } = detail
  const stats = numericStats(status.status)
  const efficiency = statusAnalysis?.efficiency
  const { job, role } = statusJobOf(detail)
  const profile = job ?? allStats
  const main = lines(stats, profile.mainStat)
  const isBuffer = role === 'buffer'
  const hero: HeroStat[] = []
  const details: DetailLine[] = []

  if (isBuffer) {
    const buffer = efficiency?.role === 'buffer' ? efficiency : null

    for (const stat of main) {
      const buffScoreDelta = buffer?.mainStat === stat.label ? buffer.buffScoreDelta : null
      hero.push({ ...stat, buffScoreDelta })
    }
  } else {
    const dealer = efficiency?.role === 'dealer' ? efficiency : null
    const attacks = lines(
      stats,
      profile.attackType.map((type) => `${attackNames[type]} 공격`)
    )

    const { enhancement, damage } = elementRows(
      stats,
      statusAnalysis?.element,
      dealer?.elementDamage
    )

    if (job) {
      hero.push(
        ...combined(main, dealer?.mainStatGain),
        ...combined(attacks, dealer?.attackGain, ' 공격')
      )
      hero.push(
        ...enhancement.map((row) => ({
          ...row,
          dungeonElement: dealer?.dungeonElement,
          elementGains: dealer?.elementGains
        }))
      )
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

  function combatGauges(combat: Analysis['combat'], solo: boolean): CombatStats {
    const crits = criticalGauges(
      profile.critType,
      combat?.crit,
      solo ? undefined : statusAnalysis?.dungeonCrit,
      solo ? undefined : stats
    )
    const speedGauges = speeds.flatMap(({ key, label, cap }) => {
      const speed = combat?.speeds[key]
      const value = speed?.value ?? (solo ? null : stats.get(label))

      if (value == null) {
        return []
      }

      return [{ ...speed, label, value, cap }]
    })

    const rawCooldown = combat?.cooldown ?? (solo ? null : townCooldown(stats))
    const cooldown = cooldownGauge(rawCooldown)

    return { crits, speeds: speedGauges, cooldown }
  }

  const solo = isBuffer && statusAnalysis?.solo ? combatGauges(statusAnalysis.solo, true) : null
  const combat = combatGauges(statusAnalysis?.combat, false)

  return {
    hero,
    ...combat,
    solo,
    details
  }
}
