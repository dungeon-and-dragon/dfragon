import { type JobStatus, jobStatusOf } from '@dfragon/lib/job-status'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import { formatStatValue } from './character-detail-display'

const attackNames = { physical: '물리', magical: '마법', independent: '독립' }
const elements = ['화', '수', '명', '암']
const speeds = [
  { label: '공격 속도', cap: 200 },
  { label: '캐스팅 속도', cap: 300 },
  { label: '이동 속도', cap: 300 }
]
const allStats: Omit<JobStatus, 'role'> = {
  mainStat: ['힘', '지능', '체력', '정신력'],
  attackType: ['physical', 'magical', 'independent'],
  critType: ['physical', 'magical']
}

type Stats = ReadonlyMap<string, number>
type Line = { label: string; value: string }
type HeroStat = Line & {
  gain?: { solo: number | null; party: number | null } | null
  buffScoreGain?: number | null
  dungeonElement?: number | null
}
type Gauge = { label: string; value: number; cap: number }
export type StatusLayout = {
  hero: HeroStat[]
  crits: Gauge[]
  cooldown: (Gauge & { detail?: string }) | null
  speeds: Gauge[]
  detailsTitle: string
  details: Line[]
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

function strongestElement(stats: Stats) {
  const values = elements.map((element) => stats.get(`${element}속성 강화`))
  const highest = Math.max(...values.filter((value) => value != null))
  const strongest = elements.filter((_, index) => values[index] === highest)

  if (!strongest.length) {
    return { enhancement: [], damage: [] }
  }

  const name = strongest.length === elements.length ? '모든 속성' : `${strongest.join(', ')}속성`
  const damage = lines(
    stats,
    strongest.map((element) => `${element}속성 피해`),
    '%'
  )

  const sameDamage =
    damage.length === strongest.length && damage.every((row) => row.value === damage[0].value)

  const damageRows = sameDamage ? [{ label: `${name} 피해`, value: damage[0].value }] : damage

  const value = formatStatValue(highest)

  return {
    enhancement: [{ label: `${name} 강화`, value }],
    damage: damageRows
  }
}

function cooldownGauge(stats: Stats): StatusLayout['cooldown'] {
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

  return { label, value, cap: 70, detail }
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

  const { enhancement, damage } = strongestElement(stats)
  const increases = lines(stats, ['공격력 증가', '공격력 증폭'], '%')
  const hero: HeroStat[] = []
  const details: Line[] = []
  const isBuffer = (job?.role ?? role ?? efficiency?.role) === 'buffer'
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
    const dealer = efficiency?.role === 'dealer' ? efficiency : null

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

  const cooldown = cooldownGauge(stats)

  return {
    hero,
    crits,
    cooldown,
    speeds: speedGauges,
    detailsTitle,
    details
  }
}
