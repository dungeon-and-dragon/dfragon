import {
  PROFESSION_KINDS,
  type ProfessionCatalogRecipe,
  type ProfessionKind,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import {
  Button,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  IconButton,
  SearchIcon,
  StatusChip,
  Switch,
  Tabs,
  TextField,
  TextFieldInput,
  Tooltip
} from '@dfragon/ui'
import { type ChangeEvent, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  calculateRecipe,
  type CraftOptions,
  indexCrafts,
  priceItemKeys,
  useProfessionCatalog,
  useProfessionPrices
} from '#entities/profession'
import { BottomSheet } from '#shared/ui/BottomSheet'
import { StateMessage } from '#shared/ui/StateMessage'
import { RecipeDetails } from './RecipeDetails'
import { RecipeGrid, type RecipeSelection, RecipeSummary } from './RecipeGrid'
import { PROFESSIONS } from './recipeNavigation'
import { recipeDisplayName } from './recipePresentation'
import { useCraftOverrides } from './useCraftOverrides'
import { useFavoriteRecipes } from './useFavoriteRecipes'

const DETAIL_TITLE = '제작 비용 비교'
const NARROW_QUERY = '(width < 768px)'

function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW_QUERY)
  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

function isNarrowScreen() {
  return window.matchMedia(NARROW_QUERY).matches
}

function isServerNarrow() {
  return false
}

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
  recipeKeys
}: {
  catalog: ProfessionsCatalog
  recipeKeys: string[]
}) {
  const [profession, setProfession] = useState<ProfessionKind>('alchemist')
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState('')
  const [levelOverrides, setLevelOverrides] = useState<Record<number, boolean>>({})
  const [favoriteExpanded, setFavoriteExpanded] = useState(true)
  const [selected, setSelected] = useState<RecipeSelection>()
  const [sheetOpen, setSheetOpen] = useState(false)
  const isNarrow = useSyncExternalStore(subscribeNarrow, isNarrowScreen, isServerNarrow)

  if (sheetOpen && !isNarrow) {
    setSheetOpen(false)
  }

  const [tooltip] = useState(() => Tooltip.createHandle<string>())
  const tooltipId = useId()
  const [activeTriggerId, setActiveTriggerId] = useState<string>()
  const { craftOverridesByItemKey, saveOverrides } = useCraftOverrides()
  const { favorites, toggleFavorite } = useFavoriteRecipes()
  const searchInput = useRef<HTMLInputElement>(null)
  const favoriteSection = useRef<HTMLElement>(null)
  const selectedButton = useRef<HTMLButtonElement>(null)
  const scrollTarget = useRef<string | undefined>(undefined)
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

  const pricedRecipes = useMemo(
    () =>
      visibleRecipes.filter(
        (recipe) => recipe.profession === profession || favorites.has(recipe.recipeKey)
      ),
    [visibleRecipes, profession, favorites]
  )

  const keys = useMemo(() => priceItemKeys(index, pricedRecipes), [index, pricedRecipes])
  const { prices, failed, error, loading, retry } = useProfessionPrices(keys)
  const favoriteRecipes = pricedRecipes.filter(({ recipeKey }) => favorites.has(recipeKey))
  const professionRecipes = pricedRecipes.filter((recipe) => recipe.profession === profession)
  const levelChoices = [
    ...new Set(professionRecipes.map(({ requiredLevel }) => requiredLevel))
  ].sort((a, b) => a - b)

  const matches = professionRecipes.filter((recipe) => matchesFilters(recipe, search, levelFilter))
  const groups = Map.groupBy(matches, ({ requiredLevel }) => requiredLevel)
  const levels = [...groups].sort(([a], [b]) => a - b)
  const firstOpenGroup = levels.find(([level]) => levelOverrides[level] !== false)
  const firstRecipe = firstOpenGroup?.[1][0]
  const desktopDefault = firstRecipe
    ? { key: firstRecipe.recipeKey, group: firstRecipe.requiredLevel }
    : undefined

  const activeSelection = selected ?? (isNarrow ? undefined : desktopDefault)
  const selectedRecipe = activeSelection ? recipesByKey.get(activeSelection.key) : undefined

  function recipeOptions(recipeKey: string): CraftOptions {
    return {
      prices,
      useSpecialtyEquipment,
      useAbelloExchange,
      craftOverridesByItemKey,
      ...edits[recipeKey]
    }
  }

  function updateSelectedRecipe({
    craftOverridesByItemKey: choices,
    ...patch
  }: Partial<CraftOptions>) {
    if (selectedRecipe === undefined) {
      return
    }

    const { recipeKey } = selectedRecipe

    if (choices) {
      saveOverrides(choices)
    }

    if (Object.keys(patch).length === 0) {
      return
    }

    setEdits((current) => ({ ...current, [recipeKey]: { ...current[recipeKey], ...patch } }))
  }

  function matchesFilters(recipe: ProfessionCatalogRecipe, name: string, level: string) {
    return (
      (!level || String(recipe.requiredLevel) === level) &&
      recipeDisplayName(recipe, catalog.items).includes(name.trim())
    )
  }

  function clearFilteredSelection(name: string, level: string) {
    if (
      selectedRecipe !== undefined &&
      selected?.group !== 'favorites' &&
      !matchesFilters(selectedRecipe, name, level)
    ) {
      setSelected(undefined)
    }
  }

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value

    setSearch(next)
    setLevelOverrides({})
    clearFilteredSelection(next, levelFilter)
  }

  function changeLevel(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value

    setLevelFilter(next)
    clearFilteredSelection(search, next)

    if (next) {
      setLevelOverrides((current) => ({ ...current, [Number(next)]: true }))
    }
  }

  function showProfession(next: ProfessionKind, target?: ProfessionCatalogRecipe) {
    setProfession(next)
    setSearch('')
    setLevelFilter('')
    setLevelOverrides({})
    setSelected(target ? { key: target.recipeKey, group: target.requiredLevel } : undefined)
  }

  function changeProfession(next: ProfessionKind) {
    scrollTarget.current = undefined
    setSheetOpen(false)
    showProfession(next)
  }

  function openRecipe(target: ProfessionCatalogRecipe) {
    scrollTarget.current = target.recipeKey
    showProfession(target.profession, target)
  }

  function selectRecipe(selection: RecipeSelection, button: HTMLButtonElement) {
    scrollTarget.current = undefined
    setSelected(selection)

    if (isNarrow) {
      button.focus({ preventScroll: true })
      setSheetOpen(true)
    }
  }

  function revealRecipeButton(button: HTMLButtonElement) {
    scrollTarget.current = undefined
    const smooth = window.matchMedia('(prefers-reduced-motion: no-preference)').matches
    button.scrollIntoView?.({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
  }

  function setSelectedButton(button: HTMLButtonElement | null) {
    selectedButton.current = button

    if (button && !isNarrow && scrollTarget.current === button.dataset.recipeKey) {
      revealRecipeButton(button)
      button.focus({ preventScroll: true })
    }
  }

  function restoreSheetFocus() {
    const button = selectedButton.current

    if (button && scrollTarget.current === button.dataset.recipeKey) {
      revealRecipeButton(button)
    }

    if (button) {
      return button
    }

    return searchInput.current
  }

  function changeFavorite(key: string) {
    const section = favoriteSection.current

    if (section?.contains(document.activeElement)) {
      const buttons = section.querySelectorAll<HTMLButtonElement>('[data-recipe-favorite] button')
      const position = favoriteRecipes.findIndex(({ recipeKey }) => recipeKey === key)
      const next = buttons[position + 1] ?? buttons[position - 1] ?? searchInput.current
      next?.focus()
    }

    if (selected?.group === 'favorites' && selected.key === key) {
      const recipe = recipesByKey.get(key)

      if (recipe?.profession === profession && matchesFilters(recipe, search, levelFilter)) {
        setLevelOverrides((current) => ({ ...current, [recipe.requiredLevel]: true }))
        setSelected({ key, group: recipe.requiredLevel })
      } else {
        setSelected(undefined)
        setSheetOpen(false)
      }
    }

    toggleFavorite(key)
  }

  function toggleSelectedFavorite() {
    if (selectedRecipe !== undefined) {
      changeFavorite(selectedRecipe.recipeKey)
    }
  }

  function toggleFavoriteSection() {
    setFavoriteExpanded(!favoriteExpanded)

    if (favoriteExpanded && selected?.group === 'favorites') {
      setSelected(undefined)
    }
  }

  function closeSheet() {
    setSheetOpen(false)
  }

  function changeTooltip(open: boolean, { trigger }: { trigger: Element | undefined }) {
    setActiveTriggerId(open ? trigger?.id : undefined)
  }

  const gridProps = {
    items: catalog.items,
    favorites,
    onToggleFavorite: changeFavorite,
    onSelect: selectRecipe,
    selectedButtonRef: setSelectedButton,
    tooltip: isNarrow ? undefined : { handle: tooltip, id: tooltipId, activeTriggerId }
  }

  const details = selectedRecipe && (
    <RecipeDetails
      key={selectedRecipe.recipeKey}
      recipe={selectedRecipe}
      navigation={{ index, shownRecipeKeys, openRecipe }}
      options={recipeOptions(selectedRecipe.recipeKey)}
      update={updateSelectedRecipe}
      failed={failed}
      favorite={favorites.has(selectedRecipe.recipeKey)}
      onToggleFavorite={toggleSelectedFavorite}
    />
  )

  return (
    <Tabs.Root value={profession} onValueChange={changeProfession}>
      <h1 className="sr-only">전문직업 계산기</h1>
      <Tabs.List aria-label="전문직업">
        {PROFESSION_KINDS.map((kind) => (
          <Tabs.Tab key={kind} value={kind}>
            {PROFESSIONS[kind]}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      <Tabs.Panel value={profession} key={profession}>
        <div className="section flex flex-wrap items-center gap-x-4 gap-y-3 px-4">
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <div className="relative min-w-0 max-sm:flex-1 [&_input]:pl-8">
              <TextField size="sm">
                <TextFieldInput
                  ref={searchInput}
                  type="search"
                  aria-label="이름 검색"
                  placeholder="이름 검색"
                  value={search}
                  onChange={changeSearch}
                />
              </TextField>
              <SearchIcon className="pointer-events-none absolute top-2 left-2 size-icon-sm text-fg-muted" />
            </div>
            <select
              aria-label="레벨"
              className="select select-sm"
              value={levelFilter}
              onChange={changeLevel}
            >
              <option value="">전체 레벨</option>
              {levelChoices.map((level) => (
                <option key={level} value={level}>
                  Lv. {level}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:ml-auto">
            <label className="flex items-center gap-2">
              <Switch checked={useSpecialtyEquipment} onCheckedChange={setEquipment} />
              전용 장비
            </label>
            <label className="flex items-center gap-2">
              <Switch checked={useAbelloExchange} onCheckedChange={setExchange} />
              아벨로 교환
            </label>
          </div>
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
        <div className="md:grid md:h-[min(38rem,calc(100dvh-8rem))] md:min-h-[24rem] md:grid-cols-[minmax(0,1fr)_clamp(19rem,46%,26rem)]">
          <div className="flex min-w-0 flex-col gap-2 p-3 md:overflow-y-auto md:overscroll-y-contain">
            {favoriteRecipes.length > 0 && (
              <section ref={favoriteSection} aria-label="즐겨찾기">
                <RecipeGroupHeading
                  name="즐겨찾기"
                  count={favoriteRecipes.length}
                  expanded={favoriteExpanded}
                  onToggle={toggleFavoriteSection}
                />
                {favoriteExpanded && (
                  <RecipeGrid
                    {...gridProps}
                    recipes={favoriteRecipes}
                    group="favorites"
                    selectedKey={
                      activeSelection?.group === 'favorites' ? activeSelection.key : undefined
                    }
                  />
                )}
              </section>
            )}
            {levels.map(([level, group]) => {
              const expanded = levelOverrides[level] !== false

              function toggle() {
                setLevelOverrides((current) => ({ ...current, [level]: !expanded }))

                if (expanded && selected?.group === level) {
                  setSelected(undefined)
                }
              }

              return (
                <div key={level}>
                  <RecipeGroupHeading
                    name={`Lv. ${level}`}
                    count={group.length}
                    expanded={expanded}
                    onToggle={toggle}
                  />
                  {expanded && (
                    <RecipeGrid
                      {...gridProps}
                      recipes={group}
                      group={level}
                      selectedKey={
                        activeSelection?.group === level ? activeSelection.key : undefined
                      }
                    />
                  )}
                </div>
              )
            })}
            {levels.length === 0 && (
              <StateMessage kind="empty">
                {professionRecipes.length ? '검색 결과가 없습니다.' : '등록된 제작법이 없습니다.'}
              </StateMessage>
            )}
          </div>
          {!isNarrow && details && (
            <section
              aria-label={DETAIL_TITLE}
              className="min-w-0 overflow-y-auto overscroll-y-contain border-0 border-l border-solid border-line bg-surface"
            >
              {details}
            </section>
          )}
        </div>
      </Tabs.Panel>
      <Tooltip.Root handle={tooltip} disabled={isNarrow} onOpenChange={changeTooltip}>
        {({ payload }) => {
          const recipe = payload ? recipesByKey.get(payload) : undefined

          if (recipe === undefined) {
            return null
          }

          return (
            <RecipeSummary
              id={tooltipId}
              recipe={recipe}
              items={catalog.items}
              cost={calculateRecipe(index, recipe, recipeOptions(recipe.recipeKey))}
            />
          )
        }}
      </Tooltip.Root>
      <BottomSheet
        open={isNarrow && sheetOpen && selectedRecipe !== undefined}
        title={DETAIL_TITLE}
        onOpenChange={setSheetOpen}
        finalFocus={restoreSheetFocus}
        titleActions={
          <IconButton
            type="button"
            size="sm"
            aria-label="닫기"
            icon={<CloseIcon />}
            onClick={closeSheet}
          />
        }
      >
        {isNarrow && details}
      </BottomSheet>
    </Tabs.Root>
  )
}

function RecipeGroupHeading({
  name,
  count,
  expanded,
  onToggle
}: {
  name: string
  count: number
  expanded: boolean
  onToggle: () => void
}) {
  const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon

  return (
    <h2 className="m-0">
      <button
        type="button"
        aria-expanded={expanded}
        className="focus-ring-inset flex h-control-sm w-full cursor-pointer items-center gap-2 rounded-control border-0 bg-surface px-2 text-left font-sans text-sm font-semibold tabular-nums text-fg hover:bg-control-hover"
        onClick={onToggle}
      >
        <span>{name}</span>
        <span className="text-xs font-normal text-fg-muted">{count}개</span>
        <Chevron className="ml-auto size-icon-sm" />
      </button>
    </h2>
  )
}
