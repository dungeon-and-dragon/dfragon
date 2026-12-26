import { ChevronDownIcon } from '@dfragon/ui'
import type { RecipeCost } from '#entities/profession'
import { gold } from './gold'
import { recipeComparison } from './recipeComparison'

const COMPARISON_COLORS = { craft: 'bg-success-weak text-fg-success', buy: 'bg-inset text-signal' }

export function Metric({
  label,
  value,
  inline = false,
  color = 'text-fg'
}: {
  label: string
  value: number | null
  inline?: boolean
  color?: string
}) {
  return (
    <div className={inline ? 'flex items-baseline justify-between gap-2' : 'flex flex-col gap-1'}>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className={`m-0 font-semibold tabular-nums wrap-anywhere ${color}`}>{gold(value)}</dd>
    </div>
  )
}

export function CraftComparison({ result }: { result: RecipeCost }) {
  const { purchaseCost, amount, label, method } = recipeComparison(result)
  const shouldCraft = method === 'craft'
  const shouldBuy = method === 'buy'
  const colors = method ? COMPARISON_COLORS[method] : 'bg-surface text-fg-muted'

  return (
    <div className={`rounded-panel p-3 text-center ${colors}`} aria-live="polite">
      <p className="m-0 font-semibold wrap-anywhere">
        {amount !== null ? (
          <>
            {label} <strong className="text-xl tabular-nums">{amount}</strong> 절약
          </>
        ) : (
          label
        )}
      </p>
      <dl className="m-0 mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] divide-x divide-line-strong">
        <Metric
          label="직접 제작"
          value={result.craftCost}
          color={shouldCraft ? 'text-fg-success' : 'text-fg'}
        />
        <Metric
          label="경매장 구매"
          value={purchaseCost}
          color={shouldBuy ? 'text-signal' : 'text-fg'}
        />
      </dl>
    </div>
  )
}

export function SaleProfit({ result, feeRate }: { result: RecipeCost; feeRate: number }) {
  return (
    <details className="group border-0 border-t border-solid border-line">
      <summary className="focus-ring-inset flex min-h-control-sm cursor-pointer list-none items-center justify-between gap-2 font-semibold text-fg-muted [&::-webkit-details-marker]:hidden">
        판매 수익
        <ChevronDownIcon className="size-icon-sm group-open:rotate-180" />
      </summary>
      <dl className="m-0 flex flex-col gap-2 pt-2">
        <Metric label={`수수료 ${feeRate * 100}% 차감 후`} value={result.netRevenue} inline />
        <Metric label="순수익" value={result.profit} inline />
      </dl>
    </details>
  )
}
