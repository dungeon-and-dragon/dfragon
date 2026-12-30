import { formatNumber } from '@dfragon/lib/number-format'
import { Chip } from '@dfragon/ui'
import { type ChangeEvent, useState } from 'react'
import { ItemIcon } from '#entities/character'
import { goldText } from '#shared/lib/gold-text'
import type { ActiveTargets, Mode, ModeState, Preview } from './Calculator'
import { MATERIAL_ITEMS, type MaterialIconItem } from './items'
import { amplifyCosts, type Prices, reinforceCosts, OPTIMAL_SAFE_LIMIT } from './prices'

type CostRow = Readonly<{
  method: string
  amount: number | null
  recommended?: boolean
}>

function gold(amount: number | null) {
  if (amount === null) {
    return '미확인'
  }

  return `${goldText(Math.round(amount))} 골드`
}

function amplifyRouteLabel(current: number, goal: number) {
  if (goal <= OPTIMAL_SAFE_LIMIT) {
    return `+${current}~${goal} 안전 증폭`
  }

  if (current >= OPTIMAL_SAFE_LIMIT) {
    return `+${current}~${goal} 일반 증폭`
  }

  const firstNormal = OPTIMAL_SAFE_LIMIT + 1
  const normalRange = goal === firstNormal ? `+${goal}` : `+${firstNormal}~${goal}`

  return `+${current}~${OPTIMAL_SAFE_LIMIT} 안전 증폭 / ${normalRange} 일반 증폭`
}

function distributionMethodLabel(reinforce: boolean, safeWeapon: boolean, count: number) {
  if (!reinforce) {
    return '최적 루트'
  }

  if (safeWeapon && count > 1) {
    return '무기 안전 / 방어구 일반'
  }

  if (safeWeapon) {
    return '안전 강화'
  }

  return '일반 강화'
}

function summaryTextOf(state: ModeState | null, active: ActiveTargets) {
  if (state) {
    return `${state.kind} +${state.current} → +${state.goal}`
  }

  if (!active) {
    return null
  }

  if (active.minGoal === active.maxGoal) {
    return `목표 +${active.maxGoal}`
  }

  return `목표 +${active.minGoal}~+${active.maxGoal}`
}

function MaterialCount({ item, count }: { item: MaterialIconItem; count: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <ItemIcon itemId={item.itemId} rarity={item.rarity} size="sm" />
      <span>
        {item.name} <strong className="num">{formatNumber(count)}개</strong>
      </span>
    </span>
  )
}

type Materials =
  | { mode: '증폭'; safeCount: number; normalCount: number }
  | { mode: '강화'; safeWeapon: boolean; cubeCount: number; ceiling: number | null }

function DistributionMaterials({ materials, factor }: { materials: Materials; factor: number }) {
  if (materials.mode === '증폭') {
    return (
      <>
        {(materials.safeCount > 0 || materials.normalCount === 0) && (
          <MaterialCount
            item={MATERIAL_ITEMS.harmony}
            count={Math.ceil(84 * materials.safeCount * factor)}
          />
        )}
        {(materials.normalCount > 0 || materials.safeCount === 0) && (
          <MaterialCount
            item={MATERIAL_ITEMS.contradiction}
            count={Math.ceil(126 * materials.normalCount * factor)}
          />
        )}
      </>
    )
  }

  const cubes = Math.ceil(materials.cubeCount * factor)

  if (materials.safeWeapon) {
    return (
      <>
        <MaterialCount item={MATERIAL_ITEMS.ryanCore} count={Math.ceil(84 * factor)} />
        {cubes > 0 ? (
          <MaterialCount item={MATERIAL_ITEMS.clearCube} count={cubes} />
        ) : (
          <span>
            100% 천장 <strong className="num">{gold(materials.ceiling)}</strong>
          </span>
        )}
      </>
    )
  }

  return <MaterialCount item={MATERIAL_ITEMS.clearCube} count={cubes} />
}

function Distribution({
  count,
  materials,
  baseAmount
}: {
  count: number
  materials: Materials
  baseAmount: number | null
}) {
  const [percent, setPercent] = useState(50)

  function selectMarker(value: number) {
    return () => setPercent(value)
  }

  function changePercent(event: ChangeEvent<HTMLInputElement>) {
    setPercent(event.currentTarget.valueAsNumber)
  }

  const factor = 0.5 + percent / 100
  const reinforce = materials.mode === '강화'
  const safeWeapon = reinforce && materials.safeWeapon
  const methodLabel = distributionMethodLabel(reinforce, safeWeapon, count)

  return (
    <section className="site-panel grid gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">
          {count > 1 ? '전체 합산 운 분포' : '운 분포'}
        </h2>
        <span className="text-xs text-fg-muted">{methodLabel}</span>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-signal">
          {percent <= 50 ? `상위 ${percent}%` : `하위 ${100 - percent}%`}
        </strong>
        <strong className="font-mono text-xl">
          {gold(baseAmount !== null ? baseAmount * 0.84 * factor : null)}
        </strong>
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
            {value}%
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
        <DistributionMaterials materials={materials} factor={factor} />
      </div>
    </section>
  )
}

export function Results({
  prices,
  ticketAmount,
  bonus,
  preview,
  mode,
  state,
  active
}: {
  prices: Prices
  ticketAmount: number | null
  bonus: number
  preview: Preview
  mode: Mode
  state: ModeState | null
  active: ActiveTargets
}) {
  const reinforce = mode === '강화'
  const count = active?.count ?? 0
  const safeWeapon = active?.safeWeapon ?? false
  const summary = summaryTextOf(state, active)

  let materials: Materials
  let rows: readonly CostRow[]
  let routeDescription: string | null = null

  if (!reinforce) {
    const costs = amplifyCosts(active, prices)
    materials = { mode, safeCount: costs.safeCount, normalCount: costs.normalCount }
    rows = [
      { method: '일반', amount: costs.normal },
      { method: '안전 (+10까지)', amount: costs.safe },
      { method: '최적 루트', amount: costs.optimal, recommended: true },
      { method: '거지증폭', amount: costs.budget },
      { method: '증폭권', amount: ticketAmount }
    ]
    if (active) {
      routeDescription = amplifyRouteLabel(active.minCurrent, active.maxGoal)
    }
  } else {
    const weapon = active?.weapon
    const armorCount = weapon ? count - 1 : count
    const costs = reinforceCosts(active, prices, bonus)
    materials = { mode, safeWeapon, cubeCount: costs.cubeCount, ceiling: costs.ceiling }
    const ticket = { method: '강화권', amount: ticketAmount }

    if (safeWeapon && weapon) {
      rows = [
        { method: '일반', amount: costs.normal },
        {
          method: armorCount > 0 ? '무기 안전 + 방어구 일반' : '안전',
          amount: costs.mixed,
          recommended: true
        },
        ticket
      ]
      routeDescription =
        armorCount > 0
          ? `무기 안전 강화 / 방어구 ${formatNumber(armorCount)}부위 일반 강화`
          : `${state ? '' : '무기 '}안전 강화 +${weapon.current} → +${weapon.goal}`
    } else {
      rows = [{ method: '일반', amount: costs.normal, recommended: true }, ticket]
      if (state && active) {
        routeDescription = `일반 강화 +${state.current} → +${state.goal}`
      } else if (weapon) {
        routeDescription =
          armorCount > 0
            ? `무기 일반 강화 / 방어구 ${formatNumber(armorCount)}부위 일반 강화`
            : `무기 일반 강화 +${weapon.current} → +${weapon.goal}`
      } else if (armorCount > 0) {
        routeDescription = `방어구 ${formatNumber(armorCount)}부위 일반 강화`
      }
    }
  }

  const featured = rows.find((row) => row.recommended) ?? rows[0]

  const loading = active !== null && preview === '시세 로딩'

  return (
    <div className="site-panels min-w-0">
      <section className="site-panel" aria-busy={loading}>
        <div className="grid gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-base font-semibold">
              {count > 1 ? `${formatNumber(count)}부위 합산` : '기대 비용'}
            </h2>
            <span className="text-xs text-fg-muted">{summary}</span>
          </div>
          {loading ? (
            <span className="skeleton h-control-md w-1/2" />
          ) : (
            <strong className="font-mono text-xl text-signal">{gold(featured.amount)}</strong>
          )}
          {routeDescription && <span className="text-xs text-fg-muted">{routeDescription}</span>}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>방법</th>
              <th className="table-num">평균 비용</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.method} className={row.recommended ? 'bg-control-hover' : undefined}>
                <td>
                  <span className="inline-flex items-center gap-2">
                    <span className={row.recommended ? 'font-semibold' : undefined}>
                      {row.method}
                    </span>
                    {row.recommended && row.amount !== null && (
                      <span className="badge bg-canvas font-semibold text-signal">추천</span>
                    )}
                  </span>
                </td>
                <td className={row.recommended ? 'table-num font-semibold' : 'table-num'}>
                  {loading ? <span className="skeleton-text ml-auto w-16" /> : gold(row.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!reinforce && (
          <p className="m-0 p-4 text-xs text-fg-muted">
            거지증폭 비용에는 마법부여 재구매, 변이된 왜곡서, 초월 비용이 포함되지 않아요.
          </p>
        )}
      </section>
      {!loading && (
        <Distribution count={count} materials={materials} baseAmount={featured.amount} />
      )}
    </div>
  )
}
