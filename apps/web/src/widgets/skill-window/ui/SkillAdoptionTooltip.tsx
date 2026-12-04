import { Tooltip, type TooltipPopupProps } from '@dfragon/ui'
import { Fragment } from 'react'
import { formatSeoulDateTime } from '#shared/lib/time-format'
import {
  MALE_CRUSADER_DEALER_SKILL,
  MALE_CRUSADER_ROLE_LABELS,
  type MaleCrusaderRole
} from '#entities/character'
import {
  type SkillAdoption,
  type SkillLevelDistribution,
  type SkillLevelRate,
  type SkillStats,
  type SkillUpgradeRates,
  SKILL_LEVEL_STEP_COUNT,
  skillAdoptionOf,
  skillLevelStepOf
} from '#entities/ranking'
import {
  EVOLUTION_NUMERALS,
  type SkillMarks,
  skillMarkOf,
  type UpgradeType
} from '#entities/catalog'
import { PIXELATED, SKILL_TOOLTIP } from './skill-classes'
import { ENHANCEMENT_LABELS } from '#widgets/skill-window/lib/upgrade-labels'

const UPGRADE_TYPES = [1, 2] as const satisfies readonly UpgradeType[]

const integer = new Intl.NumberFormat('ko-KR')

const ROWS = 'grid grid-cols-[auto_auto] items-center gap-x-6 gap-y-1'
const TOP_LEVEL_ROWS = 'grid grid-cols-[auto_auto] items-center gap-x-6'
const LABEL = 'text-fg-muted'
const VALUE = 'text-right num'
const HEADING = 'mt-1 text-2xs text-fg-subtle'

function formatRate(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`
}

const UPGRADE_LABELS: Readonly<Record<keyof SkillMarks, string>> = {
  evolution: '개화',
  enhancement: '강화'
}

function UpgradeRows({
  kind,
  rates,
  names,
  marks
}: {
  kind: keyof SkillMarks
  rates: SkillUpgradeRates
  names: readonly [string, string]
  marks: SkillMarks
}): React.JSX.Element {
  return (
    <>
      <span className={HEADING}>{UPGRADE_LABELS[kind]}</span>
      <span className={ROWS}>
        {UPGRADE_TYPES.map((type, index) => (
          <Fragment key={type}>
            <span className="inline-flex items-center gap-2">
              <img
                src={skillMarkOf(marks, kind, type)}
                alt={kind === 'evolution' ? EVOLUTION_NUMERALS[type] : ''}
                className={`${kind === 'evolution' ? 'size-[17px]' : 'size-[18px]'} ${PIXELATED}`}
              />
              {names[index]}
            </span>
            <span className={VALUE}>{formatRate(rates[index])}</span>
          </Fragment>
        ))}
      </span>
    </>
  )
}

// 이 캐릭터의 레벨은 나머지 막대를 흐리게 해 드러내고, 아무도 찍지 않은 단계여도 보이게 최소 높이를 둔다.
function levelBarClass(level: number, current: SkillLevelRate | null): string {
  const bar = 'block w-[70%] rounded-t-[1px] bg-chart-1'

  if (current === null) {
    return bar
  }

  if (level === current.level) {
    return `${bar} min-h-[2px]`
  }

  return `${bar} opacity-30`
}

function LevelDistribution({ levels }: { levels: SkillLevelDistribution }): React.JSX.Element {
  const { rates, current } = levels
  const lastLevel = rates.length

  return (
    <>
      <span className={HEADING}>레벨</span>
      <span aria-hidden="true" className="flex h-[40px] items-end">
        {rates.map(({ level, rate }) => {
          const step = skillLevelStepOf(rate)
          const height = `${(step / SKILL_LEVEL_STEP_COUNT) * 100}%`

          return (
            <span key={level} className="flex h-full flex-1 items-end justify-center">
              <span
                data-level-step={step}
                data-current-level={level === current?.level ? '' : undefined}
                className={levelBarClass(level, current)}
                style={{ height }}
              />
            </span>
          )
        })}
      </span>
      <span className="flex justify-between text-2xs text-fg-subtle num">
        <span>1</span>
        {lastLevel > 1 && <span>{lastLevel}</span>}
      </span>
      <span className={TOP_LEVEL_ROWS}>
        {levels.top.map(({ level, rate }) => (
          <Fragment key={level}>
            <span className={LABEL}>
              <span className="text-2xs text-fg-subtle">Lv</span>
              <span className="ml-1 inline-block min-w-[2ch] text-right num">{level}</span>
            </span>
            <span className={VALUE}>{formatRate(rate)}</span>
          </Fragment>
        ))}
      </span>
    </>
  )
}

function sampleText(sampleSize: number, role: MaleCrusaderRole | null): string {
  const sample = `표본 ${integer.format(sampleSize)}명`
  if (role === null) {
    return sample
  }

  return `${MALE_CRUSADER_ROLE_LABELS[role]} ${sample}`
}

export function SkillAdoptionTooltip({
  name,
  adoption,
  role,
  marks,
  now
}: {
  name: string
  adoption: SkillAdoption
  role: MaleCrusaderRole | null
  marks: SkillMarks
  now: number
}): React.JSX.Element {
  const { levels, evolution, enhancement } = adoption

  return (
    // 시안의 Tooltip은 위아래 8px이라 공통 Tooltip 틀(4px)에 4px을 더한다. 최소 폭 200px에서 좌우 여백 24px을 뺀 176px이다.
    <span className="flex min-w-[176px] flex-col gap-1 py-1 text-xs">
      <span className="text-sm font-semibold">{name}</span>
      <span className={ROWS}>
        <span className={LABEL}>채택률</span>
        <span className={VALUE}>{formatRate(adoption.adoption)}</span>
      </span>
      {levels !== null && <LevelDistribution levels={levels} />}
      {evolution !== null && (
        <UpgradeRows
          kind="evolution"
          rates={evolution.rates}
          names={evolution.names}
          marks={marks}
        />
      )}
      {enhancement !== null && (
        <UpgradeRows
          kind="enhancement"
          rates={enhancement}
          names={[ENHANCEMENT_LABELS[1], ENHANCEMENT_LABELS[2]]}
          marks={marks}
        />
      )}
      <span className="mt-1 flex justify-between gap-4 border-t border-line pt-2 text-2xs text-fg-subtle tabular-nums">
        <span>{sampleText(adoption.sampleSize, role)}</span>
        {adoption.computedAt !== null && (
          <span>{formatSeoulDateTime(adoption.computedAt, now)}</span>
        )}
      </span>
    </span>
  )
}

export type SkillAdoptionSource = Readonly<{
  stats: SkillStats | null
  role: MaleCrusaderRole | null
  marks: SkillMarks
  now: number
  // 캐릭터의 스킬은 레벨 분포에 그 캐릭터의 레벨을 점으로 찍고, 통계 화면은 찍지 않는다.
  pointsOwnLevel: boolean
}>

export type SkillAdoptionSkill = Readonly<{
  name: string
  level: number | null
  maxLevel: number
  evolutionNames: readonly [string, string] | null
  enhanceable: boolean
}>

function adoptionOf(
  { stats, role, pointsOwnLevel }: SkillAdoptionSource,
  skill: SkillAdoptionSkill
): SkillAdoption | null {
  if (stats === null || (role !== null && skill.name === MALE_CRUSADER_DEALER_SKILL)) {
    return null
  }

  return skillAdoptionOf(stats, {
    name: skill.name,
    level: pointsOwnLevel ? skill.level : null,
    maxLevel: skill.maxLevel,
    evolutionNames: skill.evolutionNames,
    hasEnhancement: skill.enhanceable
  })
}

export function SkillAdoptionHover({
  skill,
  source,
  trigger,
  side,
  children
}: {
  skill: SkillAdoptionSkill
  source: SkillAdoptionSource
  trigger: React.ReactElement
  side?: TooltipPopupProps['side']
  children: React.ReactNode
}): React.JSX.Element {
  const adoption = adoptionOf(source, skill)

  return (
    // Tooltip이 옆 스킬과 아래 행을 덮으므로, 마우스가 Tooltip으로 옮겨 가면 닫아 다른 스킬을 볼 수 있게 한다.
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger delay={0} closeDelay={0} render={trigger}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Popup side={side}>
        {adoption !== null ? (
          <SkillAdoptionTooltip
            name={skill.name}
            adoption={adoption}
            role={source.role}
            marks={source.marks}
            now={source.now}
          />
        ) : (
          <span className={SKILL_TOOLTIP}>{skill.name}</span>
        )}
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
