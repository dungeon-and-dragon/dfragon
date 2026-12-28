import type { ProfessionCatalogItem } from '@dfragon/lib/professions'
import type { TooltipPopupProps } from '@dfragon/ui'
import type { ReactElement } from 'react'
import { ItemTooltip } from '#widgets/item-tooltip'

export function ProfessionItemTooltip({
  item,
  disableTouch,
  side,
  children
}: {
  item?: ProfessionCatalogItem
  disableTouch?: boolean
  side?: TooltipPopupProps['side']
  children: ReactElement
}) {
  if (!item?.neopleItemId) {
    return children
  }

  return (
    <ItemTooltip itemId={item.neopleItemId} disableTouch={disableTouch} side={side}>
      {children}
    </ItemTooltip>
  )
}
