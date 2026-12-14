import { CheckIcon } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import type { ClearName, WeeklyCharacter } from '#entities/adventure-guild'
import type { OathCatalog } from '#entities/catalog'
import {
  CharacterCell,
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

const integer = new Intl.NumberFormat('ko-KR')

// 열이 좁아 레이드 이름을 줄여 쓴다. 클리어 판정은 API가 보낸 원래 이름으로 한다.
const SHORT_CLEAR_NAMES: Readonly<Record<string, string | undefined>> = {
  '디레지에 레이드': '디레지에',
  '무너진 성자 미카엘라': '미카엘라'
}

// 클리어 세 열을 모두 보여도 캐릭터 이름과 경고가 잘리지 않게 중간 폭에서 열 간격을 줄인다.
const SET_COLUMN = 'w-[160px] max-sm:hidden sm:max-[1040px]:w-[112px]'
const SET_CELL = 'py-0 max-sm:hidden'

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
  const sortedRows =
    direction === 'descending'
      ? rows
      : rows.toSorted((left, right) => (left.fame ?? Infinity) - (right.fame ?? Infinity))

  function toggleFame(): void {
    setDirection(direction === 'descending' ? 'ascending' : 'descending')
  }

  return (
    <table className="table table-fixed table-wide sm:max-md:min-w-[900px]">
      <colgroup>
        <col className={`${RANK_COLUMN} max-sm:hidden sm:max-[1040px]:w-[52px]`} />
        <col />
        <col className={SET_COLUMN} />
        <col className={`${FAME_COLUMN} max-sm:hidden`} />
        <col className={`${SCORE_COLUMN} max-sm:hidden sm:max-[1040px]:w-[120px]`} />
        {clearNames.map(({ kind, name }) => (
          <col key={`${kind}/${name}`} className="w-[96px] sm:max-[1040px]:w-[80px]" />
        ))}
      </colgroup>
      <thead className={WIDE_STICKY_HEAD}>
        <tr>
          <th scope="col" className={`table-num max-sm:hidden ${WIDE_STICKY_HEAD_CELL}`}>
            #
          </th>
          <th scope="col" className={`max-sm:hidden ${WIDE_STICKY_HEAD_CELL}`}>
            캐릭터
          </th>
          <th scope="col" className={`max-sm:hidden ${WIDE_STICKY_HEAD_CELL}`}>
            세트
          </th>
          <SortableHeading
            label="최고 명성"
            direction={direction}
            sorted
            onSort={rows.length === 0 ? undefined : toggleFame}
            className={`sm:text-right ${WIDE_STICKY_HEAD_CELL}`}
          />
          <th scope="col" className={`table-num max-sm:hidden ${WIDE_STICKY_HEAD_CELL}`}>
            최고 점수
          </th>
          {clearNames.map(({ kind, name }) => (
            <th
              key={`${kind}/${name}`}
              scope="col"
              className={`text-center ${WIDE_STICKY_HEAD_CELL}`}
            >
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
            <td className="py-0">
              <CharacterCell
                character={row}
                afterJob={<SetupWarnings warnings={row.setupWarnings} />}
                narrowStats={<NarrowStats fame={row.fame} score={row.score} />}
              />
            </td>
            <td className={SET_CELL}>
              <RankingSetLines character={row} catalog={catalog} />
            </td>
            <td className="table-num font-semibold text-game-fame max-sm:hidden">
              {row.fame != null ? integer.format(row.fame) : MISSING_VALUE}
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
