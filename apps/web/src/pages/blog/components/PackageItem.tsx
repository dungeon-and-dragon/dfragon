import type { PackageItemData } from '#entities/blog'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import { ItemDetailTooltip, type ItemTooltipDetail } from '#widgets/item-tooltip'

export function PackageItem({ item, label }: { item: PackageItemData; label?: string }) {
  const { name, iconUrl, rarity = null, typeDetail, availableLevel = null, status } = item
  const detail: ItemTooltipDetail = {
    name,
    rarity,
    typeDetail,
    availableLevel,
    status,
    itemType: null,
    fame: null,
    card: null,
    explain: null,
    flavorText: null
  }

  return (
    <ItemDetailTooltip item={detail} iconUrl={iconUrl}>
      <button
        type="button"
        aria-label={label ? label + ', ' + name : name}
        className="package-item focus-ring-inset"
      >
        <ItemIcon itemId={null} src={iconUrl} rarity={itemRarityOfGrade(rarity)} />
        {label}
      </button>
    </ItemDetailTooltip>
  )
}
