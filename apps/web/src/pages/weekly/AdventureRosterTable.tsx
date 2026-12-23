import {
  Button,
  Checkbox,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DataTable,
  IconButton,
  Pagination,
  PinIcon,
  Select,
  StatusChip,
  type DataTableRow,
  type TableColumnState,
  type TablePaginationState,
  type TableSort,
  useDataTable
} from '@dfragon/ui'
import { type CSSProperties, type ReactNode, useState } from 'react'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import { DEFAULT_ROSTER_PREFERENCES } from '#shared/ui/table-preferences'
import { SortableHeading } from '#shared/ui/SortableHeading'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { characterKey } from './api/owned-management'
import {
  EMPTY_ROSTER_FILTER,
  type RosterFilterState,
  matchesRosterClearStatus,
  matchesRosterJob,
  matchesRosterMinFame,
  matchesRosterRole,
  matchesRosterSearch,
  parseRosterClearStatus,
  toRosterColumnFilters
} from './roster-filter'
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

function clearStatusLabel(available: boolean, cleared: boolean): string {
  if (!available) {
    return '조회되지 않음'
  }

  if (cleared) {
    return '완료'
  }

  return '미완료'
}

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
  portrait,
  filter,
  sorting,
  onSortingChange,
  pinned,
  onPinnedChange,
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
  onChangeVisibility?: (characters: readonly AdventureRosterRow[], visible: boolean) => void
  showAdventure?: boolean
  disabled?: boolean
  portrait?: (row: AdventureRosterRow) => ReactNode
  filter?: RosterFilterState
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  pinned?: boolean
  onPinnedChange?: (pinned: boolean) => void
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

  const hasSelection = onChangeVisibility !== undefined
  const defaultPinnedLeft = hasSelection ? ['select', 'character'] : ['character']
  const pinnedLeft = pinned ? defaultPinnedLeft : []
  const compactSelectWidth = hasSelection ? 40 : 0
  const compactCharacterWidth = 168
  const compactClearWidth = 60
  const compactVisibilityWidth = 52
  const tableStyle = {
    '--roster-select-width': `${compactSelectWidth}px`,
    '--roster-clear-width': `${compactClearWidth}px`,
    '--roster-min-width': `${compactSelectWidth + compactCharacterWidth + compactVisibilityWidth + columns.length * compactClearWidth}px`
  } as CSSProperties
  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    getRowId,
    multiSort: true,
    enableRowSelection: hasSelection,
    enableExpanding: true,
    defaultSorting: [],
    sorting,
    onSortingChange: onSortingChange !== undefined ? handleSortChanged : undefined,
    pagination: activePagination,
    onPaginationChange: updatePagination,
    globalFilter: activeFilter.search,
    globalFilterFn: (row, query) => matchesRosterSearch(row.characterName, query),
    columnFilters: toRosterColumnFilters(activeFilter),
    columnVisibility: { job: false, role: false, clears: false },
    defaultColumnPinning: { left: defaultPinnedLeft },
    columnPinning: pinned !== undefined ? { left: pinnedLeft } : undefined,
    columns: [
      hasSelection && {
        id: 'select',
        enableSorting: false,
        enableHiding: false,
        col: <col className="w-[40px]" />,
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
        col: <col className="@max-[980px]/adventure:w-[168px]" />,
        header: (column) => {
          function handleTogglePin(): void {
            toggleCharacterPin(column.pinned === 'left')
          }

          return <CharacterPinHeader column={column} onTogglePin={handleTogglePin} />
        },
        cell: (row, _index, column, rowState) => {
          const pinStyle =
            column.pinned === 'left' ? { left: 'var(--roster-select-width)' } : undefined

          function handleToggleExpand(): void {
            rowState.toggleExpanded()
          }

          return (
            <td
              className="py-0 pl-1 @max-[980px]/adventure:py-2 @max-[980px]/adventure:pr-1"
              style={pinStyle}
            >
              <div className="flex min-w-0 items-center gap-1">
                <IconButton
                  size="sm"
                  type="button"
                  aria-label={`${row.characterName} 클리어 상세`}
                  aria-expanded={rowState.expanded}
                  icon={rowState.expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
                  onClick={handleToggleExpand}
                />
                <div className="min-w-0 flex-1">
                  <CharacterCell
                    character={row}
                    hideServer
                    linkName={portrait === undefined}
                    stackOnCompact
                    narrowStatsClassName={`${ROSTER_COMPACT_ONLY} flex-wrap gap-y-0`}
                    portrait={portrait?.(row)}
                    narrowStats={
                      <>
                        <NarrowStats fame={row.fame} score={row.score} />
                        {showAdventure && (
                          <AdventureRosterLabel
                            name={row.adventureName}
                            color={row.adventureColor}
                          />
                        )}
                      </>
                    }
                  />
                </div>
              </div>
            </td>
          )
        }
      },
      showAdventure && {
        id: 'adventure',
        enablePinning: false,
        col: <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={ROSTER_WIDE_ONLY}>
            모험단
          </th>
        ),
        cell: (row) => (
          <td className={`text-fg-muted ${ROSTER_WIDE_ONLY}`}>
            <AdventureRosterLabel name={row.adventureName} color={row.adventureColor} />
          </td>
        )
      },
      {
        id: 'fame',
        enablePinning: false,
        col: <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />,
        sortValue: (row) => row.fame,
        filterFn: (row, value) =>
          matchesRosterMinFame(row.fame, typeof value === 'number' ? value : null),
        header: (column) => (
          <RosterSortHeading
            column={column}
            label="명성"
            className={`table-num ${ROSTER_WIDE_ONLY}`}
            onSort={onSortingChange === undefined ? resetToFirstPage : undefined}
          />
        ),
        cell: (row) => (
          <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
            <CharacterMetric kind="fame" value={row.fame} />
          </td>
        )
      },
      {
        id: 'score',
        enablePinning: false,
        col: <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />,
        sortValue: (row) => row.score?.value,
        header: (column) => (
          <RosterSortHeading
            column={column}
            label="점수"
            className={`table-num ${ROSTER_WIDE_ONLY}`}
            onSort={onSortingChange === undefined ? resetToFirstPage : undefined}
          />
        ),
        cell: (row) => (
          <td className={`table-num ${ROSTER_WIDE_ONLY}`}>
            <ScoreValue score={row.score} />
          </td>
        )
      },
      ...columns.map(({ clear, label }) => {
        const id = clearKey(clear)

        return {
          id,
          enablePinning: false,
          col: <col className="w-[64px] @max-[980px]/adventure:w-(--roster-clear-width)" />,
          header: (
            <th
              scope="col"
              title={clear.name}
              className="px-0 text-center whitespace-normal [overflow-wrap:anywhere]"
            >
              {label}
            </th>
          ),
          cell: (row: AdventureRosterRow) => (
            <td className="px-0 text-center">
              <ClearCell available={row.weeklyClears !== null} cleared={hasClear(row, clear)} />
            </td>
          )
        }
      }),
      {
        id: 'visibility',
        enablePinning: false,
        col: <col className={ROSTER_VISIBILITY_COLUMN} />,
        header: (
          <th scope="col" className="px-0 text-center">
            공개
          </th>
        ),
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
        id: 'job',
        enablePinning: false,
        enableSorting: false,
        filterFn: (row, value) => {
          const job = String(value ?? '')

          return matchesRosterJob(row.jobName, job)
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

  function toggleCharacterPin(wasPinned: boolean): void {
    if (onPinnedChange !== undefined) {
      onPinnedChange(!wasPinned)

      return
    }

    if (wasPinned) {
      table.setColumnPinning({ left: [], right: [] })

      return
    }

    table.setColumnPinning({ left: defaultPinnedLeft, right: [] })
  }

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
    onChangeVisibility?.(targets, true)
  }

  function handleBulkHide(): void {
    const targets = table.selectedRows.map((row) => row.original)
    onChangeVisibility?.(targets, false)
  }

  function handleClearSelection(): void {
    table.clearRowSelection()
  }

  function renderClearDetails(row: DataTableRow<AdventureRosterRow>): ReactNode {
    const rowColumns = columnsByAdventure?.get(row.original.adventureId) ?? columns

    return (
      <div className="sticky left-0 w-[min(100cqi,100%)] whitespace-normal bg-surface px-4 py-2 md:px-3">
        {rowColumns.length === 0 ? (
          <span className="text-xs text-fg-muted">주간 현황이 조회되지 않았습니다.</span>
        ) : (
          <dl
            aria-label={`${row.original.characterName} 클리어 상세`}
            className="m-0 flex flex-wrap gap-x-6 gap-y-2 text-xs"
          >
            {rowColumns.map(({ clear }) => {
              const available = row.original.weeklyClears !== null
              const cleared = hasClear(row.original, clear)
              const label = clearStatusLabel(available, cleared)
              const tone = available && cleared ? 'success' : 'neutral'

              return (
                <div key={clearKey(clear)} className="flex items-center gap-2">
                  <dt className="text-fg-muted">{clear.name}</dt>
                  <dd className="m-0">
                    <StatusChip tone={tone}>{label}</StatusChip>
                  </dd>
                </div>
              )
            })}
          </dl>
        )}
      </div>
    )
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
  const showSelectionBar =
    onChangeVisibility !== undefined && (hasVisibleSelection || selectionNotice !== null)
  const showPagination =
    table.pageCount > 1 || table.pagination.pageSize !== DEFAULT_ROSTER_PAGE_SIZE

  return (
    <>
      {showToolbar && (
        <RosterFilterBar
          rows={rows}
          filter={activeFilter}
          onChange={setLocalFilter}
          totalCount={table.totalRowCount}
          filteredCount={table.filteredRowCount}
          hasSorting={table.sorting.length > 0}
          canReset={
            pinned === false ||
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
      {showSelectionBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 md:px-3">
          <div className="flex flex-wrap items-center gap-2">
            {hasVisibleSelection ? (
              <>
                <span className="num text-xs font-semibold">{visibleSelectedCount}명 선택</span>
                {selectionNotice !== null && (
                  <span className="text-xs text-fg-subtle">{selectionNotice}</span>
                )}
              </>
            ) : (
              <span className="num text-xs text-fg-subtle">{selectionNotice}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
        </div>
      )}
      <div
        className="table-scroll @container/adventure @max-[980px]/adventure:[&>table]:min-w-(--roster-min-width)"
        style={tableStyle}
      >
        <DataTable
          table={table}
          fixed
          renderDetail={renderClearDetails}
          empty={
            <div className="sticky left-0 w-[min(100cqi,100%)] whitespace-normal">
              <StateMessage kind="empty">조건에 맞는 캐릭터가 없습니다.</StateMessage>
            </div>
          }
        />
      </div>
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
  const pinStyle = pinned ? { left: 'var(--roster-select-width)' } : undefined

  return (
    <th
      scope="col"
      className="pl-1"
      data-pinned={pinnedAttr}
      data-pinned-edge={edgeAttr}
      style={pinStyle}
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
    </th>
  )
}

function RosterSortHeading({
  column,
  label,
  className,
  onSort
}: {
  column: TableColumnState
  label: string
  className: string
  onSort?: () => void
}): React.JSX.Element {
  const direction = column.sortDirection === 'asc' ? 'ascending' : 'descending'
  const sorted = column.sortDirection !== false
  const priority = column.sortIndex >= 0 ? column.sortIndex : null

  function handleSort(): void {
    onSort?.()
    column.toggleSort(true)
  }

  return (
    <SortableHeading
      label={label}
      direction={direction}
      sorted={sorted}
      priority={priority}
      onSort={handleSort}
      className={className}
    />
  )
}

function clearKey(clear: ClearName): string {
  return `${clear.kind}/${clear.name}`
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
