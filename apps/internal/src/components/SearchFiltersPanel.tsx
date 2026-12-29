import { formatNumber } from '@dfragon/lib/number-format'
import {
  DataTable,
  type DataTableOptions,
  Pagination,
  Select,
  Switch,
  TableScroll,
  Tabs,
  useDataTable
} from '@dfragon/ui'
import { type ChangeEvent, useMemo } from 'react'
import {
  SEARCH_FILTER_KINDS,
  type SearchFilterChoice,
  type SearchFilterVisibility
} from '#ops-api/ops-schemas'
import { EMPTY_VALUE } from '#ops-app/format'
import { useSearchFilters, useSetSearchFilterVisibility } from '#ops-app/ops-queries'
import { FIELD_INPUT, panelClasses } from './panel-classes'

type Kind = SearchFilterChoice['kind']
type ChoiceRow = SearchFilterChoice & { published: boolean }

const KIND_LABELS: Record<Kind, string> = {
  equipmentSet: '장비 세트',
  weapon: '무기',
  uniqueItem: '유일 장비',
  oathSet: '서약 세트',
  oathOption: '서약 선택지'
}
const PAGE_SIZE = 50
const ALL = { value: '', label: '전체' }
const STATUS_ITEMS = [ALL, { value: 'shown', label: '공개' }, { value: 'hidden', label: '비공개' }]
const ROW_FILTERS = [
  { id: 'status', label: '상태' },
  { id: 'rarity', label: '등급' },
  { id: 'level', label: '레벨' },
  { id: 'oathSet', label: '서약 세트' }
] as const

function choiceKey({ kind, id, option }: SearchFilterChoice) {
  return JSON.stringify([kind, id, option])
}

function filterItems(rows: ChoiceRow[], kind: Kind) {
  const rarities = new Set<string>()
  const levels = new Set<number>()
  const oathSets = new Map<string, string>()

  for (const row of rows) {
    if (kind === 'weapon') {
      if (row.rarity !== null) {
        rarities.add(row.rarity)
      }

      if (row.level !== null) {
        levels.add(row.level)
      }
    }

    if (kind === 'oathOption') {
      oathSets.set(row.id, row.name)
    }
  }

  const rarityItems = [...rarities]
    .sort((a, b) => a.localeCompare(b, 'ko'))
    .map((label) => ({ value: label, label }))
  const levelItems = [...levels]
    .sort((a, b) => b - a)
    .map((level) => {
      const value = String(level)
      const label = formatNumber(level)

      return { value, label }
    })
  const oathSetItems = [...oathSets].map(([value, name]) => {
    const label = `${name} (${value})`

    return { value, label }
  })

  return {
    status: STATUS_ITEMS,
    rarity: [ALL, ...rarityItems],
    level: [ALL, ...levelItems],
    oathSet: [ALL, ...oathSetItems]
  }
}

function columnsOf(
  kind: Kind,
  locked: boolean,
  onChange: (change: SearchFilterVisibility) => void
): DataTableOptions<ChoiceRow>['columns'] {
  const columns: DataTableOptions<ChoiceRow>['columns'][number][] = [
    {
      id: 'name',
      header: <th scope="col">{kind === 'oathOption' ? '선택지' : '이름'}</th>,
      cell: (row) => (
        <th scope="row" className="font-semibold">
          {row.option ?? row.name}
        </th>
      )
    }
  ]

  if (kind === 'oathOption') {
    columns.push({
      id: 'oathSet',
      header: <th scope="col">서약 세트</th>,
      filterFn: (row, value) => row.id === value,
      cell: (row) => <td>{row.name}</td>
    })
  }

  if (kind === 'weapon' || kind === 'uniqueItem') {
    columns.push(
      {
        id: 'type',
        header: <th scope="col">종류</th>,
        cell: (row) => <td>{row.typeDetail ?? row.slotId ?? EMPTY_VALUE}</td>
      },
      {
        id: 'rarity',
        header: <th scope="col">등급</th>,
        filterFn: (row, value) => row.rarity === value,
        cell: (row) => <td>{row.rarity ?? EMPTY_VALUE}</td>
      },
      {
        id: 'level',
        header: (
          <th scope="col" className="table-num">
            레벨
          </th>
        ),
        filterFn: (row, value) => row.level === Number(value),
        cell: (row) => (
          <td className="table-num">
            {row.level !== null ? formatNumber(row.level) : EMPTY_VALUE}
          </td>
        )
      }
    )
  }

  columns.push(
    {
      id: 'id',
      header: <th scope="col">{kind === 'oathOption' ? '서약 세트 ID' : 'ID'}</th>,
      cell: (row) => <td className="num text-xs text-fg-muted">{row.id}</td>
    },
    {
      id: 'count',
      header: (
        <th scope="col" className="table-num">
          캐릭터 수
        </th>
      ),
      cell: (row) => <td className="table-num">{formatNumber(row.count)}</td>
    },
    {
      id: 'status',
      header: <th scope="col">상태</th>,
      filterFn: (row, value) => row.published === (value === 'shown'),
      cell: (row) => (
        <td className={row.published ? 'text-fg' : 'text-fg-muted'}>
          {row.published ? '공개' : '비공개'}
        </td>
      )
    },
    {
      id: 'shown',
      header: <th scope="col">공개</th>,
      cell: ({ kind, id, option, name, shown }) => {
        function handleCheckedChange(checked: boolean) {
          onChange({ kind, id, option, shown: checked })
        }

        return (
          <td>
            <Switch
              aria-label={
                option !== null ? `${name} (${id}) ${option} 공개` : `${name} (${id}) 공개`
              }
              checked={shown}
              disabled={locked}
              onCheckedChange={handleCheckedChange}
            />
          </td>
        )
      }
    }
  )

  return columns
}

function ChoiceTable({
  rows,
  kind,
  saving,
  saveFailed,
  onChange
}: {
  rows: ChoiceRow[]
  kind: Kind
  saving: boolean
  saveFailed: boolean
  onChange: (change: SearchFilterVisibility) => void
}) {
  const items = useMemo(() => filterItems(rows, kind), [rows, kind])
  const columns = useMemo(() => columnsOf(kind, saving, onChange), [kind, saving, onChange])
  const table = useDataTable({
    data: rows,
    getRowId: choiceKey,
    columns,
    defaultPagination: { pageIndex: 0, pageSize: PAGE_SIZE },
    defaultGlobalFilter: '',
    globalFilterFn: (row, search) => {
      const keyword = search.trim().toLowerCase()

      return [row.name, row.option, row.id, row.typeDetail, row.slotId].some((value) =>
        value?.toLowerCase().includes(keyword)
      )
    }
  })

  const filters = ROW_FILTERS.filter(({ id }) => items[id].length > 1)

  function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    table.setGlobalFilter(event.currentTarget.value)
    table.setPageIndex(0)
  }

  function handlePageChange(page: number) {
    table.setPageIndex(page - 1)
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
        <label className="field">
          <span className="field-label">이름, ID 검색</span>
          <input
            type="search"
            className={`${FIELD_INPUT} field-box-sm`}
            value={table.globalFilter}
            onChange={handleSearch}
          />
        </label>
        {filters.map(({ id, label }) => {
          const selected = table.columnFilters.find((filter) => filter.id === id)

          function handleFilterChange(value: string | null) {
            if (value !== null) {
              table.setColumnFilter(id, value)
              table.setPageIndex(0)
            }
          }

          return (
            <div key={id} className="field">
              <span className="field-label">{label}</span>
              <Select.Root
                items={items[id]}
                value={String(selected?.value ?? ALL.value)}
                onValueChange={handleFilterChange}
              >
                <Select.Trigger size="sm" aria-label={label}>
                  <Select.Value />
                </Select.Trigger>
                <Select.Popup aria-label={label}>
                  {items[id].map((item) => (
                    <Select.Item key={item.value} value={item.value}>
                      <Select.ItemText>{item.label}</Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
            </div>
          )
        })}
      </div>
      {saveFailed && (
        <p role="alert" className="state state-error">
          검색 필터의 공개 설정을 저장하지 못했습니다.
        </p>
      )}
      <TableScroll>
        <DataTable
          table={table}
          aria-label={KIND_LABELS[kind]}
          empty={<p className="state">조건에 맞는 선택지가 없습니다.</p>}
        />
      </TableScroll>
      {table.pageCount > 1 && (
        <Pagination
          page={table.pagination.pageIndex + 1}
          pageCount={table.pageCount}
          onPageChange={handlePageChange}
        />
      )}
    </>
  )
}

function SearchFilterChoices({ choices }: { choices: SearchFilterChoice[] }) {
  const change = useSetSearchFilterVisibility()
  const rowsByKind = useMemo(() => {
    const byKind: Record<Kind, ChoiceRow[]> = {
      equipmentSet: [],
      weapon: [],
      uniqueItem: [],
      oathSet: [],
      oathOption: []
    }
    const publicOathSets = choices.filter((row) => row.kind === 'oathSet' && row.shown)
    const publicOathSetIds = new Set(publicOathSets.map((row) => row.id))

    for (const row of choices) {
      const published = row.shown && (row.kind !== 'oathOption' || publicOathSetIds.has(row.id))
      byKind[row.kind].push({ ...row, published })
    }

    return byKind
  }, [choices])

  return (
    <Tabs.Root defaultValue="equipmentSet" className="min-w-0">
      <div className="min-w-0 border-b border-line px-4">
        <Tabs.List aria-label="검색 필터" render={<div className="shadow-none" />}>
          {SEARCH_FILTER_KINDS.map((kind) => (
            <Tabs.Tab key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </div>
      {SEARCH_FILTER_KINDS.map((kind) => (
        <Tabs.Panel key={kind} value={kind} className="focus-ring-inset">
          <ChoiceTable
            kind={kind}
            rows={rowsByKind[kind]}
            saving={change.isPending}
            saveFailed={change.isError}
            onChange={change.mutate}
          />
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}

export function SearchFiltersPanel() {
  const choices = useSearchFilters()

  function content() {
    if (choices.isError) {
      return (
        <p role="alert" className="state state-error">
          검색 필터 목록을 읽지 못했습니다.
        </p>
      )
    }

    if (choices.data !== undefined) {
      return <SearchFilterChoices choices={choices.data.choices} />
    }

    return (
      <div role="status" className="state state-pending">
        <span aria-hidden="true" className="loading-line">
          <span />
        </span>
      </div>
    )
  }

  return (
    <section aria-label="검색 필터" className={panelClasses.box}>
      <h2 className="section-title">검색 필터</h2>
      {content()}
    </section>
  )
}
