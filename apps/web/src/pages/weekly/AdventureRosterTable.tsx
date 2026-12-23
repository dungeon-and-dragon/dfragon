import {
  Button,
  CheckIcon,
  DataTable,
  IconButton,
  PinIcon,
  type TableColumnState,
  type TableSort,
  useDataTable
} from '@dfragon/ui'
import { type CSSProperties, type ReactNode, useState } from 'react'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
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

export function AdventureRosterTable({
  rows,
  columns,
  columnsByAdventure,
  onToggleVisibility,
  showAdventure = false,
  disabled = false,
  portrait,
  filter,
  sorting,
  onSortingChange
}: {
  rows: readonly AdventureRosterRow[]
  columns: readonly RosterColumn[]
  columnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  onToggleVisibility: (character: AdventureRosterRow) => void
  showAdventure?: boolean
  disabled?: boolean
  portrait?: (row: AdventureRosterRow) => ReactNode
  filter?: RosterFilterState
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
}): React.JSX.Element {
  const [localFilter, setLocalFilter] = useState<RosterFilterState>(EMPTY_ROSTER_FILTER)
  const activeFilter = filter ?? localFilter
  const showToolbar = filter === undefined
  const showSortReset = !showToolbar && onSortingChange === undefined

  function getRowId(row: AdventureRosterRow): string {
    return `${row.adventureId}/${characterKey(row)}`
  }

  const compactCharacterWidth = 168
  const compactClearWidth = 60
  const compactVisibilityWidth = 52
  const tableStyle = {
    '--roster-clear-width': `${compactClearWidth}px`,
    '--roster-min-width': `${compactCharacterWidth + compactVisibilityWidth + columns.length * compactClearWidth}px`
  } as CSSProperties
  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    getRowId,
    multiSort: true,
    defaultSorting: [],
    sorting,
    onSortingChange,
    globalFilter: activeFilter.search,
    globalFilterFn: (row, query) => matchesRosterSearch(row.characterName, query),
    columnFilters: toRosterColumnFilters(activeFilter),
    columnVisibility: { job: false, role: false, clears: false },
    defaultColumnPinning: { left: ['character'] },
    columns: [
      {
        id: 'character',
        col: <col className="@max-[980px]/adventure:w-[168px]" />,
        header: (column) => <CharacterPinHeader column={column} className="max-sm:pl-3" />,
        cell: (row) => (
          <td className="py-0 max-sm:pl-3 @max-[980px]/adventure:py-2 @max-[980px]/adventure:pr-1">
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
                    <AdventureRosterLabel name={row.adventureName} color={row.adventureColor} />
                  )}
                </>
              }
            />
          </td>
        )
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

  function handleClearSorting(): void {
    table.clearSorting()
  }

  function handleReset(): void {
    setLocalFilter(EMPTY_ROSTER_FILTER)
    table.reset()
  }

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
      <div
        className="table-scroll @container/adventure @max-[980px]/adventure:[&>table]:min-w-(--roster-min-width)"
        style={tableStyle}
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
      </div>
    </>
  )
}

function CharacterPinHeader({
  column,
  className = ''
}: {
  column: TableColumnState
  className?: string
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const pinnedAttr = column.pinned || undefined
  const edgeAttr = isEdge ? 'true' : undefined

  function handlePin(): void {
    column.pin(pinned ? false : 'left')
  }

  return (
    <th
      scope="col"
      className={className}
      data-pinned={pinnedAttr}
      data-pinned-edge={edgeAttr}
      style={column.pinStyle}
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
          onClick={handlePin}
        />
      </div>
    </th>
  )
}

function RosterSortHeading({
  column,
  label,
  className
}: {
  column: TableColumnState
  label: string
  className: string
}): React.JSX.Element {
  const direction = column.sortDirection === 'asc' ? 'ascending' : 'descending'
  const sorted = column.sortDirection !== false
  const priority = column.sortIndex >= 0 ? column.sortIndex : null

  function handleSort(): void {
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
