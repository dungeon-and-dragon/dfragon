import { formatNumber } from '@dfragon/lib/number-format'
import { Collapsible, MotionChevron } from '@dfragon/ui'
import type { RecipeCost } from '#entities/profession'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { gold } from './gold'
import { recipeComparison } from './recipeComparison'

const COST_TONES = { craft: 'text-fg-success', buy: 'text-signal', equal: 'text-fg' }

export function Metric({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="m-0 text-right font-semibold tabular-nums wrap-anywhere">{gold(value)}</dd>
    </div>
  )
}

function comparisonLabel(difference: number | null) {
  if (difference === null) {
    return '비용 비교'
  }

  if (difference === 0) {
    return '구매와 제작 비용 동일'
  }

  if (difference > 0) {
    return '직접 제작 시 이득'
  }

  return '경매장에서 구매 시 이득'
}

export function RecipeCostSummary({
  result,
  feeRate,
  enchantScroll,
  cardPrice
}: {
  result: RecipeCost
  feeRate: number
  enchantScroll: boolean
  cardPrice?: number
}) {
  const { purchaseCost, difference, method } = recipeComparison(result)
  const missingCardPrice = enchantScroll && cardPrice === undefined
  const directCost = missingCardPrice ? null : result.directCost
  const craftCost = missingCardPrice ? null : result.craftCost
  const profit = missingCardPrice ? null : result.profit
  const label = enchantScroll ? '보주 제작 비용' : comparisonLabel(difference)
  const primary = enchantScroll ? craftCost : difference
  const amount = primary !== null ? Math.abs(Math.round(primary)) : null
  const tone =
    amount !== null ? COST_TONES[enchantScroll ? 'buy' : (method ?? 'equal')] : 'text-fg-muted'

  return (
    <section
      aria-label="비용 요약"
      className="flex min-w-0 flex-col gap-2 self-start rounded-panel bg-surface p-4 @min-[46rem]:col-start-2 @min-[46rem]:row-span-2 @min-[46rem]:row-start-1 @min-[55rem]:p-6"
    >
      <dl
        className="m-0 flex flex-col gap-3 *:last:border-t *:last:border-line *:last:pt-3 [&_dt]:text-sm"
        aria-live="polite"
      >
        <div>
          <dt className="font-semibold">{label}</dt>
          <dd className={`m-0 mt-1 font-semibold tabular-nums wrap-anywhere ${tone}`}>
            <span className={amount === null || amount < 100_000 ? 'text-display' : 'text-xl'}>
              {amount !== null ? goldText(amount) : MISSING_VALUE}
            </span>
            {amount !== null && <span className="ml-1 text-base">골드</span>}
          </dd>
        </div>
        {enchantScroll ? (
          <>
            <Metric label="직접 부여" value={directCost} />
            <Metric label="보주 추가 재료" value={result.beadCost} />
          </>
        ) : (
          <>
            <Metric label="경매장 구매비" value={purchaseCost} />
            <Metric label="제작 비용" value={craftCost} />
          </>
        )}
        <Metric label="판매 순수익" value={profit} />
      </dl>
      <Collapsible.Root>
        <Collapsible.Trigger className="focus-ring-inset flex w-full cursor-pointer items-center justify-between gap-2 text-xs text-fg-muted">
          판매 수수료 {formatNumber(feeRate * 100)}% 차감
          <MotionChevron variant="flip" className="size-icon-sm" />
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <dl className="m-0 pt-2">
            <Metric label="순판매가" value={result.netRevenue} />
          </dl>
        </Collapsible.Panel>
      </Collapsible.Root>
    </section>
  )
}
