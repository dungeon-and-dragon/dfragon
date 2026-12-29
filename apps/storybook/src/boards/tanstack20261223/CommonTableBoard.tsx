import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  ChevronDownIcon,
  ChevronUpIcon,
  DataTable,
  IconButton,
  PinIcon,
  Popover,
  RefreshIcon,
  StatusChip,
  type TableColumnState,
  TableScroll,
  useDataTable
} from '@dfragon/ui'
import { useRef } from 'react'
import { CharacterCell, CharacterMetric, ScoreValue } from '#widgets/character-table'
import {
  type BoardCharacter,
  CharacterPortrait,
  CLEAR_NAMES,
  INITIAL_CHARACTERS,
  ROLE_NAMES
} from './characters'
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

const TOGGLEABLE_COLUMNS = ['fame', 'score', 'clears', 'adventure', 'role', 'visibility']

function ariaSortFor(column: TableColumnState): 'ascending' | 'descending' | undefined {
  if (column.sortIndex !== 0) {
    return undefined
  }

  if (column.sortDirection === 'asc') {
    return 'ascending'
  }

  return 'descending'
}

function SortHeading({
  column,
  label,
  numeric = false,
  withPin = false
}: {
  column: TableColumnState
  label: string
  numeric?: boolean
  withPin?: boolean
}) {
  const sort = column.sortDirection
  const direction = sort === 'asc' ? '오름차순' : '내림차순'
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const sortLabel = sort
    ? `${label} 정렬, ${formatNumber(column.sortIndex + 1)}순위 ${direction}`
    : `${label} 정렬`
  const pinLabel = pinned ? `${label} 열 고정 해제` : `${label} 열 고정`

  function handleSort() {
    column.toggleSort(true)
  }

  function handlePin() {
    column.pin(pinned ? false : 'left')
  }

  return (
    <th
      scope="col"
      className={numeric ? 'table-num' : undefined}
      data-column={column.id}
      data-pinned={column.pinned || undefined}
      data-pinned-edge={isEdge ? 'true' : undefined}
      style={column.pinStyle}
      aria-sort={ariaSortFor(column)}
    >
      <div className="tanstack-heading">
        <button type="button" className="tanstack-sort" aria-label={sortLabel} onClick={handleSort}>
          {label}
          {sort && (
            <span className="tanstack-sort-order" aria-hidden="true">
              {sort === 'asc' ? <ChevronUpIcon /> : <ChevronDownIcon />}
              {formatNumber(column.sortIndex + 1)}
            </span>
          )}
        </button>
        {withPin && (
          <IconButton
            size="sm"
            type="button"
            aria-label={pinLabel}
            title={pinLabel}
            pressed={pinned}
            icon={<PinIcon filled={pinned} />}
            onClick={handlePin}
          />
        )}
      </div>
    </th>
  )
}

export function CommonTableBoard() {
  const scroll = useRef<HTMLDivElement>(null)
  const table = useDataTable<BoardCharacter>({
    data: INITIAL_CHARACTERS,
    getRowId: (row) => row.characterId,
    multiSort: true,
    defaultSorting: [
      { id: 'fame', desc: true },
      { id: 'score', desc: true }
    ],
    defaultColumnPinning: { left: ['character'] },
    columns: [
      {
        id: 'character',
        size: 208,
        enableHiding: false,
        sortValue: (row) => row.characterName,
        header: (column) => <SortHeading column={column} label="캐릭터" withPin />,
        cell: (row) => (
          <td data-column="character">
            <div className="tanstack-character">
              <CharacterCell
                character={row}
                portrait={<CharacterPortrait character={row} />}
                stackOnCompact
                linkName={false}
              />
            </div>
          </td>
        )
      },
      {
        id: 'fame',
        size: 112,
        sortValue: (row) => row.fame,
        header: (column) => <SortHeading column={column} label="명성" numeric />,
        cell: (row) => (
          <td className="table-num" data-column="fame">
            <CharacterMetric kind="fame" value={row.fame} />
          </td>
        )
      },
      {
        id: 'score',
        size: 116,
        sortValue: (row) => row.score?.value,
        header: (column) => <SortHeading column={column} label="점수" numeric />,
        cell: (row) => (
          <td className="table-num" data-column="score">
            <ScoreValue score={row.score ?? undefined} />
          </td>
        )
      },
      {
        id: 'clears',
        size: 120,
        sortValue: (row) => row.weeklyClears.length,
        header: (column) => <SortHeading column={column} label="주간 클리어" numeric />,
        cell: (row) => {
          const count = row.weeklyClears.length

          return (
            <td className="table-num" data-column="clears">
              <span className="num">
                <span className={count === CLEAR_NAMES.length ? 'text-fg-success' : undefined}>
                  {formatNumber(count)}
                </span>
                <span className="text-fg-subtle"> / {formatNumber(CLEAR_NAMES.length)}</span>
              </span>
            </td>
          )
        }
      },
      {
        id: 'adventure',
        size: 108,
        sortValue: (row) => row.adventureName,
        header: (column) => <SortHeading column={column} label="모험단" />,
        cell: (row) => <td data-column="adventure">{row.adventureName}</td>
      },
      {
        id: 'role',
        size: 96,
        sortValue: (row) => row.role,
        header: (column) => <SortHeading column={column} label="역할" />,
        cell: (row) => <td data-column="role">{row.role !== null ? ROLE_NAMES[row.role] : '—'}</td>
      },
      {
        id: 'visibility',
        size: 112,
        sortValue: (row) => row.visible,
        header: (column) => <SortHeading column={column} label="공개 상태" />,
        cell: (row) => (
          <td data-column="visibility">
            <StatusChip tone={row.visible ? 'signal' : 'neutral'}>
              {row.visible ? '공개' : '숨김'}
            </StatusChip>
          </td>
        )
      }
    ]
  })

  function handleReset() {
    table.reset()
    scroll.current?.scrollTo({ left: 0 })
  }

  function handleClearSorting() {
    table.clearSorting()
  }

  return (
    <main className="tanstack-board">
      <section className="site-panel tanstack-panel" aria-labelledby="common-table-title">
        <div className="tanstack-title">
          <div className="flex items-center gap-2">
            <h1 id="common-table-title" className="screen-title">
              공통 표 API
            </h1>
            <span className="num text-sm text-fg-subtle">{formatNumber(table.rows.length)}명</span>
          </div>
          <Button size="sm" variant="ghost" onClick={handleReset}>
            <RefreshIcon /> 전체 초기화
          </Button>
        </div>
        <div className="tanstack-toolbar">
          <div className="tanstack-toolbar-actions">
            <Popover.Root>
              <Popover.Trigger render={<Button size="sm">열 설정</Button>} />
              <Popover.Popup>
                <div className="tanstack-columns">
                  <Popover.Title>열 설정</Popover.Title>
                  <div className="tanstack-column-row">
                    <span className="font-semibold">캐릭터</span>
                    <span className="text-fg-subtle">고정</span>
                  </div>
                  {TOGGLEABLE_COLUMNS.map((id) => {
                    const column = table.getColumn(id)
                    const label = LABELS[id]

                    function handleVisibility(checked: boolean) {
                      table.toggleColumnVisibility(id, checked)
                    }

                    return (
                      <div className="tanstack-column-row" key={id}>
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={column?.visible === true}
                            onCheckedChange={handleVisibility}
                          />
                          {label}
                        </label>
                      </div>
                    )
                  })}
                </div>
              </Popover.Popup>
            </Popover.Root>
            <Button size="sm" onClick={handleClearSorting}>
              정렬 해제
            </Button>
          </div>
        </div>
        <TableScroll render={<div className="tanstack-scroll tanstack-common" ref={scroll} />}>
          <DataTable table={table} fixed aria-labelledby="common-table-title" />
        </TableScroll>
      </section>
    </main>
  )
}
