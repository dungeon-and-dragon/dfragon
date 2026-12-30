import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { Tooltip } from '@dfragon/ui'
import type { ReactElement, ReactNode } from 'react'
import { ItemDetailTooltip, ItemTooltip } from '#widgets/item-tooltip'
import type { LabItem } from './api/useLabItems'
import type { EnchantRole } from './lab-tables'

export function LabItemTooltip({
  item,
  role,
  footer,
  withDetail = false,
  children
}: {
  item: LabItem
  role?: EnchantRole
  footer?: ReactNode
  withDetail?: boolean
  children: ReactElement
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', { defaultMatches: false })
  const side = withDetail && mobile ? 'top' : 'right'
  const hasCardDetails = withDetail && item.tooltip?.card != null
  if (item.itemId !== null && !hasCardDetails) {
    return (
      <ItemTooltip itemId={item.itemId} role={role} footer={footer} side={side}>
        {children}
      </ItemTooltip>
    )
  }

  if (item.tooltip === null && !withDetail) {
    if (footer === undefined) {
      return children
    }

    return (
      <Tooltip.Root>
        <Tooltip.Trigger delay={0} closeDelay={0} render={children} />
        <Tooltip.Popup side="right" align="start" sideOffset={8}>
          <div className="tooltip-item">{footer}</div>
        </Tooltip.Popup>
      </Tooltip.Root>
    )
  }

  const detail = {
    name: item.itemName,
    rarity: item.itemRarity,
    itemType: null,
    typeDetail: null,
    availableLevel: null,
    fame: item.fame,
    card: null,
    ...item.tooltip,
    status: [],
    explain: item.description,
    flavorText: null
  }

  return (
    <ItemDetailTooltip item={detail} role={role} footer={footer} side={side}>
      {children}
    </ItemDetailTooltip>
  )
}
