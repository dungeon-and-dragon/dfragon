import { formatNumber } from '@dfragon/lib/number-format'
import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { NumericInput, Popover } from '@dfragon/ui'
import { useState } from 'react'
import { formatStatValue, type StatusLayout, toStatusLayout } from '#entities/character'
import type { CharacterTabProps } from './character-tab-props'
import { detailTabClasses as layout } from './detail-tab-classes'

type HeroStat = StatusLayout['hero'][number]
type Gauge = StatusLayout['speeds'][number]
type CooldownModes = NonNullable<NonNullable<StatusLayout['cooldown']>['modes']>

function formatPercent(value: number): string {
  return `${formatStatValue(value)}%`
}

function formatGainPercent(value: number): string {
  const digits = Math.abs(value) < 0.1 ? 3 : 2
  const formatted = formatNumber(value, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })

  return `+${formatted}%`
}

function ElementGainInline({ gains }: { gains: readonly number[] }): React.JSX.Element {
  const [rawDelta, setRawDelta] = useState('10')
  const gain = gains[Number(rawDelta)]

  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
      <label className="inline-flex items-center gap-1 text-fg-subtle">
        <span>+</span>
        <NumericInput
          min={0}
          max={999}
          step={1}
          aria-label="속성 강화 증가량"
          value={rawDelta}
          onValueChange={setRawDelta}
          render={
            <input className="num h-control-xs w-[52px] rounded-badge border border-line-input bg-canvas px-2 text-right text-xs text-fg focus-ring" />
          }
        />
      </label>
      <span className="num font-semibold text-chart-label-1">
        {gain != null ? formatGainPercent(gain) : '—'}
      </span>
    </div>
  )
}

function EfficiencyFooter({
  label,
  gain,
  buffScoreDelta,
  inline
}: HeroStat & { inline: boolean }): React.JSX.Element | null {
  if (buffScoreDelta != null) {
    const divider = inline ? 'max-md:mt-1 max-md:border-t max-md:pt-2' : 'mt-1 border-t pt-2'

    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-line text-xs ${divider}`}
      >
        <span className="text-fg-subtle">{label}이 100 증가하면</span>
        <span className="ml-auto whitespace-nowrap text-fg-subtle">
          버프점수{' '}
          <span className="num font-semibold text-score-buffer">
            {formatNumber(buffScoreDelta, { signDisplay: 'exceptZero' })}
          </span>
        </span>
      </div>
    )
  }

  if (gain?.solo == null && gain?.party == null) {
    return null
  }

  const statName = label.endsWith(' 공격') ? `${label}력` : label

  return (
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
      <span className="text-fg-subtle">{statName}이 100 증가하면</span>
      <span className="ml-auto flex flex-wrap items-center gap-3">
        {gain?.solo != null && (
          <span className="inline-flex items-baseline gap-1">
            <span className="text-fg-subtle">솔플</span>
            <span className="num font-semibold text-fg">{formatGainPercent(gain.solo)}</span>
          </span>
        )}
        {gain?.party != null && (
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

const heroColumns: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2 max-md:grid-cols-1',
  3: 'grid-cols-3 max-md:grid-cols-1'
}

function HeroStrip({ items }: { items: readonly HeroStat[] }): React.JSX.Element {
  const columns = heroColumns[items.length] ?? 'grid-cols-4 max-md:grid-cols-2'
  const inline = items.length === 1 && items[0].buffScoreDelta != null
  const direction = inline ? 'flex flex-col gap-1 md:flex-row md:items-center' : 'stat'

  return (
    <dl aria-label="핵심 능력치" className={`m-0 grid gap-3 max-sm:gap-2 ${columns}`}>
      {items.map((item) => (
        <div
          key={item.label}
          className={`${direction} min-w-0 justify-between rounded-control bg-surface px-4 py-3 max-sm:px-3`}
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="stat-label truncate">{item.label}</dt>
              {item.dungeonElement != null && (
                <span className="shrink-0 text-xs text-fg-subtle">
                  마을 속성 강화 <span className="num">{item.value}</span>
                </span>
              )}
            </div>
            <dd className="stat-value m-0 truncate text-fg max-sm:text-sm">
              {item.dungeonElement != null ? formatStatValue(item.dungeonElement) : item.value}
            </dd>
          </div>
          <EfficiencyFooter {...item} inline={inline} />
          {item.dungeonElement != null && item.elementGains != null && (
            <ElementGainInline gains={item.elementGains} />
          )}
        </div>
      ))}
    </dl>
  )
}

function fill(value: number, cap: number): number {
  return Math.max(0, Math.min(100, (value / cap) * 100))
}

function partySpeedTotals({ normal, awakening, cap }: Gauge) {
  if (normal == null || awakening == null) {
    return null
  }

  const normalEnd = fill(normal, cap)
  const awakeningEnd = fill(awakening, cap)

  return { normal, awakening, normalEnd, awakeningEnd }
}

function SpeedPercent({
  label,
  value,
  className
}: {
  label: string
  value: number
  className: string
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', {})
  const percent = formatPercent(value)

  if (!mobile) {
    return <span className={className}>{`${label} ${percent}`}</span>
  }

  return (
    <Popover.Root>
      <Popover.Trigger aria-label={`${label} ${percent}`} className={`min-h-8 ${className}`}>
        {percent}
      </Popover.Trigger>
      <Popover.Popup side="top" align="center" aria-label={label}>
        <span className="block px-2 py-1 text-xs">{label}</span>
      </Popover.Popup>
    </Popover.Root>
  )
}

function GaugeRow({
  item,
  kind,
  detail,
  modes
}: {
  item: Gauge
  kind: 'crit' | 'partySpeed' | 'soloSpeed' | 'cooldown'
  detail?: string
  modes?: CooldownModes
}): React.JSX.Element {
  const partySpeed = kind === 'partySpeed' ? partySpeedTotals(item) : null
  const soloSpeed = kind === 'soloSpeed'
  const hasCooldownModes = kind === 'cooldown' && modes != null && modes.length > 0
  const belowCritCap = kind === 'crit' && item.value < item.cap
  const critTone = belowCritCap ? 'text-fg-danger' : 'text-chart-label-1'
  const textTone = kind === 'crit' ? critTone : 'text-fg'
  const gaugeTone = belowCritCap ? 'bg-chart-8' : 'bg-chart-1'
  const barTone =
    kind === 'partySpeed' || soloSpeed || hasCooldownModes ? 'bg-chart-base' : gaugeTone
  const basePercent = fill(item.value, item.cap)
  const purifyMode = modes?.find((mode) => mode.label === '정화')
  const corruptMode = modes?.find((mode) => mode.label === '타락')
  const purifyEndPercent = purifyMode != null ? fill(purifyMode.value, item.cap) : basePercent
  const corruptStartPercent = Math.max(basePercent, purifyEndPercent)
  const corruptEndPercent =
    corruptMode != null ? fill(corruptMode.value, item.cap) : corruptStartPercent

  return (
    <li
      className={`flex flex-col gap-1 border-b border-line py-3 last:border-b-0 ${soloSpeed ? 'md:pb-8' : ''}`}
    >
      <div
        className={`flex flex-wrap items-center gap-2 ${partySpeed ? '' : 'sm:grid sm:grid-cols-[120px_minmax(0,1fr)_120px] sm:gap-x-3 sm:gap-y-1'}`}
      >
        <span className="truncate text-sm text-fg-muted grow">{item.label}</span>
        <span
          aria-hidden="true"
          className={`relative flex h-[10px] overflow-hidden bg-inset ${partySpeed ? 'order-last basis-full' : 'max-sm:order-last max-sm:basis-full'}`}
        >
          <span className={`block h-full ${barTone}`} style={{ width: `${basePercent}%` }} />
          {partySpeed && (
            <>
              <span
                className="block h-full bg-chart-3"
                style={{ width: `${partySpeed.normalEnd - basePercent}%` }}
              />
              <span
                className="block h-full bg-chart-4"
                style={{ width: `${partySpeed.awakeningEnd - partySpeed.normalEnd}%` }}
              />
            </>
          )}
          {hasCooldownModes && (
            <>
              {purifyMode != null && purifyEndPercent > basePercent && (
                <span
                  className="block h-full bg-chart-1"
                  style={{ width: `${purifyEndPercent - basePercent}%` }}
                />
              )}
              {corruptMode != null && corruptEndPercent > corruptStartPercent && (
                <span
                  className="block h-full bg-chart-4"
                  style={{ width: `${corruptEndPercent - corruptStartPercent}%` }}
                />
              )}
            </>
          )}
        </span>
        <div className="ml-auto flex items-center gap-2 whitespace-nowrap sm:gap-3">
          {partySpeed && (
            <div className="num flex items-center gap-2 text-xs sm:gap-3">
              <SpeedPercent
                label="버퍼 있음"
                value={partySpeed.normal}
                className="text-fg-success"
              />
              <SpeedPercent label="아포" value={partySpeed.awakening} className="text-fg-warning" />
            </div>
          )}
          <span className={`num shrink-0 text-right text-sm font-semibold ${textTone}`}>
            {formatPercent(item.value)}
            <span className="ml-1 text-xs font-normal text-fg-subtle">{`/ ${formatNumber(item.cap)}%`}</span>
          </span>
        </div>
      </div>
      {detail && <span className="num text-right text-xs text-fg-subtle">{detail}</span>}
      {hasCooldownModes && (
        <div className="num flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs">
          <span className="text-fg-subtle">각성기 제외</span>
          {purifyMode != null && (
            <span className="text-chart-label-1">{`정화 ${formatPercent(purifyMode.value)}`}</span>
          )}
          {corruptMode != null && (
            <span className="text-fg-warning">{`타락 ${formatPercent(corruptMode.value)}`}</span>
          )}
        </div>
      )}
    </li>
  )
}

type CombatStats = NonNullable<StatusLayout['solo']>

function CombatSection({
  stats,
  solo
}: {
  stats: CombatStats
  solo?: CombatStats
}): React.JSX.Element {
  const { crits, speeds, cooldown } = solo ?? stats
  const heading = crits.length > 0 ? '기본 스텟' : '속도, 쿨타임'
  const title = solo ? '솔플 기준' : heading
  const speedKind = solo ? 'soloSpeed' : 'partySpeed'

  return (
    <section aria-label={title} className={layout.section}>
      <h2 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">
        {title}
      </h2>
      <ul className="m-0 list-none p-0">
        {crits.map((crit) => (
          <GaugeRow kind="crit" key={crit.label} item={crit} />
        ))}
        {cooldown && (
          <GaugeRow
            kind="cooldown"
            item={cooldown}
            detail={cooldown.detail}
            modes={cooldown.modes}
          />
        )}
        {!cooldown && stats.cooldown && (
          <li className="flex justify-between py-3 text-sm text-fg-muted">
            <span>{stats.cooldown.label}</span>
            <span>—</span>
          </li>
        )}
        {speeds.map((speed) => (
          <GaugeRow kind={speedKind} key={speed.label} item={speed} />
        ))}
      </ul>
    </section>
  )
}

export function StatusTab({ detail }: CharacterTabProps): React.JSX.Element {
  return <StatusTabContent stats={toStatusLayout(detail)} />
}

export function StatusTabContent({ stats }: { stats: StatusLayout }): React.JSX.Element {
  const { hero, crits, cooldown, speeds, solo, details } = stats
  const hasCombat = crits.length > 0 || cooldown != null || speeds.length > 0
  const columns = details.length > 0 || solo ? 'grid-cols-2 max-md:grid-cols-1' : 'grid-cols-1'

  return (
    <div className={`${layout.tab} max-sm:gap-4 max-sm:p-3`}>
      {hero.length > 0 && <HeroStrip items={hero} />}

      <div className={`grid gap-8 max-md:gap-6 ${columns}`}>
        {hasCombat && <CombatSection stats={stats} />}
        {hasCombat && solo && <CombatSection stats={stats} solo={solo} />}

        {details.length > 0 && (
          <section aria-label="상세 스텟" className={layout.section}>
            <h2 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">
              상세 스텟
            </h2>
            <dl className="m-0 flex flex-col">
              {details.map((row) => (
                <div
                  key={row.label}
                  className="flex min-w-0 items-center justify-between gap-4 border-b border-line py-3 last:border-b-0"
                >
                  <dt className="truncate text-fg-muted">{row.label}</dt>
                  <dd className="num m-0 inline-flex shrink-0 items-baseline gap-2 font-semibold text-fg">
                    {row.dungeon && (
                      <span className="text-xs font-normal text-fg-subtle">{'던전 '}</span>
                    )}
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </div>
  )
}
