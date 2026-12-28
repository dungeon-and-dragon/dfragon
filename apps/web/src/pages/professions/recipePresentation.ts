import type {
  ProfessionCatalogItem,
  ProfessionCatalogRecipe,
  ProfessionsCatalog
} from '@dfragon/lib/professions'
import { itemRarityOfGrade, rarityTextClasses } from '#entities/character'

type CatalogItems = ProfessionsCatalog['items']

export function professionItemNameClass(item: ProfessionCatalogItem | undefined) {
  return rarityTextClasses[itemRarityOfGrade(item?.rarity ?? null) ?? 'unknown']
}

export function conversionSource(recipe: ProfessionCatalogRecipe, items: CatalogItems) {
  if (recipe.category !== 'conversion' || !recipe.name.includes('변환')) {
    return undefined
  }

  const material = recipe.materials[0]

  if (material === undefined) {
    return undefined
  }

  return items[material.itemKey]
}

export function recipeDisplayName(recipe: ProfessionCatalogRecipe, items: CatalogItems) {
  if (recipe.category === 'craft' && recipe.output) {
    return items[recipe.output.itemKey].name
  }

  const source = conversionSource(recipe, items)

  if (source && !recipe.name.includes(source.name)) {
    return `${source.name} → ${recipe.name}`
  }

  return recipe.name
}
