import { ChevronDownIcon } from '@dfragon/ui'
import type { RecipeCost } from '#entities/profession'
import { gold } from './gold'
import { recipeComparison } from './recipeComparison'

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
  return (
    <dl
      className="m-0 grid grid-cols-2 divide-x divide-line-strong rounded-panel bg-surface p-3 text-center"
      aria-live="polite"
    >
      <RecipeComparisonMetrics result={result} />
    </dl>
  )
}

export function RecipeComparisonMetrics({
  result,
  inline = false,
  enchantScroll = false
}: {
  result: RecipeCost
  inline?: boolean
  enchantScroll?: boolean
}) {
  const { purchaseCost, method } = recipeComparison(result)

  return (
    <>
      <Metric
        label={enchantScroll ? '보주 제작 비용' : '제작 비용'}
        value={result.craftCost}
        inline={inline}
        color={!enchantScroll && method === 'craft' ? 'text-fg-success' : 'text-fg'}
      />
      <Metric
        label={enchantScroll ? '보주 판매가' : '경매장가'}
        value={purchaseCost}
        inline={inline}
        color={!enchantScroll && method === 'buy' ? 'text-signal' : 'text-fg'}
      />
    </>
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
