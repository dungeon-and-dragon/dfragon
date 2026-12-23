import {
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnPinningState,
  type ExpandedState,
  type FilterFn,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
  type Updater
} from '@tanstack/react-table'
import {
  cloneElement,
  Fragment,
  isValidElement,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react'

export type TableSort = { id: string; desc: boolean }

export type TableSortValue = number | string | boolean | null | undefined

export type TableColumnPinPosition = 'left' | 'right'

export type TableColumnPinning = {
  left?: readonly string[]
  right?: readonly string[]
}

export type TableColumnVisibility = Readonly<Record<string, boolean>>

export type TableColumnFilter = { id: string; value: unknown }

export type TableRowSelection = Readonly<Record<string, boolean>>

export type TableExpanded = Readonly<Record<string, boolean>>

export type TablePaginationState = { pageIndex: number; pageSize: number }

export interface TableRowState {
  id: string
  selected: boolean
  canSelect: boolean
  expanded: boolean
  canExpand: boolean
  toggleSelected: (selected?: boolean) => void
  toggleExpanded: (expanded?: boolean) => void
}

export interface TableHeaderState {
  totalRowCount: number
  filteredRowCount: number
  isAllFilteredRowsSelected: boolean
  isSomeFilteredRowsSelected: boolean
  toggleAllFilteredRowsSelected: (selected?: boolean) => void
  isAllPageRowsSelected: boolean
  isSomePageRowsSelected: boolean
  toggleAllPageRowsSelected: (selected?: boolean) => void
}

export interface TableColumnState {
  id: string
  visible: boolean
  canHide: boolean
  canSort: boolean
  sortDirection: 'asc' | 'desc' | false
  sortIndex: number
  canFilter: boolean
  filterValue: unknown
  canPin: boolean
  pinned: TableColumnPinPosition | false
  pinOffset?: number
  pinStyle?: CSSProperties
  isLastPinnedLeft: boolean
  isFirstPinnedRight: boolean
  size?: number
  toggleSort: (multi?: boolean) => void
  setFilterValue: (value: unknown) => void
  pin: (position: TableColumnPinPosition | false) => void
  toggleVisibility: (visible?: boolean) => void
}

export interface TableColumn<T> {
  id: string
  col?: ReactNode
  header?: ReactNode | ((column: TableColumnState, header: TableHeaderState) => ReactNode)
  cell?: (data: T, index: number, column: TableColumnState, row: TableRowState) => ReactNode
  compare?: (a: T, b: T) => number
  sortValue?: (row: T) => TableSortValue
  filterValue?: (row: T) => unknown
  filterFn?: (row: T, filterValue: unknown) => boolean
  size?: number
  minSize?: number
  maxSize?: number
  enableSorting?: boolean
  enableColumnFilter?: boolean
  enableGlobalFilter?: boolean
  enablePinning?: boolean
  enableHiding?: boolean
  sortDescFirst?: boolean
}

export interface DataTableOptions<T> {
  data: readonly T[]
  getRowId: (row: T, index: number) => string
  columns: readonly (TableColumn<T> | false | null | undefined)[]
  sort?: TableSort
  sorting?: readonly TableSort[]
  defaultSorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  multiSort?: boolean
  globalFilter?: string
  defaultGlobalFilter?: string
  onGlobalFilterChange?: (value: string) => void
  globalFilterFn?: (row: T, filterValue: string) => boolean
  columnFilters?: readonly TableColumnFilter[]
  defaultColumnFilters?: readonly TableColumnFilter[]
  onColumnFiltersChange?: (filters: TableColumnFilter[]) => void
  columnPinning?: TableColumnPinning
  defaultColumnPinning?: TableColumnPinning
  onColumnPinningChange?: (pinning: TableColumnPinning) => void
  columnVisibility?: TableColumnVisibility
  defaultColumnVisibility?: TableColumnVisibility
  onColumnVisibilityChange?: (visibility: Record<string, boolean>) => void
  enableRowSelection?: boolean | ((row: T) => boolean)
  rowSelection?: TableRowSelection
  defaultRowSelection?: TableRowSelection
  onRowSelectionChange?: (selection: Record<string, boolean>) => void
  enableExpanding?: boolean | ((row: T) => boolean)
  singleExpand?: boolean
  expanded?: TableExpanded
  defaultExpanded?: TableExpanded
  onExpandedChange?: (expanded: Record<string, boolean>) => void
  enablePagination?: boolean
  pagination?: TablePaginationState
  defaultPagination?: TablePaginationState
  onPaginationChange?: (pagination: TablePaginationState) => void
}

export interface DataTableRow<T> extends TableRowState {
  original: T
  cells: ReactNode[] | null
}

export interface DataTableResult<T = unknown> {
  colgroup: ReactNode
  header: ReactNode
  rows: readonly DataTableRow<T>[]
  totalRowCount: number
  filteredRowCount: number
  visibleColumns: readonly TableColumnState[]
  allColumns: readonly TableColumnState[]
  getColumn: (id: string) => TableColumnState | undefined
  sorting: readonly TableSort[]
  setSorting: (sorting: TableSort[] | ((current: TableSort[]) => TableSort[])) => void
  toggleSort: (id: string, multi?: boolean) => void
  clearSorting: () => void
  globalFilter: string
  setGlobalFilter: (value: string | ((current: string) => string)) => void
  columnFilters: readonly TableColumnFilter[]
  setColumnFilters: (
    filters:
      | readonly TableColumnFilter[]
      | ((current: TableColumnFilter[]) => readonly TableColumnFilter[])
  ) => void
  setColumnFilter: (id: string, value: unknown) => void
  clearFilters: () => void
  hasActiveFilters: boolean
  columnPinning: Required<TableColumnPinning>
  setColumnPinning: (
    pinning: TableColumnPinning | ((current: Required<TableColumnPinning>) => TableColumnPinning)
  ) => void
  pinColumn: (id: string, position: TableColumnPinPosition | false) => void
  hasPinnedColumns: boolean
  columnVisibility: Record<string, boolean>
  setColumnVisibility: (
    visibility:
      | TableColumnVisibility
      | ((current: Record<string, boolean>) => TableColumnVisibility)
  ) => void
  toggleColumnVisibility: (id: string, visible?: boolean) => void
  rowSelection: Record<string, boolean>
  setRowSelection: (
    selection: TableRowSelection | ((current: Record<string, boolean>) => TableRowSelection)
  ) => void
  selectedRows: readonly DataTableRow<T>[]
  hiddenSelectedCount: number
  otherPageSelectedCount: number
  isAllFilteredRowsSelected: boolean
  isSomeFilteredRowsSelected: boolean
  toggleRowSelected: (id: string, selected?: boolean) => void
  toggleAllFilteredRowsSelected: (selected?: boolean) => void
  isAllPageRowsSelected: boolean
  isSomePageRowsSelected: boolean
  toggleAllPageRowsSelected: (selected?: boolean) => void
  clearRowSelection: () => void
  expanded: Record<string, boolean>
  setExpanded: (
    expanded: TableExpanded | ((current: Record<string, boolean>) => TableExpanded)
  ) => void
  toggleRowExpanded: (id: string, expanded?: boolean) => void
  clearExpanded: () => void
  pagination: TablePaginationState
  pageCount: number
  setPagination: (
    pagination: TablePaginationState | ((current: TablePaginationState) => TablePaginationState)
  ) => void
  setPageIndex: (pageIndex: number) => void
  setPageSize: (pageSize: number) => void
  totalWidth: number | undefined
  reset: () => void
}

type PinningStateNormalized = { left: string[]; right: string[] }

type PinnedCellProps = {
  style?: CSSProperties
  'data-pinned'?: TableColumnPinPosition
  'data-pinned-edge'?: string
}

function normalizeSortValue(value: TableSortValue): number | string | boolean | undefined {
  if (value == null || (typeof value === 'number' && Number.isNaN(value))) {
    return undefined
  }

  return value
}

function normalizeSorting(sorting?: readonly TableSort[]): TableSort[] {
  if (sorting === undefined) {
    return []
  }

  return sorting.map((entry) => ({ id: entry.id, desc: entry.desc }))
}

function normalizePinning(pinning?: TableColumnPinning): PinningStateNormalized {
  const left = pinning?.left !== undefined ? [...pinning.left] : []
  const right = pinning?.right !== undefined ? [...pinning.right] : []

  return { left, right }
}

function isEmptyFilterValue(value: unknown): boolean {
  return value === undefined || value === null || value === ''
}

function normalizeColumnFilters(filters?: readonly TableColumnFilter[]): TableColumnFilter[] {
  if (filters === undefined) {
    return []
  }

  return filters
    .filter((entry) => !isEmptyFilterValue(entry.value))
    .map((entry) => ({ id: entry.id, value: entry.value }))
}

function normalizeVisibility(visibility?: TableColumnVisibility): Record<string, boolean> {
  if (visibility === undefined) {
    return {}
  }

  return { ...visibility }
}

const DEFAULT_PAGE_SIZE = 10

function computePageCount(
  hasPagination: boolean,
  filteredRowCount: number,
  pageSize: number
): number {
  if (hasPagination) {
    return Math.ceil(filteredRowCount / pageSize)
  }

  if (filteredRowCount > 0) {
    return 1
  }

  return 0
}

function normalizePagination(pagination?: TablePaginationState): TablePaginationState {
  const rawIndex = pagination?.pageIndex
  const rawSize = pagination?.pageSize
  const pageIndex =
    rawIndex !== undefined && Number.isFinite(rawIndex) ? Math.max(0, Math.floor(rawIndex)) : 0
  const pageSize =
    rawSize !== undefined && Number.isFinite(rawSize)
      ? Math.max(1, Math.floor(rawSize))
      : DEFAULT_PAGE_SIZE

  return { pageIndex, pageSize }
}

function normalizeBooleanMap(
  map?: Readonly<Record<string, boolean>>,
  single = false
): Record<string, boolean> {
  if (map === undefined) {
    return {}
  }

  const normalized: Record<string, boolean> = {}

  for (const [id, enabled] of Object.entries(map)) {
    if (enabled === true) {
      normalized[id] = true

      if (single) {
        return normalized
      }
    }
  }

  return normalized
}

function resolveActiveSorting(
  sort: TableSort | undefined,
  legacySingleSorting: TableSort[],
  controlledSorting: readonly TableSort[] | undefined,
  uncontrolledSorting: TableSort[]
): TableSort[] {
  if (sort !== undefined) {
    return legacySingleSorting
  }

  if (controlledSorting !== undefined) {
    return normalizeSorting(controlledSorting)
  }

  return uncontrolledSorting
}

function applyUpdater<Value>(updater: Updater<Value>, current: Value): Value {
  if (typeof updater === 'function') {
    return (updater as (previous: Value) => Value)(current)
  }

  return updater
}

function isColumnSortable<T>(column: TableColumn<T> | undefined): boolean {
  if (column === undefined || column.enableSorting === false) {
    return false
  }

  return column.compare !== undefined || column.sortValue !== undefined
}

function isColumnFilterable<T>(column: TableColumn<T> | undefined): boolean {
  if (column === undefined || column.enableColumnFilter === false) {
    return false
  }

  return column.filterFn !== undefined || column.filterValue !== undefined
}

function isColumnGloballySearchable<T>(column: TableColumn<T>): boolean {
  if (column.enableGlobalFilter !== true) {
    return false
  }

  return column.filterValue !== undefined || column.sortValue !== undefined
}

function columnFilterFn<T>(column: TableColumn<T>): FilterFn<T> | undefined {
  if (!isColumnFilterable(column)) {
    return undefined
  }

  const { filterFn, filterValue } = column
  const predicate: FilterFn<T> = (row, _columnId, value) => {
    if (filterFn !== undefined) {
      return filterFn(row.original, value)
    }

    return filterValue!(row.original) === value
  }

  predicate.autoRemove = isEmptyFilterValue

  return predicate
}

function columnDefinition<T>(
  column: TableColumn<T>,
  descending: boolean,
  isGlobalTarget: boolean
): ColumnDef<T> {
  const { id, compare, sortValue, filterValue } = column
  const enablePinning = column.enablePinning !== false
  const enableHiding = column.enableHiding !== false
  const filterFn = columnFilterFn(column)
  const enableColumnFilter = filterFn !== undefined
  const enableGlobalFilter = isGlobalTarget || isColumnGloballySearchable(column)
  const common = {
    id,
    enablePinning,
    enableHiding,
    enableColumnFilter,
    enableGlobalFilter,
    filterFn,
    sortDescFirst: column.sortDescFirst,
    size: column.size,
    minSize: column.minSize,
    maxSize: column.maxSize
  }

  const needsAccessorForFilter = enableColumnFilter || enableGlobalFilter
  const filterAccessor = (row: T): unknown => (filterValue !== undefined ? filterValue(row) : row)

  if (column.enableSorting === false) {
    if (needsAccessorForFilter) {
      return { ...common, accessorFn: filterAccessor, enableSorting: false }
    }

    return { ...common, enableSorting: false }
  }

  if (sortValue !== undefined) {
    // TanStack Table 8.21.3의 sortUndefined: 'last'는 양쪽이 undefined여도 1을 반환해 보조 정렬과 동점 순서를 깨뜨린다.
    const sortUndefined = descending ? -1 : 1

    return {
      ...common,
      accessorFn: (row) => normalizeSortValue(sortValue(row)),
      sortingFn: 'basic',
      sortUndefined
    }
  }

  if (compare === undefined) {
    if (needsAccessorForFilter) {
      return { ...common, accessorFn: filterAccessor, enableSorting: false }
    }

    return { ...common, enableSorting: false }
  }

  return {
    ...common,
    accessorFn: (row) => row,
    sortUndefined: false,
    sortingFn: (a, b) => compare(a.original, b.original)
  }
}

function effectivePinning<T>(
  pinning: PinningStateNormalized,
  columnsById: ReadonlyMap<string, TableColumn<T>>
): PinningStateNormalized {
  const leftSeen = new Set<string>()
  const left: string[] = []

  for (const id of pinning.left) {
    if (leftSeen.has(id) || columnsById.get(id)?.enablePinning === false) {
      continue
    }

    leftSeen.add(id)
    left.push(id)
  }

  const rightSeen = new Set<string>()
  const right: string[] = []

  for (const id of pinning.right) {
    if (leftSeen.has(id) || rightSeen.has(id) || columnsById.get(id)?.enablePinning === false) {
      continue
    }

    rightSeen.add(id)
    right.push(id)
  }

  return { left, right }
}

function effectiveVisibility<T>(
  visibility: Readonly<Record<string, boolean>>,
  columnsById: ReadonlyMap<string, TableColumn<T>>
): Record<string, boolean> {
  const resolved: Record<string, boolean> = {}

  for (const [id, visible] of Object.entries(visibility)) {
    resolved[id] = columnsById.get(id)?.enableHiding === false ? true : visible
  }

  return resolved
}

function withPinnedAttributes(node: ReactNode, column: TableColumnState): ReactNode {
  if (column.pinned === false || !isValidElement<PinnedCellProps>(node)) {
    return node
  }

  if (node.type !== 'th' && node.type !== 'td') {
    return node
  }

  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const defaultEdge = isEdge ? 'true' : undefined
  const existingPinned = node.props['data-pinned']
  const existingEdge = node.props['data-pinned-edge']
  const mergedPinned = existingPinned !== undefined ? existingPinned : column.pinned
  const mergedEdge = existingEdge !== undefined ? existingEdge : defaultEdge
  const mergedStyle =
    column.pinStyle !== undefined ? { ...column.pinStyle, ...node.props.style } : node.props.style

  return cloneElement(node, {
    'data-pinned': mergedPinned,
    'data-pinned-edge': mergedEdge,
    style: mergedStyle
  })
}

function resolveCol<T>(
  definition: TableColumn<T> | undefined,
  state: TableColumnState | undefined
): ReactNode {
  if (definition?.col != null) {
    return definition.col
  }

  if (definition?.size !== undefined && state?.size !== undefined) {
    return <col style={{ width: state.size }} />
  }

  return <col />
}

function pinOffsetOf<T>(
  column: Column<T, unknown>,
  pinned: TableColumnPinPosition | false
): number | undefined {
  if (pinned === 'left') {
    return column.getStart('left')
  }

  if (pinned === 'right') {
    return column.getAfter('right')
  }

  return undefined
}

function pinStyleOf(
  pinned: TableColumnPinPosition | false,
  offset: number | undefined
): CSSProperties | undefined {
  if (offset === undefined) {
    return undefined
  }

  if (pinned === 'left') {
    return { left: offset }
  }

  if (pinned === 'right') {
    return { right: offset }
  }

  return undefined
}

function resolveHeader<T>(
  definition: TableColumn<T> | undefined,
  state: TableColumnState,
  headerState: TableHeaderState
): ReactNode {
  const header = definition?.header

  if (typeof header === 'function') {
    return withPinnedAttributes(header(state, headerState), state)
  }

  return withPinnedAttributes(header, state)
}

function resolveCell<T>(
  definition: TableColumn<T> | undefined,
  data: T,
  index: number,
  state: TableColumnState,
  rowState: TableRowState
): ReactNode {
  const cell = definition?.cell?.(data, index, state, rowState)

  return withPinnedAttributes(cell, state)
}

function computeTotalWidth<T>(
  visibleColumns: readonly TableColumnState[],
  columnsById: ReadonlyMap<string, TableColumn<T>>
): number | undefined {
  if (visibleColumns.length === 0) {
    return undefined
  }

  let total = 0

  for (const column of visibleColumns) {
    if (columnsById.get(column.id)?.size === undefined || column.size === undefined) {
      return undefined
    }

    total += column.size
  }

  return total
}

export function useDataTable<T>({
  data,
  getRowId,
  columns,
  sort,
  sorting: controlledSorting,
  defaultSorting,
  onSortingChange,
  multiSort = false,
  globalFilter: controlledGlobalFilter,
  defaultGlobalFilter = '',
  onGlobalFilterChange,
  globalFilterFn,
  columnFilters: controlledColumnFilters,
  defaultColumnFilters,
  onColumnFiltersChange,
  columnPinning: controlledPinning,
  defaultColumnPinning,
  onColumnPinningChange,
  columnVisibility: controlledVisibility,
  defaultColumnVisibility,
  onColumnVisibilityChange,
  enableRowSelection = false,
  rowSelection: controlledRowSelection,
  defaultRowSelection,
  onRowSelectionChange,
  enableExpanding = false,
  singleExpand = false,
  expanded: controlledExpanded,
  defaultExpanded,
  onExpandedChange,
  enablePagination = false,
  pagination: controlledPagination,
  defaultPagination,
  onPaginationChange
}: DataTableOptions<T>): DataTableResult<T> {
  const hasPagination =
    enablePagination || controlledPagination !== undefined || defaultPagination !== undefined
  const [uncontrolledSorting, setUncontrolledSorting] = useState<TableSort[]>(() =>
    normalizeSorting(defaultSorting)
  )
  const [uncontrolledGlobalFilter, setUncontrolledGlobalFilter] = useState(defaultGlobalFilter)
  const [uncontrolledColumnFilters, setUncontrolledColumnFilters] = useState<TableColumnFilter[]>(
    () => normalizeColumnFilters(defaultColumnFilters)
  )
  const [uncontrolledPinning, setUncontrolledPinning] = useState<PinningStateNormalized>(() =>
    normalizePinning(defaultColumnPinning)
  )
  const [uncontrolledVisibility, setUncontrolledVisibility] = useState<Record<string, boolean>>(
    () => normalizeVisibility(defaultColumnVisibility)
  )
  const [uncontrolledRowSelection, setUncontrolledRowSelection] = useState<Record<string, boolean>>(
    () => normalizeBooleanMap(defaultRowSelection)
  )
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState<Record<string, boolean>>(() =>
    normalizeBooleanMap(defaultExpanded, singleExpand)
  )
  const [uncontrolledPagination, setUncontrolledPagination] = useState<TablePaginationState>(() =>
    normalizePagination(defaultPagination)
  )
  const sortingRef = useRef(uncontrolledSorting)
  const globalFilterRef = useRef(uncontrolledGlobalFilter)
  const columnFiltersRef = useRef(uncontrolledColumnFilters)
  const pinningRef = useRef(uncontrolledPinning)
  const visibilityRef = useRef(uncontrolledVisibility)
  const rowSelectionRef = useRef(uncontrolledRowSelection)
  const expandedRef = useRef(uncontrolledExpanded)
  const paginationRef = useRef(uncontrolledPagination)

  const activeColumns = columns.filter(
    (column): column is TableColumn<T> => column != null && column !== false
  )
  const columnsById = new Map(activeColumns.map((column) => [column.id, column]))

  const legacySingleSorting =
    sort !== undefined && isColumnSortable(columnsById.get(sort.id)) ? [sort] : []
  const rawSorting = resolveActiveSorting(
    sort,
    legacySingleSorting,
    controlledSorting,
    uncontrolledSorting
  )
  const rawGlobalFilter =
    controlledGlobalFilter !== undefined ? controlledGlobalFilter : uncontrolledGlobalFilter
  const trimmedGlobalFilter = rawGlobalFilter.trim()
  const rawColumnFilters =
    controlledColumnFilters !== undefined
      ? normalizeColumnFilters(controlledColumnFilters)
      : uncontrolledColumnFilters
  const effectiveColumnFilters = rawColumnFilters.filter((entry) =>
    isColumnFilterable(columnsById.get(entry.id))
  )

  const rawPinning =
    controlledPinning !== undefined ? normalizePinning(controlledPinning) : uncontrolledPinning
  const rawVisibility =
    controlledVisibility !== undefined
      ? normalizeVisibility(controlledVisibility)
      : uncontrolledVisibility
  const rawRowSelection =
    controlledRowSelection !== undefined
      ? normalizeBooleanMap(controlledRowSelection)
      : uncontrolledRowSelection
  const rawExpanded =
    controlledExpanded !== undefined
      ? normalizeBooleanMap(controlledExpanded, singleExpand)
      : normalizeBooleanMap(uncontrolledExpanded, singleExpand)
  const rawPagination =
    controlledPagination !== undefined
      ? normalizePagination(controlledPagination)
      : uncontrolledPagination

  const resolvedPinning = effectivePinning(rawPinning, columnsById)
  const resolvedVisibility = effectiveVisibility(rawVisibility, columnsById)
  const sortDirectionById = new Map(rawSorting.map((entry) => [entry.id, entry.desc]))
  const globalTargetId =
    globalFilterFn !== undefined
      ? activeColumns.find((column) => column.enableGlobalFilter !== false)?.id
      : undefined
  const hasGlobalTarget =
    globalTargetId !== undefined ||
    activeColumns.some((column) => isColumnGloballySearchable(column))
  const definitions = activeColumns.map((column) =>
    columnDefinition(
      column,
      sortDirectionById.get(column.id) === true,
      globalTargetId === column.id
    )
  )

  if (controlledSorting !== undefined || sort !== undefined) {
    sortingRef.current = rawSorting
  }

  if (controlledGlobalFilter !== undefined) {
    globalFilterRef.current = rawGlobalFilter
  }

  if (controlledColumnFilters !== undefined) {
    columnFiltersRef.current = effectiveColumnFilters
  }

  if (controlledPinning !== undefined) {
    pinningRef.current = resolvedPinning
  }

  if (controlledVisibility !== undefined) {
    visibilityRef.current = resolvedVisibility
  }

  if (controlledRowSelection !== undefined) {
    rowSelectionRef.current = rawRowSelection
  }

  if (controlledExpanded !== undefined) {
    expandedRef.current = rawExpanded
  }

  if (controlledPagination !== undefined) {
    paginationRef.current = rawPagination
  }

  // data 참조가 같아도 getRowId나 각 열의 sortValue, compare 클로저 변경이 즉시 정렬에 반영되도록 새 배열을 넘긴다.
  const tableData = [...data]
  const coreRowModel = getCoreRowModel<T>()
  const filteredRowModel = getFilteredRowModel<T>()
  const sortedRowModel = getSortedRowModel<T>()
  const expandedRowModel = getExpandedRowModel<T>()

  const resolvedGlobalFilterFn: FilterFn<T> = (row, columnId, value) => {
    const query = String(value)

    if (globalFilterFn !== undefined) {
      return globalFilterFn(row.original, query)
    }

    const definition = columnsById.get(columnId)
    const raw =
      definition?.filterValue !== undefined
        ? definition.filterValue(row.original)
        : definition?.sortValue?.(row.original)

    if (raw == null) {
      return false
    }

    return String(raw).toLowerCase().includes(query.toLowerCase())
  }

  function handleSortingChange(updater: Updater<SortingState>) {
    if (sort !== undefined) {
      return
    }

    const base = controlledSorting !== undefined ? rawSorting : sortingRef.current
    const applied = applyUpdater(updater, base)
    const next = normalizeSorting(applied)

    if (controlledSorting === undefined) {
      sortingRef.current = next
      setUncontrolledSorting(next)
    }

    onSortingChange?.(next)
  }

  function handleGlobalFilterChange(updater: Updater<string>) {
    const base = controlledGlobalFilter !== undefined ? rawGlobalFilter : globalFilterRef.current
    const next = applyUpdater(updater, base)

    if (controlledGlobalFilter === undefined) {
      globalFilterRef.current = next
      setUncontrolledGlobalFilter(next)
    }

    onGlobalFilterChange?.(next)
  }

  function handleColumnFiltersChange(updater: Updater<ColumnFiltersState>) {
    const base =
      controlledColumnFilters !== undefined ? effectiveColumnFilters : columnFiltersRef.current
    const applied = applyUpdater(updater, base)
    const next = normalizeColumnFilters(applied).filter((entry) =>
      isColumnFilterable(columnsById.get(entry.id))
    )

    if (controlledColumnFilters === undefined) {
      columnFiltersRef.current = next
      setUncontrolledColumnFilters(next)
    }

    onColumnFiltersChange?.(next)
  }

  function handlePinningChange(updater: Updater<ColumnPinningState>) {
    const base = controlledPinning !== undefined ? resolvedPinning : pinningRef.current
    const applied = applyUpdater(updater, base)
    const normalized = normalizePinning(applied)
    const next = effectivePinning(normalized, columnsById)

    if (controlledPinning === undefined) {
      pinningRef.current = next
      setUncontrolledPinning(next)
    }

    onColumnPinningChange?.(next)
  }

  function handleVisibilityChange(updater: Updater<Record<string, boolean>>) {
    const base = controlledVisibility !== undefined ? resolvedVisibility : visibilityRef.current
    const applied = applyUpdater(updater, base)
    const normalized = normalizeVisibility(applied)
    const next = effectiveVisibility(normalized, columnsById)

    if (controlledVisibility === undefined) {
      visibilityRef.current = next
      setUncontrolledVisibility(next)
    }

    onColumnVisibilityChange?.(next)
  }

  function handleRowSelectionChange(updater: Updater<RowSelectionState>) {
    const base = controlledRowSelection !== undefined ? rawRowSelection : rowSelectionRef.current
    const applied = applyUpdater(updater, base)
    const next = normalizeBooleanMap(applied)

    if (controlledRowSelection === undefined) {
      rowSelectionRef.current = next
      setUncontrolledRowSelection(next)
    }

    onRowSelectionChange?.(next)
  }

  function handleExpandedChange(updater: Updater<ExpandedState>) {
    const base = controlledExpanded !== undefined ? rawExpanded : expandedRef.current
    const applied = applyUpdater(updater, base)
    const next = typeof applied === 'boolean' ? {} : normalizeBooleanMap(applied, singleExpand)

    if (controlledExpanded === undefined) {
      expandedRef.current = next
      setUncontrolledExpanded(next)
    }

    onExpandedChange?.(next)
  }

  function handlePaginationChange(updater: Updater<PaginationState>) {
    if (!hasPagination) {
      return
    }

    const base = controlledPagination !== undefined ? rawPagination : paginationRef.current
    const applied = applyUpdater(updater, base)
    const next = normalizePagination(applied)

    if (controlledPagination === undefined) {
      paginationRef.current = next
      setUncontrolledPagination(next)
    }

    onPaginationChange?.(next)
  }

  const canSelectRowOption =
    typeof enableRowSelection === 'function'
      ? (row: { original: T }) => enableRowSelection(row.original)
      : enableRowSelection === true
  const canExpandRowOption =
    typeof enableExpanding === 'function'
      ? (row: { original: T }) => enableExpanding(row.original)
      : () => enableExpanding === true

  const table = useReactTable({
    data: tableData,
    columns: definitions,
    getRowId,
    state: {
      sorting: rawSorting,
      globalFilter: trimmedGlobalFilter,
      columnFilters: effectiveColumnFilters,
      columnPinning: resolvedPinning,
      columnVisibility: resolvedVisibility,
      rowSelection: rawRowSelection,
      expanded: rawExpanded
    },
    enableMultiSort: true,
    enableSortingRemoval: true,
    enableRowSelection: canSelectRowOption,
    enableExpanding: enableExpanding !== false,
    getRowCanExpand: canExpandRowOption,
    paginateExpandedRows: false,
    autoResetPageIndex: false,
    autoResetExpanded: false,
    globalFilterFn: resolvedGlobalFilterFn,
    getColumnCanGlobalFilter: (column) => {
      if (globalFilterFn !== undefined) {
        return column.id === globalTargetId
      }

      const definition = columnsById.get(column.id)

      return definition !== undefined && isColumnGloballySearchable(definition)
    },
    onSortingChange: handleSortingChange,
    onGlobalFilterChange: handleGlobalFilterChange,
    onColumnFiltersChange: handleColumnFiltersChange,
    onColumnPinningChange: handlePinningChange,
    onColumnVisibilityChange: handleVisibilityChange,
    onRowSelectionChange: handleRowSelectionChange,
    onExpandedChange: handleExpandedChange,
    getCoreRowModel: coreRowModel,
    getFilteredRowModel: filteredRowModel,
    getSortedRowModel: sortedRowModel,
    getExpandedRowModel: expandedRowModel
  })

  function toggleSort(id: string, multi?: boolean) {
    if (!columnsById.has(id)) {
      return
    }

    const column = table.getColumn(id)

    if (column === undefined || !column.getCanSort()) {
      return
    }

    column.toggleSorting(undefined, multi ?? multiSort)
  }

  function clearSorting() {
    handleSortingChange([])
  }

  function setColumnFilter(id: string, value: unknown) {
    if (!columnsById.has(id)) {
      return
    }

    const column = table.getColumn(id)

    if (column === undefined || !column.getCanFilter()) {
      return
    }

    handleColumnFiltersChange((current) => {
      const rest = current.filter((entry) => entry.id !== id)

      if (isEmptyFilterValue(value)) {
        return rest
      }

      return [...rest, { id, value }]
    })
  }

  function clearFilters() {
    handleGlobalFilterChange('')
    handleColumnFiltersChange([])
  }

  function pinColumn(id: string, position: TableColumnPinPosition | false) {
    if (!columnsById.has(id)) {
      return
    }

    const column = table.getColumn(id)

    if (column === undefined || !column.getCanPin()) {
      return
    }

    column.pin(position)
  }

  function toggleColumnVisibility(id: string, visible?: boolean) {
    if (!columnsById.has(id)) {
      return
    }

    const column = table.getColumn(id)

    if (column === undefined || !column.getCanHide()) {
      return
    }

    column.toggleVisibility(visible)
  }

  const coreSelectableRows = table.getCoreRowModel().flatRows.filter((row) => row.getCanSelect())
  const filteredSelectableRows = table
    .getFilteredRowModel()
    .flatRows.filter((row) => row.getCanSelect())
  const filteredSelectableIds = new Set(filteredSelectableRows.map((row) => row.id))
  const selectedFilteredCount = filteredSelectableRows.filter(
    (row) => rawRowSelection[row.id] === true
  ).length
  const isAllFilteredRowsSelected =
    filteredSelectableRows.length > 0 && selectedFilteredCount === filteredSelectableRows.length
  const isSomeFilteredRowsSelected =
    selectedFilteredCount > 0 && selectedFilteredCount < filteredSelectableRows.length
  const hiddenSelectedCount = coreSelectableRows.filter(
    (row) => rawRowSelection[row.id] === true && !filteredSelectableIds.has(row.id)
  ).length

  function toggleRowSelected(id: string, selected?: boolean) {
    const row = table.getCoreRowModel().rowsById[id]

    if (row === undefined || !row.getCanSelect()) {
      return
    }

    handleRowSelectionChange((current) => {
      const normalized = normalizeBooleanMap(current)
      const nextSelected = selected ?? normalized[id] !== true
      const next = { ...normalized }

      if (nextSelected) {
        next[id] = true
      } else {
        delete next[id]
      }

      return next
    })
  }

  function toggleAllFilteredRowsSelected(selected?: boolean) {
    handleRowSelectionChange((current) => {
      const next = normalizeBooleanMap(current)
      const allSelectedNow =
        filteredSelectableRows.length > 0 &&
        filteredSelectableRows.every((row) => next[row.id] === true)
      const nextSelected = selected ?? !allSelectedNow

      for (const row of filteredSelectableRows) {
        if (nextSelected) {
          next[row.id] = true
        } else {
          delete next[row.id]
        }
      }

      return next
    })
  }

  function clearRowSelection() {
    handleRowSelectionChange({})
  }

  function toggleRowExpanded(id: string, expanded?: boolean) {
    const row = table.getCoreRowModel().rowsById[id]

    if (row === undefined || !row.getCanExpand()) {
      return
    }

    handleExpandedChange((current) => {
      const currentMap =
        typeof current === 'boolean' ? {} : normalizeBooleanMap(current, singleExpand)
      const nextExpanded = expanded ?? currentMap[id] !== true

      if (nextExpanded && singleExpand) {
        return { [id]: true }
      }

      const next = { ...currentMap }

      if (nextExpanded) {
        next[id] = true
      } else {
        delete next[id]
      }

      return next
    })
  }

  function clearExpanded() {
    handleExpandedChange({})
  }

  function reset() {
    if (sort === undefined && controlledSorting === undefined) {
      const initialSorting = normalizeSorting(defaultSorting)
      sortingRef.current = initialSorting
      setUncontrolledSorting(initialSorting)
    }

    if (controlledGlobalFilter === undefined) {
      globalFilterRef.current = defaultGlobalFilter
      setUncontrolledGlobalFilter(defaultGlobalFilter)
    }

    if (controlledColumnFilters === undefined) {
      const initialFilters = normalizeColumnFilters(defaultColumnFilters)
      columnFiltersRef.current = initialFilters
      setUncontrolledColumnFilters(initialFilters)
    }

    if (controlledPinning === undefined) {
      const initialPinning = normalizePinning(defaultColumnPinning)
      pinningRef.current = initialPinning
      setUncontrolledPinning(initialPinning)
    }

    if (controlledVisibility === undefined) {
      const initialVisibility = normalizeVisibility(defaultColumnVisibility)
      visibilityRef.current = initialVisibility
      setUncontrolledVisibility(initialVisibility)
    }

    if (controlledRowSelection === undefined) {
      const initialSelection = normalizeBooleanMap(defaultRowSelection)
      rowSelectionRef.current = initialSelection
      setUncontrolledRowSelection(initialSelection)
    }

    if (controlledExpanded === undefined) {
      const initialExpanded = normalizeBooleanMap(defaultExpanded, singleExpand)
      expandedRef.current = initialExpanded
      setUncontrolledExpanded(initialExpanded)
    }

    if (controlledPagination === undefined) {
      const initialPagination = normalizePagination(defaultPagination)
      paginationRef.current = initialPagination
      setUncontrolledPagination(initialPagination)
    }
  }

  const leftVisibleColumns = table.getLeftVisibleLeafColumns()
  const centerVisibleColumns = table.getCenterVisibleLeafColumns()
  const rightVisibleColumns = table.getRightVisibleLeafColumns()
  // pinOffset(getStart/getAfter)과 경계선 기준을 TanStack 고정 그룹 순서와 일치시킨다.
  const visibleLeafColumns = [
    ...leftVisibleColumns,
    ...centerVisibleColumns,
    ...rightVisibleColumns
  ]
  const lastPinnedLeftId = leftVisibleColumns.at(-1)?.id
  const firstPinnedRightId = rightVisibleColumns.at(0)?.id

  function createColumnState(column: Column<T, unknown>): TableColumnState {
    const definition = columnsById.get(column.id)
    const visible = column.getIsVisible()
    const canHide = column.getCanHide()
    const canSort = column.getCanSort()
    const sortDirection = column.getIsSorted()
    const sortIndex = column.getSortIndex()
    const canFilter = column.getCanFilter()
    const filterValue = column.getFilterValue()
    const canPin = column.getCanPin()
    const pinned = column.getIsPinned()
    const pinOffset = pinOffsetOf(column, pinned)
    const pinStyle = pinStyleOf(pinned, pinOffset)
    const size = definition?.size !== undefined ? column.getSize() : undefined
    const isLastPinnedLeft = pinned === 'left' && column.id === lastPinnedLeftId
    const isFirstPinnedRight = pinned === 'right' && column.id === firstPinnedRightId

    return {
      id: column.id,
      visible,
      canHide,
      canSort,
      sortDirection,
      sortIndex,
      canFilter,
      filterValue,
      canPin,
      pinned,
      pinOffset,
      pinStyle,
      isLastPinnedLeft,
      isFirstPinnedRight,
      size,
      toggleSort: (multi?: boolean) => toggleSort(column.id, multi),
      setFilterValue: (nextValue: unknown) => setColumnFilter(column.id, nextValue),
      pin: (position: TableColumnPinPosition | false) => pinColumn(column.id, position),
      toggleVisibility: (nextVisible?: boolean) => toggleColumnVisibility(column.id, nextVisible)
    }
  }

  const allColumns = table.getAllLeafColumns().map(createColumnState)
  const columnStatesById = new Map(allColumns.map((state) => [state.id, state]))
  const visibleColumns = visibleLeafColumns.flatMap((column) => {
    const state = columnStatesById.get(column.id)

    if (state === undefined) {
      return []
    }

    return [state]
  })
  const hasPinnedColumns = leftVisibleColumns.length > 0 || rightVisibleColumns.length > 0
  const totalWidth = computeTotalWidth(visibleColumns, columnsById)

  const hasColgroup = visibleColumns.some((state) => {
    const definition = columnsById.get(state.id)

    return definition?.col != null || definition?.size !== undefined
  })
  const colgroup = hasColgroup ? (
    <colgroup>
      {visibleColumns.map((state) => (
        <Fragment key={state.id}>{resolveCol(columnsById.get(state.id), state)}</Fragment>
      ))}
    </colgroup>
  ) : null

  const totalRowCount = data.length
  const filteredRowCount = table.getFilteredRowModel().rows.length
  const pageCount = computePageCount(hasPagination, filteredRowCount, rawPagination.pageSize)
  const maxPageIndex = Math.max(0, pageCount - 1)
  const safePageIndex = pageCount > 0 ? Math.min(rawPagination.pageIndex, maxPageIndex) : 0
  const paginationState: TablePaginationState = hasPagination
    ? { pageIndex: safePageIndex, pageSize: rawPagination.pageSize }
    : { pageIndex: 0, pageSize: Math.max(1, filteredRowCount) }
  const prePaginationRows = table.getSortedRowModel().rows
  const renderedSourceRows = hasPagination
    ? prePaginationRows.slice(
        safePageIndex * rawPagination.pageSize,
        (safePageIndex + 1) * rawPagination.pageSize
      )
    : table.getRowModel().rows
  const pageSelectableRows = renderedSourceRows.filter((row) => row.getCanSelect())
  const selectedPageCount = pageSelectableRows.filter(
    (row) => rawRowSelection[row.id] === true
  ).length
  const isAllPageRowsSelected =
    pageSelectableRows.length > 0 && selectedPageCount === pageSelectableRows.length
  const isSomePageRowsSelected =
    selectedPageCount > 0 && selectedPageCount < pageSelectableRows.length

  function toggleAllPageRowsSelected(selected?: boolean) {
    handleRowSelectionChange((current) => {
      const next = normalizeBooleanMap(current)
      const allSelectedNow =
        pageSelectableRows.length > 0 && pageSelectableRows.every((row) => next[row.id] === true)
      const nextSelected = selected ?? !allSelectedNow

      for (const row of pageSelectableRows) {
        if (nextSelected) {
          next[row.id] = true
        } else {
          delete next[row.id]
        }
      }

      return next
    })
  }

  const hasActiveFilters =
    (hasGlobalTarget && trimmedGlobalFilter.length > 0) || effectiveColumnFilters.length > 0
  const headerState: TableHeaderState = {
    totalRowCount,
    filteredRowCount,
    isAllFilteredRowsSelected,
    isSomeFilteredRowsSelected,
    toggleAllFilteredRowsSelected,
    isAllPageRowsSelected,
    isSomePageRowsSelected,
    toggleAllPageRowsSelected
  }

  const header = (
    <tr>
      {visibleColumns.map((state) => (
        <Fragment key={state.id}>
          {resolveHeader(columnsById.get(state.id), state, headerState)}
        </Fragment>
      ))}
    </tr>
  )

  const hasCells = activeColumns.some((column) => column.cell !== undefined)
  const rows: DataTableRow<T>[] = renderedSourceRows.map((row, index) => {
    const canSelect = row.getCanSelect()
    const canExpand = row.getCanExpand()
    const rowState: TableRowState = {
      id: row.id,
      selected: canSelect && rawRowSelection[row.id] === true,
      canSelect,
      expanded: canExpand && rawExpanded[row.id] === true,
      canExpand,
      toggleSelected: (selected?: boolean) => toggleRowSelected(row.id, selected),
      toggleExpanded: (expanded?: boolean) => toggleRowExpanded(row.id, expanded)
    }
    const cells = hasCells
      ? visibleColumns.map((state) => (
          <Fragment key={state.id}>
            {resolveCell(columnsById.get(state.id), row.original, index, state, rowState)}
          </Fragment>
        ))
      : null

    return { ...rowState, original: row.original, cells }
  })
  const selectedRows = rows.filter((row) => row.selected)
  const renderedSelectableIds = new Set(rows.filter((row) => row.canSelect).map((row) => row.id))
  const otherPageSelectedCount = hasPagination
    ? filteredSelectableRows.filter(
        (row) => rawRowSelection[row.id] === true && !renderedSelectableIds.has(row.id)
      ).length
    : 0

  function getColumn(id: string): TableColumnState | undefined {
    return columnStatesById.get(id)
  }

  function setSorting(next: TableSort[] | ((current: TableSort[]) => TableSort[])) {
    handleSortingChange(next)
  }

  function setColumnPinning(
    next: TableColumnPinning | ((current: Required<TableColumnPinning>) => TableColumnPinning)
  ) {
    function updater(current: ColumnPinningState): PinningStateNormalized {
      if (typeof next === 'function') {
        const currentPinning = normalizePinning(current)
        const updatedPinning = next(currentPinning)

        return normalizePinning(updatedPinning)
      }

      return normalizePinning(next)
    }

    handlePinningChange(updater)
  }

  function setColumnVisibility(
    next: TableColumnVisibility | ((current: Record<string, boolean>) => TableColumnVisibility)
  ) {
    function updater(current: Record<string, boolean>): Record<string, boolean> {
      if (typeof next === 'function') {
        return normalizeVisibility(next(current))
      }

      return normalizeVisibility(next)
    }

    handleVisibilityChange(updater)
  }

  function setGlobalFilter(next: string | ((current: string) => string)) {
    handleGlobalFilterChange(next)
  }

  function setColumnFilters(
    next:
      | readonly TableColumnFilter[]
      | ((current: TableColumnFilter[]) => readonly TableColumnFilter[])
  ) {
    function updater(current: ColumnFiltersState): ColumnFiltersState {
      if (typeof next === 'function') {
        const currentFilters = normalizeColumnFilters(current)
        const updatedFilters = next(currentFilters)

        return normalizeColumnFilters(updatedFilters)
      }

      return normalizeColumnFilters(next)
    }

    handleColumnFiltersChange(updater)
  }

  function setRowSelection(
    next: TableRowSelection | ((current: Record<string, boolean>) => TableRowSelection)
  ) {
    function updater(current: RowSelectionState): RowSelectionState {
      if (typeof next === 'function') {
        const currentSelection = normalizeBooleanMap(current)
        const updatedSelection = next(currentSelection)

        return normalizeBooleanMap(updatedSelection)
      }

      return normalizeBooleanMap(next)
    }

    handleRowSelectionChange(updater)
  }

  function setExpanded(
    next: TableExpanded | ((current: Record<string, boolean>) => TableExpanded)
  ) {
    function updater(current: ExpandedState): ExpandedState {
      if (typeof next === 'function') {
        const currentExpanded =
          typeof current === 'boolean' ? {} : normalizeBooleanMap(current, singleExpand)
        const updatedExpanded = next(currentExpanded)

        return normalizeBooleanMap(updatedExpanded, singleExpand)
      }

      return normalizeBooleanMap(next, singleExpand)
    }

    handleExpandedChange(updater)
  }

  function setPagination(
    next: TablePaginationState | ((current: TablePaginationState) => TablePaginationState)
  ) {
    function updater(current: PaginationState): PaginationState {
      const normalized = normalizePagination(current)
      const currentPageCount = Math.ceil(filteredRowCount / normalized.pageSize)
      const currentMaxIndex = Math.max(0, currentPageCount - 1)
      const clampedCurrent = {
        pageIndex: Math.min(normalized.pageIndex, currentMaxIndex),
        pageSize: normalized.pageSize
      }
      const applied = typeof next === 'function' ? next(clampedCurrent) : next
      const cleaned = normalizePagination(applied)
      const nextPageCount = Math.ceil(filteredRowCount / cleaned.pageSize)
      const nextMaxIndex = Math.max(0, nextPageCount - 1)

      return {
        pageIndex: Math.min(cleaned.pageIndex, nextMaxIndex),
        pageSize: cleaned.pageSize
      }
    }

    handlePaginationChange(updater)
  }

  function setPageIndex(pageIndex: number) {
    setPagination((current) => ({ ...current, pageIndex }))
  }

  function setPageSize(pageSize: number) {
    setPagination({ pageIndex: 0, pageSize })
  }

  return {
    colgroup,
    header,
    rows,
    totalRowCount,
    filteredRowCount,
    visibleColumns,
    allColumns,
    getColumn,
    sorting: rawSorting,
    setSorting,
    toggleSort,
    clearSorting,
    globalFilter: rawGlobalFilter,
    setGlobalFilter,
    columnFilters: effectiveColumnFilters,
    setColumnFilters,
    setColumnFilter,
    clearFilters,
    hasActiveFilters,
    columnPinning: resolvedPinning,
    setColumnPinning,
    pinColumn,
    hasPinnedColumns,
    columnVisibility: resolvedVisibility,
    setColumnVisibility,
    toggleColumnVisibility,
    rowSelection: rawRowSelection,
    setRowSelection,
    selectedRows,
    hiddenSelectedCount,
    otherPageSelectedCount,
    isAllFilteredRowsSelected,
    isSomeFilteredRowsSelected,
    toggleRowSelected,
    toggleAllFilteredRowsSelected,
    isAllPageRowsSelected,
    isSomePageRowsSelected,
    toggleAllPageRowsSelected,
    clearRowSelection,
    expanded: rawExpanded,
    setExpanded,
    toggleRowExpanded,
    clearExpanded,
    pagination: paginationState,
    pageCount,
    setPagination,
    setPageIndex,
    setPageSize,
    totalWidth,
    reset
  }
}
