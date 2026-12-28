import type { ProfessionCatalogRecipe, ProfessionsCatalog } from '@dfragon/lib/professions'

export function indexCrafts(catalog: ProfessionsCatalog) {
  const crafts = new Map<string, ProfessionCatalogRecipe[]>()

  for (const recipe of catalog.recipes) {
    if (recipe.kind !== 'craft' || !recipe.output) {
      continue
    }

    const key = recipe.output.itemKey
    const choices = crafts.get(key) ?? []
    choices.push(recipe)
    crafts.set(key, choices)
  }

  function materialCrafts(itemKey: string) {
    const choices = crafts.get(itemKey)

    if (!choices || catalog.items[itemKey].name.endsWith(' 큐브 조각')) {
      return []
    }

    return choices
  }

  return { catalog, crafts, materialCrafts }
}

export type RecipeIndex = ReturnType<typeof indexCrafts>

export function priceItemKeys(
  { catalog, materialCrafts }: RecipeIndex,
  recipes: ProfessionCatalogRecipe[]
) {
  if (!recipes.length) {
    return []
  }

  const keys = new Set([catalog.constants.colorlessCubeItemKey])
  const visitedItemKeys = new Set<string>()

  function visit(recipe: ProfessionCatalogRecipe) {
    if (recipe.output) {
      keys.add(recipe.output.itemKey)
    }

    for (const { itemKey } of [...recipe.materials, ...recipe.beadMaterials]) {
      if (visitedItemKeys.has(itemKey)) {
        continue
      }

      visitedItemKeys.add(itemKey)
      keys.add(itemKey)
      materialCrafts(itemKey).forEach(visit)
    }
  }

  recipes.forEach(visit)

  return [...keys].filter((key) => {
    const item = catalog.items[key]

    return item.tradeable && item.neopleItemId !== null
  })
}
