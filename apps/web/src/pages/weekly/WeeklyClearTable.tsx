import {
  Button,
  CheckIcon,
  IconButton,
  PinIcon,
  type TableColumnState,
  useDataTable
} from '@dfragon/ui'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { SortableHeading } from '#shared/ui/SortableHeading'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import type { OathCatalog } from '#entities/catalog'
import {
  CharacterCell,
  CharacterMetric,
  FAME_COLUMN,
  NarrowStats,
  RANK_COLUMN,
  RankNumber,
  SCORE_COLUMN,
  ScoreValue
} from '#widgets/character-table'
import { RankingSetLines } from '#widgets/ranking-filter'
import { characterKey } from './api/owned-management'
import { SetupWarnings } from './SetupWarnings'
import { WIDE_STICKY_HEAD, WIDE_STICKY_HEAD_CELL } from './sticky-head'

// 열이 좁아 레이드 이름을 줄여 쓴다. 클리어 판정은 API가 보낸 원래 이름으로 한다.
const SHORT_CLEAR_NAMES: Readonly<Record<string, string | undefined>> = {
  '디레지에 레이드': '디레지에',
  '무너진 성자 미카엘라': '미카엘라'
}

// 본문이 좁으면 보조 열을 줄여 초상화, 이름과 세팅 경고에 필요한 폭을 남긴다.
const SET_COLUMN = 'w-[160px] max-sm:hidden @max-[1000px]/weekly-clear:w-[96px]'
const SET_CELL = 'py-0 max-sm:hidden'
const CHARACTER_CELL =
  'py-0 @max-[1000px]/weekly-clear:[&_a]:max-w-[6em] @max-[1000px]/weekly-clear:[&_a]:shrink-0'

const CLEAR_COLUMN = 'w-[96px] @max-[1000px]/weekly-clear:w-[64px]'
const CLEAR_HEADING =
  'text-center @max-[1000px]/weekly-clear:px-1 @max-[1000px]/weekly-clear:whitespace-normal'

function clearLabel(name: string): string {
  const shortName = SHORT_CLEAR_NAMES[name]
  if (shortName !== undefined) {
    return shortName
  }

  return name
}

function isCleared(character: WeeklyCharacter, clearName: ClearName): boolean {
  return character.weeklyClears.some(
    (clear) => clear.kind === clearName.kind && clear.name === clearName.name
  )
}

export function WeeklyClearTable({
  clearNames,
  rows,
  catalog,
  trailing
}: {
  clearNames: readonly ClearName[]
  rows: readonly WeeklyCharacter[]
  catalog: OathCatalog | null
  trailing?: ReactNode
}): React.JSX.Element {
  const [scrollable, setScrollable] = useState(true)
  const frameRef = useRef<HTMLDivElement>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const stickyHead = scrollable ? undefined : WIDE_STICKY_HEAD
  const stickyCell = scrollable ? '' : WIDE_STICKY_HEAD_CELL

  // 스크롤 틀 안에서 헤더까지 고정하면 표가 막 나타날 때 첫 행을 덮는다.
  useLayoutEffect(() => {
    const frame = frameRef.current
    const table = tableRef.current

    if (frame === null || table === null) {
      return
    }

    const measure = (): void => {
      setScrollable(table.offsetWidth > frame.clientWidth)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    observer.observe(table)

    return () => observer.disconnect()
  }, [])

  function toggleCharacterPin(pinned: boolean): void {
    if (pinned) {
      table.setColumnPinning({ left: [], right: [] })

      return
    }

    table.setColumnPinning({ left: ['rank', 'character'], right: [] })
  }

  const table = useDataTable<WeeklyCharacter>({
    data: rows,
    getRowId: characterKey,
    multiSort: true,
    defaultSorting: [],
    defaultColumnPinning: { left: ['rank', 'character'] },
    columns: [
      {
        id: 'rank',
        col: <col className={`${RANK_COLUMN} max-sm:hidden @max-[1000px]/weekly-clear:w-[40px]`} />,
        header: (
          <th scope="col" className={`table-num max-sm:hidden ${stickyCell}`}>
            #
          </th>
        ),
        cell: (_row, index) => (
          <td className="table-num max-sm:hidden">
            <RankNumber rank={index + 1} />
          </td>
        )
      },
      {
        id: 'character',
        col: <col className="w-[240px] max-sm:w-[168px]" />,
        header: (column) => (
          <WeeklyCharacterHeader
            column={column}
            stickyCell={stickyCell}
            onTogglePin={toggleCharacterPin}
          />
        ),
        // 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다.
        cell: (row, _index, column) => {
          const pinStyle =
            column.pinned === 'left' ? { left: 'var(--weekly-rank-width)' } : undefined

          return (
            <td className={CHARACTER_CELL} style={pinStyle}>
              <CharacterCell
                character={row}
                hideServer
                afterJob={<SetupWarnings warnings={row.setupWarnings} />}
                narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
              />
            </td>
          )
        }
      },
      {
        id: 'set',
        enablePinning: false,
        col: <col className={SET_COLUMN} />,
        header: (
          <th scope="col" className={`max-sm:hidden ${stickyCell}`}>
            세트
          </th>
        ),
        cell: (row) => (
          <td className={SET_CELL}>
            <RankingSetLines character={row} catalog={catalog} />
          </td>
        )
      },
      {
        id: 'fame',
        enablePinning: false,
        col: <col className={`${FAME_COLUMN} max-sm:hidden`} />,
        header: (column) => (
          <WeeklySortHeading
            column={column}
            label="최고 명성"
            enabled={rows.length > 0}
            className={`sm:text-right ${stickyCell}`}
          />
        ),
        sortValue: ({ fame }) => fame,
        cell: (row) => (
          <td className="table-num max-sm:hidden">
            <CharacterMetric kind="fame" value={row.fame} />
          </td>
        )
      },
      {
        id: 'score',
        enablePinning: false,
        col: (
          <col className={`${SCORE_COLUMN} max-sm:hidden @max-[1000px]/weekly-clear:w-[108px]`} />
        ),
        header: (column) => (
          <WeeklySortHeading
            column={column}
            label="최고 점수"
            enabled={rows.length > 0}
            className={`table-num max-sm:hidden ${stickyCell}`}
          />
        ),
        sortValue: ({ score }) => score?.value,
        cell: (row) => (
          <td className="table-num max-sm:hidden">
            <ScoreValue score={row.score} />
          </td>
        )
      },
      ...clearNames.map((clearName) => {
        const id = `${clearName.kind}/${clearName.name}`

        return {
          id,
          enablePinning: false,
          col: <col className={CLEAR_COLUMN} />,
          header: (
            <th scope="col" className={`${CLEAR_HEADING} ${stickyCell}`}>
              {clearLabel(clearName.name)}
            </th>
          ),
          cell: (row: WeeklyCharacter) => (
            <td className="text-center">
              <ClearMark cleared={isCleared(row, clearName)} />
            </td>
          )
        }
      })
    ]
  })

  function handleClearSorting(): void {
    table.clearSorting()
  }

  const pinnedAttr = table.hasPinnedColumns ? 'true' : undefined

  return (
    <>
      {table.sorting.length > 0 && (
        <div className="flex items-center justify-end border-b border-line px-4 py-1 md:px-3">
          <Button size="sm" variant="ghost" onClick={handleClearSorting}>
            정렬 해제
          </Button>
        </div>
      )}
      <div
        ref={frameRef}
        className={`@container/weekly-clear [--weekly-rank-width:0px] sm:[--weekly-rank-width:76px] ${scrollable ? 'table-scroll' : ''}`}
      >
        <table
          className="table table-fixed sm:@max-[1000px]/weekly-clear:[--weekly-rank-width:40px]"
          data-pinned={pinnedAttr}
          ref={tableRef}
        >
          {table.colgroup}
          <thead className={stickyHead}>{table.header}</thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.id}>{row.cells}</tr>
            ))}
            {trailing}
          </tbody>
        </table>
      </div>
    </>
  )
}

function WeeklyCharacterHeader({
  column,
  stickyCell,
  onTogglePin
}: {
  column: TableColumnState
  stickyCell: string
  onTogglePin: (pinned: boolean) => void
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const pinnedAttr = column.pinned || undefined
  const edgeAttr = isEdge ? 'true' : undefined
  const pinStyle = pinned ? { left: 'var(--weekly-rank-width)' } : undefined
  const headerClass =
    stickyCell !== '' && pinned && isEdge
      ? 'md:border-b-0 md:shadow-[1px_0_var(--color-line-strong),inset_0_-1px_0_var(--color-line)]'
      : stickyCell

  function handlePin(): void {
    onTogglePin(pinned)
  }

  return (
    <th
      scope="col"
      className={headerClass}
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
          onClick={handlePin}
        />
      </div>
    </th>
  )
}

function WeeklySortHeading({
  column,
  label,
  enabled,
  className
}: {
  column: TableColumnState
  label: string
  enabled: boolean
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
      onSort={enabled ? handleSort : undefined}
      className={className}
    />
  )
}

function ClearMark({ cleared }: { cleared: boolean }): React.JSX.Element {
  if (cleared) {
    return <CheckIcon className="inline-block size-icon-sm align-middle text-fg-success" />
  }

  return (
    <span
      aria-hidden="true"
      className="box-border inline-block size-4 rounded-control border border-dashed border-line-input align-middle"
    />
  )
}
