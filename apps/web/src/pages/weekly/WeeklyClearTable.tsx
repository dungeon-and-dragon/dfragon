import { CheckIcon, useDataTable } from '@dfragon/ui'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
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
const SET_COLUMN = 'w-[160px] max-sm:hidden @max-[980px]/weekly-clear:w-[96px]'
const SET_CELL = 'py-0 max-sm:hidden'
const CHARACTER_CELL =
  'py-0 @max-[980px]/weekly-clear:[&_a]:max-w-[6em] @max-[980px]/weekly-clear:[&_a]:shrink-0'

const CLEAR_COLUMN = 'w-[96px] @max-[980px]/weekly-clear:w-[64px]'
const CLEAR_HEADING =
  'text-center @max-[980px]/weekly-clear:px-1 @max-[980px]/weekly-clear:whitespace-normal'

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
  const [direction, setDirection] = useState<SortDirection>('descending')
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

  function toggleFame(): void {
    setDirection(direction === 'descending' ? 'ascending' : 'descending')
  }

  const table = useDataTable<WeeklyCharacter>({
    data: rows,
    getRowId: characterKey,
    sort: direction === 'ascending' ? { id: 'fame', desc: false } : undefined,
    columns: [
      {
        id: 'rank',
        col: <col className={`${RANK_COLUMN} max-sm:hidden @max-[980px]/weekly-clear:w-[40px]`} />,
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
        col: <col className="w-[240px]" />,
        header: (
          <th scope="col" className={`max-sm:hidden ${stickyCell}`}>
            캐릭터
          </th>
        ),
        // 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다.
        cell: (row) => (
          <td className={CHARACTER_CELL}>
            <CharacterCell
              character={row}
              hideServer
              afterJob={<SetupWarnings warnings={row.setupWarnings} />}
              narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
            />
          </td>
        )
      },
      {
        id: 'set',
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
        col: <col className={`${FAME_COLUMN} max-sm:hidden`} />,
        header: (
          <SortableHeading
            label="최고 명성"
            direction={direction}
            sorted
            onSort={rows.length === 0 ? undefined : toggleFame}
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
        col: (
          <col className={`${SCORE_COLUMN} max-sm:hidden @max-[980px]/weekly-clear:w-[108px]`} />
        ),
        header: (
          <th scope="col" className={`table-num max-sm:hidden ${stickyCell}`}>
            최고 점수
          </th>
        ),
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

  return (
    <div ref={frameRef} className={`@container/weekly-clear ${scrollable ? 'table-scroll' : ''}`}>
      <table className="table table-fixed" ref={tableRef}>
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
