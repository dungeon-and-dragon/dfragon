import { cardOptionRows, type EnchantRole } from '@dfragon/lib/enchant-options'
import {
  ItemDetailCard,
  type ItemDetailCardOptions,
  Tooltip,
  type TooltipPopupProps
} from '@dfragon/ui'
import { type ReactElement, type ReactNode, useId, useState } from 'react'
import { useItemDetail } from '#widgets/item-tooltip/api/useItemDetail'
import type { ItemCard, ItemTooltipDetail } from '#widgets/item-tooltip/model/item-detail'
import { ItemIcon } from '#entities/character'

const FAILED = '아이템 정보를 받지 못했습니다.'

function cardOptions(
  card: ItemCard | null,
  role: EnchantRole | undefined
): ItemDetailCardOptions | null {
  if (card === null) {
    return null
  }

  const rows = cardOptionRows(card, role)

  return { slots: card.slots, rows }
}

function TooltipCard({
  item,
  icon,
  role
}: {
  item: ItemTooltipDetail
  icon: ReactNode
  role: EnchantRole | undefined
}): React.JSX.Element {
  const card = cardOptions(item.card, role)

  return <ItemDetailCard item={item} icon={icon} card={card} />
}

function ItemTooltipBody({
  itemId,
  iconUrl,
  role
}: {
  itemId: string
  iconUrl: string | null | undefined
  role: EnchantRole | undefined
}): React.JSX.Element {
  const result = useItemDetail(itemId)

  switch (result.status) {
    case 'loading':
      return <span className="skeleton m-2 block h-[160px]" />
    case 'error':
      return <p className="tooltip-card-section text-fg-muted">{FAILED}</p>
    case 'success':
      return (
        <TooltipCard
          item={result.value}
          icon={<ItemIcon itemId={itemId} src={iconUrl} rarity={null} size="sm" />}
          role={role}
        />
      )
  }
}

// role을 주지 않으면 카드 옵션을 딜러와 버퍼 기준 모두로 강조한다.
export function ItemTooltip({
  itemId,
  iconUrl,
  role,
  footer,
  disableTouch,
  side = 'right',
  children
}: {
  itemId: string
  iconUrl?: string | null
  role?: EnchantRole
  footer?: ReactNode
  disableTouch?: boolean
  side?: TooltipPopupProps['side']
  children: ReactElement
}): React.JSX.Element {
  const tooltipId = useId()
  const [open, setOpen] = useState(false)

  return (
    <Tooltip.Root onOpenChange={setOpen}>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        disableTouch={disableTouch}
        aria-describedby={open ? tooltipId : undefined}
        render={children}
      />
      <Tooltip.Popup id={tooltipId} role="tooltip" side={side} align="start" sideOffset={8}>
        <div className="tooltip-card tooltip-item">
          <ItemTooltipBody itemId={itemId} iconUrl={iconUrl} role={role} />
          {footer}
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function ItemDetailTooltip({
  item,
  iconUrl,
  role,
  footer,
  children
}: {
  item: ItemTooltipDetail
  iconUrl: string | null
  role?: EnchantRole
  footer?: ReactNode
  children: ReactElement
}): React.JSX.Element {
  const icon =
    iconUrl !== null ? (
      <img src={iconUrl} alt="" className="size-[24px] rounded-icon" />
    ) : (
      <ItemIcon itemId={null} rarity={null} size="sm" />
    )

  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
      <Tooltip.Popup side="right" align="start" sideOffset={8}>
        <div className="tooltip-card tooltip-item">
          <TooltipCard item={item} icon={icon} role={role} />
          {footer}
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
