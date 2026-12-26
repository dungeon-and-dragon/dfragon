import {
  PROFESSION_KINDS,
  type ProfessionCatalogRecipe,
  type ProfessionKind,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import {
  ArrowRightIcon,
  Button,
  ChevronDownIcon,
  ChevronUpIcon,
  ChipGroup,
  StatusChip,
  Switch,
  Tabs,
  TextField,
  TextFieldInput
} from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { type ChangeEvent, useMemo, useRef, useState } from 'react'
import {
  calculateRecipe,
  type CraftOptions,
  indexCrafts,
  priceItemKeys,
  useProfessionCatalog,
  useProfessionPrices
} from '#entities/profession'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { StateMessage } from '#shared/ui/StateMessage'
import { PROFESSIONS } from './recipeNavigation'
import { RecipeTable, type RecipeSelection } from './RecipeTable'
import { useFavoriteRecipes } from './useFavoriteRecipes'

const CATEGORIES = [
  { value: 'all', label: '전체' },
  { value: 'craft', label: '일반 제작' },
  { value: 'conversion', label: '변환' }
] as const
const SORTS = [
  { value: 'level', label: '레벨순' },
  { value: 'profit', label: '순수익순' }
] as const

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
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['value']>('all')
  const [search, setSearch] = useState('')
  const [levelOverrides, setLevelOverrides] = useState<Record<number, boolean>>({})
  const [selected, setSelected] = useState<RecipeSelection>()
  const { favorites, toggleFavorite } = useFavoriteRecipes()
  const searchInput = useRef<HTMLInputElement>(null)
  const favoriteSection = useRef<HTMLElement>(null)
  const scrollTarget = useRef<string | undefined>(undefined)
  const [sort, setSort] = useState<'level' | 'profit'>('level')
  const [useSpecialtyEquipment, setEquipment] = useState(false)
  const [useAbelloExchange, setExchange] = useState(false)
  const [edits, setEdits] = useState<Record<string, Partial<CraftOptions>>>({})
  const index = useMemo(() => indexCrafts(catalog), [catalog])
  const shownRecipeKeys = useMemo(() => new Set(recipeKeys), [recipeKeys])
  const recipes = useMemo(
    () =>
      catalog.recipes.filter(
        (recipe) =>
          shownRecipeKeys.has(recipe.recipeKey) &&
          (recipe.profession === profession || favorites.has(recipe.recipeKey))
      ),
    [catalog, profession, shownRecipeKeys, favorites]
  )
  const keys = useMemo(() => priceItemKeys(index, recipes), [index, recipes])
  const { prices, failed, error, loading, retry } = useProfessionPrices(keys)
  const options = useMemo(
    () => ({ prices, useSpecialtyEquipment, useAbelloExchange }),
    [prices, useSpecialtyEquipment, useAbelloExchange]
  )
  const rows = useMemo(
    () =>
      recipes.map((recipe) => {
        const key = recipe.recipeKey
        const inputs = { ...options, ...edits[key] }

        function update(patch: Partial<CraftOptions>) {
          setEdits((current) => ({ ...current, [key]: { ...current[key], ...patch } }))
        }

        const cost = calculateRecipe(index, recipe, inputs)

        return { recipe, options: inputs, update, cost }
      }),
    [index, recipes, options, edits]
  )
  const favoriteRows = rows.filter(({ recipe }) => favorites.has(recipe.recipeKey))
  const professionRows = rows.filter(({ recipe }) => recipe.profession === profession)
  const query = search.trim()
  const matches = professionRows.filter(
    ({ recipe }) =>
      (category === 'all' || recipe.category === category) && recipe.name.includes(query)
  )
  const groups = Map.groupBy(matches, ({ recipe }) => recipe.requiredLevel)
  const levels = [...groups].sort(([a], [b]) => a - b)

  if (sort === 'profit') {
    for (const [, group] of levels) {
      group.sort((a, b) => {
        if (a.cost.profit === b.cost.profit) {
          return 0
        }

        return (b.cost.profit ?? -Infinity) - (a.cost.profit ?? -Infinity)
      })
    }
  }

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.target.value)
    setLevelOverrides({})
  }

  function showProfession(next: ProfessionKind, target?: ProfessionCatalogRecipe) {
    setProfession(next)
    setCategory('all')
    setSearch('')
    setLevelOverrides(target ? { [target.requiredLevel]: true } : {})
    setSelected(target ? { key: target.recipeKey, group: target.requiredLevel } : undefined)
  }

  function changeProfession(next: ProfessionKind) {
    showProfession(next)
  }

  function openRecipe(target: ProfessionCatalogRecipe) {
    scrollTarget.current = target.recipeKey
    showProfession(target.profession, target)
  }

  function revealSelectedRow(row: HTMLTableRowElement | null) {
    if (!row || scrollTarget.current !== selected?.key) {
      return
    }

    scrollTarget.current = undefined
    row.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus({ preventScroll: true })
    const smooth = window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    row.scrollIntoView?.({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
  }

  function changeFavorite(key: string) {
    const section = favoriteSection.current

    if (section?.contains(document.activeElement)) {
      const buttons = section.querySelectorAll<HTMLButtonElement>(
        'tr[aria-selected] > td:last-child button[aria-pressed]'
      )
      const position = favoriteRows.findIndex(({ recipe }) => recipe.recipeKey === key)
      const next = buttons[position + 1] ?? buttons[position - 1] ?? searchInput.current
      next?.focus()
    }

    if (selected?.group === 'favorites' && selected.key === key) {
      setSelected(undefined)
    }

    toggleFavorite(key)
  }

  const tableProps = {
    navigation: { index, shownRecipeKeys, openRecipe },
    failed,
    favorites,
    onToggleFavorite: changeFavorite,
    selected,
    onSelect: setSelected
  }

  return (
    <Tabs.Root value={profession} onValueChange={changeProfession}>
      <h1 className="sr-only">전문직업 계산기</h1>
      <div className="flex items-center justify-between gap-1 pr-3">
        <Tabs.List aria-label="전문직업">
          {PROFESSION_KINDS.map((kind) => (
            <Tabs.Tab key={kind} value={kind}>
              {PROFESSIONS[kind]}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Link
          to="/blog/$slug"
          params={{ slug: 'professions-leveling' }}
          className="focus-ring flex shrink-0 items-center gap-1 text-sm text-signal"
        >
          육성 가이드
          <ArrowRightIcon className="size-icon-sm" />
        </Link>
      </div>
      <Tabs.Panel value={profession} key={profession}>
        <div className="section flex flex-wrap items-center gap-x-4 gap-y-3 px-4">
          <div className="max-sm:w-full">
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
          </div>
          <SegmentedChips>
            <ChipGroup
              aria-label="카테고리"
              items={CATEGORIES}
              value={category}
              onValueChange={setCategory}
            />
          </SegmentedChips>
          <ChipGroup aria-label="정렬" items={SORTS} value={sort} onValueChange={setSort} />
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
        {favoriteRows.length > 0 && (
          <section ref={favoriteSection} aria-label="즐겨찾기">
            <h2 className="m-0 px-4 py-3 text-sm">즐겨찾기</h2>
            <RecipeTable {...tableProps} rows={favoriteRows} group="favorites" />
          </section>
        )}
        {levels.map(([level, group]) => {
          const expanded = levelOverrides[level] ?? Boolean(query)
          const Chevron = expanded ? ChevronUpIcon : ChevronDownIcon

          function toggle() {
            setLevelOverrides({ ...levelOverrides, [level]: !expanded })
          }

          return (
            <div key={level} className="border-0 border-t border-solid border-line">
              <h2 className="m-0">
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="focus-ring-inset flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent px-4 py-3 font-sans text-sm font-semibold tabular-nums text-fg hover:bg-control-hover"
                  onClick={toggle}
                >
                  <Chevron className="size-icon-sm" />
                  <span>Lv. {level}</span>
                  <span className="text-xs font-normal text-fg-muted">{group.length}개</span>
                </button>
              </h2>
              {expanded && (
                <RecipeTable
                  {...tableProps}
                  rows={group}
                  group={level}
                  selectedRowRef={revealSelectedRow}
                />
              )}
            </div>
          )
        })}
        {levels.length === 0 && (
          <StateMessage kind="empty">
            {professionRows.length ? '검색 결과가 없습니다.' : '등록된 제작법이 없습니다.'}
          </StateMessage>
        )}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
