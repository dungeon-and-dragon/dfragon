import { formatNumber } from '@dfragon/lib/number-format'
import {
  PROFESSION_KINDS,
  type ProfessionCatalogItem,
  type ProfessionCatalogRecipe,
  type ProfessionKind,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import { ChevronRightIcon, EnchantStatusIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { RecipeSearch } from '#shared/ui/RecipeSearch'
import { StateMessage } from '#shared/ui/StateMessage'
import { ProfessionIcon } from './price'
import { ProfessionItemTooltip } from './ProfessionItemTooltip'
import { PROFESSION_PATHS } from './professionLocation'
import { ProfessionEmblem, ProfessionFlask, PROFESSIONS_TITLE } from './ProfessionToolbar'
import { PROFESSIONS } from './recipeNavigation'
import { RecipeName } from './RecipeName'
import { conversionSource, professionItemNameClass, recipeDisplayName } from './recipePresentation'

type CatalogItems = ProfessionsCatalog['items']

const SEARCH_LABEL = '물품 또는 재료 검색'
const GRID = 'm-0 grid list-none gap-2 p-0 min-[980px]:grid-cols-3'
const HEADING = 'm-0 text-base font-semibold'
const CHOICE =
  'focus-ring-inset flex w-full min-w-0 cursor-pointer items-center rounded-control border-0 bg-transparent p-2 text-left font-medium text-fg transition-colors hover:bg-surface'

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
  const source = conversionSource(recipe, items)
  const popular = layout === 'popular'
  const sidebar = layout === 'sidebar'
  const icon = <BrowseItemIcon item={source ?? output} small={sidebar} />
  const itemIcon = source ? (
    <ProfessionItemTooltip item={source} disableTouch>
      <span className={popular ? 'relative z-raised inline-flex shrink-0' : 'inline-flex shrink-0'}>
        {icon}
      </span>
    </ProfessionItemTooltip>
  ) : (
    icon
  )
  const materialNames = popular
    ? recipe.materials.map(
        ({ itemKey, quantity }) => `${items[itemKey].name} ×${formatNumber(quantity)}`
      )
    : []

  function open() {
    onOpen(recipe)
  }

  const choice = (
    <ProfessionItemTooltip item={output} disableTouch>
      <button
        type="button"
        aria-label={name}
        aria-description={materialNames.length > 0 ? materialNames.join(', ') : undefined}
        aria-pressed={selected}
        onClick={open}
        className={`${CHOICE} ${popular ? 'py-3 after:absolute after:inset-0' : ''} ${layout === 'levels' || sidebar ? 'gap-2' : 'gap-3'} aria-pressed:bg-inset aria-pressed:font-semibold`}
      >
        {rank !== undefined && (
          <span className="w-4 shrink-0 text-center font-semibold tabular-nums text-signal">
            {formatNumber(rank)}
          </span>
        )}
        {recipe.kind === 'enchant_scroll' ? (
          <EnchantStatusIcon className="size-icon-lg shrink-0 text-signal" aria-hidden="true" />
        ) : (
          itemIcon
        )}
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className={popular ? 'relative z-raised font-semibold' : undefined}>
            <RecipeName recipe={recipe} items={items} actionable />
          </span>
          {popular && (
            <span className="mt-1 block text-xs font-normal text-fg-muted">
              Lv. {formatNumber(recipe.requiredLevel)}
            </span>
          )}
        </span>
        {metadata !== undefined && (
          <span className="shrink-0 text-xs text-fg-muted">{metadata}</span>
        )}
      </button>
    </ProfessionItemTooltip>
  )

  if (!popular) {
    return choice
  }

  return (
    <div className="relative flex items-center gap-2 rounded-control pr-2 transition-colors hover:bg-surface">
      {choice}
      <span className="pointer-events-none relative z-raised flex max-w-[45%] shrink-0 flex-wrap justify-end gap-2 text-xs tabular-nums text-fg-muted">
        {recipe.materials.map(({ itemKey, quantity }) => {
          const item = items[itemKey]

          return (
            <ProfessionItemTooltip key={itemKey} item={item} disableTouch>
              <button
                type="button"
                onClick={open}
                className="focus-ring-inset pointer-events-auto flex min-w-0 cursor-pointer items-center gap-1 rounded-control border-0 bg-transparent p-0 text-left text-inherit [&:has(img)>span:nth-child(2)]:sr-only [&:not(:has(img))>span:first-child]:hidden"
              >
                <BrowseItemIcon item={item} small />
                <span className={`wrap-anywhere ${professionItemNameClass(item)}`}>
                  {item.name}
                </span>
                <span className="shrink-0">×{formatNumber(quantity)}</span>
                <span className="sr-only"> ({name} 제작법으로 이동)</span>
              </button>
            </ProfessionItemTooltip>
          )
        })}
      </span>
      <ChevronRightIcon className="pointer-events-none size-icon-sm shrink-0 text-fg-muted" />
    </div>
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
              showProfession
                ? PROFESSIONS[recipe.profession]
                : `Lv. ${formatNumber(recipe.requiredLevel)}`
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
  onOpen,
  selectedKey
}: Pick<BrowseProps, 'recipes' | 'items' | 'onOpen'> & { selectedKey?: string }) {
  const grouped = Map.groupBy(recipes, ({ requiredLevel }) => requiredLevel)
  const levels = [...grouped].sort(([left], [right]) => left - right)
  const sidebar = selectedKey !== undefined
  const layout = sidebar ? 'sidebar' : 'levels'
  const sectionClass = sidebar
    ? 'relative h-0 min-h-[30rem] grow overflow-y-auto overscroll-y-contain'
    : 'flex flex-col gap-4'
  const groupClass = sidebar
    ? 'pb-2'
    : 'grid gap-2 border-0 border-t border-solid border-line pt-3 md:grid-cols-[5rem_minmax(0,1fr)]'
  const headingClass = sidebar
    ? 'sticky top-0 z-raised rounded-control bg-surface px-2 py-1 text-xs'
    : 'py-2 text-sm'

  return (
    <section aria-label="레벨별 물품" className={sectionClass}>
      {levels.map(([level, group]) => (
        <div key={level} className={groupClass}>
          <h2 className={`m-0 font-semibold text-fg-muted ${headingClass}`}>
            Lv. {formatNumber(level)}
          </h2>
          <ul
            role="list"
            aria-label={`Lv. ${formatNumber(level)} 제작법`}
            className={`m-0 grid list-none gap-1 p-0 ${sidebar ? 'pt-1' : 'md:grid-cols-3'}`}
          >
            {group.map((recipe) => {
              const selected = sidebar ? recipe.recipeKey === selectedKey : undefined

              return (
                <li
                  key={recipe.recipeKey}
                  className="min-w-0"
                  ref={selected ? revealSelectedRecipe : undefined}
                >
                  <RecipeChoice
                    recipe={recipe}
                    items={items}
                    onOpen={onOpen}
                    layout={layout}
                    selected={selected}
                  />
                </li>
              )
            })}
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
            className="focus-ring-inset flex items-center gap-3 rounded-control bg-surface px-4 py-3 text-base font-semibold text-fg no-underline transition-colors hover:bg-inset md:py-4"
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
  search,
  onSearch,
  favorites,
  recipes,
  popular,
  items,
  onOpen
}: BrowseProps & {
  profession: ProfessionKind | undefined
  search: string
  onSearch: (value: string) => void
  favorites: ReadonlySet<string>
}) {
  const query = search.trim()
  const home = profession === undefined
  const saved = recipes.filter(({ recipeKey }) => favorites.has(recipeKey))

  return (
    <div className="mx-auto flex max-w-[58rem] flex-col gap-6 p-4 md:gap-8 md:px-8 md:py-12">
      <div className="flex flex-col gap-4">
        <h1 className="m-0 flex items-center gap-2 text-xl font-semibold">
          {home ? <ProfessionFlask /> : <ProfessionEmblem kind={profession} />}
          {home ? PROFESSIONS_TITLE : PROFESSIONS[profession]}
        </h1>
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
          {saved.length > 0 && (
            <section aria-label="즐겨찾기">
              <h2 className={HEADING}>즐겨찾기</h2>
              <RecipeChoices recipes={saved} items={items} onOpen={onOpen} showProfession={home} />
            </section>
          )}
          {!home && recipes.length > 0 && (
            <RecipesByLevel recipes={recipes} items={items} onOpen={onOpen} />
          )}
          {popular.length > 0 && (
            <PopularRecipes popular={popular} items={items} onOpen={onOpen} showProfession={home} />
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
      <h2 className={HEADING}>검색 결과 {formatNumber(recipes.length)}개</h2>
      <RecipeChoices recipes={recipes} items={items} onOpen={onOpen} showProfession={home} />
    </section>
  )
}

function revealSelectedRecipe(option: HTMLLIElement | null) {
  const list = option?.offsetParent

  if (!option || !list || list.clientHeight === 0) {
    return
  }

  const group = option.parentElement
  const headingHeight = group?.previousElementSibling?.clientHeight ?? 0
  const top = option.offsetTop - headingHeight
  const bottom = option.offsetTop + option.offsetHeight

  if (top < list.scrollTop || bottom > list.scrollTop + list.clientHeight) {
    const groupTop = (group?.offsetTop ?? option.offsetTop) - headingHeight
    list.scrollTop = Math.max(groupTop, bottom - list.clientHeight)
  }
}

export function ProfessionDetailsList({
  profession,
  selected,
  recipes,
  items,
  onOpen
}: Omit<BrowseProps, 'popular'> & {
  profession: ProfessionKind
  selected: ProfessionCatalogRecipe
}) {
  const [search, setSearch] = useState('')
  const query = search.trim()
  const matches = query ? searchRecipes(recipes, items, query) : recipes

  return (
    <aside className="hidden min-w-0 flex-col border-0 border-r border-solid border-line p-3 min-[1080px]:flex">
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
          search={{}}
          className="focus-ring rounded-control text-xs text-signal underline decoration-transparent transition-colors hover:decoration-current"
        >
          전체 보기
        </Link>
      </div>
      {matches.length > 0 ? (
        <RecipesByLevel
          recipes={matches}
          items={items}
          onOpen={onOpen}
          selectedKey={selected.recipeKey}
        />
      ) : (
        <StateMessage kind="empty">검색 결과가 없습니다.</StateMessage>
      )}
    </aside>
  )
}
