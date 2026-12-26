import { Tooltip } from '@dfragon/ui'
import type { ReactNode } from 'react'
import type { ActivitySummary as Summary, EnhancementTarget } from '#entities/adventure-guild'
import { enhancementTextClasses, rarityTextClasses } from '#entities/character'
import { formatClearCount } from './clear-count'
import { type RarityCounts, rarityTotal } from './rarity-counts'

const numberFormat = new Intl.NumberFormat('ko-KR')

const STATS =
  'flex gap-8 max-[768px]:grid max-[768px]:w-full max-[768px]:grid-cols-4 max-[768px]:gap-2'
const STAT = 'stat items-start focus-ring'
const STAT_LABEL = 'stat-label whitespace-nowrap'

type NameCount = Summary['raids'][number]

function sumCounts(counts: readonly NameCount[]): number {
  return counts.reduce((total, { count }) => total + count, 0)
}

function DetailRow({
  label,
  labelTone,
  value
}: {
  label: ReactNode
  labelTone?: string
  value: string
}): React.JSX.Element {
  return (
    <div className="tooltip-card-row">
      <span className={labelTone}>{label}</span>
      <span className="num text-fg-muted">{value}</span>
    </div>
  )
}

function SummaryStat({
  label,
  value,
  children
}: {
  label: string
  value: number
  children: ReactNode
}): React.JSX.Element {
  return (
    <Tooltip.Root disabled={value === 0}>
      <Tooltip.Trigger delay={0} closeDelay={0} render={<div tabIndex={0} className={STAT} />}>
        <span className={STAT_LABEL}>{label}</span>
        <b className="stat-value [text-shadow:0_1px_8px_color-mix(in_srgb,var(--color-canvas)_60%,transparent)]">
          {numberFormat.format(value)}
        </b>
      </Tooltip.Trigger>
      <Tooltip.Popup side="bottom" align="start" sideOffset={8}>
        <div className="tooltip-card tooltip-card-section min-w-[200px] pb-2">{children}</div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function ClearRows({ counts }: { counts: readonly NameCount[] }): React.JSX.Element {
  return (
    <>
      {counts.map((clear) => (
        <DetailRow key={clear.name} label={clear.name} value={formatClearCount(clear)} />
      ))}
    </>
  )
}

const RARITY_ROWS = [
  { key: 'legendary', label: '레전더리', tone: rarityTextClasses.legendary },
  { key: 'epic', label: '에픽', tone: rarityTextClasses.epic },
  { key: 'primeval', label: '태초', tone: rarityTextClasses.primordial },
  { key: 'mythic', label: '신화', tone: rarityTextClasses.mythic }
] as const

function RarityRows({ counts }: { counts: RarityCounts }): React.JSX.Element {
  return (
    <>
      {RARITY_ROWS.map(({ key, label, tone }) => {
        const count = counts[key] ?? 0

        if (count === 0) {
          return null
        }

        return (
          <DetailRow
            key={key}
            label={label}
            labelTone={tone}
            value={`${numberFormat.format(count)}개`}
          />
        )
      })}
    </>
  )
}

function RarityGroup({
  title,
  counts
}: {
  title: string
  counts: RarityCounts
}): React.JSX.Element {
  return (
    <>
      <div className="tooltip-card-label pt-1">
        {title}
        <span className="num">{numberFormat.format(rarityTotal(counts))}</span>
      </div>
      <RarityRows counts={counts} />
    </>
  )
}

function SplitItemRows({
  items,
  oaths
}: {
  items: RarityCounts
  oaths: RarityCounts
}): React.JSX.Element {
  const hasItems = rarityTotal(items) > 0
  const hasOaths = rarityTotal(oaths) > 0

  return (
    <>
      {hasItems && <RarityGroup title="장비" counts={items} />}
      {hasItems && hasOaths && <div className="my-1 [border-top:var(--tooltip-card-rule)]" />}
      {hasOaths && <RarityGroup title="서약" counts={oaths} />}
    </>
  )
}

function successRate({ attempts, successes }: EnhancementTarget): string {
  return `(${successes}/${attempts} ${Math.round((successes / attempts) * 100)}%)`
}

function TargetRows({
  title,
  targets,
  labelTone
}: {
  title: string
  targets: readonly EnhancementTarget[]
  labelTone: string
}): React.JSX.Element | null {
  if (targets.length === 0) {
    return null
  }

  return (
    <>
      <div className="tooltip-card-label pt-1">{title}</div>
      {targets.toReversed().map((target) => (
        <DetailRow
          key={target.target}
          label={`+${target.target}`}
          labelTone={`num ${labelTone}`}
          value={successRate(target)}
        />
      ))}
    </>
  )
}

export function ActivitySummary({
  summary,
  hasLegion,
  hasOaths
}: {
  summary: Summary
  hasLegion: boolean
  hasOaths: boolean
}): React.JSX.Element {
  const { items, oaths, enhancement } = summary
  const hasTargets = enhancement.amplify.length > 0 || enhancement.reinforce.length > 0

  return (
    <div role="group" aria-label="시즌 합계" className={STATS}>
      <SummaryStat label="레이드" value={sumCounts(summary.raids)}>
        <ClearRows counts={summary.raids} />
      </SummaryStat>
      {hasLegion && (
        <SummaryStat label="레기온" value={sumCounts(summary.legions)}>
          <ClearRows counts={summary.legions} />
        </SummaryStat>
      )}
      <SummaryStat label="아이템" value={rarityTotal(items) + rarityTotal(oaths)}>
        {hasOaths ? <SplitItemRows items={items} oaths={oaths} /> : <RarityRows counts={items} />}
      </SummaryStat>
      <SummaryStat label="강화" value={enhancement.attempts}>
        <TargetRows
          title="증폭"
          targets={enhancement.amplify}
          labelTone={enhancementTextClasses.amplify}
        />
        <TargetRows
          title="강화"
          targets={enhancement.reinforce}
          labelTone={enhancementTextClasses.enhance}
        />
        {hasTargets && <div className="my-1 [border-top:var(--tooltip-card-rule)]" />}
        <DetailRow
          label="10증폭 미만"
          value={`${numberFormat.format(enhancement.amplifyBelow10)}회`}
        />
        <DetailRow
          label="12강 미만"
          value={`${numberFormat.format(enhancement.reinforceBelow12)}회`}
        />
        <DetailRow label="재련" value={`${numberFormat.format(enhancement.refine)}회`} />
      </SummaryStat>
    </div>
  )
}

export function ActivitySummarySkeleton({ hasLegion }: { hasLegion: boolean }): React.JSX.Element {
  const labels = hasLegion ? ['레이드', '레기온', '아이템', '강화'] : ['레이드', '아이템', '강화']

  return (
    <div aria-hidden="true" className={STATS}>
      {labels.map((label) => (
        <div key={label} className={STAT}>
          <span className={STAT_LABEL}>{label}</span>
          <span className="skeleton-text my-[9px] w-[40px]" />
        </div>
      ))}
    </div>
  )
}
