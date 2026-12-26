import {
  PROFESSION_KINDS,
  type ProfessionCatalogRecipe,
  type ProfessionKind,
  type ProfessionRecipeCategory,
  type ProfessionsCatalog
} from '@dfragon/lib/professions'
import {
  ArrowRightIcon,
  Button,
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
import { RecipeTable } from './RecipeTable'

const CATEGORIES = [
  { value: 'all', label: '전체' },
  { value: 'craft', label: '일반 제작' },
  { value: 'conversion', label: '변환' },
  { value: 'scroll', label: '주문서' }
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
  const [category, setCategory] = useState<'all' | ProfessionRecipeCategory>('all')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string>()
  const scrollTarget = useRef<string | undefined>(undefined)
  const [sort, setSort] = useState<'level' | 'profit'>('level')
  const [useSpecialtyEquipment, setEquipment] = useState(false)
  const [useAbelloExchange, setExchange] = useState(false)
  const [edits, setEdits] = useState<Record<string, Partial<CraftOptions>>>({})
  const index = useMemo(() => indexCrafts(catalog), [catalog])
  const shownRecipeKeys = useMemo(() => new Set(recipeKeys), [recipeKeys])
  const visible = useMemo(
    () =>
      catalog.recipes.filter(
        (recipe) => recipe.profession === profession && shownRecipeKeys.has(recipe.recipeKey)
      ),
    [catalog, profession, shownRecipeKeys]
  )
  const keys = useMemo(() => priceItemKeys(index, visible), [index, visible])
  const { prices, failed, error, loading, retry } = useProfessionPrices(keys)
  const options = useMemo(
    () => ({ prices, useSpecialtyEquipment, useAbelloExchange }),
    [prices, useSpecialtyEquipment, useAbelloExchange]
  )
  const rows = useMemo(
    () =>
      visible.map((recipe) => {
        const key = recipe.recipeKey
        const inputs = { ...options, ...edits[key] }

        function update(patch: Partial<CraftOptions>) {
          setEdits((current) => ({ ...current, [key]: { ...current[key], ...patch } }))
        }

        const cost = calculateRecipe(index, recipe, inputs)

        return { recipe, options: inputs, update, cost }
      }),
    [index, visible, options, edits]
  )
  const matches = rows.filter(
    ({ recipe }) =>
      (category === 'all' || recipe.category === category) && recipe.name.includes(search.trim())
  )
  matches.sort((a, b) => {
    if (sort === 'profit' && a.cost.profit !== b.cost.profit) {
      return (b.cost.profit ?? -Infinity) - (a.cost.profit ?? -Infinity)
    }

    return a.recipe.requiredLevel - b.recipe.requiredLevel
  })

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.target.value)
  }

  function showProfession(next: ProfessionKind, recipeKey?: string) {
    setProfession(next)
    setCategory('all')
    setSearch('')
    setSelected(recipeKey)
  }

  function changeProfession(next: ProfessionKind) {
    showProfession(next)
  }

  function openRecipe(target: ProfessionCatalogRecipe) {
    scrollTarget.current = target.recipeKey
    showProfession(target.profession, target.recipeKey)
  }

  function revealSelectedRow(row: HTMLTableRowElement | null) {
    if (!row || scrollTarget.current !== selected) {
      return
    }

    scrollTarget.current = undefined
    row.querySelector('button')?.focus({ preventScroll: true })
    const smooth = window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    row.scrollIntoView?.({ block: 'center', behavior: smooth ? 'smooth' : 'auto' })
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
        {matches.length ? (
          <RecipeTable
            rows={matches}
            navigation={{ index, shownRecipeKeys, openRecipe }}
            failed={failed}
            selected={selected}
            onSelect={setSelected}
            selectedRowRef={revealSelectedRow}
          />
        ) : (
          <StateMessage kind="empty">
            {visible.length ? '검색 결과가 없습니다.' : '등록된 제작법이 없습니다.'}
          </StateMessage>
        )}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
