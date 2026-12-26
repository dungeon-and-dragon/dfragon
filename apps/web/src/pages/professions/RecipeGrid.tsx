import type { ProfessionCatalogRecipe, ProfessionsCatalog } from '@dfragon/lib/professions'
import { Tooltip } from '@dfragon/ui'
import type { MouseEvent, Ref } from 'react'
import type { RecipeCost } from '#entities/profession'
import { FavoriteStarButton } from '#shared/ui/FavoriteStarButton'
import { RecipeIcon, RecipeItemIcon } from './price'
import { RecipeComparisonMetrics } from './RecipeCostSummary'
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
  return (
    <div
      id={id}
      role="tooltip"
      className="tooltip-card grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 overflow-hidden px-2"
    >
      <div>
        <strong className="line-clamp-2 leading-[15px] wrap-anywhere">
          {recipeDisplayName(recipe, items)}
        </strong>
        <span className="block truncate text-fg-muted">
          {PROFESSIONS[recipe.profession]}, Lv. {recipe.requiredLevel}, 1회 기준
        </span>
      </div>
      <dl className="m-0 grid gap-1 [&_dd]:text-right [&_dt]:shrink-0">
        <RecipeComparisonMetrics
          result={cost}
          inline
          enchantScroll={recipe.kind === 'enchant_scroll'}
        />
      </dl>
    </div>
  )
}
