import { numberFormatter } from '@dfragon/lib/number-format'
import { Tooltip } from '@dfragon/ui'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { LabCurrencyCost, LabItem } from './api/useLabItems'

const integer = numberFormatter()
const oneDecimal = numberFormatter({ maximumFractionDigits: 1 })
const twoDecimals = numberFormatter({ maximumFractionDigits: 2 })

function compactGoldText(gold: number): string {
  if (gold >= 100_000_000) {
    const formatter = gold >= 1_000_000_000 ? oneDecimal : twoDecimals

    return `${formatter.format(gold / 100_000_000)}억`
  }

  if (gold >= 10_000) {
    const man = gold / 10_000
    const text = gold >= 100_000 ? integer.format(Math.round(man)) : oneDecimal.format(man)

    return `${text}만`
  }

  return integer.format(gold)
}

// 재화는 Neople 아이템 정보가 없어 운영 화면에서 넣은 이름과 설명을 아이템 정보 tooltip과 같은 모양의 상자로 보인다.
function CurrencyTooltip({ cost }: { cost: LabCurrencyCost }): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <img src={cost.iconUrl} alt={cost.currencyName} className="size-[24px] rounded-icon" />
        }
      />
      <Tooltip.Popup side="left" align="start" sideOffset={8}>
        <div className="tooltip-item">
          <div className="item-card">
            <b className="item-card-name">{cost.currencyName}</b>
            {cost.description !== null && (
              <p className="tooltip-card-section whitespace-pre-line">{cost.description}</p>
            )}
          </div>
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

function CurrencyCost({ cost }: { cost: LabCurrencyCost }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      {integer.format(cost.count)}
      <CurrencyTooltip cost={cost} />
    </span>
  )
}

export function LabItemPrice({
  item,
  variant = 'table'
}: {
  item: LabItem
  variant?: 'table' | 'compact' | 'detail'
}): React.JSX.Element {
  const priceText = variant === 'compact' ? compactGoldText : goldText

  if (item.cost !== null) {
    if (variant === 'table') {
      return <CurrencyCost cost={item.cost} />
    }

    return (
      <span className="inline-flex items-center gap-1">
        {integer.format(item.cost.count)}
        <img
          src={item.cost.iconUrl}
          alt={item.cost.currencyName}
          className="size-4 shrink-0 rounded-icon"
        />
      </span>
    )
  }

  if (item.unitPrice !== null) {
    return <>{priceText(item.unitPrice)}</>
  }

  if (!item.lastSale) {
    return <>{MISSING_VALUE}</>
  }

  const { unitPrice, soldDate } = item.lastSale
  const [, month, day] = soldDate.split('-')

  if (variant === 'compact') {
    return <span className="text-fg-muted">{priceText(unitPrice)}</span>
  }

  return (
    <span className="text-fg-muted">
      {priceText(unitPrice)}{' '}
      <time dateTime={soldDate} className="block text-xs font-normal">
        ({integer.format(Number(month))}/{integer.format(Number(day))} 거래)
      </time>
    </span>
  )
}
