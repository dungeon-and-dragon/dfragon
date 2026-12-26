import type { ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import type { RecipeIndex } from '#entities/profession'

export const PROFESSIONS = {
  alchemist: '연금술사',
  doll_controller: '인형사',
  enchanter: '마법부여가'
}

export type RecipeNavigation = {
  index: RecipeIndex
  shownRecipeKeys: ReadonlySet<string>
  openRecipe: (target: ProfessionCatalogRecipe) => void
}

export function materialRecipe({ index, shownRecipeKeys }: RecipeNavigation, itemKey: string) {
  const choices = index.crafts
    .get(itemKey)
    ?.filter((recipe) => shownRecipeKeys.has(recipe.recipeKey))

  const craft = choices?.find((recipe) => recipe.category === 'craft')

  if (craft) {
    return craft
  }

  return choices?.[0]
}
