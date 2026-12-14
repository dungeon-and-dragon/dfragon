import {
  formatPoint,
  formatSetPointBonus,
  ItemIcon,
  ItemName,
  type ItemView,
  type SetPointBonusRule
} from '#entities/character'
import { ItemTooltip } from '#widgets/item-tooltip'
import { itemClasses } from './item-classes'

export function TuneNumeral({ numeral }: { numeral: string | null }): React.JSX.Element | null {
  if (numeral === null) {
    return null
  }

  return <span className="label">{numeral}</span>
}

export function ItemCell({
  item,
  tune,
  potency = null,
  tooltip = false
}: {
  item: ItemView
  tune: string | null
  potency?: string | null
  tooltip?: boolean
}): React.JSX.Element {
  const hasDetail = tooltip && item.itemId !== null
  const cell = (
    <div
      tabIndex={hasDetail ? 0 : undefined}
      className={hasDetail ? `${itemClasses.item} focus-ring` : itemClasses.item}
    >
      <ItemIcon itemId={item.itemId} rarity={item.rarity} />
      <span className={itemClasses.itemText}>
        <ItemName name={item.itemName} rarity={item.rarity} />
        <TuneNumeral numeral={tune} />
        {potency !== null && <span className="num text-xs text-game-precision">{potency}</span>}
      </span>
    </div>
  )

  if (!hasDetail) {
    return cell
  }

  return <ItemTooltip itemId={item.itemId}>{cell}</ItemTooltip>
}

export function SetPoint({
  point,
  rule
}: {
  point: number
  rule: SetPointBonusRule
}): React.JSX.Element {
  const bonus = formatSetPointBonus(point, rule)

  return (
    <>
      <span className={`${itemClasses.stripNumber} col-start-4`}>{formatPoint(point)}</span>
      {bonus !== null && <span className={itemClasses.stripBonus}>{bonus}</span>}
    </>
  )
}
