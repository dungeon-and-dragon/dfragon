import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  CheckIcon,
  MotionChevron,
  DataTable,
  IconButton,
  Pagination,
  PinIcon,
  Select,
  type TableColumnState,
  type TablePaginationState,
  type TableSort,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { type CSSProperties, type DragEvent, useEffect, useState } from 'react'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import {
  DEFAULT_ROSTER_PREFERENCES,
  ROSTER_PAGE_SIZES,
  resetRosterPreferences,
  updateRosterFilters,
  updateRosterPreferences,
  useRosterPreferences
} from '#shared/ui/table-preferences'
import { ColumnResizeHandle, TableColumnSettings } from '#shared/ui/TableColumnSettings'
import {
  preventTouchHeaderDrag,
  useTableColumnSettingsViewport,
  useTouchPointer
} from '#shared/ui/table-column-resize'
import { useTableScroll } from '#shared/ui/useTableScroll'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import type { CharacterVisibility } from './api/owned-management'
import { rosterRowKey } from './useVisibilityDraft'
import {
  EMPTY_ROSTER_FILTER,
  type RosterFilterState,
  clearKey,
  hiddenRosterClearColumnsKey,
  matchesRosterClearStatus,
  matchesRosterMinFame,
  matchesRosterRole,
  matchesRosterSearch,
  parseRosterClearStatus,
  toRosterColumnFilters,
  visibleRosterColumns
} from './roster-filter'
import { hasRosterChanges, useRosterLayout } from './roster-layout'
import { RosterFilterBar } from './RosterFilterBar'
import { SetupWarnings } from './SetupWarnings'

export type AdventureRosterRow = Pick<
  WeeklyCharacter,
  | 'serverId'
  | 'characterId'
  | 'characterName'
  | 'level'
  | 'jobName'
  | 'jobGrowName'
  | 'role'
  | 'fame'
  | 'score'
  | 'setupWarnings'
> & {
  adventureId: string
  adventureName: string
  adventureColor?: string
  visibility?: CharacterVisibility
  weeklyClears: readonly ClearName[] | null
}
export type RosterColumn = { clear: ClearName; label: string }
export type RosterLayout = (
  contents: React.JSX.Element,
  columnSettings: React.JSX.Element,
  clearSorting?: React.JSX.Element
) => React.JSX.Element

export const ROSTER_WIDE_ONLY = '@max-[980px]/adventure:hidden'
export const ROSTER_COMPACT_ONLY = '@min-[980px]/adventure:hidden'

const DEFAULT_ROSTER_PAGE_SIZE = DEFAULT_ROSTER_PREFERENCES.pageSize
const ROSTER_PAGE_SIZE_ITEMS = ROSTER_PAGE_SIZES.map((size) => {
  const value = String(size)
  const label = `${formatNumber(size)}개씩`

  return { value, label }
})

export function AdventureRosterTable({
  rows,
  columns,
  visibleColumnsByAdventure,
  showAdventure = false,
  checkingVisibility = false,
  filter,
  persistFilters = false,
  renderLayout,
  sorting,
  onSortingChange,
  registerChangedGroup,
  pageIndex,
  onPageIndexChange
}: {
  rows: readonly AdventureRosterRow[]
  columns: readonly RosterColumn[]
  visibleColumnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  showAdventure?: boolean
  checkingVisibility?: boolean
  filter?: RosterFilterState
  persistFilters?: boolean
  renderLayout?: RosterLayout
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  registerChangedGroup?: () => () => void
  pageIndex?: number
  onPageIndexChange?: (pageIndex: number) => void
}): React.JSX.Element {
  const preferences = useRosterPreferences()
  const [localFilter, setLocalFilter] = useState<RosterFilterState>(EMPTY_ROSTER_FILTER)
  const [localPageIndex, setLocalPageIndex] = useState(0)
  const activePagination = {
    pageIndex: pageIndex ?? localPageIndex,
    pageSize: preferences.pageSize
  }
  const activeFilter =
    filter ?? (persistFilters ? { ...localFilter, ...preferences.filters } : localFilter)
  const { frameWidth, onMeasure } = useTableScroll()
  const { viewportRef, getHeader } = useTableColumnSettingsViewport()
  const touchPointer = useTouchPointer()
  const layout = useRosterLayout(columns, showAdventure, frameWidth)
  const visibleColumns = visibleRosterColumns(columns, layout.columnVisibility)
  const filterKey = JSON.stringify([
    activeFilter,
    registerChangedGroup ? sorting : undefined,
    hiddenRosterClearColumnsKey(activeFilter.clearStatus, columns, layout.columnVisibility)
  ])
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)

  function clearColumnsForRow(row: AdventureRosterRow): readonly RosterColumn[] {
    const groupColumns = visibleColumnsByAdventure?.get(row.adventureId)
    if (groupColumns !== undefined) {
      return groupColumns
    }

    return visibleColumns
  }

  function updatePagination(next: TablePaginationState): void {
    if (pageIndex === undefined) {
      setLocalPageIndex(next.pageIndex)
    } else {
      onPageIndexChange?.(next.pageIndex)
    }

    if (next.pageSize !== preferences.pageSize) {
      updateRosterPreferences({ pageSize: next.pageSize })
    }
  }

  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    if (pageIndex === undefined && localPageIndex !== 0) {
      setLocalPageIndex(0)
    }
  }

  function resetToFirstPage(): void {
    if (activePagination.pageIndex !== 0) {
      updatePagination({ ...activePagination, pageIndex: 0 })
    }
  }

  function handleSortChanged(next: TableSort[]): void {
    resetToFirstPage()
    onSortingChange?.(next)
  }

  const showFame = layout.showInline('fame')
  const showScore = layout.showInline('score')
  const showLabel = showAdventure && layout.showInline('adventure')

  function toggleCharacterPin(): void {
    updateRosterPreferences({ pinned: !layout.pinned })
  }

  function heading(column: TableColumnState, label: string, title?: string) {
    return (
      <RosterHeading
        column={column}
        label={label}
        title={title}
        draggable={!touchPointer}
        onMove={layout.moveColumn}
        onSort={onSortingChange === undefined ? resetToFirstPage : undefined}
      />
    )
  }

  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    getRowId: rosterRowKey,
    multiSort: true,
    defaultSorting: [],
    sorting,
    onSortingChange: onSortingChange !== undefined ? handleSortChanged : undefined,
    pagination: activePagination,
    onPaginationChange: updatePagination,
    globalFilter: activeFilter.search,
    globalFilterFn: (row, query) => matchesRosterSearch(row.characterName, query),
    columnFilters: toRosterColumnFilters(activeFilter),
    columnVisibility: layout.columnVisibility,
    columnPinning: layout.columnPinning,
    columnOrder: layout.columnOrder,
    enableColumnResizing: true,
    columnSizing: layout.columnSizing,
    onColumnSizingChange: layout.resize,
    columns: [
      {
        id: 'character',
        enableHiding: false,
        enableReordering: false,
        ...layout.sizeOf('character'),
        header: (column) => <CharacterPinHeader column={column} onTogglePin={toggleCharacterPin} />,
        cell: (row) => (
          <td
            className="py-0 pr-2 pl-3 @max-[980px]/adventure:py-2"
            data-visibility={row.visibility}
          >
            <div className="flex min-w-0 items-center gap-2">
              <CharacterCell
                character={row}
                afterJob={<SetupWarnings warnings={row.setupWarnings} />}
                hideServer
                stackOnCompact
                narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-y-0`}
                narrowStats={
                  showFame || showScore || showLabel ? (
                    <>
                      {showFame && (
                        <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                          <NarrowStats fame={row.fame} score={row.score} showsScore={showScore} />
                        </span>
                      )}
                      {!showFame && showScore && <ScoreValue score={row.score} />}
                      {showLabel && (
                        <span className="inline-flex min-w-0 max-w-full">
                          <AdventureRosterLabel
                            name={row.adventureName}
                            color={row.adventureColor}
                          />
                        </span>
                      )}
                    </>
                  ) : undefined
                }
              />
            </div>
          </td>
        )
      },
      showAdventure && {
        id: 'adventure',
        ...layout.sizeOf('adventure'),
        header: (column) => heading(column, '모험단'),
        cell: (row) => (
          <td className="text-fg-muted">
            <AdventureRosterLabel name={row.adventureName} color={row.adventureColor} />
          </td>
        )
      },
      {
        id: 'fame',
        ...layout.sizeOf('fame'),
        sortValue: (row) => row.fame,
        filterFn: (row, value) =>
          matchesRosterMinFame(row.fame, typeof value === 'number' ? value : null),
        header: (column) => heading(column, '명성'),
        cell: (row) => (
          <td className="table-num">
            <CharacterMetric kind="fame" value={row.fame} />
          </td>
        )
      },
      {
        id: 'score',
        ...layout.sizeOf('score'),
        sortValue: (row) => row.score?.value,
        header: (column) => heading(column, '점수'),
        cell: (row) => (
          <td className="table-num">
            <ScoreValue score={row.score} />
          </td>
        )
      },
      ...columns.map(({ clear, label }) => {
        const id = clearKey(clear)

        return {
          id,
          ...layout.sizeOf(id),
          header: (column: TableColumnState) => heading(column, label, clear.name),
          cell: (row: AdventureRosterRow) => (
            <td className="px-0 text-center">
              <ClearCell available={row.weeklyClears !== null} cleared={hasClear(row, clear)} />
            </td>
          )
        }
      }),
      {
        id: 'role',
        enablePinning: false,
        enableSorting: false,
        filterFn: (row, value) => {
          const role = String(value ?? '')

          return matchesRosterRole(row.role, role)
        }
      },
      {
        id: 'clears',
        enablePinning: false,
        enableSorting: false,
        filterFn: (row, value) => {
          const status = parseRosterClearStatus(value)

          return matchesRosterClearStatus(row, clearColumnsForRow(row), status)
        }
      }
    ]
  })

  const hasLocalChanges = table.sorting.length > 0 || table.pagination.pageIndex !== 0
  useEffect(() => {
    if (!hasLocalChanges) {
      return undefined
    }

    return registerChangedGroup?.()
  }, [hasLocalChanges, registerChangedGroup])

  if (checkingVisibility) {
    return <StateMessage kind="pending">모험단 조회 중</StateMessage>
  }

  const tableStyle = { '--roster-min-width': `${table.totalWidth}px` } as CSSProperties
  const resizedVisibleColumn = table.visibleColumns.some(
    ({ id }) => layout.columnSizing[id] !== undefined
  )

  function changeSorting(next: TableSort[]): void {
    resetToFirstPage()
    table.setSorting(next)
  }

  function handleClearSorting(): void {
    changeSorting([])
  }

  function handleReset(): void {
    setLocalFilter(EMPTY_ROSTER_FILTER)
    resetToFirstPage()
    table.reset()
    resetRosterPreferences({ filters: persistFilters })
  }

  function handleFilterChange(next: RosterFilterState): void {
    if (persistFilters) {
      updateRosterFilters(next)
      setLocalFilter({ ...EMPTY_ROSTER_FILTER, search: next.search })
    } else {
      setLocalFilter(next)
    }
  }

  function handlePageChange(page: number): void {
    table.setPageIndex(page - 1)
  }

  function handlePageSizeChange(value: string | null): void {
    if (value !== null) {
      table.setPageSize(Number(value))
    }
  }

  const showPagination =
    table.totalRowCount > ROSTER_PAGE_SIZES[0] ||
    table.pagination.pageSize !== DEFAULT_ROSTER_PAGE_SIZE
  function resetColumns(): void {
    updateRosterPreferences({ columns: undefined, pinned: DEFAULT_ROSTER_PREFERENCES.pinned })
  }

  const columnSettings = (
    <TableColumnSettings
      items={layout.items}
      mobileSheet={{
        onReset: resetColumns,
        pinControl: {
          label: '캐릭터 열 고정',
          checked: layout.pinned,
          onToggle: toggleCharacterPin
        }
      }}
      resizeTable={{ table, getHeader }}
      onToggleVisibility={layout.toggleVisibility}
      onTogglePin={layout.togglePin}
      onMoveColumn={layout.moveColumn}
    />
  )

  const contents = (
    <>
      <TableScroll
        onMeasure={onMeasure}
        render={
          <div
            ref={viewportRef}
            className="table-layout-controls @container/adventure [&_tr:has([data-visibility=removed])]:opacity-60 [&>table]:min-w-(--roster-min-width) data-sized:[&>table]:w-(--roster-min-width) pointer-coarse:data-resized:[&>table]:w-(--roster-min-width)"
            data-resized={resizedVisibleColumn ? '' : undefined}
            data-sized={
              !layout.compact || layout.columnSizing.character !== undefined ? '' : undefined
            }
            style={tableStyle}
            onDragStartCapture={preventTouchHeaderDrag}
          />
        }
      >
        <DataTable
          aria-label="주간 현황"
          table={table}
          fixed
          empty={
            <div className="sticky left-0 w-[min(100cqi,100%)] whitespace-normal">
              <StateMessage kind="empty">조건에 맞는 캐릭터가 없습니다.</StateMessage>
            </div>
          }
        />
      </TableScroll>
      {showPagination && (
        <div className="roster-pagination flex items-center justify-between gap-2 border-t border-line px-3 py-2 max-[360px]:flex-col">
          <div className="min-w-0 flex-1 max-[360px]:w-full">
            <Pagination
              page={table.pagination.pageIndex + 1}
              pageCount={table.pageCount}
              onPageChange={handlePageChange}
              disabled={table.pageCount === 0}
            />
          </div>
          <Select.Root
            items={ROSTER_PAGE_SIZE_ITEMS}
            value={String(table.pagination.pageSize)}
            onValueChange={handlePageSizeChange}
          >
            <Select.Trigger size="sm" aria-label="페이지당 행 수">
              <Select.Value />
            </Select.Trigger>
            <Select.Popup aria-label="페이지당 행 수" sheet>
              {ROSTER_PAGE_SIZE_ITEMS.map((item) => (
                <Select.Item key={item.value} value={item.value}>
                  <Select.ItemText>{item.label}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>
      )}
    </>
  )
  const hasSorting = table.sorting.length > 0
  if (renderLayout !== undefined) {
    const clearSorting =
      hasSorting && sorting === undefined ? (
        <Button size="sm" variant="ghost" onClick={handleClearSorting}>
          정렬 해제
        </Button>
      ) : undefined

    return renderLayout(contents, columnSettings, clearSorting)
  }

  return (
    <>
      <RosterFilterBar
        rows={rows}
        filter={activeFilter}
        onChange={handleFilterChange}
        totalCount={table.totalRowCount}
        filteredCount={table.filteredRowCount}
        columnSettings={columnSettings}
        sorting={table.sorting}
        showSortInPopover={showFame || showScore}
        canReset={hasRosterChanges(preferences) || table.pagination.pageIndex !== 0}
        onSortingChange={changeSorting}
        onReset={handleReset}
      />
      {contents}
    </>
  )
}

function CharacterPinHeader({
  column,
  onTogglePin
}: {
  column: TableColumnState
  onTogglePin: () => void
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const pinnedAttr = column.pinned || undefined
  const edgeAttr = isEdge ? 'true' : undefined

  return (
    <th
      scope="col"
      className="pr-2 pl-3"
      data-pinned={pinnedAttr}
      data-pinned-edge={edgeAttr}
      style={column.pinStyle}
      data-resizable={pinned ? undefined : 'true'}
      data-resizing={column.isResizing}
    >
      <div className="flex items-center justify-between gap-1">
        <span>캐릭터</span>
        <IconButton
          size="sm"
          type="button"
          aria-label={pinLabel}
          title={pinLabel}
          pressed={pinned}
          icon={<PinIcon filled={pinned} />}
          onClick={onTogglePin}
        />
      </div>
      <ColumnResizeHandle column={column} label="캐릭터" />
    </th>
  )
}

const ROSTER_COLUMN_MIME = 'application/x-dfragon-roster-column'

function RosterHeading({
  column,
  label,
  title,
  draggable,
  onMove,
  onSort
}: {
  column: TableColumnState
  label: string
  title?: string
  draggable: boolean
  onMove: (from: string, to: string) => void
  onSort?: () => void
}): React.JSX.Element {
  const sorted = column.sortDirection !== false
  const ascending = column.sortDirection === 'asc'
  const direction = ascending ? 'ascending' : 'descending'
  const priority = column.sortIndex + 1
  const directionLabel = ascending ? '오름차순' : '내림차순'
  const priorityText = formatNumber(priority)
  const sortLabel = sorted
    ? `${label} 정렬, ${priorityText}순위 ${directionLabel}`
    : `${label} 정렬`
  const textClass =
    column.id === 'adventure'
      ? undefined
      : 'px-0 text-center whitespace-normal [overflow-wrap:anywhere]'
  const className = column.canSort ? 'table-num' : textClass

  function handleSort(): void {
    onSort?.()
    column.toggleSort(true)
  }

  function handleDragStart(event: DragEvent): void {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(ROSTER_COLUMN_MIME, column.id)
  }

  function handleDragOver(event: DragEvent): void {
    event.preventDefault()
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault()
    onMove(event.dataTransfer.getData(ROSTER_COLUMN_MIME), column.id)
  }

  return (
    <th
      scope="col"
      title={title}
      className={className}
      aria-sort={priority === 1 ? direction : undefined}
      data-pinned={column.pinned || undefined}
      data-pinned-edge={column.isLastPinnedLeft || undefined}
      style={column.pinStyle}
      data-resizable={column.pinned ? undefined : 'true'}
      data-resizing={column.isResizing}
      onDragOver={draggable ? handleDragOver : undefined}
      onDrop={draggable ? handleDrop : undefined}
    >
      {column.canSort ? (
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1 transition-colors hover:text-fg"
          aria-label={sortLabel}
          onClick={handleSort}
          draggable={draggable}
          onDragStart={draggable ? handleDragStart : undefined}
        >
          {sorted ? (
            <span className="inline-flex items-center gap-1 text-signal">
              {label}
              <MotionChevron variant="flip" open={ascending} className="size-icon-sm" />
              <span className="num">{priorityText}</span>
            </span>
          ) : (
            label
          )}
        </button>
      ) : (
        <span
          draggable={draggable}
          onDragStart={draggable ? handleDragStart : undefined}
          className={draggable ? 'cursor-grab' : undefined}
        >
          {label}
        </span>
      )}
      <ColumnResizeHandle column={column} label={label} />
    </th>
  )
}

function hasClear(row: AdventureRosterRow, clear: ClearName): boolean {
  if (row.weeklyClears === null) {
    return false
  }

  return row.weeklyClears.some(({ kind, name }) => kind === clear.kind && name === clear.name)
}

export function AdventureRosterLabel({
  name,
  color
}: {
  name: string
  color?: string
}): React.JSX.Element {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      {color !== undefined && (
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
      )}
      <span className="truncate">{name}</span>
    </span>
  )
}

function ClearCell({
  available,
  cleared
}: {
  available: boolean
  cleared: boolean
}): React.JSX.Element {
  if (!available) {
    return <span aria-label="조회되지 않음">—</span>
  }

  if (cleared) {
    return (
      <CheckIcon
        aria-label="완료"
        className="inline-block size-icon-sm align-middle text-fg-success"
      />
    )
  }

  return (
    <span
      aria-label="미완료"
      className="box-border inline-block size-4 rounded-badge border border-dashed border-line-input align-middle"
    />
  )
}
