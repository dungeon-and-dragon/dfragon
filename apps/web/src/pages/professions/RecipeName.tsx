import type {
  ProfessionCatalogItem,
  ProfessionCatalogRecipe,
  ProfessionsCatalog
} from '@dfragon/lib/professions'
import { rarityTextClasses } from '#entities/character'
import { ProfessionItemTooltip } from './ProfessionItemTooltip'
import { conversionSource, professionItemNameClass, recipeDisplayName } from './recipePresentation'

function ConversionOutput({
  text,
  item
}: {
  text: string
  item: ProfessionCatalogItem | undefined
}) {
  const start = item ? text.indexOf(item.name) : -1

  if (!item || start === -1) {
    return text
  }

  return (
    <>
      {text.slice(0, start)}
      <span className={professionItemNameClass(item)}>{item.name}</span>
      {text.slice(start + item.name.length)}
    </>
  )
}

export function RecipeName({
  recipe,
  items,
  actionable = false
}: {
  recipe: ProfessionCatalogRecipe
  items: ProfessionsCatalog['items']
  actionable?: boolean
}) {
  const name = recipeDisplayName(recipe, items)
  const output = recipe.output ? items[recipe.output.itemKey] : undefined
  const source = conversionSource(recipe, items)

  if (!source) {
    const rarity = recipe.cardGrade
      ? rarityTextClasses[recipe.cardGrade]
      : professionItemNameClass(output)

    return <span className={rarity}>{name}</span>
  }

  const start = name.indexOf(source.name)

  return (
    <>
      <ConversionOutput text={name.slice(0, start)} item={output} />
      <ProfessionItemTooltip
        item={source}
        disableTouch={actionable}
        side={actionable ? 'right' : 'left'}
      >
        <span
          tabIndex={!actionable && source.neopleItemId ? 0 : undefined}
          className={`focus-ring-inset ${professionItemNameClass(source)}`}
        >
          {source.name}
        </span>
      </ProfessionItemTooltip>
      <ConversionOutput text={name.slice(start + source.name.length)} item={output} />
    </>
  )
}
