import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Button, Collapsible, MotionChevron, NumericInput } from '@dfragon/ui'
import { useState } from 'react'
import { contradictionPrice, CUBES_PER_CRYSTAL, type UpgradeKind } from '#entities/amplify'
import { formatCount, ItemIcon, itemRarityOfGrade } from '#entities/character'
import type { TargetSlot } from './settings'
import type { usePrices } from './api/prices'
import { MATERIALS, MAX_PRICE, type Market, type Overrides, type Supply } from './market'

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
  market,
  overrides,
  query,
  onChange
}: {
  kind: UpgradeKind
  active: readonly TargetSlot[]
  market: Market
  overrides: Overrides
  query: ReturnType<typeof usePrices>
  onChange: (overrides: Overrides) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const desktop = useMediaQuery('(width >= 768px)', {})
  const open = desktop || expanded
  const weapon = active.some((slot) => slot.kind === 'reinforce' && slot.gear === 'weapon')
  const keys: Supply[] = []
  if (kind === 'amplify') {
    keys.push('contradiction', 'clearCube', 'harmony')
  } else {
    keys.push('clearCube')
  }

  if (weapon) {
    keys.push('ryanCore')
  }

  if (kind === 'amplify') {
    keys.push('amplifyProtection', 'purifier')
  }

  if (kind === 'reinforce' || weapon) {
    keys.push('reinforceProtection')
  }
  const items = keys.map((key) => market.supplies.get(key)!)

  function changePrice(key: string) {
    return (value: string, valid: boolean) => {
      if (value === '' || (valid && Number.isSafeInteger(Number(value)))) {
        onChange({ ...overrides, [key]: value === '' ? null : Number(value) })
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
    <Collapsible.Root
      open={open}
      onOpenChange={setExpanded}
      render={<section className="site-panel p-4" aria-busy={query.isPending} />}
    >
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-base font-semibold">
          <span className="max-md:hidden">경매장 단가</span>
          <Collapsible.Trigger className="flex h-control-sm cursor-pointer items-center gap-2 focus-ring-inset md:hidden">
            경매장 단가
            <MotionChevron variant="flip" className="size-icon-sm" />
          </Collapsible.Trigger>
        </h2>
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
        <span className={open ? 'text-xs text-fg-muted' : 'text-xs text-fg-muted max-md:hidden'}>
          골드
        </span>
      </div>
      <Collapsible.Panel
        keepMounted
        inert={!open}
        render={<div className="md:block md:h-auto md:opacity-100" />}
      >
        <div className="grid gap-3 pt-3">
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
                <NumericInput
                  aria-label={`${item.name} 단가`}
                  min={0}
                  max={MAX_PRICE}
                  value={item.price ?? ''}
                  onValueChange={changePrice(item.key)}
                  placeholder={query.isError ? '미확인' : '매물 없음'}
                  render={
                    <input className="field-inline h-control-sm w-full min-w-0 px-2 text-sm tabular-nums" />
                  }
                />
              )}
            </div>
          ))}
          {kind === 'amplify' && !query.isPending && <PriceComparison market={market} />}
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  )
}
