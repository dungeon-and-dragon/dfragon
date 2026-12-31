import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import type { ReactElement } from 'react'
import type { EnchantRole } from '#entities/character'
import { ItemDetailTooltip, ItemTooltip } from '#widgets/item-tooltip'
import type { LabItem } from './api/useLabItems'

export function LabItemTooltip({
  item,
  role,
  children
}: {
  item: LabItem
  role: EnchantRole | undefined
  children: ReactElement
}): React.JSX.Element {
  const mobile = useMediaQuery('(width < 768px)', { defaultMatches: false })
  const side = mobile ? 'top' : 'right'
  const hasCardDetails = item.tooltip?.card != null
  if (item.itemId !== null && !hasCardDetails) {
    return (
      <ItemTooltip itemId={item.itemId} role={role} side={side}>
        {children}
      </ItemTooltip>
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
    <ItemDetailTooltip item={detail} role={role} side={side}>
      {children}
    </ItemDetailTooltip>
  )
}
