import {
  Button,
  Checkbox,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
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
import { type CSSProperties, type DragEvent, useState } from 'react'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import { DEFAULT_ROSTER_PREFERENCES, updateRosterPreferences } from '#shared/ui/table-preferences'
import { ColumnResizeHandle, TableColumnSettings } from '#shared/ui/TableColumnSettings'
import { useTableScroll } from '#shared/ui/useTableScroll'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { characterKey } from './api/owned-management'
import {
  EMPTY_ROSTER_FILTER,
  type RosterFilterState,
  matchesRosterClearStatus,
  matchesRosterMinFame,
  matchesRosterRole,
  matchesRosterSearch,
  parseRosterClearStatus,
  toRosterColumnFilters
} from './roster-filter'
import { clearKey, useRosterLayout } from './roster-layout'
import { RosterFilterBar } from './RosterFilterBar'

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
> & {
  adventureId: string
  adventureName: string
  adventureColor: string
  visible: boolean
  weeklyClears: readonly ClearName[] | null
}
export type RosterColumn = { clear: ClearName; label: string }

export const ROSTER_WIDE_ONLY = '@max-[980px]/adventure:hidden'
export const ROSTER_COMPACT_ONLY = '@min-[980px]/adventure:hidden'
export const ROSTER_VISIBILITY_COLUMN = 'w-[88px] @max-[980px]/adventure:w-[52px]'

const DEFAULT_ROSTER_PAGE_SIZE = DEFAULT_ROSTER_PREFERENCES.pageSize
const ROSTER_PAGE_SIZE_ITEMS = [8, 16, 24].map((size) => ({
  value: String(size),
  label: `${size}개씩`
}))

function offscreenSelectionNotice(
  hiddenCount: number,
  otherPageCount: number,
  hasVisibleSelection: boolean
): string | null {
  if (hiddenCount > 0 && otherPageCount > 0) {
    if (hasVisibleSelection) {
      return `(필터 ${hiddenCount}명, 다른 페이지 ${otherPageCount}명 미포함)`
    }

    return `화면 밖 선택 ${hiddenCount + otherPageCount}명 (변경 대상 0명)`
  }

  if (hiddenCount > 0) {
    if (hasVisibleSelection) {
      return `(필터로 숨긴 ${hiddenCount}명 미포함)`
    }

    return `필터로 숨긴 선택 ${hiddenCount}명 (변경 대상 0명)`
  }

  if (otherPageCount > 0) {
    if (hasVisibleSelection) {
      return `(다른 페이지 ${otherPageCount}명 미포함)`
    }

    return `다른 페이지 선택 ${otherPageCount}명 (변경 대상 0명)`
  }

  return null
}

export function AdventureRosterTable({
  rows,
  columns,
  columnsByAdventure,
  onToggleVisibility,
  onChangeVisibility,
  showAdventure = false,
  disabled = false,
  filter,
  sorting,
  onSortingChange,
  onResetPreferences,
  canResetPreferences = false,
  pageSize,
  pagination: controlledPagination,
  onPaginationChange
}: {
  rows: readonly AdventureRosterRow[]
  columns: readonly RosterColumn[]
  columnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  onToggleVisibility: (character: AdventureRosterRow) => void
  onChangeVisibility: (characters: readonly AdventureRosterRow[], visible: boolean) => void
  showAdventure?: boolean
  disabled?: boolean
  filter?: RosterFilterState
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  onResetPreferences?: () => void
  canResetPreferences?: boolean
  pageSize?: number
  pagination?: TablePaginationState
  onPaginationChange?: (next: TablePaginationState) => void
}): React.JSX.Element {
  const [localFilter, setLocalFilter] = useState<RosterFilterState>(EMPTY_ROSTER_FILTER)
  const [localPagination, setLocalPagination] = useState<TablePaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_ROSTER_PAGE_SIZE
  })
  const activePagination = controlledPagination ?? {
    ...localPagination,
    pageSize: pageSize ?? localPagination.pageSize
  }
  const activeFilter = filter ?? localFilter
  const filterKey = JSON.stringify(activeFilter)
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)

  function updatePagination(next: TablePaginationState): void {
    if (onPaginationChange !== undefined) {
      onPaginationChange(next)
    }

    if (controlledPagination === undefined) {
      setLocalPagination(next)
    }
  }

  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey)
    if (controlledPagination === undefined && localPagination.pageIndex !== 0) {
      setLocalPagination({ ...localPagination, pageIndex: 0 })
    }
  }
  const showToolbar = filter === undefined
  const showSortReset = !showToolbar && onSortingChange === undefined

  function resetToFirstPage(): void {
    if (activePagination.pageIndex !== 0) {
      updatePagination({ ...activePagination, pageIndex: 0 })
    }
  }

  function handleSortChanged(next: TableSort[]): void {
    resetToFirstPage()
    onSortingChange?.(next)
  }

  function getRowId(row: AdventureRosterRow): string {
    return `${row.adventureId}/${characterKey(row)}`
  }

  const { frameWidth, onMeasure } = useTableScroll()
  const layout = useRosterLayout(columns, showAdventure, frameWidth)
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
        onMove={layout.moveColumn}
        onSort={onSortingChange === undefined ? resetToFirstPage : undefined}
      />
    )
  }

  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    getRowId,
    multiSort: true,
    enableRowSelection: true,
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
        id: 'select',
        enableSorting: false,
        enableHiding: false,
        enableResizing: false,
        enableReordering: false,
        ...layout.sizeOf('select'),
        header: (_column, header) => {
          function handleToggleAll(checked: boolean): void {
            header.toggleAllPageRowsSelected(checked)
          }

          return (
            <th scope="col" className="px-0 text-center">
              <Checkbox
                aria-label="전체 선택"
                checked={header.isAllPageRowsSelected}
                indeterminate={!header.isAllPageRowsSelected && header.isSomePageRowsSelected}
                disabled={disabled || header.filteredRowCount === 0}
                onCheckedChange={handleToggleAll}
              />
            </th>
          )
        },
        cell: (row, _index, _column, rowState) => {
          function handleToggleSelected(checked: boolean): void {
            rowState.toggleSelected(checked)
          }

          return (
            <td className="px-0 text-center">
              <Checkbox
                aria-label={`${row.characterName} 선택`}
                checked={rowState.selected}
                disabled={disabled}
                onCheckedChange={handleToggleSelected}
              />
            </td>
          )
        }
      },
      {
        id: 'character',
        enableHiding: false,
        enableReordering: false,
        ...layout.sizeOf('character'),
        header: (column) => <CharacterPinHeader column={column} onTogglePin={toggleCharacterPin} />,
        cell: (row) => (
          <td className="py-0 pl-1 @max-[980px]/adventure:py-2 @max-[980px]/adventure:pr-1">
            <CharacterCell
              character={row}
              hideServer
              stackOnCompact
              narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-y-0`}
              narrowStats={
                showFame || showScore || showLabel ? (
                  <>
                    {showFame && (
                      <NarrowStats fame={row.fame} score={row.score} showsScore={showScore} />
                    )}
                    {!showFame && showScore && <ScoreValue score={row.score} />}
                    {showLabel && (
                      <AdventureRosterLabel name={row.adventureName} color={row.adventureColor} />
                    )}
                  </>
                ) : undefined
              }
            />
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
        id: 'visibility',
        ...layout.sizeOf('visibility'),
        header: (column) => heading(column, '공개'),
        cell: (row) => {
          function toggle(): void {
            onToggleVisibility(row)
          }

          return (
            <td className="px-0 text-center">
              <RosterVisibility
                characterName={row.characterName}
                visible={row.visible}
                disabled={disabled}
                onToggle={toggle}
              />
            </td>
          )
        }
      },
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
          const rowColumns = columnsByAdventure?.get(row.adventureId) ?? columns

          return matchesRosterClearStatus(row, rowColumns, status)
        }
      }
    ]
  })

  const tableStyle = { '--roster-min-width': `${table.totalWidth}px` } as CSSProperties

  function handleClearSorting(): void {
    resetToFirstPage()
    table.clearSorting()
  }

  function handleReset(): void {
    setLocalFilter(EMPTY_ROSTER_FILTER)
    setLocalPagination({ pageIndex: 0, pageSize: DEFAULT_ROSTER_PAGE_SIZE })
    table.reset()
    onResetPreferences?.()
  }

  function handlePageChange(page: number): void {
    table.setPageIndex(page - 1)
  }

  function handlePageSizeChange(value: string | null): void {
    if (value !== null) {
      table.setPageSize(Number(value))
    }
  }

  function handleBulkPublish(): void {
    const targets = table.selectedRows.map((row) => row.original)
    onChangeVisibility(targets, true)
  }

  function handleBulkHide(): void {
    const targets = table.selectedRows.map((row) => row.original)
    onChangeVisibility(targets, false)
  }

  function handleClearSelection(): void {
    table.clearRowSelection()
  }

  const visibleSelectedCount = table.selectedRows.length
  const hiddenSelectedCount = table.hiddenSelectedCount
  const otherPageSelectedCount = table.otherPageSelectedCount
  const hasVisibleSelection = visibleSelectedCount > 0
  const selectionNotice = offscreenSelectionNotice(
    hiddenSelectedCount,
    otherPageSelectedCount,
    hasVisibleSelection
  )
  const hasSelection = hasVisibleSelection || selectionNotice !== null
  const showPagination =
    table.pageCount > 1 || table.pagination.pageSize !== DEFAULT_ROSTER_PAGE_SIZE

  return (
    <>
      <div className="section-title @container/roster">
        <h3 className={hasSelection ? '@max-[700px]/roster:sr-only' : 'mr-auto'}>주간 현황</h3>
        {hasSelection && (
          <div className="section-title-actions min-w-0 text-xs @max-[480px]/roster:[&_.btn]:px-1 @max-[580px]/roster:flex-1 @max-[580px]/roster:gap-1">
            <div className="num mr-auto flex flex-wrap items-center gap-x-2 @max-[580px]/roster:flex-col">
              {hasVisibleSelection && <span>{visibleSelectedCount}명 선택</span>}
              {selectionNotice !== null && (
                <span className="font-normal text-fg-subtle">
                  <span className={hasVisibleSelection ? '@max-[580px]/roster:sr-only' : undefined}>
                    {selectionNotice}
                  </span>
                  {hasVisibleSelection && (
                    <span aria-hidden="true" className="@min-[580px]/roster:hidden">
                      {hiddenSelectedCount + otherPageSelectedCount}명 제외
                    </span>
                  )}
                </span>
              )}
            </div>
            {hasVisibleSelection && (
              <>
                <Button size="sm" disabled={disabled} onClick={handleBulkPublish}>
                  선택 공개
                </Button>
                <Button size="sm" disabled={disabled} onClick={handleBulkHide}>
                  선택 숨김
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" disabled={disabled} onClick={handleClearSelection}>
              선택 해제
            </Button>
          </div>
        )}
        <div className="shrink-0 @max-[480px]/roster:[&_.btn]:px-1">
          <TableColumnSettings
            items={layout.items}
            hasChanges={layout.hasChanges}
            resetLabelClassName="@max-[480px]/roster:sr-only"
            onToggleVisibility={layout.toggleVisibility}
            onTogglePin={layout.togglePin}
            onMoveColumn={layout.moveColumn}
            onReset={layout.reset}
          />
        </div>
      </div>
      {showToolbar && (
        <RosterFilterBar
          rows={rows}
          filter={activeFilter}
          onChange={setLocalFilter}
          totalCount={table.totalRowCount}
          filteredCount={table.filteredRowCount}
          hasSorting={table.sorting.length > 0}
          canReset={
            canResetPreferences ||
            table.pagination.pageIndex !== 0 ||
            table.pagination.pageSize !== DEFAULT_ROSTER_PAGE_SIZE
          }
          onClearSorting={handleClearSorting}
          onReset={handleReset}
        />
      )}
      {showSortReset && table.sorting.length > 0 && (
        <div className="flex items-center justify-end border-b border-line px-4 py-1 md:px-3">
          <Button size="sm" variant="ghost" onClick={handleClearSorting}>
            정렬 해제
          </Button>
        </div>
      )}
      <TableScroll
        onMeasure={onMeasure}
        render={
          <div
            className="@container/adventure [&>table]:min-w-(--roster-min-width) data-sized:[&>table]:w-(--roster-min-width)"
            data-sized={
              !layout.compact || layout.columnSizing.character !== undefined ? '' : undefined
            }
            style={tableStyle}
          />
        }
      >
        <DataTable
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 md:px-3">
          <div className="min-w-0 flex-[1_1_252px] [&>.pagination]:justify-start [&>.pagination]:border-t-0">
            <Pagination
              page={table.pagination.pageIndex + 1}
              pageCount={table.pageCount}
              onPageChange={handlePageChange}
              disabled={disabled || table.pageCount === 0}
            />
          </div>
          <Select.Root
            items={ROSTER_PAGE_SIZE_ITEMS}
            value={String(table.pagination.pageSize)}
            disabled={disabled}
            onValueChange={handlePageSizeChange}
          >
            <Select.Trigger size="sm" aria-label="페이지당 행 수">
              <Select.Value />
            </Select.Trigger>
            <Select.Popup aria-label="페이지당 행 수">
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
      className="pl-1"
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
  onMove,
  onSort
}: {
  column: TableColumnState
  label: string
  title?: string
  onMove: (from: string, to: string) => void
  onSort?: () => void
}): React.JSX.Element {
  const sorted = column.sortDirection !== false
  const ascending = column.sortDirection === 'asc'
  const direction = ascending ? 'ascending' : 'descending'
  const Icon = ascending ? ChevronUpIcon : ChevronDownIcon
  const priority = column.sortIndex + 1
  const directionLabel = ascending ? '오름차순' : '내림차순'
  const sortLabel = sorted ? `${label} 정렬, ${priority}순위 ${directionLabel}` : `${label} 정렬`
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
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {column.canSort ? (
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1 hover:text-fg"
          aria-label={sortLabel}
          onClick={handleSort}
          draggable
          onDragStart={handleDragStart}
        >
          {sorted ? (
            <span className="inline-flex items-center gap-1 text-signal">
              {label}
              <Icon className="size-icon-sm" />
              <span className="num">{priority}</span>
            </span>
          ) : (
            label
          )}
        </button>
      ) : (
        <span draggable onDragStart={handleDragStart} className="cursor-grab">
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
  color: string
}): React.JSX.Element {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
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
      className="box-border inline-block size-4 rounded-control border border-dashed border-line-input align-middle"
    />
  )
}

export function RosterVisibility({
  characterName,
  visible,
  disabled,
  onToggle
}: {
  characterName: string
  visible: boolean
  disabled: boolean
  onToggle: () => void
}): React.JSX.Element {
  const actionLabel = `${characterName} ${visible ? '숨기기' : '공개하기'}`
  const eye = (
    <svg
      aria-hidden="true"
      className="size-icon-sm"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.2 10.65C6.45 8.25 9 7.25 12 7.25s5.55 1 7.8 3.4a1.95 1.95 0 0 1 0 2.7c-2.25 2.4-4.8 3.4-7.8 3.4s-5.55-1-7.8-3.4a1.95 1.95 0 0 1 0-2.7Z" />
      {visible ? (
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" opacity="0.7" />
      ) : (
        <path d="m5 5 14 14" />
      )}
    </svg>
  )

  return (
    <>
      <span className={ROSTER_WIDE_ONLY}>
        <Button
          size="sm"
          variant="ghost"
          aria-label={actionLabel}
          aria-pressed={!visible}
          disabled={disabled}
          onClick={onToggle}
        >
          {eye} {visible ? '공개' : '숨김'}
        </Button>
      </span>
      <span className={ROSTER_COMPACT_ONLY}>
        <IconButton
          size="sm"
          aria-label={actionLabel}
          pressed={!visible}
          disabled={disabled}
          onClick={onToggle}
          icon={eye}
        />
      </span>
    </>
  )
}
