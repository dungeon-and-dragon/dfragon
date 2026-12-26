import type { ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  IconButton,
  StatusChip,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { Fragment, type Ref } from 'react'
import type { CraftOptions, RecipeCost } from '#entities/profession'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { gold } from './gold'
import { MarketPrice, ProfessionIcon } from './price'
import { RecipeDetails } from './RecipeDetails'
import { PROFESSIONS, type RecipeNavigation } from './recipeNavigation'

export type RecipeSelection = {
  key: string
  group: number | 'favorites'
}

type Row = {
  recipe: ProfessionCatalogRecipe
  cost: RecipeCost
  options: CraftOptions
  update: (patch: Partial<CraftOptions>) => void
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M12 2 15.1 8.3 22 9.3 17 14.2 18.2 21 12 17.8 5.8 21 7 14.2 2 9.3 8.9 8.3Z"
      />
    </svg>
  )
}

function Recommendation({ savings }: { savings: number | null }) {
  if (savings === null) {
    return null
  }

  if (savings === 0) {
    return <StatusChip tone="neutral">동일 가격</StatusChip>
  }

  if (savings > 0) {
    return <StatusChip tone="success">직작 유리</StatusChip>
  }

  return <StatusChip tone="signal">구매 유리</StatusChip>
}

function profitClass(profit: number | null) {
  if (profit === null) {
    return 'text-fg-muted'
  }

  if (profit < 0) {
    return 'text-fg-danger'
  }

  return 'text-fg-success'
}

export function RecipeTable({
  rows,
  navigation,
  failed,
  selected,
  onSelect,
  favorites,
  onToggleFavorite,
  group,
  selectedRowRef
}: {
  rows: Row[]
  navigation: RecipeNavigation
  failed: string[]
  selected: RecipeSelection | undefined
  onSelect: (selection: RecipeSelection | undefined) => void
  favorites: ReadonlySet<string>
  onToggleFavorite: (key: string) => void
  group: RecipeSelection['group']
  selectedRowRef?: Ref<HTMLTableRowElement>
}) {
  const { items } = navigation.index.catalog
  const selectedKey = selected?.group === group ? selected.key : undefined
  const table = useDataTable({
    data: rows,
    getRowId: ({ recipe }) => recipe.recipeKey,
    columns: [
      {
        id: 'name',
        header: <th scope="col">제작법</th>,
        cell: ({ recipe, cost, options }) => {
          const expanded = selectedKey === recipe.recipeKey
          const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon

          function toggle() {
            onSelect(expanded ? undefined : { key: recipe.recipeKey, group })
          }

          return (
            <th scope="row" className="text-left">
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={recipe.name}
                className="focus-ring-inset flex w-full min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold text-fg"
                onClick={toggle}
              >
                <Chevron className="size-icon-sm shrink-0" />
                <ProfessionIcon item={recipe.output ? items[recipe.output.itemKey] : undefined} />
                <span className="flex min-w-0 flex-col gap-1 whitespace-normal">
                  {recipe.name}
                  {group === 'favorites' && (
                    <span className="text-xs font-normal text-fg-muted">
                      {PROFESSIONS[recipe.profession]}
                    </span>
                  )}
                  <span className="text-xs font-normal text-fg-muted md:hidden">
                    Lv. {recipe.requiredLevel}, 원가 {gold(cost.unitCost)}
                    {recipe.output && (
                      <span className="block md:hidden">
                        최저가{' '}
                        <MarketPrice
                          item={items[recipe.output.itemKey]}
                          price={options.prices[recipe.output.itemKey]}
                          failed={failed}
                        />
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </th>
          )
        }
      },
      {
        id: 'level',
        header: (
          <th scope="col" className="table-num max-md:hidden">
            필요 레벨
          </th>
        ),
        cell: ({ recipe }) => <td className="table-num max-md:hidden">{recipe.requiredLevel}</td>
      },
      {
        id: 'cost',
        header: (
          <th scope="col" className="table-num max-md:hidden">
            개당 제작 원가
          </th>
        ),
        cell: ({ cost }) => <td className="table-num max-md:hidden">{gold(cost.unitCost)}</td>
      },
      {
        id: 'price',
        header: (
          <th scope="col" className="table-num max-md:hidden">
            완제품 최저가
          </th>
        ),
        cell: ({ recipe, options }) => (
          <td className="table-num max-md:hidden">
            {recipe.output ? (
              <MarketPrice
                item={items[recipe.output.itemKey]}
                price={options.prices[recipe.output.itemKey]}
                failed={failed}
              />
            ) : (
              MISSING_VALUE
            )}
          </td>
        )
      },
      {
        id: 'profit',
        header: (
          <th scope="col" className="table-num">
            1회 순수익
          </th>
        ),
        cell: ({ cost }) => (
          <td className="table-num">
            <span className={profitClass(cost.profit)}>{gold(cost.profit)}</span>
            {cost.savings !== null && (
              <div className="mt-1 md:hidden">
                <Recommendation savings={cost.savings} />
              </div>
            )}
          </td>
        )
      },
      {
        id: 'recommendation',
        header: (
          <th scope="col" className="text-center max-md:hidden">
            추천
          </th>
        ),
        cell: ({ cost }) => (
          <td className="text-center max-md:hidden">
            <Recommendation savings={cost.savings} />
          </td>
        )
      },
      {
        id: 'favorite',
        header: (
          <th scope="col" className="w-[2.5rem] text-center">
            <span className="sr-only">즐겨찾기</span>
          </th>
        ),
        cell: ({ recipe }) => {
          const favorite = favorites.has(recipe.recipeKey)

          function toggleFavorite() {
            onToggleFavorite(recipe.recipeKey)
          }

          return (
            <td className="text-center">
              <IconButton
                type="button"
                size="sm"
                aria-label={`${recipe.name} 즐겨찾기 ${favorite ? '해제' : '추가'}`}
                pressed={favorite}
                data-pressed-indicator="icon"
                icon={<StarIcon filled={favorite} />}
                onClick={toggleFavorite}
              />
            </td>
          )
        }
      }
    ]
  })

  return (
    <TableScroll>
      <table
        className="table"
        aria-label={group === 'favorites' ? '즐겨찾기 제작법' : `Lv. ${group} 제작법`}
      >
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map(({ id, cells, original }) => (
            <Fragment key={id}>
              <tr
                ref={selectedKey === id ? selectedRowRef : undefined}
                aria-selected={selectedKey === id}
              >
                {cells}
              </tr>
              {selectedKey === id && (
                <tr>
                  <td colSpan={7} className="whitespace-normal bg-surface">
                    <RecipeDetails
                      recipe={original.recipe}
                      navigation={navigation}
                      options={original.options}
                      update={original.update}
                      failed={failed}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
