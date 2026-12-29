import { Tabs } from '@dfragon/ui'
import { useState } from 'react'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import {
  type CHARACTER_SERVER_NAMES,
  type CharacterDetailView,
  characterImageUrl,
  displayJobName,
  Portrait,
  SCORE_TONES,
  ServerBadge
} from '#entities/character'
import { CharacterSummaryEnhancements } from '#pages/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'

const CHARACTER_TAB_LABELS = [
  { id: 'equipment', label: '장비' },
  { id: 'skill', label: '스킬' },
  { id: 'avatar', label: '아바타' },
  { id: 'status', label: '스탯' },
  { id: 'history', label: '이력' },
  { id: 'simulator', label: '장비 시뮬레이터' }
] as const

const BUFFER_NORMAL_SPEED_BONUS = 14.2
const BUFFER_AWAKENING_SPEED_EXTRA = 23.4
const ELEMENT_BASE_DIVISOR = 105 / 0.45

const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 3 })

export type EfficiencyGain = Readonly<{
  solo?: number
  party?: number
  buffScore?: number
}>

export type ElementGainConfig = Readonly<{
  dungeonElement: number
  defaultDelta: number
}>

export type HeroStat = Readonly<{
  label: string
  value: string
  sub?: string
  per100?: EfficiencyGain
  elementCalc?: ElementGainConfig
}>

export type CritGauge = Readonly<{
  label: string
  value: number
}>

export type CooldownGauge = Readonly<{
  label: string
  value: number
  cap: number
  detail?: string
}>

export type SpeedGauge = Readonly<{
  label: string
  value: number
  cap: number
}>

export type KeyValueStat = Readonly<{
  label: string
  value: string
}>

export type StatusRemakeScenario = Readonly<{
  role: 'dealer' | 'buffer'
  characterName: string
  serverId: keyof typeof CHARACTER_SERVER_NAMES
  jobLabel: string
  fame: number
  scoreLabel: string
  scoreValue: string
  mistLevel: number
  hero: readonly HeroStat[]
  crits: readonly CritGauge[]
  cooldown: CooldownGauge
  speeds: readonly SpeedGauge[]
  detailsTitle: string
  details: readonly KeyValueStat[]
}>

function formatPercent(value: number): string {
  return `${numberFormat.format(value)}%`
}

function formatGainPercent(value: number): string {
  const digits = Math.abs(value) < 0.1 ? 3 : 2
  const formatted = new Intl.NumberFormat('ko-KR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value)

  return `+${formatted}%`
}

function elementGainPercent(dungeonElement: number, delta: number): number {
  if (!Number.isFinite(delta) || delta <= 0) {
    return 0
  }

  return (100 * delta) / (dungeonElement + ELEMENT_BASE_DIVISOR)
}

export const STATUS_REMAKE_SCENARIOS = {
  dealerPhysicalPercent: {
    role: 'dealer',
    characterName: '캐릭터1',
    serverId: 'cain',
    jobLabel: '이단심판관',
    fame: 123_633,
    scoreLabel: '장비 점수',
    scoreValue: '1,365,155',
    mistLevel: 100,
    hero: [
      {
        label: '힘',
        value: '5,451',
        per100: { solo: 1.56, party: 0.083 }
      },
      {
        label: '물리 공격',
        value: '3,318',
        per100: { solo: 2.93, party: 0.289 }
      },
      {
        label: '화, 명속성 강화',
        value: '306',
        sub: '던전 436',
        elementCalc: { dungeonElement: 436, defaultDelta: 10 }
      }
    ],
    crits: [{ label: '물리 크리티컬', value: 105.5 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 46.1, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 122, cap: 200 },
      { label: '캐스팅 속도', value: 105.5, cap: 300 },
      { label: '이동 속도', value: 137, cap: 300 }
    ],
    detailsTitle: '공격 지표',
    details: [
      { label: '공격력 증가', value: '71,104.5%' },
      { label: '공격력 증폭', value: '73%' },
      { label: '화, 명속성 피해', value: '142.7%' },
      { label: '특수 오브젝트 데미지', value: '12%' },
      { label: '최종 데미지 증가', value: '122,134,200%' }
    ]
  },
  dealerPhysicalFixed: {
    role: 'dealer',
    characterName: '캐릭터2',
    serverId: 'diregie',
    jobLabel: '블레이드',
    fame: 77_045,
    scoreLabel: '장비 점수',
    scoreValue: '812,440',
    mistLevel: 85,
    hero: [
      {
        label: '힘',
        value: '4,542',
        per100: { solo: 1.82, party: 0.083 }
      },
      {
        label: '독립 공격',
        value: '4,218',
        per100: { solo: 2.32, party: 0.281 }
      },
      {
        label: '암속성 강화',
        value: '172',
        sub: '던전 302',
        elementCalc: { dungeonElement: 302, defaultDelta: 15 }
      }
    ],
    crits: [{ label: '물리 크리티컬', value: 95.3 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 15, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 95.8, cap: 200 },
      { label: '캐스팅 속도', value: 75.5, cap: 300 },
      { label: '이동 속도', value: 87.6, cap: 300 }
    ],
    detailsTitle: '공격 지표',
    details: [
      { label: '공격력 증가', value: '63,790.5%' },
      { label: '공격력 증폭', value: '31%' },
      { label: '암속성 피해', value: '82.4%' },
      { label: '특수 오브젝트 데미지', value: '15%' },
      { label: '최종 데미지 증가', value: '1,912,304.1%' }
    ]
  },
  dealerConversion: {
    role: 'dealer',
    characterName: '캐릭터3',
    serverId: 'cain',
    jobLabel: '배틀메이지',
    fame: 118_420,
    scoreLabel: '장비 점수',
    scoreValue: '1,194,800',
    mistLevel: 100,
    hero: [
      {
        label: '힘 / 지능',
        value: '5,240 / 5,180',
        per100: { solo: 1.61, party: 0.083 }
      },
      {
        label: '물리 / 마법 공격',
        value: '3,120 / 3,080',
        per100: { solo: 3.11, party: 0.29 }
      },
      {
        label: '수속성 강화',
        value: '312',
        sub: '던전 442',
        elementCalc: { dungeonElement: 442, defaultDelta: 10 }
      }
    ],
    crits: [
      { label: '물리 크리티컬', value: 102.5 },
      { label: '마법 크리티컬', value: 96.5 }
    ],
    cooldown: {
      label: '최종 쿨타임 감소율',
      value: 70,
      cap: 70,
      detail: '쿨타임 감소 66%, 회복속도 15%'
    },
    speeds: [
      { label: '공격 속도', value: 148.5, cap: 200 },
      { label: '캐스팅 속도', value: 132, cap: 300 },
      { label: '이동 속도', value: 144, cap: 300 }
    ],
    detailsTitle: '공격 지표',
    details: [
      { label: '공격력 증가', value: '71,644.5%' },
      { label: '공격력 증폭', value: '71%' },
      { label: '수속성 피해', value: '145.4%' },
      { label: '특수 오브젝트 데미지', value: '18%' },
      { label: '최종 데미지 증가', value: '148,920,000%' }
    ]
  },
  bufferMaleCrusader: {
    role: 'buffer',
    characterName: '캐릭터4',
    serverId: 'siroco',
    jobLabel: '크루세이더(남, 버퍼)',
    fame: 100_448,
    scoreLabel: '버프 점수',
    scoreValue: '67,860',
    mistLevel: 100,
    hero: [
      { label: '체력', value: '6,594' },
      {
        label: '정신력',
        value: '7,184',
        per100: { buffScore: 0.94 }
      },
      { label: '버프력', value: '310,763' },
      { label: '버프력 증폭', value: '18%' }
    ],
    crits: [{ label: '마법 크리티컬', value: 98.5 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 65, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 105, cap: 200 },
      { label: '캐스팅 속도', value: 111.5, cap: 300 },
      { label: '이동 속도', value: 108, cap: 300 }
    ],
    detailsTitle: '솔플 공격 지표',
    details: [
      { label: '독립 공격', value: '3,004' },
      { label: '수속성 강화', value: '146' },
      { label: '수속성 피해', value: '70.7%' },
      { label: '공격력 증가', value: '71,104.5%' },
      { label: '공격력 증폭', value: '69%' },
      { label: '특수 오브젝트 데미지', value: '23%' },
      { label: '최종 데미지 증가', value: '11,755,784%' }
    ]
  },
  bufferMuse: {
    role: 'buffer',
    characterName: '캐릭터5',
    serverId: 'cain',
    jobLabel: '뮤즈',
    fame: 80_521,
    scoreLabel: '버프 점수',
    scoreValue: '58,420',
    mistLevel: 96,
    hero: [
      {
        label: '정신력',
        value: '7,692',
        per100: { buffScore: 0.91 }
      },
      { label: '버프력', value: '273,839' },
      { label: '버프력 증폭', value: '5%' }
    ],
    crits: [{ label: '마법 크리티컬', value: 125.5 }],
    cooldown: { label: '최종 쿨타임 감소율', value: 15, cap: 70 },
    speeds: [
      { label: '공격 속도', value: 111, cap: 200 },
      { label: '캐스팅 속도', value: 126.3, cap: 300 },
      { label: '이동 속도', value: 108, cap: 300 }
    ],
    detailsTitle: '솔플 공격 지표',
    details: [
      { label: '독립 공격', value: '2,860' },
      { label: '모든 속성 강화', value: '59' },
      { label: '모든 속성 피해', value: '31.55%' },
      { label: '공격력 증가', value: '63,790.5%' },
      { label: '공격력 증폭', value: '39%' },
      { label: '특수 오브젝트 데미지', value: '10%' },
      { label: '최종 데미지 증가', value: '2,260,972.8%' }
    ]
  }
} as const satisfies Record<string, StatusRemakeScenario>

function CharacterSummaryHeader({
  detail,
  scenario
}: {
  detail: CharacterDetailView
  scenario: StatusRemakeScenario
}): React.JSX.Element {
  const { character } = detail
  const scoreColor = SCORE_TONES[scenario.role]

  return (
    <section
      aria-label="캐릭터 요약"
      className="site-panel section grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 md:grid-cols-[auto_minmax(0,320px)_1fr_auto] md:gap-6 md:px-3"
    >
      <div className="portrait portrait-lg">
        <Portrait src={characterImageUrl(character)} jobName={character.jobName} />
      </div>
      <div className="flex min-w-0 flex-col gap-2 max-md:col-span-2">
        <h1 className="screen-title min-w-0">{scenario.characterName}</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ServerBadge serverId={scenario.serverId} />
          <span className="text-fg-adventure">모험단1</span>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <span className="text-fg-guild">길드1</span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-fg-muted">
            {scenario.jobLabel || displayJobName(character, scenario.role)}
          </span>
          <span className="num text-fg-subtle">Lv 115</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 max-md:col-span-2">
        <div className="flex flex-wrap gap-6 max-md:gap-3">
          <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0 max-md:[&_.stat-value]:text-sm">
            <span className="stat-label">명성</span>
            <span className="stat-value text-game-fame">{numberFormat.format(scenario.fame)}</span>
          </div>
          <div className="stat min-w-[104px] items-start whitespace-nowrap max-md:min-w-0 max-md:[&_.stat-value]:text-sm">
            <span className="stat-label">{scenario.scoreLabel}</span>
            <span className={`stat-value ${scoreColor}`}>{scenario.scoreValue}</span>
          </div>
        </div>
        <CharacterSummaryEnhancements mistLevel={scenario.mistLevel}>
          {null}
        </CharacterSummaryEnhancements>
      </div>
    </section>
  )
}

function ElementGainInline({ config }: { config: ElementGainConfig }): React.JSX.Element {
  const [rawDelta, setRawDelta] = useState(String(config.defaultDelta))
  const parsed = Number(rawDelta)
  const gain = elementGainPercent(config.dungeonElement, parsed)

  function handleDeltaChange(event: React.ChangeEvent<HTMLInputElement>): void {
    setRawDelta(event.target.value)
  }

  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
      <label className="inline-flex items-center gap-1 text-fg-subtle">
        <span>+</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          step={1}
          aria-label="속성 강화 증가량"
          value={rawDelta}
          onChange={handleDeltaChange}
          className="num h-control-xs w-[52px] rounded-badge border border-line-input bg-canvas px-2 text-right text-xs text-fg focus-ring"
        />
      </label>
      <span className="num font-semibold text-chart-label-1">{formatGainPercent(gain)}</span>
    </div>
  )
}

function EfficiencyFooter({ gain }: { gain: EfficiencyGain }): React.JSX.Element {
  if (gain.buffScore != null) {
    return (
      <div className="mt-1 flex items-center justify-between gap-2 border-t border-line pt-2 text-xs">
        <span className="text-fg-subtle">+100 버프점수</span>
        <span className="num font-semibold text-score-buffer">
          {formatGainPercent(gain.buffScore)}
        </span>
      </div>
    )
  }

  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
      <span className="text-fg-subtle">+100</span>
      <span className="flex flex-wrap items-center gap-3">
        {gain.solo != null && (
          <span className="inline-flex items-baseline gap-1">
            <span className="text-fg-subtle">솔플</span>
            <span className="num font-semibold text-fg">{formatGainPercent(gain.solo)}</span>
          </span>
        )}
        {gain.party != null && (
          <span className="inline-flex items-baseline gap-1">
            <span className="text-fg-subtle">파티</span>
            <span className="num font-semibold text-chart-label-1">
              {formatGainPercent(gain.party)}
            </span>
          </span>
        )}
      </span>
    </div>
  )
}

function HeroStrip({ items }: { items: readonly HeroStat[] }): React.JSX.Element {
  const columns =
    items.length === 3
      ? 'grid-cols-3 max-md:grid-cols-1'
      : 'grid-cols-4 max-md:grid-cols-2 max-sm:grid-cols-2'

  return (
    <dl aria-label="핵심 능력치" className={`m-0 grid gap-3 max-sm:gap-2 ${columns}`}>
      {items.map((item) => (
        <div
          key={item.label}
          className="stat min-w-0 justify-between rounded-control bg-surface px-4 py-3 max-sm:px-3"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="stat-label truncate">{item.label}</dt>
              {item.sub != null && (
                <span className="num shrink-0 text-xs text-fg-subtle">{item.sub}</span>
              )}
            </div>
            <dd className="stat-value m-0 truncate text-fg max-sm:text-sm">{item.value}</dd>
          </div>
          {item.per100 != null && <EfficiencyFooter gain={item.per100} />}
          {item.elementCalc != null && <ElementGainInline config={item.elementCalc} />}
        </div>
      ))}
    </dl>
  )
}

function CritGaugeRow({ item }: { item: CritGauge }): React.JSX.Element {
  const capped = item.value >= 100
  const fillPercent = Math.max(0, Math.min(100, item.value))
  const barTone = capped ? 'bg-chart-1' : 'bg-chart-8'
  const textTone = capped ? 'text-chart-label-1' : 'text-fg-danger'

  return (
    <li className="border-b border-line py-3">
      <div className="grid grid-cols-[120px_minmax(0,1fr)_120px] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2">
        <span className="truncate text-sm text-fg-muted">{item.label}</span>
        <span
          aria-hidden="true"
          className="relative block h-[10px] overflow-hidden bg-inset max-sm:order-3 max-sm:col-span-2"
        >
          <span
            className={`absolute inset-y-0 left-0 block ${barTone}`}
            style={{ width: `${fillPercent}%` }}
          />
        </span>
        <span className={`num shrink-0 text-right text-sm font-semibold ${textTone}`}>
          {formatPercent(item.value)}
          <span className="ml-1 text-xs font-normal text-fg-subtle">/ 100%</span>
        </span>
      </div>
    </li>
  )
}

function CooldownGaugeRow({ item }: { item: CooldownGauge }): React.JSX.Element {
  const fillPercent = Math.max(0, Math.min(100, (item.value / item.cap) * 100))

  return (
    <li className="flex flex-col gap-1 border-b border-line py-3">
      <div className="grid grid-cols-[120px_minmax(0,1fr)_120px] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2">
        <span className="truncate text-sm text-fg-muted">{item.label}</span>
        <span
          aria-hidden="true"
          className="relative block h-[10px] overflow-hidden bg-inset max-sm:order-3 max-sm:col-span-2"
        >
          <span
            className="absolute inset-y-0 left-0 block bg-chart-1"
            style={{ width: `${fillPercent}%` }}
          />
        </span>
        <span className="num shrink-0 text-right text-sm font-semibold text-fg">
          {formatPercent(item.value)}
          <span className="ml-1 text-xs font-normal text-fg-subtle">{`/ ${item.cap}%`}</span>
        </span>
      </div>
      {item.detail != null && (
        <span className="num text-right text-xs text-fg-subtle">{item.detail}</span>
      )}
    </li>
  )
}

function SpeedGaugeRow({ item }: { item: SpeedGauge }): React.JSX.Element {
  const normalTotal = item.value + BUFFER_NORMAL_SPEED_BONUS
  const awakeningTotal = normalTotal + BUFFER_AWAKENING_SPEED_EXTRA

  const basePercent = Math.max(0, Math.min(100, (item.value / item.cap) * 100))
  const normalEndPercent = Math.max(basePercent, Math.min(100, (normalTotal / item.cap) * 100))
  const awakeningEndPercent = Math.max(
    normalEndPercent,
    Math.min(100, (awakeningTotal / item.cap) * 100)
  )

  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="grid grid-cols-[120px_minmax(0,1fr)_120px] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2">
        <span className="truncate text-sm text-fg-muted">{item.label}</span>
        <span
          aria-hidden="true"
          className="relative flex h-[10px] overflow-hidden bg-inset max-sm:order-3 max-sm:col-span-2"
        >
          <span className="block h-full bg-chart-base" style={{ width: `${basePercent}%` }} />
          <span
            className="block h-full bg-chart-3"
            style={{ width: `${normalEndPercent - basePercent}%` }}
          />
          <span
            className="block h-full bg-chart-4"
            style={{ width: `${awakeningEndPercent - normalEndPercent}%` }}
          />
        </span>
        <span className="num shrink-0 text-right text-sm font-semibold text-fg">
          {formatPercent(item.value)}
          <span className="ml-1 text-xs font-normal text-fg-subtle">{`/ ${item.cap}%`}</span>
        </span>
      </div>
      <div className="num flex items-center justify-end gap-3 text-xs">
        <span className="text-fg-success">{`평상시 ${formatPercent(normalTotal)}`}</span>
        <span className="text-fg-warning">{`아포 ${formatPercent(awakeningTotal)}`}</span>
      </div>
    </li>
  )
}

function SpeedLegend(): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-fg-subtle">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-base" />
        <span>현재</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-3" />
        <span>평상시 +{BUFFER_NORMAL_SPEED_BONUS}%p</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-4" />
        <span>아포 추가 +{BUFFER_AWAKENING_SPEED_EXTRA}%p</span>
      </span>
    </div>
  )
}

function StatusTabPreview({ scenario }: { scenario: StatusRemakeScenario }): React.JSX.Element {
  const gaugeHeading = scenario.crits.length > 0 ? '전투, 속도' : '속도, 쿨타임'

  return (
    <div className="flex flex-col gap-6 p-4 text-sm max-sm:gap-4 max-sm:p-3">
      <HeroStrip items={scenario.hero} />

      <div className="grid grid-cols-2 gap-8 max-md:grid-cols-1 max-md:gap-6">
        <section aria-label={gaugeHeading} className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-strong pb-2">
            <h2 className="m-0 text-sm font-semibold text-fg">{gaugeHeading}</h2>
            <SpeedLegend />
          </div>
          <ul className="m-0 list-none p-0">
            {scenario.crits.map((crit) => (
              <CritGaugeRow key={crit.label} item={crit} />
            ))}
            <CooldownGaugeRow item={scenario.cooldown} />
            {scenario.speeds.map((speed) => (
              <SpeedGaugeRow key={speed.label} item={speed} />
            ))}
          </ul>
        </section>

        <section aria-label={scenario.detailsTitle} className="flex min-w-0 flex-col gap-2">
          <h2 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">
            {scenario.detailsTitle}
          </h2>
          <dl className="m-0 flex flex-col">
            {scenario.details.map((row) => (
              <div
                key={row.label}
                className="flex min-w-0 items-center justify-between gap-4 border-b border-line py-3 last:border-b-0"
              >
                <dt className="truncate text-fg-muted">{row.label}</dt>
                <dd className="num m-0 shrink-0 font-semibold text-fg">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  )
}

export function StatusRemakeBoard({
  scenario
}: {
  scenario: StatusRemakeScenario
}): React.JSX.Element {
  const detail = storyCharacterDetail(scenario.role)

  return (
    <StoryFrame path="/c/cain/story-dealer">
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <div className="site-panels">
            <CharacterSummaryHeader detail={detail} scenario={scenario} />

            <Tabs.Root value="status" className="site-panel section flex flex-col py-0">
              <Tabs.List aria-label="캐릭터 정보">
                {CHARACTER_TAB_LABELS.map(({ id, label }) => (
                  <Tabs.Tab key={id} value={id}>
                    {label}
                  </Tabs.Tab>
                ))}
              </Tabs.List>

              <Tabs.Panel value="status" className="min-h-[360px] text-sm">
                <StatusTabPreview scenario={scenario} />
              </Tabs.Panel>
            </Tabs.Root>
          </div>
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}
