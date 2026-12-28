import {
  PROFESSION_KINDS,
  type ProfessionCatalogItem,
  type ProfessionCatalogRecipe,
  type ProfessionKind,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import { ChevronRightIcon, EnchantStatusIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { RecipeSearch } from '#shared/ui/RecipeSearch'
import { StateMessage } from '#shared/ui/StateMessage'
import { ProfessionIcon } from './price'
import { PROFESSION_PATHS } from './professionLocation'
import { ProfessionEmblem, ProfessionFlask, PROFESSIONS_TITLE } from './ProfessionToolbar'
import { PROFESSIONS } from './recipeNavigation'
import { conversionSource, recipeDisplayName } from './recipePresentation'

type CatalogItems = ProfessionsCatalog['items']

const SEARCH_LABEL = '물품 또는 재료 검색'
const GRID = 'm-0 grid list-none gap-2 p-0 min-[980px]:grid-cols-3'
const HEADING = 'm-0 text-base font-semibold'
const CHOICE =
  'focus-ring-inset flex w-full min-w-0 cursor-pointer items-center rounded-control border-0 bg-transparent p-2 text-left font-medium text-fg hover:bg-surface'

type BrowseProps = {
  items: CatalogItems
  recipes: ProfessionCatalogRecipe[]
  popular: ProfessionCatalogRecipe[]
  onOpen: (recipe: ProfessionCatalogRecipe) => void
}

function searchRecipes(recipes: ProfessionCatalogRecipe[], items: CatalogItems, search: string) {
  const query = search.toLowerCase()

  return recipes.filter(
    (recipe) =>
      recipeDisplayName(recipe, items).toLowerCase().includes(query) ||
      recipe.name.toLowerCase().includes(query) ||
      [...recipe.materials, ...recipe.beadMaterials].some(({ itemKey }) =>
        items[itemKey]?.name.toLowerCase().includes(query)
      )
  )
}

function BrowseItemIcon({
  item,
  small = false
}: {
  item?: ProfessionCatalogItem
  small?: boolean
}) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center" aria-hidden="true">
      <ProfessionIcon item={item} size={small ? 'sm' : 'md'} />
    </span>
  )
}

function RecipeChoice({
  recipe,
  items,
  onOpen,
  layout,
  rank,
  metadata,
  selected
}: Pick<BrowseProps, 'items' | 'onOpen'> & {
  recipe: ProfessionCatalogRecipe
  layout?: 'sidebar' | 'levels' | 'popular'
  rank?: number
  metadata?: string
  selected?: boolean
}) {
  const name = recipeDisplayName(recipe, items)
  const output = recipe.output ? items[recipe.output.itemKey] : undefined
  const icon = conversionSource(recipe, items) ?? output
  const materialsId = useId()
  const popular = layout === 'popular'
  const sidebar = layout === 'sidebar'

  function open() {
    onOpen(recipe)
  }

  return (
    <button
      type="button"
      aria-label={name}
      aria-describedby={popular ? materialsId : undefined}
      aria-pressed={selected}
      onClick={open}
      className={`${CHOICE} ${popular ? 'py-3' : ''} ${layout === 'levels' || sidebar ? 'gap-2' : 'gap-3'} aria-pressed:bg-inset aria-pressed:font-semibold aria-pressed:text-signal`}
    >
      {rank !== undefined && (
        <span className="w-4 shrink-0 text-center font-semibold tabular-nums text-signal">
          {rank}
        </span>
      )}
      {recipe.kind === 'enchant_scroll' ? (
        <EnchantStatusIcon className="size-icon-lg shrink-0 text-signal" aria-hidden="true" />
      ) : (
        <BrowseItemIcon item={icon} small={sidebar} />
      )}
      <span
        className={`min-w-0 flex-1 wrap-anywhere ${popular ? 'flex flex-col gap-1 font-semibold' : ''}`}
      >
        {name}
        {popular && (
          <span className="text-xs font-normal text-fg-muted">Lv. {recipe.requiredLevel}</span>
        )}
      </span>
      {metadata !== undefined && <span className="shrink-0 text-xs text-fg-muted">{metadata}</span>}
      {popular && (
        <>
          <span
            id={materialsId}
            className="flex max-w-[45%] flex-wrap justify-end gap-2 tabular-nums text-xs text-fg-muted"
          >
            {recipe.materials.map(({ itemKey, quantity }) => {
              const item = items[itemKey]

              return (
                <span
                  key={itemKey}
                  className="flex min-w-0 items-center gap-1 [&:has(img)>span:nth-child(2)]:sr-only [&:not(:has(img))>span:first-child]:hidden"
                  title={item.name}
                >
                  <BrowseItemIcon item={item} small />
                  <span className="wrap-anywhere">{item.name}</span>
                  <span className="shrink-0">×{quantity}</span>
                </span>
              )
            })}
          </span>
          <ChevronRightIcon className="size-icon-sm shrink-0 text-fg-muted" />
        </>
      )}
    </button>
  )
}

function RecipeChoices({
  recipes,
  items,
  onOpen,
  showProfession
}: Pick<BrowseProps, 'recipes' | 'items' | 'onOpen'> & { showProfession: boolean }) {
  return (
    <ul role="list" className={`${GRID} mt-3`}>
      {recipes.map((recipe) => (
        <li key={recipe.recipeKey} className="min-w-0">
          <RecipeChoice
            recipe={recipe}
            items={items}
            onOpen={onOpen}
            metadata={
              showProfession ? PROFESSIONS[recipe.profession] : `Lv. ${recipe.requiredLevel}`
            }
          />
        </li>
      ))}
    </ul>
  )
}

function RecipesByLevel({
  recipes,
  items,
  onOpen
}: Pick<BrowseProps, 'recipes' | 'items' | 'onOpen'>) {
  const grouped = Map.groupBy(recipes, ({ requiredLevel }) => requiredLevel)
  const levels = [...grouped].sort(([left], [right]) => left - right)

  return (
    <section aria-label="레벨별 물품" className="flex flex-col gap-4">
      {levels.map(([level, group]) => (
        <div
          key={level}
          className="grid gap-2 border-0 border-t border-solid border-line pt-3 md:grid-cols-[5rem_minmax(0,1fr)]"
        >
          <h2 className="m-0 py-2 text-sm font-semibold text-fg-muted">Lv. {level}</h2>
          <ul
            role="list"
            aria-label={`Lv. ${level} 제작법`}
            className="m-0 grid list-none gap-1 p-0 md:grid-cols-3"
          >
            {group.map((recipe) => (
              <li key={recipe.recipeKey} className="min-w-0">
                <RecipeChoice recipe={recipe} items={items} onOpen={onOpen} layout="levels" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function PopularRecipes({
  popular,
  items,
  onOpen,
  showProfession
}: Pick<BrowseProps, 'popular' | 'items' | 'onOpen'> & { showProfession: boolean }) {
  const layout = showProfession ? GRID : 'm-0 grid list-none gap-x-6 p-0 min-[1170px]:grid-cols-2'

  return (
    <section aria-label="많이 찾는 물품">
      <div className="flex items-center gap-2">
        <h2 className={HEADING}>많이 찾는 물품</h2>
        <span className="text-xs text-fg-muted">최근 7일</span>
      </div>
      <ul role="list" className={`${layout} mt-3`}>
        {popular.map((recipe, position) => (
          <li key={recipe.recipeKey} className="min-w-0">
            <RecipeChoice
              recipe={recipe}
              items={items}
              onOpen={onOpen}
              rank={position + 1}
              layout={showProfession ? undefined : 'popular'}
              metadata={showProfession ? PROFESSIONS[recipe.profession] : undefined}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProfessionCards() {
  return (
    <ul role="list" className={GRID}>
      {PROFESSION_KINDS.map((kind) => (
        <li key={kind}>
          <Link
            to={PROFESSION_PATHS[kind]}
            search={{}}
            className="focus-ring-inset flex items-center gap-3 rounded-control bg-surface px-4 py-3 text-base font-semibold text-fg no-underline hover:bg-inset md:py-4"
          >
            <ProfessionEmblem kind={kind} large />
            <span className="flex-1">{PROFESSIONS[kind]}</span>
            <ChevronRightIcon className="size-icon-md text-fg-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ProfessionsBrowse({
  profession,
  directory,
  search,
  onSearch,
  favorites,
  recipes,
  popular,
  items,
  onOpen
}: BrowseProps & {
  profession: ProfessionKind | undefined
  directory: boolean
  search: string
  onSearch: (value: string) => void
  favorites: ReadonlySet<string>
}) {
  const query = search.trim()
  const home = profession === undefined
  const saved = recipes.filter(({ recipeKey }) => favorites.has(recipeKey))
  const hasPicks = saved.length > 0 || popular.length > 0
  const picksLabel = popular.length > 0 ? '많이 찾는 물품' : '즐겨찾기'
  const showLevels = directory || (!home && !hasPicks)

  return (
    <div className="mx-auto flex max-w-[58rem] flex-col gap-6 p-4 md:gap-8 md:px-8 md:py-12">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="m-0 flex items-center gap-2 text-xl font-semibold">
            {home ? <ProfessionFlask /> : <ProfessionEmblem kind={profession} />}
            {home ? PROFESSIONS_TITLE : PROFESSIONS[profession]}
          </h1>
          {!home && hasPicks && (
            <Link
              to={PROFESSION_PATHS[profession]}
              search={directory ? {} : { recipes: 'all' }}
              className="btn btn-ghost btn-sm no-underline"
            >
              {directory ? picksLabel : '전체 물품'}
              <ChevronRightIcon />
            </Link>
          )}
        </div>
        <RecipeSearch
          label={SEARCH_LABEL}
          placeholder={
            home ? '물품 또는 재료 이름 검색' : `${PROFESSIONS[profession]} ${SEARCH_LABEL}`
          }
          value={search}
          onChange={onSearch}
          size="lg"
        />
      </div>
      {query ? (
        <SearchResults
          recipes={searchRecipes(recipes, items, query)}
          items={items}
          onOpen={onOpen}
          home={home}
        />
      ) : (
        <>
          {home && <ProfessionCards />}
          {recipes.length === 0 && (
            <StateMessage kind="empty">등록된 제작법이 없습니다.</StateMessage>
          )}
          {showLevels ? (
            recipes.length > 0 && <RecipesByLevel recipes={recipes} items={items} onOpen={onOpen} />
          ) : (
            <>
              {saved.length > 0 && (
                <section aria-label="즐겨찾기">
                  <h2 className={HEADING}>즐겨찾기</h2>
                  <RecipeChoices
                    recipes={saved}
                    items={items}
                    onOpen={onOpen}
                    showProfession={home}
                  />
                </section>
              )}
              {popular.length > 0 && (
                <PopularRecipes
                  popular={popular}
                  items={items}
                  onOpen={onOpen}
                  showProfession={home}
                />
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

function SearchResults({
  recipes,
  items,
  onOpen,
  home
}: Pick<BrowseProps, 'recipes' | 'items' | 'onOpen'> & { home: boolean }) {
  if (recipes.length === 0) {
    return <StateMessage kind="empty">검색 결과가 없습니다.</StateMessage>
  }

  return (
    <section aria-label="검색 결과">
      <h2 className={HEADING}>검색 결과 {recipes.length}개</h2>
      <RecipeChoices recipes={recipes} items={items} onOpen={onOpen} showProfession={home} />
    </section>
  )
}

function revealSelectedRecipe(option: HTMLLIElement | null) {
  const list = option?.parentElement

  if (!option || !list || list.clientHeight === 0) {
    return
  }

  const top = option.offsetTop
  const bottom = top + option.offsetHeight

  if (top < list.scrollTop) {
    list.scrollTop = top
  } else if (bottom > list.scrollTop + list.clientHeight) {
    list.scrollTop = bottom - list.clientHeight
  }
}

export function ProfessionDetailsList({
  profession,
  selected,
  recipes,
  popular,
  items,
  onOpen
}: BrowseProps & {
  profession: ProfessionKind
  selected: ProfessionCatalogRecipe
}) {
  const [search, setSearch] = useState('')
  const query = search.trim()
  const ranked = new Set(popular.map(({ recipeKey }) => recipeKey))
  const matches = query
    ? searchRecipes(recipes, items, query)
    : [...popular, ...recipes.filter(({ recipeKey }) => !ranked.has(recipeKey))]

  return (
    <aside className="hidden min-w-0 border-0 border-r border-solid border-line p-3 min-[1080px]:block">
      <RecipeSearch
        className="mb-4"
        label={SEARCH_LABEL}
        placeholder={SEARCH_LABEL}
        value={search}
        onChange={setSearch}
      />
      <div className="mb-2 flex items-center justify-between px-1 text-xs text-fg-muted">
        <span>{query ? '검색 결과' : '물품 목록'}</span>
        <Link
          to={PROFESSION_PATHS[profession]}
          search={{ recipes: 'all' }}
          className="focus-ring rounded-control text-xs text-signal no-underline hover:underline"
        >
          전체 보기
        </Link>
      </div>
      {matches.length > 0 ? (
        <ul
          role="list"
          className="relative m-0 flex max-h-[30rem] list-none flex-col gap-1 overflow-auto p-0"
        >
          {matches.map((recipe) => (
            <li
              key={recipe.recipeKey}
              ref={recipe.recipeKey === selected.recipeKey ? revealSelectedRecipe : undefined}
            >
              <RecipeChoice
                recipe={recipe}
                items={items}
                onOpen={onOpen}
                selected={recipe.recipeKey === selected.recipeKey}
                layout="sidebar"
              />
            </li>
          ))}
        </ul>
      ) : (
        <StateMessage kind="empty">검색 결과가 없습니다.</StateMessage>
      )}
    </aside>
  )
}
