import type { ProfessionCatalogRecipe } from '@dfragon/lib/professions'
import { ChevronDownIcon, ChevronUpIcon, StatusChip, useDataTable } from '@dfragon/ui'
import { Fragment, type Ref } from 'react'
import type { CraftOptions, RecipeCost } from '#entities/profession'
import { gold } from './gold'
import { MarketPrice, ProfessionIcon } from './price'
import { RecipeDetails } from './RecipeDetails'
import type { RecipeNavigation } from './recipeNavigation'

type Row = {
  recipe: ProfessionCatalogRecipe
  cost: RecipeCost
  options: CraftOptions
  update: (patch: Partial<CraftOptions>) => void
}

function Recommendation({ savings }: { savings: number | null }) {
  if (savings === null) {
    return <StatusChip tone="neutral">시세 미확인</StatusChip>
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
  selectedRowRef
}: {
  rows: Row[]
  navigation: RecipeNavigation
  failed: string[]
  selected: string | undefined
  onSelect: (key: string | undefined) => void
  selectedRowRef: Ref<HTMLTableRowElement>
}) {
  const { items } = navigation.index.catalog
  const table = useDataTable({
    data: rows,
    getRowId: ({ recipe }) => recipe.recipeKey,
    columns: [
      {
        id: 'name',
        header: <th scope="col">제작법</th>,
        cell: ({ recipe, cost, options }) => {
          const expanded = selected === recipe.recipeKey

          function toggle() {
            onSelect(expanded ? undefined : recipe.recipeKey)
          }

          const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon

          return (
            <th scope="row" className="text-left">
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={recipe.name}
                className="focus-ring-inset flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-sans text-sm font-semibold text-fg"
                onClick={toggle}
              >
                <Chevron className="size-icon-sm shrink-0" />
                <ProfessionIcon item={recipe.output ? items[recipe.output.itemKey] : undefined} />
                <span className="flex min-w-0 flex-col gap-1 whitespace-normal">
                  {recipe.name}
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
              '—'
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
            <div className="mt-1 md:hidden">
              <Recommendation savings={cost.savings} />
            </div>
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
      }
    ]
  })

  return (
    <div className="table-scroll">
      <table className="table" aria-label="전문직업 제작법">
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map(({ id, cells, original }) => (
            <Fragment key={id}>
              <tr
                ref={selected === id ? selectedRowRef : undefined}
                aria-selected={selected === id}
              >
                {cells}
              </tr>
              {selected === id && (
                <tr>
                  <td colSpan={6} className="whitespace-normal bg-surface">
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
    </div>
  )
}
