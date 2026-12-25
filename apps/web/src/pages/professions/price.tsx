import { professionItemIconUrl, type ProfessionCatalogItem } from '@dfragon/lib/professions'
import { ItemIcon, itemRarityOfGrade } from '#entities/character'
import type { ProfessionPrice } from '#entities/profession'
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
    return '거래 불가'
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
  const text = { no_listing: '매물 없음', unavailable: '조회 실패', ok }[price.status]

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
