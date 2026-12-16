import { goldText } from '#shared/lib/gold-text'

export function AuctionCardPrice({ unitPrice }: { unitPrice: number | null }) {
  return (
    <div className="flex shrink-0 items-baseline gap-2">
      <span className="text-xs text-fg-muted">카드 최저가</span>
      <strong className="whitespace-nowrap text-base tabular-nums">
        {unitPrice !== null ? `${goldText(unitPrice)} 골드` : '—'}
      </strong>
    </div>
  )
}
