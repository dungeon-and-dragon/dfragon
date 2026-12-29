import { formatNumber } from '@dfragon/lib/number-format'
import { NumericInput } from '@dfragon/ui'
import { useState } from 'react'
import {
  elementGainPercent,
  formatStatValue,
  partySpeedBonus,
  type StatusLayout,
  toStatusLayout
} from '#entities/character'
import type { CharacterTabProps } from './character-tab-props'
import { detailTabClasses as layout } from './detail-tab-classes'

type HeroStat = StatusLayout['hero'][number]
type Gauge = StatusLayout['crits'][number]
type CooldownModes = NonNullable<NonNullable<StatusLayout['cooldown']>['modes']>

type SpeedBonus = NonNullable<StatusLayout['solo']>['speedBonus']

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

function ElementGainInline({ dungeonElement }: { dungeonElement: number }): React.JSX.Element {
  const [rawDelta, setRawDelta] = useState('10')
  const parsed = Number(rawDelta)
  const gain = elementGainPercent(dungeonElement, parsed)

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
      <span className="num font-semibold text-chart-label-1">{formatGainPercent(gain)}</span>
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
        <span className="text-fg-subtle">{label} 100이 증가하면</span>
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
          {item.dungeonElement != null && (
            <ElementGainInline dungeonElement={item.dungeonElement} />
          )}
        </div>
      ))}
    </dl>
  )
}

function fill(value: number, cap: number): number {
  return Math.max(0, Math.min(100, (value / cap) * 100))
}

function GaugeRow({
  item,
  kind,
  detail,
  modes,
  speedBonus
}: {
  item: Gauge
  kind: 'crit' | 'speed' | 'cooldown'
  detail?: string
  modes?: CooldownModes
  speedBonus?: SpeedBonus
}): React.JSX.Element {
  const speed = kind === 'speed'
  const hasCooldownModes = kind === 'cooldown' && modes != null && modes.length > 0
  const belowCritCap = kind === 'crit' && item.value < item.cap
  const critTone = belowCritCap ? 'text-fg-danger' : 'text-chart-label-1'
  const textTone = kind === 'crit' ? critTone : 'text-fg'
  const gaugeTone = belowCritCap ? 'bg-chart-8' : 'bg-chart-1'
  const barTone = speed || hasCooldownModes ? 'bg-chart-base' : gaugeTone
  const normalTotal = speedBonus?.normal != null ? item.value + speedBonus.normal : null
  const awakeningTotal =
    normalTotal != null && speedBonus?.awakening != null ? normalTotal + speedBonus.awakening : null
  const basePercent = fill(item.value, item.cap)
  const normalEndPercent = normalTotal != null ? fill(normalTotal, item.cap) : basePercent
  const awakeningEndPercent =
    awakeningTotal != null ? fill(awakeningTotal, item.cap) : normalEndPercent
  const purifyMode = modes?.find((mode) => mode.label === '정화')
  const corruptMode = modes?.find((mode) => mode.label === '타락')
  const purifyEndPercent = purifyMode != null ? fill(purifyMode.value, item.cap) : basePercent
  const corruptStartPercent = Math.max(basePercent, purifyEndPercent)
  const corruptEndPercent =
    corruptMode != null ? fill(corruptMode.value, item.cap) : corruptStartPercent

  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="grid grid-cols-[120px_minmax(0,1fr)_120px] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-2">
        <span className="truncate text-sm text-fg-muted">{item.label}</span>
        <span
          aria-hidden="true"
          className="relative flex h-[10px] overflow-hidden bg-inset max-sm:order-3 max-sm:col-span-2"
        >
          <span className={`block h-full ${barTone}`} style={{ width: `${basePercent}%` }} />
          {speed && (
            <>
              <span
                className="block h-full bg-chart-3"
                style={{ width: `${normalEndPercent - basePercent}%` }}
              />
              <span
                className="block h-full bg-chart-4"
                style={{ width: `${awakeningEndPercent - normalEndPercent}%` }}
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
        <span className={`num shrink-0 text-right text-sm font-semibold ${textTone}`}>
          {formatPercent(item.value)}
          <span className="ml-1 text-xs font-normal text-fg-subtle">{`/ ${formatNumber(item.cap)}%`}</span>
        </span>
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
      {speed && (
        <div className="num flex items-center justify-end gap-3 text-xs">
          <span className="text-fg-success">{`평상시 ${normalTotal != null ? formatPercent(normalTotal) : '—'}`}</span>
          <span className="text-fg-warning">{`아포 ${awakeningTotal != null ? formatPercent(awakeningTotal) : '—'}`}</span>
        </div>
      )}
    </li>
  )
}

function SpeedLegend({
  adjusted,
  bonus
}: {
  adjusted: boolean
  bonus: SpeedBonus
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-fg-subtle">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-base" />
        <span>{adjusted ? '던전 예상' : '마을'}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-3" />
        <span>평상시 {bonus.normal != null ? `+${formatNumber(bonus.normal)}%p` : '—'}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-4" />
        <span>
          아포 추가 {bonus.awakening != null ? `+${formatNumber(bonus.awakening)}%p` : '—'}
        </span>
      </span>
    </div>
  )
}

type CombatStats = Pick<StatusLayout, 'crits' | 'cooldown' | 'speeds' | 'hasSpeedBonus'>

function CombatSection({
  stats,
  solo
}: {
  stats: CombatStats
  solo?: NonNullable<StatusLayout['solo']>
}): React.JSX.Element {
  const { crits, speeds, hasSpeedBonus, cooldown } = solo ?? stats
  const speedBonus = solo ? solo.speedBonus : partySpeedBonus
  const heading = crits.length > 0 ? '전투, 속도' : '속도, 쿨타임'
  const title = solo ? '솔플 공격 지표' : heading

  return (
    <section aria-label={title} className={layout.section}>
      <div className="flex items-center justify-between gap-2 border-b border-line-strong pb-2">
        <h2 className="m-0 text-sm font-semibold text-fg">{title}</h2>
        {solo && <span className="text-xs text-fg-subtle">본인 습득 레벨 기준</span>}
      </div>
      {(crits.length > 0 || stats.cooldown) && (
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
        </ul>
      )}
      {speeds.length > 0 && (
        <>
          <SpeedLegend adjusted={hasSpeedBonus} bonus={speedBonus} />
          <ul className="m-0 list-none p-0">
            {speeds.map((speed) => (
              <GaugeRow kind="speed" key={speed.label} item={speed} speedBonus={speedBonus} />
            ))}
          </ul>
        </>
      )}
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
          <section aria-label="공격 지표" className={layout.section}>
            <h2 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">
              공격 지표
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
