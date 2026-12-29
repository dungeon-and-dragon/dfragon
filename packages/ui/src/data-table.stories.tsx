import { formatNumber } from '@dfragon/lib/number-format'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ChangeEvent } from 'react'
import { Button } from './button'
import { Checkbox } from './checkbox'
import { MotionChevron } from './collapsible'
import { DataTable, type DataTableProps } from './data-table'
import { IconButton } from './icon-button'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  PinIcon,
  RefreshIcon
} from './icons'
import { Pagination } from './pagination'
import { Popover } from './popover'
import { Select } from './select'
import { TableScroll } from './table-scroll'
import { TextField, TextFieldInput } from './text-field'
import { useDataTable, type TableColumn, type TableColumnState } from './use-data-table'

const ROWS = [
  { id: 'muse', job: '뮤즈', clears: 128 },
  { id: 'witch', job: '마도학자', clears: 96 },
  { id: 'mechanic', job: '메카닉', clears: 72 }
]

const COLUMNS: TableColumn<(typeof ROWS)[number]>[] = [
  {
    id: 'job',
    header: <th scope="col">전직</th>,
    cell: (row) => <th scope="row">{row.job}</th>
  },
  {
    id: 'clears',
    col: <col className="w-[112px]" />,
    header: (
      <th scope="col" className="table-num">
        클리어
      </th>
    ),
    cell: (row) => <td className="table-num">{formatNumber(row.clears)}</td>
  }
]

type FeatureRow = {
  id: string
  characterName: string
  fame: number | null
  score: number | null
  role: string
  clears: number
}

const FEATURE_ROWS: FeatureRow[] = [
  { id: 'c1', characterName: '캐릭터1', fame: 65400, score: 42100, role: '딜러', clears: 3 },
  { id: 'c2', characterName: '캐릭터2', fame: 65400, score: 45800, role: '버퍼', clears: 2 },
  { id: 'c3', characterName: '캐릭터3', fame: 65400, score: 42100, role: '딜러', clears: 3 },
  { id: 'c4', characterName: '캐릭터4', fame: 0, score: 12000, role: '딜러', clears: 0 },
  { id: 'c5', characterName: '캐릭터5', fame: null, score: 31000, role: '버퍼', clears: 1 }
]

function SortButton({ label, column }: { label: string; column: TableColumnState }) {
  const direction = column.sortDirection
  const sorted = direction !== false
  const directionLabel = direction === 'asc' ? '오름차순' : '내림차순'
  const ariaLabel = sorted
    ? `${label} 정렬, ${formatNumber(column.sortIndex + 1)}순위 ${directionLabel}`
    : `${label} 정렬`

  function handleClick() {
    column.toggleSort(true)
  }

  return (
    <button
      type="button"
      className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
      aria-label={ariaLabel}
      onClick={handleClick}
    >
      {label}
      {sorted && (
        <span className="inline-flex items-center gap-1 text-signal num" aria-hidden="true">
          {direction === 'asc' ? (
            <ChevronUpIcon className="size-icon-sm" />
          ) : (
            <ChevronDownIcon className="size-icon-sm" />
          )}
          {formatNumber(column.sortIndex + 1)}
        </span>
      )}
    </button>
  )
}

function PinToggle({ label, column }: { label: string; column: TableColumnState }) {
  const pinned = column.pinned === 'left'
  const ariaLabel = pinned ? `${label} 열 고정 해제` : `${label} 열 고정`

  function handleClick() {
    column.pin(pinned ? false : 'left')
  }

  return (
    <IconButton
      size="sm"
      type="button"
      aria-label={ariaLabel}
      pressed={pinned}
      icon={<PinIcon filled={pinned} />}
      onClick={handleClick}
    />
  )
}

function formatMetric(value: number | null) {
  if (value === null) {
    return '—'
  }

  return formatNumber(value)
}

function ariaSortFor(column: TableColumnState): 'ascending' | 'descending' | undefined {
  if (column.sortIndex !== 0) {
    return undefined
  }

  if (column.sortDirection === 'asc') {
    return 'ascending'
  }

  return 'descending'
}

function MultiSortPinningTable() {
  const table = useDataTable<FeatureRow>({
    data: FEATURE_ROWS,
    getRowId: (row) => row.id,
    multiSort: true,
    defaultSorting: [
      { id: 'fame', desc: true },
      { id: 'score', desc: true }
    ],
    defaultColumnPinning: { left: ['character'] },
    columns: [
      {
        id: 'character',
        size: 180,
        enableHiding: false,
        header: (column) => (
          <th scope="col" aria-sort={ariaSortFor(column)}>
            <div className="flex items-center justify-between gap-2">
              <SortButton label="캐릭터" column={column} />
              <PinToggle label="캐릭터" column={column} />
            </div>
          </th>
        ),
        cell: (row) => <th scope="row">{row.characterName}</th>,
        sortValue: (row) => row.characterName
      },
      {
        id: 'fame',
        size: 132,
        header: (column) => (
          <th scope="col" className="table-num" aria-sort={ariaSortFor(column)}>
            <SortButton label="명성" column={column} />
          </th>
        ),
        cell: (row) => <td className="table-num text-game-fame">{formatMetric(row.fame)}</td>,
        sortValue: (row) => row.fame
      },
      {
        id: 'score',
        size: 132,
        header: (column) => (
          <th scope="col" className="table-num" aria-sort={ariaSortFor(column)}>
            <SortButton label="점수" column={column} />
          </th>
        ),
        cell: (row) => <td className="table-num">{formatMetric(row.score)}</td>,
        sortValue: (row) => row.score
      },
      {
        id: 'role',
        size: 108,
        header: <th scope="col">역할</th>,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'clears',
        size: 112,
        header: (column) => (
          <th scope="col" className="table-num" aria-sort={ariaSortFor(column)}>
            <SortButton label="클리어" column={column} />
          </th>
        ),
        cell: (row) => <td className="table-num">{formatNumber(row.clears)}</td>,
        sortValue: (row) => row.clears
      }
    ]
  })

  function handleReset() {
    table.reset()
  }

  function handleClearSorting() {
    table.clearSorting()
  }

  const toggleable = [
    { id: 'fame', label: '명성' },
    { id: 'score', label: '점수' },
    { id: 'role', label: '역할' },
    { id: 'clears', label: '클리어' }
  ]

  return (
    <div className="max-w-[560px] border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <div className="flex flex-wrap items-center gap-3">
          {toggleable.map(({ id, label }) => {
            const column = table.getColumn(id)
            const checked = column?.visible === true

            function handleCheckedChange(next: boolean) {
              table.toggleColumnVisibility(id, next)
            }

            return (
              <label key={id} className="inline-flex items-center gap-2 text-sm">
                <Checkbox checked={checked} onCheckedChange={handleCheckedChange} />
                {label}
              </label>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={handleClearSorting}>
            정렬 해제
          </Button>
          <Button size="sm" variant="ghost" onClick={handleReset}>
            <RefreshIcon className="size-icon-sm" /> 초기화
          </Button>
        </div>
      </div>
      <TableScroll>
        <DataTable table={table} fixed aria-label="다중 정렬과 열 고정 예시" />
      </TableScroll>
    </div>
  )
}

type StoryProps = Omit<DataTableProps, 'table'>

function ClearCounts(props: StoryProps) {
  const table = useDataTable({ data: ROWS, columns: COLUMNS, getRowId: (row) => row.id })

  return <DataTable {...props} table={table} />
}

const meta = {
  title: 'Components/DataTable',
  component: ClearCounts,
  args: { 'aria-label': '전직별 클리어', fixed: true, wrap: false },
  argTypes: {
    fixed: { control: 'boolean' },
    wrap: { control: 'boolean' }
  }
} satisfies Meta<typeof ClearCounts>

export default meta

type Story = StoryObj<typeof meta>

export const Playground: Story = {}

const ROLE_FILTER_ITEMS = [
  { value: '', label: '전체 역할' },
  { value: '딜러', label: '딜러' },
  { value: '버퍼', label: '버퍼' }
] as const

function SearchAndFilterTable() {
  const table = useDataTable<FeatureRow>({
    data: FEATURE_ROWS,
    getRowId: (row) => row.id,
    globalFilterFn: (row, query) =>
      row.characterName.toLowerCase().includes(query.trim().toLowerCase()),
    columns: [
      {
        id: 'character',
        size: 160,
        header: <th scope="col">캐릭터</th>,
        cell: (row) => <th scope="row">{row.characterName}</th>
      },
      {
        id: 'role',
        size: 100,
        filterValue: (row) => row.role,
        header: <th scope="col">역할</th>,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'fame',
        size: 120,
        sortValue: (row) => row.fame,
        header: (
          <th scope="col" className="table-num">
            명성
          </th>
        ),
        cell: (row) => <td className="table-num text-game-fame">{formatMetric(row.fame)}</td>
      },
      {
        id: 'clears',
        size: 100,
        header: (
          <th scope="col" className="table-num">
            클리어
          </th>
        ),
        cell: (row) => <td className="table-num">{formatNumber(row.clears)}</td>
      }
    ]
  })

  const roleValue = String(table.getColumn('role')?.filterValue ?? '')

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    table.setGlobalFilter(event.currentTarget.value)
  }

  function handleRoleChange(next: string | null) {
    table.setColumnFilter('role', next ?? '')
  }

  function handleReset() {
    table.reset()
  }

  return (
    <div className="max-w-[560px] border border-line bg-canvas">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <div className="w-[180px] max-w-full">
          <TextField size="sm">
            <TextFieldInput
              type="search"
              placeholder="캐릭터 검색"
              aria-label="캐릭터 검색"
              value={table.globalFilter}
              onChange={handleSearchChange}
            />
          </TextField>
        </div>
        <Select.Root items={ROLE_FILTER_ITEMS} value={roleValue} onValueChange={handleRoleChange}>
          <Select.Trigger size="sm" aria-label="역할 필터">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="역할 필터">
            {ROLE_FILTER_ITEMS.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
        <span className="num text-xs text-fg-subtle" aria-live="polite">
          {table.hasActiveFilters
            ? `${formatNumber(table.filteredRowCount)} / ${formatNumber(table.totalRowCount)}명`
            : `${formatNumber(table.totalRowCount)}명`}
        </span>
        {table.hasActiveFilters && (
          <Button size="sm" variant="ghost" onClick={handleReset}>
            <RefreshIcon className="size-icon-sm" /> 초기화
          </Button>
        )}
      </div>
      <DataTable
        table={table}
        fixed
        aria-label="검색과 필터 예시"
        empty={<p className="state">조건에 맞는 캐릭터가 없습니다.</p>}
      />
    </div>
  )
}

export const MultiSortAndPinning: Story = {
  name: '다중 정렬과 열 고정',
  render: () => <MultiSortPinningTable />
}

function SelectionAndDetailTable() {
  const table = useDataTable<FeatureRow>({
    data: FEATURE_ROWS,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableExpanding: true,
    multiSort: true,
    defaultSorting: [{ id: 'fame', desc: true }],
    columns: [
      {
        id: 'select',
        size: 40,
        enableSorting: false,
        enableHiding: false,
        header: (_column, header) => {
          function handleToggleAll(checked: boolean) {
            header.toggleAllPageRowsSelected(checked)
          }

          return (
            <th scope="col" className="text-center">
              <Checkbox
                aria-label="전체 선택"
                checked={header.isAllPageRowsSelected}
                indeterminate={!header.isAllPageRowsSelected && header.isSomePageRowsSelected}
                onCheckedChange={handleToggleAll}
              />
            </th>
          )
        },
        cell: (row, _index, _column, rowState) => {
          function handleToggleSelected(checked: boolean) {
            rowState.toggleSelected(checked)
          }

          return (
            <td className="text-center">
              <Checkbox
                aria-label={`${row.characterName} 선택`}
                checked={rowState.selected}
                onCheckedChange={handleToggleSelected}
              />
            </td>
          )
        }
      },
      {
        id: 'character',
        size: 180,
        header: <th scope="col">캐릭터</th>,
        cell: (row, _index, _column, rowState) => {
          function handleToggleExpand() {
            rowState.toggleExpanded()
          }

          return (
            <th scope="row">
              <div className="flex items-center gap-1">
                <IconButton
                  size="sm"
                  type="button"
                  aria-label={`${row.characterName} 상세`}
                  aria-expanded={rowState.expanded}
                  icon={<MotionChevron variant="tree" open={rowState.expanded} />}
                  onClick={handleToggleExpand}
                />
                <span>{row.characterName}</span>
              </div>
            </th>
          )
        }
      },
      {
        id: 'role',
        size: 92,
        filterValue: (row) => row.role,
        header: <th scope="col">역할</th>,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'fame',
        size: 120,
        sortValue: (row) => row.fame,
        header: (column) => (
          <th scope="col" className="table-num" aria-sort={ariaSortFor(column)}>
            <SortButton label="명성" column={column} />
          </th>
        ),
        cell: (row) => <td className="table-num text-game-fame">{formatMetric(row.fame)}</td>
      }
    ]
  })

  const roleValue = String(table.getColumn('role')?.filterValue ?? '')

  function handleRoleChange(next: string | null) {
    table.setColumnFilter('role', next ?? '')
  }

  function handleClearSelection() {
    table.clearRowSelection()
  }

  function handleReset() {
    table.reset()
  }

  function renderDetail(row: { original: FeatureRow }) {
    return (
      <div className="bg-surface px-4 py-2 text-xs">
        {row.original.characterName} 주간 완료 {formatNumber(row.original.clears)}회
      </div>
    )
  }

  return (
    <div className="max-w-[560px] border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select.Root items={ROLE_FILTER_ITEMS} value={roleValue} onValueChange={handleRoleChange}>
            <Select.Trigger size="sm" aria-label="역할 필터">
              <Select.Value />
            </Select.Trigger>
            <Select.Popup aria-label="역할 필터">
              {ROLE_FILTER_ITEMS.map((item) => (
                <Select.Item key={item.value} value={item.value}>
                  <Select.ItemText>{item.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
          <span className="num text-xs text-fg-subtle" aria-live="polite">
            {formatNumber(table.selectedRows.length)}명 선택
            {table.hiddenSelectedCount > 0
              ? ` (숨김 ${formatNumber(table.hiddenSelectedCount)}명 미포함)`
              : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {table.selectedRows.length > 0 && (
            <Button size="sm" variant="ghost" onClick={handleClearSelection}>
              선택 해제
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={handleReset}>
            <RefreshIcon className="size-icon-sm" /> 초기화
          </Button>
        </div>
      </div>
      <DataTable
        table={table}
        fixed
        aria-label="행 선택과 상세 펼침 예시"
        renderDetail={renderDetail}
      />
    </div>
  )
}

const PAGE_SIZE_ITEMS = [
  { value: '2', label: `${formatNumber(2)}개씩` },
  { value: '4', label: `${formatNumber(4)}개씩` },
  { value: '8', label: `${formatNumber(8)}개씩` }
] as const

function PaginatedTable() {
  const table = useDataTable<FeatureRow>({
    data: FEATURE_ROWS,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableExpanding: true,
    defaultPagination: { pageIndex: 0, pageSize: 2 },
    columns: [
      {
        id: 'select',
        size: 40,
        enableSorting: false,
        enableHiding: false,
        header: (_column, header) => {
          function handleToggleAll(checked: boolean) {
            header.toggleAllPageRowsSelected(checked)
          }

          return (
            <th scope="col" className="text-center">
              <Checkbox
                aria-label="전체 선택"
                checked={header.isAllPageRowsSelected}
                indeterminate={!header.isAllPageRowsSelected && header.isSomePageRowsSelected}
                onCheckedChange={handleToggleAll}
              />
            </th>
          )
        },
        cell: (row, _index, _column, rowState) => {
          function handleToggleSelected(checked: boolean) {
            rowState.toggleSelected(checked)
          }

          return (
            <td className="text-center">
              <Checkbox
                aria-label={`${row.characterName} 선택`}
                checked={rowState.selected}
                onCheckedChange={handleToggleSelected}
              />
            </td>
          )
        }
      },
      {
        id: 'character',
        size: 180,
        header: <th scope="col">캐릭터</th>,
        cell: (row, _index, _column, rowState) => {
          function handleToggleExpand() {
            rowState.toggleExpanded()
          }

          return (
            <th scope="row">
              <div className="flex items-center gap-1">
                <IconButton
                  size="sm"
                  type="button"
                  aria-label={`${row.characterName} 상세`}
                  aria-expanded={rowState.expanded}
                  icon={<MotionChevron variant="tree" open={rowState.expanded} />}
                  onClick={handleToggleExpand}
                />
                <span>{row.characterName}</span>
              </div>
            </th>
          )
        }
      },
      {
        id: 'fame',
        size: 120,
        sortValue: (row) => row.fame,
        header: (
          <th scope="col" className="table-num">
            명성
          </th>
        ),
        cell: (row) => <td className="table-num text-game-fame">{formatMetric(row.fame)}</td>
      }
    ]
  })

  function handlePageChange(page: number) {
    table.setPageIndex(page - 1)
  }

  function handlePageSizeChange(value: string | null) {
    if (value !== null) {
      table.setPageSize(Number(value))
    }
  }

  function renderDetail(row: { original: FeatureRow }) {
    return (
      <div className="bg-surface px-4 py-2 text-xs">{row.original.characterName} 상세 보기</div>
    )
  }

  return (
    <div className="max-w-[560px] border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <span className="num text-xs text-fg-subtle">
          현재 페이지 선택 {formatNumber(table.selectedRows.length)}명
          {table.otherPageSelectedCount > 0
            ? ` (다른 페이지 ${formatNumber(table.otherPageSelectedCount)}명)`
            : ''}
        </span>
      </div>
      <DataTable
        table={table}
        fixed
        aria-label="페이지 이동 예시"
        renderDetail={renderDetail}
        empty={<p className="state">표시할 캐릭터가 없습니다.</p>}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">
        <div className="min-w-0 flex-[1_1_252px] [&>.pagination]:justify-start [&>.pagination]:border-t-0">
          <Pagination
            page={table.pagination.pageIndex + 1}
            pageCount={table.pageCount}
            onPageChange={handlePageChange}
            disabled={table.pageCount === 0}
          />
        </div>
        <Select.Root
          items={PAGE_SIZE_ITEMS}
          value={String(table.pagination.pageSize)}
          onValueChange={handlePageSizeChange}
        >
          <Select.Trigger size="sm" aria-label="페이지당 행 수">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="페이지당 행 수">
            {PAGE_SIZE_ITEMS.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
    </div>
  )
}

const COLUMN_LABELS: Readonly<Record<string, string>> = {
  character: '캐릭터',
  role: '역할',
  fame: '명성',
  clears: '클리어'
}

function ColumnLayoutSettingRow({
  column,
  previousId,
  nextId,
  onMove
}: {
  column: TableColumnState
  previousId: string | undefined
  nextId: string | undefined
  onMove: (fromId: string, toId: string) => void
}) {
  const label = COLUMN_LABELS[column.id] ?? column.id

  function handleCheckedChange(checked: boolean) {
    column.toggleVisibility(checked)
  }

  function handleMoveLeft() {
    if (previousId !== undefined) {
      onMove(column.id, previousId)
    }
  }

  function handleMoveRight() {
    if (nextId !== undefined) {
      onMove(column.id, nextId)
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 text-sm text-fg">
      <label className="flex items-center gap-2">
        <Checkbox
          checked={column.visible}
          disabled={!column.canHide}
          onCheckedChange={handleCheckedChange}
        />
        <span>{label}</span>
      </label>
      <div className="flex items-center">
        <IconButton
          aria-label={`${label} 열 왼쪽으로 이동`}
          size="sm"
          icon={<ChevronLeftIcon className="size-icon-sm" />}
          disabled={previousId === undefined}
          onClick={handleMoveLeft}
        />
        <IconButton
          aria-label={`${label} 열 오른쪽으로 이동`}
          size="sm"
          icon={<ChevronRightIcon className="size-icon-sm" />}
          disabled={nextId === undefined}
          onClick={handleMoveRight}
        />
      </div>
    </div>
  )
}

function ColumnLayoutHeader({
  column,
  label,
  numeric = false
}: {
  column: TableColumnState
  label: string
  numeric?: boolean
}) {
  function handleResizeKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    column.resizeBy(event.key === 'ArrowLeft' ? -8 : 8)
  }

  function stopClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
  }

  return (
    <th
      scope="col"
      className={numeric ? 'table-num' : undefined}
      data-pinned={column.pinned || undefined}
      data-pinned-edge={column.isLastPinnedLeft || column.isFirstPinnedRight ? 'true' : undefined}
      style={column.pinStyle}
      data-resizable={column.canResize ? 'true' : undefined}
      data-resizing={column.isResizing ? 'true' : undefined}
    >
      <div className="table-col-heading">
        <span>{label}</span>
      </div>
      {column.canResize && (
        <button
          type="button"
          className="table-col-resize"
          aria-label={`${label} 열 너비 조절`}
          onMouseDown={column.resizeHandler}
          onTouchStart={column.resizeHandler}
          onClick={stopClick}
          onKeyDown={handleResizeKey}
        />
      )}
    </th>
  )
}

function ColumnLayoutTable() {
  const table = useDataTable<FeatureRow>({
    data: FEATURE_ROWS,
    getRowId: (row) => row.id,
    enableColumnResizing: true,
    defaultColumnPinning: { left: ['character'] },
    columns: [
      {
        id: 'character',
        size: 160,
        minSize: 120,
        maxSize: 240,
        enableHiding: false,
        enableReordering: false,
        header: (column) => <ColumnLayoutHeader column={column} label="캐릭터" />,
        cell: (row) => <th scope="row">{row.characterName}</th>
      },
      {
        id: 'role',
        size: 96,
        minSize: 72,
        maxSize: 160,
        header: (column) => <ColumnLayoutHeader column={column} label="역할" />,
        cell: (row) => <td>{row.role}</td>
      },
      {
        id: 'fame',
        size: 112,
        minSize: 80,
        maxSize: 180,
        header: (column) => <ColumnLayoutHeader column={column} label="명성" numeric />,
        cell: (row) => <td className="table-num text-game-fame">{formatMetric(row.fame)}</td>
      },
      {
        id: 'clears',
        size: 96,
        minSize: 72,
        maxSize: 160,
        header: (column) => <ColumnLayoutHeader column={column} label="클리어" numeric />,
        cell: (row) => <td className="table-num">{formatNumber(row.clears)}</td>
      }
    ]
  })

  const configurable = table.allColumns.filter((column) => column.canReorder || column.canHide)

  function handleReset() {
    table.resetColumnLayout()
  }

  return (
    <div className="max-w-[560px] border border-line bg-canvas">
      <div className="flex flex-wrap items-center justify-end gap-2 border-b border-line p-3">
        <Button size="sm" variant="ghost" onClick={handleReset}>
          <RefreshIcon className="size-icon-sm" /> 초기화
        </Button>
        <Popover.Root>
          <Popover.Trigger render={<Button size="sm">열 설정</Button>} />
          <Popover.Popup>
            <div className="grid min-w-[224px] gap-2 p-3">
              <Popover.Title>열 설정</Popover.Title>
              {configurable.map((column, index) => (
                <ColumnLayoutSettingRow
                  key={column.id}
                  column={column}
                  previousId={configurable[index - 1]?.id}
                  nextId={configurable[index + 1]?.id}
                  onMove={table.moveColumn}
                />
              ))}
            </div>
          </Popover.Popup>
        </Popover.Root>
      </div>
      <TableScroll>
        <DataTable table={table} fixed aria-label="열 표시, 순서와 너비 예시" />
      </TableScroll>
    </div>
  )
}

export const SearchAndFilter: Story = {
  name: '검색과 필터',
  render: () => <SearchAndFilterTable />
}

export const SelectionAndDetail: Story = {
  name: '행 선택과 상세 펼침',
  render: () => <SelectionAndDetailTable />
}

export const PaginationExample: Story = {
  name: '페이지 이동',
  render: () => <PaginatedTable />
}

export const ColumnLayout: Story = {
  name: '열 표시, 순서와 너비',
  render: () => <ColumnLayoutTable />
}
