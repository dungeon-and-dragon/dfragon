import { formatNumber } from '@dfragon/lib/number-format'
import { Chip } from '@dfragon/ui'
import { type ChangeEvent, useMemo, useState } from 'react'
import {
  type Budget,
  type Calculation,
  estimatePercentiles,
  type EventRules,
  type Slot,
  type UpgradeKind
} from '#entities/amplify'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import { comparePlans, type Plan, routeSummary, ticketSaving } from './comparison'
import { type Market, type Ticket } from './market'
import type { Bonus } from './settings'

function gold(amount: number | null) {
  if (amount === null) {
    return '미확인'
  }

  return `${goldText(Math.round(amount))} 골드`
}

function signedGold(amount: number | null) {
  if (amount === null) {
    return '미확인'
  }
  const rounded = Math.round(amount)
  if (rounded === 0) {
    return gold(0)
  }
  const prefix = rounded < 0 ? '−' : '+'

  return prefix + gold(Math.abs(rounded))
}

function summaryOf(slot: Slot | null, active: Slot[]) {
  if (slot) {
    return `${slot.gear === 'weapon' ? '무기' : '방어구'} +${slot.current} → +${slot.target}`
  }

  if (!active.length) {
    return null
  }
  const goals = active.map((item) => item.target)
  const min = Math.min(...goals)
  const max = Math.max(...goals)
  if (min === max) {
    return `목표 +${max}`
  }

  return `목표 +${min}~+${max}`
}

function Materials({ market, quantities }: { market: Market; quantities: Budget['materials'] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      {[...market.supplies].map(([key, item]) => {
        const count = quantities[key]
        if (count === undefined) {
          return null
        }

        return (
          <span key={key} className="inline-flex items-center gap-2">
            <ItemIcon itemId={item.itemId} rarity={itemRarityOfGrade(item.rarity)} size="sm" />
            <span>
              {item.name}{' '}
              <strong className="num">{formatNumber(Math.round(count * 100) / 100)}개</strong>
            </span>
          </span>
        )
      })}
    </div>
  )
}

function Distribution({ method, plan, market }: { method: string; plan: Plan; market: Market }) {
  const [percent, setPercent] = useState(50)
  const samples = useMemo(() => estimatePercentiles(plan), [plan])
  const quantities: Budget['materials'] = {}
  for (const key of market.supplies.keys()) {
    const values = samples.materials[key]
    if (values) {
      quantities[key] = values[percent - 1]
    }
  }
  const safe = plan.routes.every((route) => route.every((step) => step.method === 'safe'))

  function selectMarker(value: number) {
    return () => setPercent(value)
  }

  function changePercent(event: ChangeEvent<HTMLInputElement>) {
    setPercent(event.currentTarget.valueAsNumber)
  }

  return (
    <section className="site-panel grid gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">
          {plan.routes.length > 1 ? '전체 합산 운 분포' : '운 분포'}
        </h2>
        <span className="text-xs text-fg-muted">{method}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-signal">
          {percent <= 50
            ? `상위 ${formatNumber(percent)}%`
            : `하위 ${formatNumber(100 - percent)}%`}
        </strong>
        <strong className="font-mono text-xl">{gold(samples.total[percent - 1])}</strong>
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

export function Results({
  kind,
  active,
  slot,
  market,
  tickets,
  bonuses,
  rush,
  loading
}: {
  kind: UpgradeKind
  active: Slot[]
  slot: Slot | null
  market: Market
  tickets: Ticket[]
  bonuses: Bonus[]
  rush: EventRules | undefined
  loading: boolean
}) {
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
  const [selected, setSelected] = useState<string>()
  const recommended = comparison?.recommended
  const featured =
    comparison?.rows.find((row) => row.method === selected && row.plan && !row.partial) ??
    recommended
  const plan = featured?.plan
  const total = active.length ? (plan?.expected.total ?? null) : 0

  function choose(method: string) {
    return () => setSelected(method)
  }

  return (
    <div className="site-panels min-w-0">
      <section className="site-panel" aria-busy={loading}>
        <div className="grid gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-base font-semibold">
              {active.length > 1 ? `${formatNumber(active.length)}부위 합산` : '기대 비용'}
            </h2>
            <span className="text-xs text-fg-muted">{summaryOf(slot, active)}</span>
          </div>
          {loading ? (
            <span className="skeleton h-control-md w-1/2" />
          ) : (
            <strong className="font-mono text-xl text-signal">{gold(total)}</strong>
          )}
          {plan && (
            <>
              <span className="text-xs text-fg-muted">{routeSummary(plan, active, options)}</span>
              <Materials market={market} quantities={plan.expected.materials} />
            </>
          )}
        </div>
        {comparison && (
          <table className="table max-md:text-xs">
            <thead>
              <tr>
                <th>방법</th>
                <th className="table-num">평균 비용</th>
              </tr>
            </thead>
            <tbody>
              {comparison.rows.map((row) => (
                <tr key={row.method} className={row === featured ? 'bg-control-hover' : undefined}>
                  <td>
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {row.plan && !row.partial ? (
                        <button
                          type="button"
                          aria-pressed={row === featured}
                          className="focus-ring-inset cursor-pointer aria-pressed:font-semibold"
                          onClick={choose(row.method)}
                        >
                          {row.method}
                        </button>
                      ) : (
                        row.method
                      )}
                      {row === recommended && (
                        <span className="badge bg-canvas font-semibold text-signal">추천</span>
                      )}
                    </span>
                  </td>
                  <td className={row === featured ? 'table-num font-semibold' : 'table-num'}>
                    {loading ? (
                      <span className="skeleton-text ml-auto w-16" />
                    ) : (
                      gold(row.plan?.expected.total ?? null)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {tickets.length > 0 && (
          <table className="table max-md:text-xs">
            <thead>
              <tr>
                <th>{kind === 'amplify' ? '증폭권' : '강화권'}</th>
                <th className="table-num">손익</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.name}>
                  <td>{ticket.name}</td>
                  <td className="table-num">
                    {loading ? (
                      <span className="skeleton-text ml-auto w-16" />
                    ) : (
                      signedGold(ticketSaving(ticket, options))
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {kind === 'amplify' && (
          <p className="m-0 p-4 text-xs text-fg-muted">
            거지증폭 비용에는 마법부여 재구매, 변이된 왜곡서, 초월 비용이 포함되지 않아요.
          </p>
        )}
      </section>
      {!loading && featured && plan && (
        <Distribution method={featured.method} plan={plan} market={market} />
      )}
    </div>
  )
}
