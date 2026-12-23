import { Button, CheckIcon, DataTable, IconButton, useDataTable } from '@dfragon/ui'
import type { ReactNode } from 'react'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { characterKey } from './api/owned-management'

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
  weekly: boolean
  weeklyClears: readonly ClearName[] | null
}
export type RosterColumn = { clear: ClearName; label: string }

export const ROSTER_WIDE_ONLY = '@max-[980px]/adventure:hidden'
export const ROSTER_COMPACT_ONLY = '@min-[980px]/adventure:hidden'
export const ROSTER_VISIBILITY_COLUMN = 'w-[88px] @max-[980px]/adventure:w-[52px]'

export function AdventureRosterTable({
  rows,
  columns,
  fame,
  onSort,
  onToggleVisibility,
  showAdventure = false,
  disabled = false,
  portrait
}: {
  rows: readonly AdventureRosterRow[]
  columns: readonly RosterColumn[]
  fame?: SortDirection
  onSort: () => void
  onToggleVisibility: (character: AdventureRosterRow) => void
  showAdventure?: boolean
  disabled?: boolean
  portrait?: (row: AdventureRosterRow) => ReactNode
}): React.JSX.Element {
  function getRowId(row: AdventureRosterRow): string {
    return `${row.adventureId}/${characterKey(row)}`
  }

  const table = useDataTable<AdventureRosterRow>({
    data: rows,
    getRowId,
    columns: [
      {
        id: 'character',
        col: <col />,
        header: (
          <th scope="col" className="max-sm:pl-3">
            캐릭터
          </th>
        ),
        cell: (row) => (
          <td className="py-0 max-sm:pl-3">
            <CharacterCell
              character={row}
              linkName={portrait === undefined}
              stackOnCompact
              narrowStatsClassName={ROSTER_COMPACT_ONLY}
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
        col: <col className={`w-[96px] ${ROSTER_WIDE_ONLY}`} />,
        header: (
          <SortableHeading
            label="명성"
            direction={fame ?? 'descending'}
            sorted={fame !== undefined}
            onSort={onSort}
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
        col: <col className={`w-[108px] ${ROSTER_WIDE_ONLY}`} />,
        header: (
          <th scope="col" className={`table-num ${ROSTER_WIDE_ONLY}`}>
            점수
          </th>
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
          col: <col className={`w-[64px] ${ROSTER_WIDE_ONLY}`} />,
          header: (
            <th scope="col" title={clear.name} className={`text-center ${ROSTER_WIDE_ONLY}`}>
              {label}
            </th>
          ),
          cell: (row: AdventureRosterRow) => (
            <td className={`text-center ${ROSTER_WIDE_ONLY}`}>
              <ClearCell
                included={row.weekly}
                available={row.weeklyClears !== null}
                cleared={hasClear(row, clear)}
              />
            </td>
          )
        }
      }),
      columns.length > 0 && {
        id: 'compact-clears',
        col: <col className={`w-[56px] ${ROSTER_COMPACT_ONLY}`} />,
        header: (
          <th scope="col" className={`px-1 text-center ${ROSTER_COMPACT_ONLY}`}>
            숙제
          </th>
        ),
        cell: (row) => (
          <td className={`px-1 text-center ${ROSTER_COMPACT_ONLY}`}>
            <CompactClears row={row} columns={columns} />
          </td>
        )
      },
      {
        id: 'visibility',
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
      }
    ]
  })

  return (
    <div className="table-scroll @container/adventure">
      <DataTable table={table} fixed />
    </div>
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
  included,
  available,
  cleared
}: {
  included: boolean
  available: boolean
  cleared: boolean
}): React.JSX.Element {
  if (!included) {
    return <span className="text-xs text-fg-subtle">제외</span>
  }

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

function CompactClears({
  row,
  columns
}: {
  row: AdventureRosterRow
  columns: readonly RosterColumn[]
}): React.JSX.Element {
  if (!row.weekly) {
    return <span className="badge bg-inset text-fg-subtle">제외</span>
  }

  if (row.weeklyClears === null) {
    return <span aria-label="조회되지 않음">—</span>
  }

  function dot({ clear, label }: RosterColumn): React.JSX.Element {
    const complete = hasClear(row, clear)

    return (
      <span
        key={clearKey(clear)}
        role="img"
        aria-label={`${label} ${complete ? '완료' : '미완료'}`}
        className={`box-border inline-block size-2 rounded-full ${complete ? 'bg-fg-success' : 'border border-line-input'}`}
      />
    )
  }

  return (
    <span className="inline-flex flex-wrap justify-center gap-1 align-middle">
      {columns.map(dot)}
    </span>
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
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.75" />
      {!visible && <path d="m3 3 18 18" />}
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
