import { numberFormatter } from '@dfragon/lib/number-format'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { LabEnchantCard } from '#pages/character-simulator/api/useEnchantOptions'

const integer = numberFormatter()

export type ItemPrice = Readonly<{
  unitPrice: number | null
  cost: LabEnchantCard['cost']
}>

function PriceValue({ price }: { price: ItemPrice }): React.JSX.Element {
  if (price.cost !== null) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1">
        <span className="num">{integer.format(price.cost.count)}</span>
        <img
          src={price.cost.iconUrl}
          alt={price.cost.currencyName}
          className="size-[16px] rounded-icon"
        />
      </span>
    )
  }

  if (price.unitPrice === null) {
    return <span className="num shrink-0">{MISSING_VALUE}</span>
  }

  return <span className="num shrink-0">{integer.format(price.unitPrice)}</span>
}

export function ItemPriceRow({
  name,
  price
}: {
  name: string
  price: ItemPrice
}): React.JSX.Element {
  return (
    <span className="flex items-center justify-between gap-3 text-2xs text-fg-muted">
      <span className="truncate">{name}</span>
      <PriceValue price={price} />
    </span>
  )
}
