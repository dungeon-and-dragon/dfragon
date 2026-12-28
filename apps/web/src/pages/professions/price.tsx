import {
  professionItemIconUrl,
  type ProfessionCardGrade,
  type ProfessionCatalogItem,
  type ProfessionCatalogRecipe,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import { EnchantStatusIcon } from '@dfragon/ui'
import { ItemIcon, itemRarityOfGrade, raritySolidOf } from '#entities/character'
import type { ProfessionPrice } from '#entities/profession'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { gold } from './gold'
import { professionItemNameClass } from './recipePresentation'

export function ProfessionIcon({
  item,
  size
}: {
  item?: ProfessionCatalogItem
  size?: 'sm' | 'md'
}) {
  const fallback =
    item?.name === '전이공간의 빛나는 용액' ? '/icons/professions/shining-solution.png' : null

  return (
    <ItemIcon
      itemId={null}
      src={item ? (professionItemIconUrl(item) ?? fallback) : null}
      rarity={itemRarityOfGrade(item?.rarity ?? null)}
      size={size}
    />
  )
}

const GRADE_NAMES: Record<ProfessionCardGrade, string> = {
  common: '커먼',
  uncommon: '언커먼',
  rare: '레어',
  unique: '유니크',
  legendary: '레전더리',
  epic: '에픽'
}

type CatalogItems = ProfessionsCatalog['items']

export function RecipeIcon({
  recipe,
  items
}: {
  recipe: ProfessionCatalogRecipe
  items: CatalogItems
}) {
  if (recipe.cardGrade !== null) {
    return (
      <span
        aria-hidden="true"
        className={`flex flex-col items-center text-xs font-semibold ${raritySolidOf(recipe.cardGrade)}`}
      >
        <EnchantStatusIcon className="size-icon-md" />
        {GRADE_NAMES[recipe.cardGrade]}
      </span>
    )
  }

  return <RecipeItemIcon item={recipe.output ? items[recipe.output.itemKey] : undefined} />
}

export function RecipeItemIcon({
  item,
  size = 'md'
}: {
  item?: ProfessionCatalogItem
  size?: 'sm' | 'md'
}) {
  const name = item?.name
  const fallback = size === 'sm' ? name?.split(' ')[0] : name
  const fallbackClass =
    size === 'sm' ? 'max-w-12 bg-inset px-1 text-2xs' : 'mt-1 max-w-16 px-1 text-xs'

  return (
    <span
      aria-hidden="true"
      className="block max-w-full [&:has(img)>span:last-child]:hidden [&:not(:has(img))>span:first-child]:hidden"
    >
      <ProfessionIcon item={item} size={size} />
      <span
        className={`line-clamp-2 text-center font-semibold break-keep whitespace-normal ${professionItemNameClass(item)} ${fallbackClass}`}
      >
        {fallback}
      </span>
    </span>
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
