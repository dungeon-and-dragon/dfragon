import {
  PROFESSION_KINDS,
  type ProfessionCatalogRecipe,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import { Button, ChevronRightIcon, StatusChip } from '@dfragon/ui'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import {
  type CraftOptions,
  indexCrafts,
  priceItemKeys,
  recordRecipeView,
  useProfessionCatalog,
  useProfessionPrices
} from '#entities/profession'
import { StateMessage } from '#shared/ui/StateMessage'
import { parseProfessionSearch, PROFESSION_PATHS } from './professionLocation'
import { ProfessionDetailsList, ProfessionsBrowse } from './ProfessionsBrowse'
import { ProfessionToolbar } from './ProfessionToolbar'
import { RecipeDetails } from './RecipeDetails'
import { PROFESSIONS } from './recipeNavigation'
import { useCraftOverrides } from './useCraftOverrides'
import { useFavoriteRecipes } from './useFavoriteRecipes'

const POPULAR_RECIPE_LIMIT = 9
const TRAILING_SLASH = /\/$/

export function ProfessionsPage() {
  const query = useProfessionCatalog()

  if (query.isPending) {
    return <StateMessage kind="pending">제작법 조회 중</StateMessage>
  }

  if (query.isError) {
    return <StateMessage kind="error">제작법을 받지 못했습니다.</StateMessage>
  }

  return <Calculator {...query.data} />
}

function Calculator({
  catalog,
  recipeKeys,
  popularRecipeKeys
}: {
  catalog: ProfessionsCatalog
  recipeKeys: string[]
  popularRecipeKeys: string[]
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [browseSearch, setBrowseSearch] = useState<{ key?: string; value: string }>()
  const historyKey = location.state.__TSR_key
  const pathname = location.pathname.replace(TRAILING_SLASH, '')
  const profession = PROFESSION_KINDS.find((kind) => PROFESSION_PATHS[kind] === pathname)
  const { recipe: selectedKey, recipes: recipeList } = parseProfessionSearch(location.search)
  const { craftOverridesByItemKey, saveOverrides } = useCraftOverrides()
  const { favorites, toggleFavorite } = useFavoriteRecipes()
  const [useSpecialtyEquipment, setEquipment] = useState(false)
  const [useAbelloExchange, setExchange] = useState(false)
  const [edits, setEdits] = useState<Record<string, Partial<CraftOptions>>>({})
  const index = useMemo(() => indexCrafts(catalog), [catalog])
  const shownRecipeKeys = useMemo(() => new Set(recipeKeys), [recipeKeys])
  const visibleRecipes = useMemo(
    () => catalog.recipes.filter(({ recipeKey }) => shownRecipeKeys.has(recipeKey)),
    [catalog, shownRecipeKeys]
  )

  const recipesByKey = useMemo(
    () => new Map(visibleRecipes.map((recipe) => [recipe.recipeKey, recipe])),
    [visibleRecipes]
  )

  const candidate = selectedKey ? recipesByKey.get(selectedKey) : undefined
  const selected = candidate?.profession === profession ? candidate : undefined
  const keys = useMemo(() => priceItemKeys(index, selected ? [selected] : []), [index, selected])
  const { prices, failed, error, loading, retry } = useProfessionPrices(keys)
  const recipes = profession
    ? visibleRecipes.filter((recipe) => recipe.profession === profession)
    : visibleRecipes

  const popular = popularRecipeKeys
    .flatMap((recipeKey) => {
      const recipe = recipesByKey.get(recipeKey)

      if (recipe && (!profession || recipe.profession === profession)) {
        return [recipe]
      }

      return []
    })
    .slice(0, POPULAR_RECIPE_LIMIT)

  function changeSearch(value: string) {
    setBrowseSearch({ key: historyKey, value })
  }

  function openRecipe(recipe: ProfessionCatalogRecipe) {
    if (recipe.recipeKey === selected?.recipeKey) {
      return
    }

    recordRecipeView(recipe.recipeKey)
    navigate({
      to: PROFESSION_PATHS[recipe.profession],
      search: { recipe: recipe.recipeKey }
    })
  }

  function updateSelectedRecipe({
    craftOverridesByItemKey: choices,
    ...patch
  }: Partial<CraftOptions>) {
    if (selected === undefined) {
      return
    }

    const { recipeKey } = selected

    if (choices) {
      saveOverrides(choices)
    }

    if (Object.keys(patch).length === 0) {
      return
    }

    setEdits((current) => ({ ...current, [recipeKey]: { ...current[recipeKey], ...patch } }))
  }

  function toggleSelectedFavorite() {
    if (selected) {
      toggleFavorite(selected.recipeKey)
    }
  }

  const browseProps = { items: catalog.items, recipes, popular, onOpen: openRecipe }

  return (
    <>
      {profession && <ProfessionToolbar profession={profession} />}
      {selected ? (
        <div className="grid min-[1080px]:grid-cols-[14rem_minmax(0,1fr)]">
          <ProfessionDetailsList
            key={selected.profession}
            profession={selected.profession}
            selected={selected}
            {...browseProps}
          />
          <div className="min-w-0">
            <h1 className="sr-only">{PROFESSIONS[selected.profession]} 제작 비용 비교</h1>
            <div className="flex justify-end px-4 pt-3 min-[1080px]:hidden">
              <Link
                to={PROFESSION_PATHS[selected.profession]}
                search={{ recipes: 'all' }}
                className="btn btn-ghost btn-sm no-underline"
              >
                다른 물품 찾기
                <ChevronRightIcon />
              </Link>
            </div>
            {loading && (
              <div className="px-4 py-2">
                <StatusChip tone="neutral" role="status" busy>
                  시세 조회 중
                </StatusChip>
              </div>
            )}
            {error && (
              <div className="flex items-center gap-2 px-4 py-2">
                <StatusChip tone="danger" role="status">
                  시세 조회 실패
                </StatusChip>
                <Button size="sm" onClick={retry}>
                  다시 조회
                </Button>
              </div>
            )}
            {keys.some((key) => prices[key]?.status === 'unavailable') && (
              <div className="px-4 py-2">
                <StatusChip tone="warning" role="status">
                  일부 시세 조회 실패
                </StatusChip>
              </div>
            )}
            <RecipeDetails
              key={selected.recipeKey}
              recipe={selected}
              navigation={{ index, shownRecipeKeys, openRecipe }}
              options={{
                prices,
                useSpecialtyEquipment,
                useAbelloExchange,
                craftOverridesByItemKey,
                ...edits[selected.recipeKey]
              }}
              update={updateSelectedRecipe}
              failed={failed}
              favorite={favorites.has(selected.recipeKey)}
              onToggleFavorite={toggleSelectedFavorite}
              onEquipmentChange={setEquipment}
              onExchangeChange={setExchange}
            />
          </div>
        </div>
      ) : (
        <ProfessionsBrowse
          search={browseSearch && browseSearch.key === historyKey ? browseSearch.value : ''}
          onSearch={changeSearch}
          profession={profession}
          directory={recipeList === 'all' && profession !== undefined}
          favorites={favorites}
          {...browseProps}
        />
      )}
    </>
  )
}
