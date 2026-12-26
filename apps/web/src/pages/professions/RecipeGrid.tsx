import type { ProfessionCatalogRecipe, ProfessionsCatalog } from '@dfragon/lib/professions'
import { Tooltip } from '@dfragon/ui'
import type { MouseEvent, Ref } from 'react'
import type { RecipeCost } from '#entities/profession'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'
import { gold } from './gold'
import { RecipeIcon, RecipeItemIcon } from './price'
import { recipeComparison } from './recipeComparison'
import { PROFESSIONS } from './recipeNavigation'
import { conversionSource, recipeDisplayName } from './recipePresentation'

export type RecipeSelection = {
  key: string
  group: number | 'favorites'
}

type RecipeTooltip = {
  handle: ReturnType<typeof Tooltip.createHandle<string>>
  id: string
  activeTriggerId: string | undefined
}

const TILE =
  'focus-ring-inset relative flex h-16 w-full cursor-pointer items-center justify-center rounded-control border border-line bg-canvas p-0 pt-1 hover:bg-control-hover aria-pressed:border-signal aria-pressed:bg-inset aria-pressed:shadow-selected'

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
    <ul
      role="list"
      aria-label={group === 'favorites' ? '즐겨찾기 제작법' : `Lv. ${group} 제작법`}
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2 px-1 py-2"
    >
      {recipes.map((recipe) => {
        const key = recipe.recipeKey
        const name = recipeDisplayName(recipe, items)
        const favorite = favorites.has(key)
        const selected = selectedKey === key
        const source = conversionSource(recipe, items)
        const triggerId = tooltip !== undefined ? `${tooltip.id}-${group}-${key}` : undefined

        function select(event: MouseEvent<HTMLButtonElement>) {
          onSelect({ key, group }, event.currentTarget)
        }

        function toggleFavorite() {
          onToggleFavorite(key)
        }

        const button = (
          <button
            ref={selected ? selectedButtonRef : undefined}
            type="button"
            aria-label={name}
            aria-pressed={selected}
            data-recipe-key={key}
            aria-haspopup={tooltip === undefined ? 'dialog' : undefined}
            className={TILE}
            onClick={select}
          >
            <RecipeIcon recipe={recipe} items={items} />
            {source && (
              <span className="absolute bottom-1 left-1">
                <RecipeItemIcon item={source} size="sm" />
              </span>
            )}
          </button>
        )

        return (
          <li key={key} className="relative min-w-0">
            {tooltip !== undefined ? (
              <Tooltip.Trigger
                id={triggerId}
                handle={tooltip.handle}
                payload={key}
                delay={0}
                render={button}
                aria-describedby={tooltip.activeTriggerId === triggerId ? tooltip.id : undefined}
              />
            ) : (
              button
            )}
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
    </ul>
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
  const { purchaseCost, label, amount } = recipeComparison(cost)
  const summary = amount !== null ? `${label} ${amount} 절약` : label

  return (
    <Tooltip.Popup id={id} role="tooltip" side="right">
      <div className="flex w-[13rem] flex-col gap-1 p-1 whitespace-normal">
        <strong>{recipeDisplayName(recipe, items)}</strong>
        <span className="text-xs text-fg-muted">
          {PROFESSIONS[recipe.profession]}, Lv. {recipe.requiredLevel}, 1회 기준
        </span>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-line pt-1 tabular-nums">
          <dt>{recipe.kind === 'enchant_scroll' ? '보주 제작비' : '제작비'}</dt>
          <dd className="m-0 text-right">{gold(cost.craftCost)}</dd>
          <dt>{recipe.kind === 'enchant_scroll' ? '보주 판매가' : '구매비'}</dt>
          <dd className="m-0 text-right">{gold(purchaseCost)}</dd>
        </dl>
        {recipe.kind === 'craft' && <strong>{summary}</strong>}
      </div>
    </Tooltip.Popup>
  )
}
