import { formatNumber } from '@dfragon/lib/number-format'
import { Chip, NumericInput } from '@dfragon/ui'
import { useState } from 'react'
import {
  elementGainPercent,
  formatStatValue,
  type StatusLayout,
  toStatusLayout
} from '#entities/character'
import type { CharacterTabProps } from './character-tab-props'
import { detailTabClasses as layout } from './detail-tab-classes'

type HeroStat = StatusLayout['hero'][number]
type Gauge = StatusLayout['crits'][number]
type CooldownModes = NonNullable<NonNullable<StatusLayout['cooldown']>['modes']>

const BUFFER_NORMAL_SPEED_BONUS = 14.2
const BUFFER_AWAKENING_SPEED_EXTRA = 23.4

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

function EfficiencyFooter({ label, gain, buffScoreDelta }: HeroStat): React.JSX.Element | null {
  if (buffScoreDelta != null) {
    return (
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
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

export function StatusHeroStrip({ items }: { items: readonly HeroStat[] }): React.JSX.Element {
  const columns =
    items.length === 3 ? 'grid-cols-3 max-md:grid-cols-1' : 'grid-cols-4 max-md:grid-cols-2'

  return (
    <dl aria-label="핵심 능력치" className={`m-0 grid gap-3 max-sm:gap-2 ${columns}`}>
      {items.map((item) => (
        <div
          key={item.label}
          className="stat min-w-0 justify-between rounded-control bg-surface px-4 py-3 max-sm:px-3"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="stat-label truncate">
                {item.dungeonElement != null ? `던전 ${item.label}` : item.label}
              </dt>
              {item.dungeonElement != null && (
                <span className="num shrink-0 text-xs text-fg-subtle">
                  마을 속성 강화 {item.value}
                </span>
              )}
            </div>
            <dd className="stat-value m-0 truncate text-fg max-sm:text-sm">
              {item.dungeonElement != null ? formatStatValue(item.dungeonElement) : item.value}
            </dd>
          </div>
          <EfficiencyFooter {...item} />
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
  modes
}: {
  item: Gauge
  kind: 'crit' | 'speed' | 'cooldown'
  detail?: string
  modes?: CooldownModes
}): React.JSX.Element {
  const speed = kind === 'speed'
  const hasCooldownModes = kind === 'cooldown' && modes != null && modes.length > 0
  const belowCritCap = kind === 'crit' && item.value < item.cap
  const critTone = belowCritCap ? 'text-fg-danger' : 'text-chart-label-1'
  const textTone = kind === 'crit' ? critTone : 'text-fg'
  const gaugeTone = belowCritCap ? 'bg-chart-8' : 'bg-chart-1'
  const barTone = speed || hasCooldownModes ? 'bg-chart-base' : gaugeTone
  const normalTotal = item.value + BUFFER_NORMAL_SPEED_BONUS
  const awakeningTotal = normalTotal + BUFFER_AWAKENING_SPEED_EXTRA
  const basePercent = fill(item.value, item.cap)
  const normalEndPercent = fill(normalTotal, item.cap)
  const awakeningEndPercent = fill(awakeningTotal, item.cap)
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
          <span className="text-fg-success">{`평상시 ${formatPercent(normalTotal)}`}</span>
          <span className="text-fg-warning">{`아포 ${formatPercent(awakeningTotal)}`}</span>
        </div>
      )}
    </li>
  )
}

function SpeedLegend({ adjusted }: { adjusted: boolean }): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-fg-subtle">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-base" />
        <span>{adjusted ? '던전 예상' : '마을'}</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-3" />
        <span>평상시 +{formatNumber(BUFFER_NORMAL_SPEED_BONUS)}%p</span>
      </span>
      <span className="inline-flex items-center gap-1">
        <span aria-hidden="true" className="inline-block size-[8px] bg-chart-4" />
        <span>아포 추가 +{formatNumber(BUFFER_AWAKENING_SPEED_EXTRA)}%p</span>
      </span>
    </div>
  )
}

function SpeedGauges({
  speeds,
  speedConditions
}: Pick<StatusLayout, 'speeds' | 'speedConditions'>): React.JSX.Element {
  const [disabledSlots, setDisabledSlots] = useState<string[]>([])
  const active = speedConditions.filter(({ slotId }) => !disabledSlots.includes(slotId))

  return (
    <div className="flex flex-col gap-2">
      {speedConditions.length > 0 && (
        <div className="chip-group" role="group" aria-label="던전 속도 조건">
          {speedConditions.map(({ slotId, label }) => {
            function changePressed(pressed: boolean): void {
              setDisabledSlots((previous) =>
                pressed ? previous.filter((id) => id !== slotId) : [...previous, slotId]
              )
            }

            return (
              <Chip
                key={slotId}
                pressed={!disabledSlots.includes(slotId)}
                onPressedChange={changePressed}
              >
                {label}
              </Chip>
            )
          })}
        </div>
      )}
      <SpeedLegend adjusted={active.length > 0} />
      <ul className="m-0 list-none p-0">
        {speeds.map((speed) => {
          const value = active.reduce((total, { bonus }) => total + bonus[speed.label], speed.value)

          return <GaugeRow kind="speed" key={speed.label} item={{ ...speed, value }} />
        })}
      </ul>
    </div>
  )
}

export function StatusTab({ detail }: CharacterTabProps): React.JSX.Element {
  const { hero, crits, cooldown, speeds, speedConditions, details } = toStatusLayout(detail)
  const columns = details.length > 0 ? 'grid-cols-2 max-md:grid-cols-1' : 'grid-cols-1'
  const gaugeHeading = crits.length > 0 ? '전투, 속도' : '속도, 쿨타임'

  return (
    <div className={`${layout.tab} max-sm:gap-4 max-sm:p-3`}>
      {hero.length > 0 && <StatusHeroStrip items={hero} />}

      <div className={`grid gap-8 max-md:gap-6 ${columns}`}>
        {(crits.length > 0 || cooldown || speeds.length > 0) && (
          <section aria-label={gaugeHeading} className={layout.section}>
            <h2 className="m-0 border-b border-line-strong pb-2 text-sm font-semibold text-fg">
              {gaugeHeading}
            </h2>
            {(crits.length > 0 || cooldown) && (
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
              </ul>
            )}
            {speeds.length > 0 && (
              <SpeedGauges
                key={`${detail.character.serverId}:${detail.character.characterId}:${detail.freshness.lastSuccessfulFetchAt}`}
                speeds={speeds}
                speedConditions={speedConditions}
              />
            )}
          </section>
        )}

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
