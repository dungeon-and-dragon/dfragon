import { CheckIcon } from '@dfragon/ui'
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
import { SetupWarnings } from './SetupWarnings'
import { WIDE_STICKY_HEAD, WIDE_STICKY_HEAD_CELL } from './sticky-head'

// 열이 좁아 레이드 이름을 줄여 쓴다. 클리어 판정은 API가 보낸 원래 이름으로 한다.
const SHORT_CLEAR_NAMES: Readonly<Record<string, string | undefined>> = {
  '디레지에 레이드': '디레지에',
  '무너진 성자 미카엘라': '미카엘라'
}

// 본문이 좁으면 보조 열을 줄여 초상화, 서버, 이름과 세팅 경고에 필요한 폭을 남긴다.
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
  const sortedRows =
    direction === 'descending'
      ? rows
      : rows.toSorted((left, right) => (left.fame ?? Infinity) - (right.fame ?? Infinity))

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

  return (
    <div ref={frameRef} className={`@container/weekly-clear ${scrollable ? 'table-scroll' : ''}`}>
      <table className="table table-fixed" ref={tableRef}>
        <colgroup>
          <col className={`${RANK_COLUMN} max-sm:hidden @max-[980px]/weekly-clear:w-[40px]`} />
          <col className="w-[240px]" />
          <col className={SET_COLUMN} />
          <col className={`${FAME_COLUMN} max-sm:hidden`} />
          <col className={`${SCORE_COLUMN} max-sm:hidden @max-[980px]/weekly-clear:w-[108px]`} />
          {clearNames.map(({ kind, name }) => (
            <col key={`${kind}/${name}`} className={CLEAR_COLUMN} />
          ))}
        </colgroup>
        <thead className={stickyHead}>
          <tr>
            <th scope="col" className={`table-num max-sm:hidden ${stickyCell}`}>
              #
            </th>
            <th scope="col" className={`max-sm:hidden ${stickyCell}`}>
              캐릭터
            </th>
            <th scope="col" className={`max-sm:hidden ${stickyCell}`}>
              세트
            </th>
            <SortableHeading
              label="최고 명성"
              direction={direction}
              sorted
              onSort={rows.length === 0 ? undefined : toggleFame}
              className={`sm:text-right ${stickyCell}`}
            />
            <th scope="col" className={`table-num max-sm:hidden ${stickyCell}`}>
              최고 점수
            </th>
            {clearNames.map(({ kind, name }) => (
              <th key={`${kind}/${name}`} scope="col" className={`${CLEAR_HEADING} ${stickyCell}`}>
                {clearLabel(name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row, index) => (
            <tr key={`${row.serverId}/${row.characterId}`}>
              <td className="table-num max-sm:hidden">
                <RankNumber rank={index + 1} />
              </td>
              {/* 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다. */}
              <td className={CHARACTER_CELL}>
                <CharacterCell
                  character={row}
                  afterJob={<SetupWarnings warnings={row.setupWarnings} />}
                  narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
                />
              </td>
              <td className={SET_CELL}>
                <RankingSetLines character={row} catalog={catalog} />
              </td>
              <td className="table-num max-sm:hidden">
                <CharacterMetric kind="fame" value={row.fame} />
              </td>
              <td className="table-num max-sm:hidden">
                <ScoreValue score={row.score} />
              </td>
              {clearNames.map((clearName) => (
                <td key={`${clearName.kind}/${clearName.name}`} className="text-center">
                  <ClearMark cleared={isCleared(row, clearName)} />
                </td>
              ))}
            </tr>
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
