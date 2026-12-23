import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type ColumnPinningState,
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

export interface TableColumnState {
  id: string
  visible: boolean
  canHide: boolean
  canSort: boolean
  sortDirection: 'asc' | 'desc' | false
  sortIndex: number
  canPin: boolean
  pinned: TableColumnPinPosition | false
  pinOffset?: number
  pinStyle?: CSSProperties
  isLastPinnedLeft: boolean
  isFirstPinnedRight: boolean
  size?: number
  toggleSort: (multi?: boolean) => void
  pin: (position: TableColumnPinPosition | false) => void
  toggleVisibility: (visible?: boolean) => void
}

export interface TableColumn<T> {
  id: string
  col?: ReactNode
  header?: ReactNode | ((column: TableColumnState) => ReactNode)
  cell?: (data: T, index: number, column: TableColumnState) => ReactNode
  compare?: (a: T, b: T) => number
  sortValue?: (row: T) => TableSortValue
  size?: number
  minSize?: number
  maxSize?: number
  enableSorting?: boolean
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
  columnPinning?: TableColumnPinning
  defaultColumnPinning?: TableColumnPinning
  onColumnPinningChange?: (pinning: TableColumnPinning) => void
  columnVisibility?: TableColumnVisibility
  defaultColumnVisibility?: TableColumnVisibility
  onColumnVisibilityChange?: (visibility: Record<string, boolean>) => void
}

export interface DataTableRow<T> {
  id: string
  original: T
  cells: ReactNode[] | null
}

export interface DataTableResult<T = unknown> {
  colgroup: ReactNode
  header: ReactNode
  rows: readonly DataTableRow<T>[]
  visibleColumns: readonly TableColumnState[]
  allColumns: readonly TableColumnState[]
  getColumn: (id: string) => TableColumnState | undefined
  sorting: readonly TableSort[]
  setSorting: (sorting: TableSort[] | ((current: TableSort[]) => TableSort[])) => void
  toggleSort: (id: string, multi?: boolean) => void
  clearSorting: () => void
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

function normalizeVisibility(visibility?: TableColumnVisibility): Record<string, boolean> {
  if (visibility === undefined) {
    return {}
  }

  return { ...visibility }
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

function columnDefinition<T>(column: TableColumn<T>, descending: boolean): ColumnDef<T> {
  const { id, compare, sortValue } = column
  const enablePinning = column.enablePinning !== false
  const enableHiding = column.enableHiding !== false
  const common = {
    id,
    enablePinning,
    enableHiding,
    sortDescFirst: column.sortDescFirst,
    size: column.size,
    minSize: column.minSize,
    maxSize: column.maxSize
  }

  if (column.enableSorting === false) {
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
  state: TableColumnState
): ReactNode {
  const header = definition?.header

  if (typeof header === 'function') {
    return withPinnedAttributes(header(state), state)
  }

  return withPinnedAttributes(header, state)
}

function resolveCell<T>(
  definition: TableColumn<T> | undefined,
  data: T,
  index: number,
  state: TableColumnState
): ReactNode {
  const cell = definition?.cell?.(data, index, state)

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
  columnPinning: controlledPinning,
  defaultColumnPinning,
  onColumnPinningChange,
  columnVisibility: controlledVisibility,
  defaultColumnVisibility,
  onColumnVisibilityChange
}: DataTableOptions<T>): DataTableResult<T> {
  const [uncontrolledSorting, setUncontrolledSorting] = useState<TableSort[]>(() =>
    normalizeSorting(defaultSorting)
  )
  const [uncontrolledPinning, setUncontrolledPinning] = useState<PinningStateNormalized>(() =>
    normalizePinning(defaultColumnPinning)
  )
  const [uncontrolledVisibility, setUncontrolledVisibility] = useState<Record<string, boolean>>(
    () => normalizeVisibility(defaultColumnVisibility)
  )
  const sortingRef = useRef(uncontrolledSorting)
  const pinningRef = useRef(uncontrolledPinning)
  const visibilityRef = useRef(uncontrolledVisibility)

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

  const rawPinning =
    controlledPinning !== undefined ? normalizePinning(controlledPinning) : uncontrolledPinning
  const rawVisibility =
    controlledVisibility !== undefined
      ? normalizeVisibility(controlledVisibility)
      : uncontrolledVisibility

  const resolvedPinning = effectivePinning(rawPinning, columnsById)
  const resolvedVisibility = effectiveVisibility(rawVisibility, columnsById)
  const sortDirectionById = new Map(rawSorting.map((entry) => [entry.id, entry.desc]))
  const definitions = activeColumns.map((column) =>
    columnDefinition(column, sortDirectionById.get(column.id) === true)
  )

  if (controlledSorting !== undefined || sort !== undefined) {
    sortingRef.current = rawSorting
  }

  if (controlledPinning !== undefined) {
    pinningRef.current = resolvedPinning
  }

  if (controlledVisibility !== undefined) {
    visibilityRef.current = resolvedVisibility
  }

  // data 참조가 같아도 getRowId나 각 열의 sortValue, compare 클로저 변경이 즉시 정렬에 반영되도록 새 배열을 넘긴다.
  const tableData = [...data]
  const coreRowModel = getCoreRowModel<T>()
  const sortedRowModel = getSortedRowModel<T>()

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

  const table = useReactTable({
    data: tableData,
    columns: definitions,
    getRowId,
    state: {
      sorting: rawSorting,
      columnPinning: resolvedPinning,
      columnVisibility: resolvedVisibility
    },
    enableMultiSort: true,
    enableSortingRemoval: true,
    autoResetPageIndex: false,
    onSortingChange: handleSortingChange,
    onColumnPinningChange: handlePinningChange,
    onColumnVisibilityChange: handleVisibilityChange,
    getCoreRowModel: coreRowModel,
    getSortedRowModel: sortedRowModel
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

  function reset() {
    if (sort === undefined && controlledSorting === undefined) {
      const initialSorting = normalizeSorting(defaultSorting)
      sortingRef.current = initialSorting
      setUncontrolledSorting(initialSorting)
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
      canPin,
      pinned,
      pinOffset,
      pinStyle,
      isLastPinnedLeft,
      isFirstPinnedRight,
      size,
      toggleSort: (multi?: boolean) => toggleSort(column.id, multi),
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

  const header = (
    <tr>
      {visibleColumns.map((state) => (
        <Fragment key={state.id}>{resolveHeader(columnsById.get(state.id), state)}</Fragment>
      ))}
    </tr>
  )

  const hasCells = activeColumns.some((column) => column.cell !== undefined)
  const rows: DataTableRow<T>[] = table.getRowModel().rows.map((row, index) => {
    const cells = hasCells
      ? visibleColumns.map((state) => (
          <Fragment key={state.id}>
            {resolveCell(columnsById.get(state.id), row.original, index, state)}
          </Fragment>
        ))
      : null

    return { id: row.id, original: row.original, cells }
  })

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

  return {
    colgroup,
    header,
    rows,
    visibleColumns,
    allColumns,
    getColumn,
    sorting: rawSorting,
    setSorting,
    toggleSort,
    clearSorting,
    columnPinning: resolvedPinning,
    setColumnPinning,
    pinColumn,
    hasPinnedColumns,
    columnVisibility: resolvedVisibility,
    setColumnVisibility,
    toggleColumnVisibility,
    totalWidth,
    reset
  }
}
