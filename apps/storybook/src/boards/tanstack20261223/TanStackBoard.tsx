import { formatNumber } from '@dfragon/lib/number-format'
import {
  AdventureIcon,
  Button,
  DotsSixVerticalIcon,
  Checkbox,
  Collapsible,
  MotionChevron,
  IconButton,
  PinIcon,
  RefreshIcon,
  StatusChip,
  TableScroll,
  TextField,
  TextFieldInput
} from '@dfragon/ui'
import {
  type Column,
  type ColumnDef,
  type Header,
  type Row,
  type SortingState,
  type Table,
  type TableState,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getGroupedRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable
} from '@tanstack/react-table'
import {
  type ChangeEvent,
  type DragEvent,
  Fragment,
  type KeyboardEvent,
  useRef,
  useState
} from 'react'
import { CharacterCell, CharacterMetric, ScoreValue } from '#widgets/character-table'
import {
  type BoardCharacter,
  CharacterPortrait,
  ClearDetails,
  CLEAR_NAMES,
  INITIAL_CHARACTERS,
  ROLE_NAMES
} from './characters'
import { ColumnFilters, ColumnSettings, matchesClearStatus, TablePagination } from './controls'
import './tanstack-table.css'

const LABELS: Readonly<Record<string, string>> = {
  character: '캐릭터',
  fame: '명성',
  score: '점수',
  clears: '주간 클리어',
  adventure: '모험단',
  role: '역할',
  visibility: '공개 상태'
}

const NUMBER_COLUMNS = ['fame', 'score', 'clears']

const INITIAL_SORTING: SortingState = [
  { id: 'fame', desc: true },
  { id: 'score', desc: true }
]

const INITIAL_STATE: Partial<TableState> = {
  columnVisibility: { job: false },
  columnPinning: { left: ['select', 'character'], right: [] },
  columnOrder: ['select', ...Object.keys(LABELS), 'job'],
  pagination: { pageIndex: 0, pageSize: 8 }
}

function normalizeNumericSort(value: number | null | undefined): number | undefined {
  if (value == null || Number.isNaN(value)) {
    return undefined
  }

  return value
}

function numericUndefinedOrder(sorting: SortingState, columnId: string): -1 | 1 {
  const active = sorting.find((entry) => entry.id === columnId)

  if (active?.desc === true) {
    return -1
  }

  return 1
}

function ExpandButton({ row }: { row: Row<BoardCharacter> }) {
  const expanded = row.getIsExpanded()
  const icon = <MotionChevron variant="tree" open={expanded} />
  const label = row.getIsGrouped()
    ? `${String(row.groupingValue)} ${expanded ? '접기' : '펼치기'}`
    : `${row.original.characterName} 클리어 상세`

  return (
    <IconButton
      size="sm"
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      icon={icon}
      onClick={row.getToggleExpandedHandler()}
    />
  )
}

function CharacterNameCell({ row }: { row: Row<BoardCharacter> }) {
  return (
    <div className="tanstack-character">
      <ExpandButton row={row} />
      <CharacterCell
        character={row.original}
        portrait={<CharacterPortrait character={row.original} />}
        stackOnCompact
        linkName={false}
      />
    </div>
  )
}

function createColumns(sorting: SortingState): ColumnDef<BoardCharacter>[] {
  return [
    {
      id: 'select',
      size: 44,
      minSize: 44,
      enableHiding: false,
      enableResizing: false,
      header: ({ table }) => {
        const allSelected = table.getIsAllRowsSelected()
        const someSelected = table.getFilteredSelectedRowModel().flatRows.length > 0

        function toggleAll(checked: boolean) {
          table.toggleAllRowsSelected(checked)
        }

        return (
          <Checkbox
            aria-label="전체 선택"
            checked={allSelected}
            indeterminate={!allSelected && someSelected}
            disabled={table.getFilteredRowModel().rows.length === 0}
            onCheckedChange={toggleAll}
          />
        )
      },
      cell: ({ row }) => {
        function toggleSelected(checked: boolean) {
          row.toggleSelected(checked)
        }

        return (
          <Checkbox
            aria-label={`${row.original.characterName} 선택`}
            checked={row.getIsSelected()}
            onCheckedChange={toggleSelected}
          />
        )
      }
    },
    {
      id: 'character',
      accessorKey: 'characterName',
      size: 208,
      minSize: 184,
      maxSize: 248,
      enableHiding: false,
      cell: CharacterNameCell
    },
    {
      id: 'fame',
      accessorFn: (character) => normalizeNumericSort(character.fame),
      size: 104,
      sortingFn: 'basic',
      // TanStack Table 8.21.3의 sortUndefined: 'last'는 양쪽이 undefined여도 1을 반환해 보조 정렬과 동점 순서를 깨뜨린다.
      sortUndefined: numericUndefinedOrder(sorting, 'fame'),
      filterFn: (row, id, minimum: number) => (row.getValue<number>(id) ?? 0) >= minimum,
      aggregationFn: 'mean',
      cell: ({ row }) => <CharacterMetric kind="fame" value={row.original.fame} />
    },
    {
      id: 'score',
      accessorFn: (character) => normalizeNumericSort(character.score?.value),
      size: 112,
      sortingFn: 'basic',
      sortUndefined: numericUndefinedOrder(sorting, 'score'),
      cell: ({ row }) => <ScoreValue score={row.original.score ?? undefined} />
    },
    {
      id: 'clears',
      accessorFn: (character) => character.weeklyClears.length,
      size: 116,
      filterFn: (row, id, status: string) => matchesClearStatus(row.getValue<number>(id), status),
      cell: ({ getValue }) => {
        const count = getValue<number>()

        return (
          <span className="num">
            <span className={count === CLEAR_NAMES.length ? 'text-fg-success' : undefined}>
              {formatNumber(count)}
            </span>
            <span className="text-fg-subtle"> / {formatNumber(CLEAR_NAMES.length)}</span>
          </span>
        )
      }
    },
    { id: 'adventure', accessorKey: 'adventureName', size: 104 },
    {
      id: 'role',
      accessorKey: 'role',
      size: 92,
      cell: ({ row }) => (row.original.role !== null ? ROLE_NAMES[row.original.role] : '—'),
      filterFn: 'equalsString'
    },
    {
      id: 'visibility',
      accessorKey: 'visible',
      size: 108,
      cell: ({ row }) => (
        <StatusChip tone={row.original.visible ? 'signal' : 'neutral'}>
          {row.original.visible ? '공개' : '숨김'}
        </StatusChip>
      )
    },
    { id: 'job', accessorKey: 'jobName', filterFn: 'equalsString' }
  ]
}

function pinnedCellProps(column: Column<BoardCharacter>) {
  if (column.getIsPinned() !== 'left') {
    return {}
  }

  const edge = column.getIsLastColumn('left') || undefined

  return {
    'data-pinned': 'left',
    'data-pinned-edge': edge,
    style: { left: column.getStart('left') }
  }
}

function HeaderCell({
  header,
  onDrag,
  onDrop
}: {
  header: Header<BoardCharacter, unknown>
  onDrag: (event: DragEvent<HTMLElement>, from: string) => void
  onDrop: (event: DragEvent<HTMLElement>, to: string) => void
}) {
  const { column, table } = header.getContext()
  const label = LABELS[column.id]
  const sort = column.getIsSorted()
  const priority = column.getSortIndex()
  const pinned = column.getIsPinned() === 'left'
  const canMove = label !== undefined && !pinned
  const direction = sort === 'asc' ? '오름차순' : '내림차순'
  const resize = header.getResizeHandler()
  const ariaDirection = sort === 'asc' ? 'ascending' : 'descending'

  function startDrag(event: DragEvent<HTMLElement>) {
    onDrag(event, column.id)
  }

  function allowDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault()
  }

  function drop(event: DragEvent<HTMLElement>) {
    onDrop(event, column.id)
  }

  function sortColumn() {
    column.toggleSorting(undefined, true)
    table.setPageIndex(0)
  }

  function togglePin() {
    column.pin(pinned ? false : 'left')
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return
    }

    event.preventDefault()
    const step = event.key === 'ArrowLeft' ? -8 : 8
    const min = column.columnDef.minSize ?? 80
    const max = column.columnDef.maxSize ?? 360
    const width = Math.max(min, Math.min(max, column.getSize() + step))
    table.setColumnSizing((sizes) => ({ ...sizes, [column.id]: width }))
  }

  return (
    <th
      scope="col"
      className={NUMBER_COLUMNS.includes(column.id) ? 'table-num' : undefined}
      {...pinnedCellProps(column)}
      data-column={column.id}
      data-resizing={column.getIsResizing() || undefined}
      aria-sort={priority === 0 ? ariaDirection : undefined}
      onDragOver={canMove ? allowDrop : undefined}
      onDrop={canMove ? drop : undefined}
    >
      {label !== undefined ? (
        <div className="tanstack-heading">
          {canMove && (
            <span aria-hidden="true" className="tanstack-grip" draggable onDragStart={startDrag}>
              <DotsSixVerticalIcon className="size-icon-sm" />
            </span>
          )}
          <button
            type="button"
            className="tanstack-sort"
            aria-label={
              sort
                ? `${label} 정렬, ${formatNumber(priority + 1)}순위 ${direction}`
                : `${label} 정렬`
            }
            onClick={sortColumn}
          >
            {label}
            {sort && (
              <span className="tanstack-sort-order" aria-hidden="true">
                <MotionChevron variant="flip" open={sort === 'asc'} />
                {formatNumber(priority + 1)}
              </span>
            )}
          </button>
          {column.id === 'character' && (
            <IconButton
              size="sm"
              type="button"
              aria-label={pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'}
              title={pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'}
              pressed={pinned}
              icon={<PinIcon filled={pinned} />}
              onClick={togglePin}
            />
          )}
        </div>
      ) : (
        flexRender(column.columnDef.header, header.getContext())
      )}
      {column.getCanResize() && (
        <button
          type="button"
          className="tanstack-resize"
          aria-label={`${label} 열 너비 조절`}
          onMouseDown={resize}
          onTouchStart={resize}
          onKeyDown={resizeWithKeyboard}
        />
      )}
    </th>
  )
}

function GroupValue({ row, column }: { row: Row<BoardCharacter>; column: Column<BoardCharacter> }) {
  if (column.id === 'character') {
    return (
      <div className="tanstack-character">
        <ExpandButton row={row} />
        <strong>{String(row.groupingValue)}</strong>
        <span className="text-fg-subtle num text-xs">{formatNumber(row.subRows.length)}명</span>
      </div>
    )
  }

  if (column.id === 'fame') {
    const average = row.getValue<number | undefined>('fame')

    return (
      <span className="inline-flex items-baseline gap-1">
        <span className="text-fg-subtle text-xs">평균</span>
        <CharacterMetric kind="fame" value={average !== undefined ? Math.round(average) : null} />
      </span>
    )
  }

  return null
}

function renderRows({ children }: { children?: React.ReactNode }) {
  return <>{children}</>
}

function CharacterRows({
  table,
  columns
}: {
  table: Table<BoardCharacter>
  columns: Column<BoardCharacter>[]
}) {
  // 접는 동안에도 자식 셀이 남아 있어야 하므로 현재 페이지의 그룹에서 정렬된 하위 행을 읽는다.
  const rows = table
    .getRowModel()
    .rows.filter((row) => row.depth === 0)
    .flatMap((row) => [row, ...row.subRows])

  if (rows.length === 0) {
    return (
      <tr>
        <td colSpan={columns.length}>
          <div className="tanstack-empty">검색 결과 없음</div>
        </td>
      </tr>
    )
  }

  return rows.map((row) => {
    const grouped = row.getIsGrouped()
    const groupOpen = row.getParentRow()?.getIsExpanded()
    const cells = row.getVisibleCells()

    function renderDetail(props: React.ComponentPropsWithRef<'div'>) {
      return (
        <tr data-detail>
          <td colSpan={columns.length}>
            <div {...props}>
              <ClearDetails character={row.original} />
            </div>
          </td>
        </tr>
      )
    }

    return (
      <Fragment key={row.id}>
        <tr
          data-group={grouped || undefined}
          data-member={groupOpen != null || undefined}
          inert={groupOpen === false}
          aria-selected={row.getIsSelected() || undefined}
        >
          {cells.map((cell) => {
            const { column } = cell
            const content = grouped ? (
              <GroupValue row={row} column={column} />
            ) : (
              flexRender(column.columnDef.cell, cell.getContext())
            )

            return (
              <td
                key={cell.id}
                className={NUMBER_COLUMNS.includes(column.id) ? 'table-num' : undefined}
                data-column={column.id}
                {...pinnedCellProps(column)}
              >
                {groupOpen != null ? (
                  <Collapsible.Root open={groupOpen} render={renderRows}>
                    <Collapsible.Panel>
                      <div className="tanstack-member-cell">{content}</div>
                    </Collapsible.Panel>
                  </Collapsible.Root>
                ) : (
                  content
                )}
              </td>
            )
          })}
        </tr>
        {!grouped && (
          <Collapsible.Root open={groupOpen !== false && row.getIsExpanded()} render={renderRows}>
            <Collapsible.Panel render={renderDetail} />
          </Collapsible.Root>
        )}
      </Fragment>
    )
  })
}

export function TanStackBoard() {
  const [characters, setCharacters] = useState(INITIAL_CHARACTERS)

  function changeVisibility(ids: ReadonlySet<string>, visible: boolean) {
    setCharacters((current) =>
      current.map((character) =>
        ids.has(character.characterId) ? { ...character, visible } : character
      )
    )
  }

  function resetCharacters() {
    setCharacters(INITIAL_CHARACTERS)
  }

  return (
    <AdventureCharacterTable
      characters={characters}
      onChangeVisibility={changeVisibility}
      onResetCharacters={resetCharacters}
    />
  )
}

function AdventureCharacterTable({
  characters,
  onChangeVisibility,
  onResetCharacters
}: {
  characters: readonly BoardCharacter[]
  onChangeVisibility: (ids: ReadonlySet<string>, visible: boolean) => void
  onResetCharacters: () => void
}) {
  const [search, setSearch] = useState('')
  const [sorting, setSorting] = useState<SortingState>(INITIAL_SORTING)
  const scroll = useRef<HTMLDivElement>(null)
  const tableData = [...characters]
  const columnsDef = createColumns(sorting)
  const table = useReactTable({
    data: tableData,
    columns: columnsDef,
    defaultColumn: { minSize: 80, maxSize: 360 },
    initialState: INITIAL_STATE,
    state: { globalFilter: search, sorting },
    onGlobalFilterChange: setSearch,
    onSortingChange: setSorting,
    getColumnCanGlobalFilter: (column) => column.id === 'character',
    globalFilterFn: 'includesString',
    getRowId: (row) => row.characterId,
    getRowCanExpand: () => true,
    enableRowSelection: (row) => !row.getIsGrouped(),
    enableSubRowSelection: false,
    groupedColumnMode: false,
    columnResizeMode: 'onChange',
    paginateExpandedRows: false,
    autoResetPageIndex: false,
    autoResetExpanded: false,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getPaginationRowModel: getPaginationRowModel()
  })

  const grouped = table.getState().grouping.length > 0
  const selected = table.getSelectedRowModel().flatRows.length
  const filtered = table.getFilteredRowModel().rows.length
  const columns = [...table.getLeftVisibleLeafColumns(), ...table.getCenterVisibleLeafColumns()]

  function updateSearch(event: ChangeEvent<HTMLInputElement>) {
    table.setGlobalFilter(event.currentTarget.value)
    table.setPageIndex(0)
  }

  function changeGrouping() {
    table.setGrouping(grouped ? [] : ['adventure'])
    table.resetExpanded()
    table.setPagination({ pageIndex: 0, pageSize: grouped ? 8 : 2 })
  }

  function changeVisibility(visible: boolean) {
    const selection = new Set(
      Object.entries(table.getState().rowSelection)
        .filter(([, chosen]) => chosen)
        .map(([id]) => id)
    )
    onChangeVisibility(selection, visible)
  }

  function publishSelection() {
    changeVisibility(true)
  }

  function hideSelection() {
    changeVisibility(false)
  }

  function moveColumn(from: string, to: string) {
    table.setColumnOrder((order) => {
      const target = order.indexOf(to)

      if (!order.includes(from) || target < 0 || from === to) {
        return order
      }

      const moved = order.filter((id) => id !== from)
      moved.splice(target, 0, from)

      return moved
    })
  }

  function dragColumn(event: DragEvent<HTMLElement>, from: string) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-storybook-column', from)
  }

  function dropColumn(event: DragEvent<HTMLElement>, to: string) {
    event.preventDefault()
    moveColumn(event.dataTransfer.getData('application/x-storybook-column'), to)
  }

  function reset() {
    table.reset()
    setSorting(INITIAL_SORTING)
    setSearch('')
    onResetCharacters()
    scroll.current?.scrollTo({ left: 0 })
  }

  return (
    <main className="tanstack-board">
      <section className="site-panel tanstack-panel" aria-labelledby="tanstack-title">
        <div className="tanstack-title">
          <div className="flex items-center gap-2">
            <h1 id="tanstack-title" className="screen-title">
              모험단 캐릭터
            </h1>
            <span className="num text-sm text-fg-subtle" aria-live="polite">
              {formatNumber(filtered)}명
            </span>
          </div>
          <Button size="sm" variant="ghost" onClick={reset}>
            <RefreshIcon /> 전체 초기화
          </Button>
        </div>
        <div className="tanstack-toolbar">
          <div className="tanstack-search">
            <TextField size="sm">
              <TextFieldInput
                type="search"
                placeholder="캐릭터 검색"
                aria-label="캐릭터 검색"
                value={search}
                onChange={updateSearch}
              />
            </TextField>
          </div>
          <div className="tanstack-toolbar-actions">
            <ColumnFilters table={table} />
            <ColumnSettings table={table} labels={LABELS} moveColumn={moveColumn} />
            <Button
              size="sm"
              aria-pressed={grouped}
              variant={grouped ? 'primary' : 'secondary'}
              onClick={changeGrouping}
            >
              <AdventureIcon /> 모험단별 보기
            </Button>
          </div>
        </div>
        {selected > 0 && (
          <div className="tanstack-selection">
            <span className="num text-sm font-semibold">{formatNumber(selected)}명 선택</span>
            <Button size="sm" onClick={publishSelection}>
              선택 공개
            </Button>
            <Button size="sm" onClick={hideSelection}>
              선택 숨김
            </Button>
          </div>
        )}
        <TableScroll render={<div className="tanstack-scroll" ref={scroll} />}>
          <table
            className="table table-fixed tanstack-table"
            data-pinned="true"
            aria-labelledby="tanstack-title"
            style={{ minWidth: columns.reduce((width, column) => width + column.getSize(), 0) }}
          >
            <colgroup>
              {columns.map((column) => (
                <col key={column.id} style={{ width: column.getSize() }} />
              ))}
            </colgroup>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => (
                    <HeaderCell
                      key={header.id}
                      header={header}
                      onDrag={dragColumn}
                      onDrop={dropColumn}
                    />
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              <CharacterRows table={table} columns={columns} />
            </tbody>
          </table>
        </TableScroll>
        <TablePagination table={table} />
      </section>
    </main>
  )
}
