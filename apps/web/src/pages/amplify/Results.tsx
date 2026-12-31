import { formatNumber } from '@dfragon/lib/number-format'
import { ArrowRightIcon, Chip, IconButton, InfoIcon, Tooltip } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { type ChangeEvent, useId, useMemo, useState } from 'react'
import type {
  Budget,
  Calculation,
  estimatePercentiles,
  EventRules,
  Slot,
  UpgradeKind
} from '#entities/amplify'
import { enhancementKindClasses, ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { comparePlans, type Plan, type RouteSegment, routeSummary } from './comparison'
import type { Market } from './market'
import type { Bonus, TargetSlot } from './settings'

function gold(amount: number | null) {
  if (amount === null) {
    return '미확인'
  }

  return `${goldText(Math.round(amount))} 골드`
}

function targetRange(active: TargetSlot[]) {
  const goals = active.map((item) => item.target)
  const min = Math.min(...goals)
  const max = Math.max(...goals)

  if (min === max) {
    return `+${formatNumber(max)}`
  }

  return `+${formatNumber(min)}~+${formatNumber(max)}`
}

function summaryOf(slot: Slot | null, active: TargetSlot[], showKinds: boolean) {
  if (slot) {
    return `${slot.gear === 'weapon' ? '무기' : '방어구'} +${slot.current} → +${slot.target}`
  }

  if (!active.length) {
    return null
  }

  if (!showKinds) {
    return `목표 ${targetRange(active)}`
  }
  const armor = active.filter((item) => item.kind === 'amplify')
  const weapon = active.filter((item) => item.kind === 'reinforce')

  return (
    <span className="inline-flex gap-2">
      <span>
        강화 <strong className={enhancementKindClasses.reinforce}>{targetRange(weapon)}</strong>
      </span>
      {armor.length > 0 && (
        <span>
          증폭 <strong className={enhancementKindClasses.amplify}>{targetRange(armor)}</strong>
        </span>
      )}
    </span>
  )
}

function RouteSteps({
  steps,
  label,
  kind
}: {
  steps: RouteSegment[]
  label: string | null
  kind?: UpgradeKind
}) {
  return (
    <div
      className={
        label === '복구' || steps.length > 1
          ? 'flex items-start gap-2 text-xs max-md:flex-col max-md:gap-0'
          : 'flex items-start gap-2 text-xs'
      }
    >
      {label && (
        <span className="shrink-0 pt-1 leading-relaxed text-fg-muted">
          {label}
          {kind && (
            <span className={`ml-1 font-semibold ${enhancementKindClasses[kind]}`}>
              {kind === 'reinforce' ? '강화' : '증폭'}
            </span>
          )}
        </span>
      )}
      <ol className="m-0 list-none p-0 text-balance max-md:flex max-md:max-w-full max-md:flex-wrap max-md:items-center max-md:[&_.badge]:px-1">
        {steps.map(({ range, method }, index) => (
          <li key={range} className="inline-flex items-center pt-1 align-middle">
            <span
              className={
                method === 'safe'
                  ? 'badge bg-inset font-semibold text-signal'
                  : 'badge border border-line bg-canvas'
              }
            >
              {range} {method === 'safe' ? '안전' : '일반'}
            </span>
            {index < steps.length - 1 && (
              <ArrowRightIcon className="size-icon-sm shrink-0 text-fg-muted min-[360px]:mx-1 md:mx-2" />
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

function Materials({ market, quantities }: { market: Market; quantities: Budget['materials'] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs max-md:grid max-md:grid-cols-1">
      {[...market.supplies].map(([key, item]) => {
        const count = quantities[key]
        if (count === undefined) {
          return null
        }

        return (
          <span key={key} className="inline-flex items-center gap-2">
            <ItemIcon itemId={item.itemId} rarity={itemRarityOfGrade(item.rarity)} size="sm" />
            <span className="max-md:flex max-md:flex-1 max-md:items-center max-md:justify-between">
              {item.name}{' '}
              <strong className="num shrink-0 whitespace-nowrap">
                {formatNumber(Math.round(count * 100) / 100)}개
              </strong>
            </span>
          </span>
        )
      })}
    </div>
  )
}

function MethodLabel({
  method,
  selected,
  onSelect
}: {
  method: string
  selected?: boolean
  onSelect?: () => void
}) {
  if (!onSelect && method !== '최적 루트') {
    return method
  }
  const button = (
    <button
      type="button"
      aria-pressed={selected}
      className="focus-ring-inset cursor-pointer aria-pressed:font-semibold"
      onClick={onSelect}
    >
      {method}
    </button>
  )
  if (method !== '최적 루트') {
    return button
  }

  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={0} render={button} />
      <Tooltip.Popup role="tooltip">
        <div className="max-w-[280px] whitespace-normal break-keep leading-relaxed">
          평균 기대 비용이 가장 낮은 루트예요. 운 분포에 따라 다른 방법이 더 저렴할 수 있어요.
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function percentileLabel(percent: number) {
  if (percent <= 50) {
    return `상위 ${formatNumber(percent)}%`
  }

  return `하위 ${formatNumber(100 - percent)}%`
}

function Distribution({
  method,
  plan,
  market,
  samples,
  percent,
  onPercentChange
}: {
  method: string
  plan: Plan
  market: Market
  samples: ReturnType<typeof estimatePercentiles>
  percent: number
  onPercentChange: (percent: number) => void
}) {
  const quantities: Budget['materials'] = {}
  for (const key of market.supplies.keys()) {
    const values = samples.materials[key]
    if (values) {
      quantities[key] = values[percent - 1]
    }
  }
  const safe = plan.routes.every((route) => route.every((step) => step.method === 'safe'))

  function selectMarker(value: number) {
    return () => onPercentChange(value)
  }

  function changePercent(event: ChangeEvent<HTMLInputElement>) {
    onPercentChange(event.currentTarget.valueAsNumber)
  }

  return (
    <section className="site-panel grid grid-cols-1 gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">
          {plan.routes.length > 1 ? '전체 합산 운 분포' : '운 분포'}
        </h2>
        <span className="text-xs text-fg-muted">
          <MethodLabel method={method} />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-signal">{percentileLabel(percent)}</strong>
        <strong className="num text-xl">{gold(samples.total[percent - 1])}</strong>
      </div>
      <input
        type="range"
        aria-label="운 분포"
        className="m-0 w-full cursor-pointer accent-signal"
        min={1}
        max={99}
        step={1}
        value={percent}
        onChange={changePercent}
      />
      <div className="flex justify-between gap-1">
        {[1, 25, 50, 75, 99].map((value) => (
          <Chip key={value} pressed={percent === value} onPressedChange={selectMarker(value)}>
            {formatNumber(value)}%
          </Chip>
        ))}
      </div>
      <div className="grid gap-2 border-t border-line pt-3 text-xs">
        <Materials market={market} quantities={quantities} />
        {safe && plan.maximum && (
          <span>
            100% 천장 <strong className="num">{gold(plan.maximum.total)}</strong>
          </span>
        )}
      </div>
    </section>
  )
}

function PurificationTooltip() {
  const tooltipId = useId()
  const [open, setOpen] = useState(false)

  return (
    <Tooltip.Root onOpenChange={setOpen}>
      <Tooltip.Trigger
        delay={0}
        aria-describedby={open ? tooltipId : undefined}
        render={
          <IconButton type="button" size="sm" aria-label="거지증폭 계산 방법" icon={<InfoIcon />} />
        }
      />
      <Tooltip.Popup id={tooltipId} role="tooltip">
        <div className="w-[320px] whitespace-normal break-keep leading-relaxed">
          +11 이상 증폭 시 보호권을 사용하지 않아요.
          <br />
          장비가 파괴되면 이계 기운의 정화서 1개를 사용하고 +0부터 다시 증폭하는 비용으로 계산해요.
          <p className="m-0 mt-2">마법부여 재구매, 변이된 왜곡서, 초월 비용은 제외돼요.</p>
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function Results({
  kind,
  active,
  slot,
  market,
  bonuses,
  rush,
  loading
}: {
  kind: UpgradeKind
  active: TargetSlot[]
  slot: Slot | null
  market: Market
  bonuses: Bonus[]
  rush: EventRules | undefined
  loading: boolean
}) {
  const showKinds = active.some((item) => item.kind !== kind)
  const options = useMemo<Calculation>(
    () => ({
      kind,
      prices: market.prices,
      strategy: 'optimal',
      onBreak: 'protect',
      reinforceBonus: Object.fromEntries(bonuses.map((key) => [key, true])),
      amplifyRush: rush
    }),
    [kind, market, bonuses, rush]
  )
  const comparison = useMemo(() => {
    if (!active.length) {
      return null
    }

    return comparePlans(active, options)
  }, [active, options])
  const [percent, setPercent] = useState(50)
  const [selected, setSelected] = useState<string>()
  const recommended = comparison?.recommended
  const partial = comparison?.partial
  const featured =
    comparison?.rows.find((row) => row.method === selected && row.plan) ?? recommended
  const plan = featured?.plan
  const samples = featured?.samples
  const showDistribution = !loading && samples != null
  const partialCost = showDistribution
    ? partial?.samples?.total[percent - 1]
    : partial?.plan?.expected.total
  const total = active.length ? (plan?.expected.total ?? null) : 0

  function choose(method: string) {
    return () => setSelected(method)
  }

  return (
    <>
      <section className="site-panel overflow-clip" aria-busy={loading}>
        <div className="grid grid-cols-1 gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-base font-semibold">
              <Tooltip.Root>
                <Tooltip.Trigger delay={0} className="focus-ring-inset cursor-help">
                  {active.length > 1 ? `${formatNumber(active.length)}부위 합산` : '기대 비용'}
                </Tooltip.Trigger>
                <Tooltip.Popup role="tooltip">
                  <div className="max-w-[280px] whitespace-normal break-keep leading-relaxed">
                    목표 단계까지 도달하는 데 드는 평균 비용이에요. 운 분포 50%의 비용과는 다를 수
                    있어요.
                  </div>
                </Tooltip.Popup>
              </Tooltip.Root>
            </h2>
            <span className="text-xs text-fg-muted">{summaryOf(slot, active, showKinds)}</span>
          </div>
          {loading ? (
            <span className="skeleton h-control-md w-1/2" />
          ) : (
            <strong className="num text-xl text-signal">{gold(total)}</strong>
          )}
          {featured && plan && (
            <>
              <div className="grid grid-cols-1 gap-1">
                <h3 className="m-0 flex items-center gap-2 text-sm font-semibold">
                  <MethodLabel method={featured.method} />
                  {featured === recommended && (
                    <span className="badge bg-inset text-signal">추천</span>
                  )}
                </h3>
                {routeSummary(plan, active).map(
                  ({ key, label, steps, recovery, kind: routeKind }) => (
                    <div key={key} className="max-md:py-1">
                      <RouteSteps
                        steps={steps}
                        label={label}
                        kind={showKinds ? routeKind : undefined}
                      />
                      {recovery.length > 0 && <RouteSteps steps={recovery} label="복구" />}
                    </div>
                  )
                )}
              </div>
              <div className="max-md:border-t max-md:border-line max-md:pt-3">
                <Materials market={market} quantities={plan.expected.materials} />
              </div>
            </>
          )}
        </div>
        {comparison && (
          <table className="table max-md:text-xs">
            <thead>
              <tr>
                <th>방법</th>
                <th className="table-num">
                  {showDistribution ? `${percentileLabel(percent)} 비용` : '평균 비용'}
                </th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.method} className={row === featured ? 'bg-control-hover' : undefined}>
                  <td>
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <MethodLabel
                        method={row.method}
                        selected={row.plan ? row === featured : undefined}
                        onSelect={row.plan ? choose(row.method) : undefined}
                      />
                      {row.method === '거지증폭' && <PurificationTooltip />}
                      {row === recommended && (
                        <span className="badge bg-canvas font-semibold text-signal">추천</span>
                      )}
                    </span>
                  </td>
                  <td className={row === featured ? 'table-num font-semibold' : 'table-num'}>
                    {loading ? (
                      <span className="skeleton-text ml-auto w-16" />
                    ) : (
                      gold(row.samples?.total[percent - 1] ?? null)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {partial && (
              <tbody className="border-t-2 border-line-strong bg-inset text-fg-muted">
                <tr>
                  <td className="py-4">
                    {partial.method}
                    <span className="mt-1 block text-xs">+10까지의 비용</span>
                  </td>
                  <td className="table-num py-4">
                    {loading ? (
                      <span className="skeleton-text ml-auto w-16" />
                    ) : (
                      gold(partialCost ?? null)
                    )}
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        )}
        {comparison && kind === 'amplify' && (
          <div className="border-t border-line px-4 py-2 text-xs">
            <Link
              to="/blog/$slug"
              params={{ slug: 'amplify-expected-cost' }}
              className="focus-ring rounded-control text-signal underline decoration-transparent transition-colors hover:decoration-current"
            >
              기대 비용은 어떻게 계산하나요?
            </Link>
          </div>
        )}
      </section>
      {showDistribution && featured && plan && (
        <Distribution
          method={featured.method}
          plan={plan}
          market={market}
          samples={samples}
          percent={percent}
          onPercentChange={setPercent}
        />
      )}
    </>
  )
}
