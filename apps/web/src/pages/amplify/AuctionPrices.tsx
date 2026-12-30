import { Button } from '@dfragon/ui'
import type { ChangeEvent } from 'react'
import {
  contradictionPrice,
  CUBES_PER_CRYSTAL,
  type Slot,
  type UpgradeKind
} from '#entities/amplify'
import { formatCount, ItemIcon, itemRarityOfGrade } from '#entities/character'
import type { usePrices } from './api/prices'
import {
  MATERIALS,
  MAX_PRICE,
  type Market,
  type Overrides,
  type Supply,
  type Ticket
} from './market'

const PRICE_DIGITS = /^\d+$/

function PriceComparison({ market }: { market: Market }) {
  const { direct, fromCubes, source } = contradictionPrice(market.prices)
  const options = [
    { name: MATERIALS.contradiction, count: 1, amount: direct, recommended: source === 'direct' },
    {
      name: MATERIALS.clearCube,
      count: CUBES_PER_CRYSTAL,
      amount: fromCubes,
      recommended: source === 'clearCube'
    }
  ]

  return (
    <div className="grid gap-2 border-t border-line pt-3 text-xs" aria-live="polite">
      {options.map(({ name, count, amount, recommended }) => (
        <div key={name} className="flex flex-wrap items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1">
            {name} {formatCount(count)}개
            {recommended && <span className="badge bg-canvas font-semibold text-signal">추천</span>}
          </span>
          <strong className="num">
            {amount !== null ? `${formatCount(amount)} 골드` : '미확인'}
          </strong>
        </div>
      ))}
    </div>
  )
}

export function AuctionPrices({
  kind,
  active,
  tickets,
  market,
  overrides,
  query,
  onChange
}: {
  kind: UpgradeKind
  active: readonly Slot[]
  tickets: Ticket[]
  market: Market
  overrides: Overrides
  query: ReturnType<typeof usePrices>
  onChange: (overrides: Overrides) => void
}) {
  const keys: Supply[] =
    kind === 'amplify'
      ? ['contradiction', 'clearCube', 'harmony', 'amplifyProtection', 'purifier']
      : ['clearCube', 'reinforceProtection']
  if (kind === 'reinforce' && active.some((slot) => slot.gear === 'weapon')) {
    keys.splice(1, 0, 'ryanCore')
  }
  const items = [...keys.map((key) => market.supplies.get(key)!), ...tickets]

  function changePrice(key: string, previous: number | null) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget
      const raw = input.value
      const digits = raw.replaceAll(',', '')
      const value = digits === '' ? null : Number(digits)
      if (value !== null && (!PRICE_DIGITS.test(digits) || value > MAX_PRICE)) {
        return
      }
      const formatted = value !== null ? formatCount(value) : ''
      if (formatted !== raw) {
        const position = input.selectionStart ?? raw.length
        const after = raw.slice(position).replaceAll(',', '').length
        const index = Math.max(0, formatted.length - after - Math.floor(after / 3))
        const forward =
          event.nativeEvent instanceof InputEvent &&
          event.nativeEvent.inputType === 'deleteContentForward'
        const caret = forward && formatted[index] === ',' ? index + 1 : index
        input.value = formatted
        input.setSelectionRange(caret, caret)
      }

      if (value !== previous) {
        onChange({ ...overrides, [key]: value })
      }
    }
  }

  function reset() {
    onChange({})
  }

  function retry() {
    query.refetch()
  }

  return (
    <section className="site-panel grid gap-3 p-4" aria-busy={query.isPending}>
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-base font-semibold">경매장 단가</h2>
        {query.isError && (
          <Button size="sm" onClick={retry}>
            다시 시도
          </Button>
        )}
        {Object.keys(overrides).length > 0 && (
          <Button size="sm" onClick={reset}>
            초기화
          </Button>
        )}
        <span className="text-xs text-fg-muted">골드</span>
      </div>
      {items.map((item) => (
        <div key={item.key} className="grid grid-cols-2 items-center gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={item.itemId} rarity={itemRarityOfGrade(item.rarity)} size="sm" />
            <span className="break-keep" title={item.key}>
              {item.name}
            </span>
          </span>
          {query.isPending ? (
            <span className="skeleton h-control-sm rounded-control" />
          ) : (
            <input
              className="field-inline h-control-sm w-full min-w-0 px-2 text-sm tabular-nums"
              aria-label={`${item.name} 단가`}
              inputMode="numeric"
              value={item.price !== null ? formatCount(item.price) : ''}
              onChange={changePrice(item.key, item.price)}
              placeholder={query.isError ? '미확인' : '매물 없음'}
            />
          )}
        </div>
      ))}
      {kind === 'amplify' && !query.isPending && <PriceComparison market={market} />}
    </section>
  )
}
