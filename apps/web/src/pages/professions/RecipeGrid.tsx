import type { ProfessionCatalogRecipe, ProfessionsCatalog } from '@dfragon/lib/professions'
import { Tooltip } from '@dfragon/ui'
import type { MouseEvent, Ref } from 'react'
import type { RecipeCost } from '#entities/profession'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'
import { RecipeTile, RecipeTiles, type RecipeTooltip } from '#shared/ui/RecipeTiles'
import { RecipeIcon, RecipeItemIcon } from './price'
import { RecipeComparisonMetrics } from './RecipeCostSummary'
import { PROFESSIONS } from './recipeNavigation'
import { conversionSource, recipeDisplayName } from './recipePresentation'

export type RecipeSelection = {
  key: string
  group: number | 'favorites'
}

export function RecipeGrid({
  recipes,
  items,
  selectedKey,
  onSelect,
  favorites,
  onToggleFavorite,
  group,
  selectedButtonRef,
  tooltip
}: {
  recipes: ProfessionCatalogRecipe[]
  items: ProfessionsCatalog['items']
  selectedKey: string | undefined
  onSelect: (selection: RecipeSelection, button: HTMLButtonElement) => void
  favorites: ReadonlySet<string>
  onToggleFavorite: (key: string) => void
  group: RecipeSelection['group']
  selectedButtonRef: Ref<HTMLButtonElement>
  tooltip: RecipeTooltip | undefined
}) {
  return (
    <RecipeTiles label={group === 'favorites' ? '즐겨찾기 제작법' : `Lv. ${group} 제작법`}>
      {recipes.map((recipe) => {
        const key = recipe.recipeKey
        const name = recipeDisplayName(recipe, items)
        const favorite = favorites.has(key)
        const selected = selectedKey === key
        const source = conversionSource(recipe, items)

        function select(event: MouseEvent<HTMLButtonElement>) {
          onSelect({ key, group }, event.currentTarget)
        }

        function toggleFavorite() {
          onToggleFavorite(key)
        }

        return (
          <li key={key} className="relative min-w-0">
            <RecipeTile
              ref={selected ? selectedButtonRef : undefined}
              aria-label={name}
              aria-pressed={selected}
              data-recipe-key={key}
              aria-haspopup={tooltip === undefined ? 'dialog' : undefined}
              tooltip={tooltip}
              recipeKey={key}
              onClick={select}
            >
              <RecipeIcon recipe={recipe} items={items} />
              {source && (
                <span className="absolute bottom-1 left-1">
                  <RecipeItemIcon item={source} size="sm" />
                </span>
              )}
            </RecipeTile>
            <span
              data-recipe-favorite
              className="absolute top-0 right-0 [&>button]:h-control-xs [&>button]:w-control-xs [&>button[aria-pressed=true]]:text-fg-warning"
            >
              <FavoriteStarButton
                favorite={favorite}
                label={`${name} 즐겨찾기 ${favorite ? '해제' : '추가'}`}
                onClick={toggleFavorite}
              />
            </span>
          </li>
        )
      })}
    </RecipeTiles>
  )
}

export function RecipeSummary({
  id,
  recipe,
  items,
  cost
}: {
  id: string
  recipe: ProfessionCatalogRecipe
  items: ProfessionsCatalog['items']
  cost: RecipeCost
}) {
  return (
    <Tooltip.Popup id={id} role="tooltip" side="right" data-pointer-transparent>
      <div className="flex w-[13rem] flex-col gap-1 p-1 whitespace-normal">
        <strong className="wrap-anywhere">{recipeDisplayName(recipe, items)}</strong>
        <span className="text-fg-muted">
          {PROFESSIONS[recipe.profession]}, Lv. {recipe.requiredLevel}, 1회 기준
        </span>
        <dl className="m-0 grid gap-1 border-t border-line pt-1 [&_dd]:text-right [&_dt]:shrink-0">
          <RecipeComparisonMetrics
            result={cost}
            inline
            enchantScroll={recipe.kind === 'enchant_scroll'}
          />
        </dl>
      </div>
    </Tooltip.Popup>
  )
}
