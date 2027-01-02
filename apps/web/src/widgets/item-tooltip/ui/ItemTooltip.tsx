import { formatNumber } from '@dfragon/lib/number-format'
import { cardOptionRows, type EnchantRole } from '@dfragon/lib/enchant-options'
import {
  ItemDetailCard,
  type ItemDetailCardOptions,
  Tooltip,
  type TooltipPopupProps
} from '@dfragon/ui'
import { createContext, type ReactElement, type ReactNode, use, useId, useState } from 'react'
import type { CharacterCard } from '#entities/character'
import { useItemDetail } from '#widgets/item-tooltip/api/useItemDetail'
import type { ItemCard, ItemTooltipDetail } from '#widgets/item-tooltip/model/item-detail'

const FAILED = '아이템 정보를 받지 못했습니다.'
const ItemTooltipRole = createContext<EnchantRole | undefined>(undefined)

export function ItemTooltipRoleProvider({
  role,
  children
}: {
  role: CharacterCard['role'] | undefined
  children: ReactNode
}): React.JSX.Element {
  const itemRole = role === 'dealer' || role === 'buffer' ? role : undefined

  return <ItemTooltipRole value={itemRole}>{children}</ItemTooltipRole>
}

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

const HIDDEN_STATUS_NAMES_BY_ROLE: Readonly<Record<EnchantRole, ReadonlySet<string>>> = {
  dealer: new Set(['버프력']),
  buffer: new Set(['공격력 증가', '최종 데미지 증가'])
}

function TooltipCard({
  item,
  role
}: {
  item: ItemTooltipDetail
  role: EnchantRole | undefined
}): React.JSX.Element {
  const contextRole = use(ItemTooltipRole)
  const card = cardOptions(item.card, role)

  if (contextRole === undefined) {
    return <ItemDetailCard item={item} card={card} />
  }

  const hidden = HIDDEN_STATUS_NAMES_BY_ROLE[role ?? contextRole]
  const status = item.status
    .filter(({ name }) => !hidden.has(name))
    .map(({ name, value }) => ({ name, value: formatNumber(value) }))

  return <ItemDetailCard item={{ ...item, status }} card={card} />
}

function ItemTooltipBody({
  itemId,
  role
}: {
  itemId: string
  role: EnchantRole | undefined
}): React.JSX.Element {
  const result = useItemDetail(itemId)

  switch (result.status) {
    case 'loading':
      return <span className="skeleton m-2 block h-[160px]" />
    case 'error':
      return <p className="tooltip-card-section text-fg-muted">{FAILED}</p>
    case 'success':
      return <TooltipCard item={result.value} role={role} />
  }
}

// role을 주지 않으면 카드 옵션을 딜러와 버퍼 기준 모두로 강조한다.
export function ItemTooltip({
  itemId,
  role,
  footer,
  disableTouch,
  side = 'right',
  children
}: {
  itemId: string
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
        <div className="tooltip-item">
          <ItemTooltipBody itemId={itemId} role={role} />
          {footer}
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function ItemDetailTooltip({
  item,
  role,
  footer,
  children
}: {
  item: ItemTooltipDetail
  role?: EnchantRole
  footer?: ReactNode
  children: ReactElement
}): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
      <Tooltip.Popup side="right" align="start" sideOffset={8}>
        <div className="tooltip-item">
          <TooltipCard item={item} role={role} />
          {footer}
        </div>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
