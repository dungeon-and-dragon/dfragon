import { professionItemIconUrl, type ProfessionCatalogItem } from '@dfragon/lib/professions'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import type { ProfessionPrice } from '#entities/profession'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { gold } from './gold'
import { formatSeoulFullDateTime } from '#shared/lib/time-format'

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
  failed,
  showTime = false
}: {
  item: ProfessionCatalogItem
  price?: ProfessionPrice
  failed: string[]
  showTime?: boolean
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
  const text = { no_listing: MISSING_VALUE, unavailable: '조회 실패', ok }[price.status]

  return (
    <>
      {text}
      {showTime && (
        <time className="text-xs text-fg-muted" dateTime={price.checkedAt}>
          {formatSeoulFullDateTime(price.checkedAt)}
        </time>
      )}
    </>
  )
}
