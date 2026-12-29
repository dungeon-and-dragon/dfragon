import { formatNumber } from '@dfragon/lib/number-format'
import {
  PROFESSION_KINDS,
  PROFESSION_RECIPE_CATEGORIES,
  type ProfessionKind,
  type ProfessionRecipeCategory,
  type ProfessionsCatalog,
  professionItemIconUrl
} from '@dfragon/lib/professions'
import { DataTable, Select, Switch, Tabs, TableScroll, useDataTable } from '@dfragon/ui'
import { type ChangeEvent, useState } from 'react'
import type { ProfessionRecipeList } from '#ops-api/ops-schemas'
import {
  useProfessionRecipes,
  useProfessionsCatalog,
  useSetProfessionRecipeVisibility
} from '#ops-app/ops-queries'
import { FIELD_INPUT, panelClasses } from './panel-classes'

const PROFESSION_LABELS = {
  alchemist: '연금술사',
  doll_controller: '인형사',
  enchanter: '마법부여가'
}
const CATEGORY_LABELS = { craft: '일반 제작', conversion: '변환', scroll: '주문서' }
const CATEGORY_ITEMS = [
  { value: 'all', label: '전체' },
  ...PROFESSION_RECIPE_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }))
]
const VISIBILITY_ITEMS = [
  { value: 'all', label: '전체' },
  { value: 'shown', label: '노출 중' },
  { value: 'hidden', label: '숨김' }
]

function RecipeFilter({
  label,
  value,
  items,
  onChange
}: {
  label: string
  value: string
  items: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  function handleChange(next: string | null) {
    if (next !== null) {
      onChange(next)
    }
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <Select.Root value={value} onValueChange={handleChange} items={items}>
        <Select.Trigger size="sm" aria-label={label}>
          <Select.Value />
        </Select.Trigger>
        <Select.Popup aria-label={label}>
          {items.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              <Select.ItemText>{item.label}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
    </div>
  )
}

function RecipeIcon({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false)

  function handleError() {
    setFailed(true)
  }

  if (url === null || failed) {
    return (
      <span
        aria-hidden="true"
        className="size-game-icon shrink-0 box-border rounded-icon border border-line-strong bg-inset"
      />
    )
  }

  return (
    <img
      className="size-game-icon shrink-0 rounded-icon"
      alt=""
      src={url}
      loading="lazy"
      onError={handleError}
    />
  )
}

type RecipeRow = {
  recipeKey: string
  name: string
  iconUrl: string | null
  category: ProfessionRecipeCategory
  requiredLevel: number
  shown: boolean
}

function RecipeSwitch({
  row,
  locked,
  onChange
}: {
  row: RecipeRow
  locked: boolean
  onChange: (change: { recipeKey: string; shown: boolean }) => void
}) {
  function handleChange(shown: boolean) {
    onChange({ recipeKey: row.recipeKey, shown })
  }

  return (
    <Switch
      checked={row.shown}
      disabled={locked}
      aria-label={`${row.name} 노출`}
      onCheckedChange={handleChange}
    />
  )
}

function Recipes({
  catalog,
  settings
}: {
  catalog: ProfessionsCatalog
  settings: ProfessionRecipeList
}) {
  const [profession, setProfession] = useState<ProfessionKind>('alchemist')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [visibility, setVisibility] = useState('all')
  const change = useSetProfessionRecipeVisibility()
  const shownKeys = new Set(settings.recipes.filter((row) => row.shown).map((row) => row.recipeKey))
  const shownTotal = catalog.recipes.filter(({ recipeKey }) => shownKeys.has(recipeKey)).length
  const rows = catalog.recipes
    .filter((recipe) => recipe.profession === profession)
    .map((recipe) => {
      const { recipeKey, name, category, requiredLevel, output } = recipe
      const iconUrl = output !== null ? professionItemIconUrl(catalog.items[output.itemKey]) : null

      const shown = shownKeys.has(recipeKey)

      return { recipeKey, name, category, requiredLevel, iconUrl, shown }
    })
  const shownCount = rows.filter((row) => row.shown).length
  const keyword = search.trim().toLowerCase()
  const filtered = rows.filter(
    (row) =>
      row.name.toLowerCase().includes(keyword) &&
      (category === 'all' || category === row.category) &&
      (visibility === 'all' || row.shown === (visibility === 'shown'))
  )
  const table = useDataTable<RecipeRow>({
    data: filtered,
    getRowId: (row) => row.recipeKey,
    columns: [
      {
        id: 'name',
        header: <th scope="col">제조법</th>,
        cell: ({ name, iconUrl }) => (
          <td>
            <span className="flex items-center gap-3 font-semibold">
              <RecipeIcon key={iconUrl} url={iconUrl} />
              {name}
            </span>
          </td>
        )
      },
      {
        id: 'category',
        header: <th scope="col">카테고리</th>,
        cell: (row) => <td>{CATEGORY_LABELS[row.category]}</td>
      },
      {
        id: 'level',
        header: (
          <th scope="col" className="table-num">
            필요 레벨
          </th>
        ),
        cell: (row) => <td className="table-num">{formatNumber(row.requiredLevel)}</td>
      },
      {
        id: 'shown',
        header: <th scope="col">노출</th>,
        cell: (row) => (
          <td>
            <RecipeSwitch row={row} locked={change.isPending} onChange={change.mutate} />
          </td>
        )
      }
    ]
  })

  function handleProfession(value: unknown) {
    const next = PROFESSION_KINDS.find((kind) => value === kind)

    if (next !== undefined) {
      setProfession(next)
      setSearch('')
      setCategory('all')
      setVisibility('all')
    }
  }

  function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.currentTarget.value)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4">
        <Tabs.Root value={profession} onValueChange={handleProfession}>
          <Tabs.List aria-label="전문직업" render={<div className="shadow-none" />}>
            {PROFESSION_KINDS.map((kind) => (
              <Tabs.Tab key={kind} value={kind}>
                {PROFESSION_LABELS[kind]}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
        <span className="grow" />
        <div className="flex flex-wrap items-center gap-3 py-2 text-xs text-fg-muted">
          <span>노출 중 / 전체</span>
          <span>
            전체{' '}
            <b className="num text-fg">
              {formatNumber(shownTotal)} / {formatNumber(catalog.recipes.length)}
            </b>
          </span>
          <span>
            {PROFESSION_LABELS[profession]}{' '}
            <b className="num text-fg">
              {formatNumber(shownCount)} / {formatNumber(rows.length)}
            </b>
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
        <label className="field">
          <span className="field-label">제조법 이름</span>
          <input
            type="search"
            className={`${FIELD_INPUT} field-box-sm`}
            value={search}
            onChange={handleSearch}
            placeholder="이름 검색"
          />
        </label>
        <RecipeFilter
          label="카테고리"
          value={category}
          items={CATEGORY_ITEMS}
          onChange={setCategory}
        />
        <RecipeFilter
          label="노출 상태"
          value={visibility}
          items={VISIBILITY_ITEMS}
          onChange={setVisibility}
        />
      </div>
      {change.isError && (
        <p role="alert" className="state state-error">
          제조법 노출을 바꾸지 못했습니다.
        </p>
      )}
      <TableScroll>
        <DataTable
          table={table}
          aria-label="제조법"
          empty={<p className="state">조건에 맞는 제조법이 없습니다.</p>}
        />
      </TableScroll>
    </>
  )
}

export function ProfessionRecipesPanel() {
  const catalog = useProfessionsCatalog()
  const settings = useProfessionRecipes()

  function body() {
    if (catalog.isError) {
      return (
        <p role="alert" className="state state-error">
          전문직업 데이터를 읽지 못했습니다.
        </p>
      )
    }

    if (settings.isError) {
      return (
        <p role="alert" className="state state-error">
          제조법 노출 설정을 읽지 못했습니다.
        </p>
      )
    }

    if (catalog.data === undefined || settings.data === undefined) {
      return (
        <div role="status" className="state state-pending">
          <span aria-hidden="true" className="loading-line">
            <span />
          </span>
        </div>
      )
    }

    return <Recipes catalog={catalog.data} settings={settings.data} />
  }

  return (
    <section aria-label="전문직업" className={panelClasses.box}>
      <h2 className="section-title">전문직업</h2>
      {body()}
    </section>
  )
}
