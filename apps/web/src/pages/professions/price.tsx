import { professionItemIconUrl, type ProfessionCatalogItem } from '@dfragon/lib/professions'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import type { ProfessionPrice } from '#entities/profession'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { gold } from './gold'

export function ProfessionIcon({ item }: { item?: ProfessionCatalogItem }) {
  return (
    <ItemIcon
      itemId={null}
      src={item ? professionItemIconUrl(item) : null}
      rarity={itemRarityOfGrade(item?.rarity ?? null)}
    />
  )
}

export function MarketPrice({
  item,
  price,
  failed
}: {
  item: ProfessionCatalogItem
  price?: ProfessionPrice
  failed: string[]
}) {
  if (!item.tradeable) {
    return MISSING_VALUE
  }

  if (item.neopleItemId === null) {
    return '시세 미확인'
  }

  if (!price) {
    if (failed.includes(item.key)) {
      return '조회 실패'
    }

    return '조회 중'
  }

  const ok = gold(price.unitPrice)

  return { no_listing: MISSING_VALUE, unavailable: '조회 실패', ok }[price.status]
}
