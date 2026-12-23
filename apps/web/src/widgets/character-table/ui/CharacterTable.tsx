import {
  IconButton,
  PinIcon,
  type TableColumn,
  type TableColumnState,
  useDataTable
} from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { AdventureLink } from '#features/adventure-link'
import type { ReactNode } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { SortableHeading } from '#shared/ui/SortableHeading'
import type { CharacterPage, ListScore } from '#entities/character'
import type { StoredCharacter } from '#entities/ranking'
import { CharacterCell, type CharacterCellCharacter } from './CharacterCell'
import { CharacterMetric } from './CharacterMetric'
import { RankNumber } from './RankNumber'
import { ScoreLine, ScoreValue } from './ScoreValue'
import { FAME_COLUMN, RANK_COLUMN, SCORE_COLUMN } from './table-columns'

export type CharacterTableRow = CharacterCellCharacter &
  Pick<StoredCharacter, 'fame' | 'guildId' | 'guildName'> & {
    adventureName: string | null
    rank?: number
    score?: ListScore
  }

export type CharacterTableAction = {
  render: (row: CharacterTableRow) => ReactNode
}

export type Affiliation = 'adventure' | 'guild'

export type ScorePlacement = 'column' | 'belowFame'

export type SortedColumn = 'fame' | 'score'

export type CharacterTableDetail<Row> = {
  name: string
  render: (row: Row) => ReactNode
}

// 초상화가 셀 위아래 여백과 합쳐 행을 48px보다 높이지 않게 이 칸만 위아래 여백을 두지 않는다.
const PORTRAIT_CELL = 'py-0'
// 모험단, 길드 이름도 캐릭터 이름처럼 12바이트 제한이라고 보고 한글 6자가 다 들어가게 잡는다.
const AFFILIATION_COLUMN = 'w-[128px]'
const DETAIL_COLUMN = 'w-[160px] max-sm:hidden'
// 두 줄 값도 행을 48px보다 높이지 않게 초상화 칸처럼 위아래 여백을 두지 않는다.
const DETAIL_CELL = 'py-0 max-sm:hidden'

// 600px 미만에서는 명성, 점수, 모험단, 길드 열을 숨기고 명성과 점수를 캐릭터 칸 둘째 줄에 둔다.
const WIDE_ONLY = 'max-sm:hidden'

const ALL_AFFILIATIONS: readonly Affiliation[] = ['adventure', 'guild']
const AFFILIATION_HEADINGS: Record<Affiliation, string> = { adventure: '모험단', guild: '길드' }

export function CharacterTable<Row extends CharacterTableRow>({
  rows,
  ranked = true,
  rankOnNarrow = true,
  detail,
  action,
  trailing,
  affiliations = ALL_AFFILIATIONS,
  adventureBesideName = false,
  scorePlacement,
  sortedBy,
  onSortChange,
  characterPage,
  pinCharacter = false
}: {
  rows: readonly Row[]
  ranked?: boolean
  rankOnNarrow?: boolean
  scorePlacement?: ScorePlacement
  sortedBy?: SortedColumn
  onSortChange?: (column: SortedColumn) => void
  detail?: CharacterTableDetail<Row>
  action?: CharacterTableAction
  trailing?: ReactNode
  affiliations?: readonly Affiliation[]
  adventureBesideName?: boolean
  characterPage?: CharacterPage
  pinCharacter?: boolean
}): React.JSX.Element {
  const rankClass = rankOnNarrow ? '' : WIDE_ONLY
  const defaultColumnPinning = pinCharacter
    ? { left: ranked ? ['rank', 'character'] : ['character'] }
    : undefined

  const affiliationColumns = affiliations.map(
    (affiliation): TableColumn<Row> => ({
      id: affiliation,
      enablePinning: false,
      col: <col className={`${AFFILIATION_COLUMN} ${WIDE_ONLY}`} />,
      header: (
        <th scope="col" className={`text-center ${WIDE_ONLY}`}>
          {AFFILIATION_HEADINGS[affiliation]}
        </th>
      ),
      cell: (row) => (
        <td className={`text-center text-fg-adventure ${WIDE_ONLY}`}>
          <AffiliationLink affiliation={affiliation} character={row} />
        </td>
      )
    })
  )

  function toggleCharacterPin(pinned: boolean): void {
    if (pinned) {
      table.setColumnPinning({ left: [], right: [] })

      return
    }

    const left = ranked ? ['rank', 'character'] : ['character']
    table.setColumnPinning({ left, right: [] })
  }

  const table = useDataTable({
    data: rows,
    getRowId: (row) => `${row.serverId}/${row.characterId}`,
    defaultColumnPinning,
    columns: [
      ranked && {
        id: 'rank',
        enablePinning: pinCharacter,
        col: <col className={`${RANK_COLUMN} ${rankClass}`} />,
        header: (
          <th scope="col" className={`table-num ${rankClass}`}>
            #
          </th>
        ),
        cell: (row) => (
          <td className={`table-num ${rankClass}`}>
            {row.rank != null && <RankNumber rank={row.rank} />}
          </td>
        )
      },
      {
        id: 'character',
        enablePinning: pinCharacter,
        header: (column) =>
          pinCharacter ? (
            <CharacterTablePinHeader
              column={column}
              ranked={ranked}
              onTogglePin={toggleCharacterPin}
            />
          ) : (
            <th scope="col">캐릭터</th>
          ),
        cell: (row, _index, column) => {
          const pinStyle = characterPinStyle(column, ranked)

          return (
            <td className={PORTRAIT_CELL} style={pinStyle}>
              <CharacterCell
                character={row}
                adventureName={adventureBesideName ? row.adventureName : null}
                characterPage={characterPage}
                narrowStats={
                  <NarrowStats
                    fame={row.fame}
                    score={row.score}
                    showsScore={scorePlacement != null}
                    adventure={
                      affiliations.includes('adventure') && !adventureBesideName ? row : undefined
                    }
                  />
                }
              />
            </td>
          )
        }
      },
      detail != null && {
        id: 'detail',
        enablePinning: false,
        col: <col className={DETAIL_COLUMN} />,
        header: (
          <th scope="col" className={DETAIL_CELL}>
            {detail.name}
          </th>
        ),
        cell: (row) => <td className={DETAIL_CELL}>{detail.render(row)}</td>
      },
      {
        id: 'fame',
        enablePinning: false,
        col: <col className={`${FAME_COLUMN} ${WIDE_ONLY}`} />,
        header: (
          <NumberHeading
            label="명성"
            column="fame"
            sortedBy={sortedBy}
            onSortChange={onSortChange}
            className={WIDE_ONLY}
          />
        ),
        cell: (row) =>
          scorePlacement === 'belowFame' ? (
            <td className={`table-num py-0 ${WIDE_ONLY}`}>
              <span className="flex flex-col items-end">
                <span className="leading-4">
                  <CharacterMetric kind="fame" value={row.fame} />
                </span>
                <ScoreLine score={row.score} />
              </span>
            </td>
          ) : (
            <td className={`table-num ${WIDE_ONLY}`}>
              <CharacterMetric kind="fame" value={row.fame} />
            </td>
          )
      },
      scorePlacement === 'column' && {
        id: 'score',
        enablePinning: false,
        col: <col className={`${SCORE_COLUMN} ${WIDE_ONLY}`} />,
        header: (
          <NumberHeading
            label="점수"
            column="score"
            sortedBy={sortedBy}
            onSortChange={onSortChange}
            className={WIDE_ONLY}
          />
        ),
        cell: (row) => (
          <td className={`table-num ${WIDE_ONLY}`}>
            <ScoreValue score={row.score} />
          </td>
        )
      },
      ...affiliationColumns,
      action != null && {
        id: 'action',
        enablePinning: false,
        col: <col className="w-[56px]" />,
        header: <th scope="col" />,
        cell: (row) => <td className="text-center">{action.render(row)}</td>
      }
    ]
  })

  const scrollClass = pinCharacter
    ? 'table-scroll max-sm:[&_[data-pinned-edge]]:shadow-none'
    : 'table-scroll'
  const pinnedAttr = table.hasPinnedColumns ? 'true' : undefined

  return (
    <div className={scrollClass}>
      <table
        data-pinned={pinnedAttr}
        className={`table table-fixed${affiliations.length > 0 ? ' table-wide max-sm:min-w-0' : ''}`}
      >
        {table.colgroup}
        <thead>{table.header}</thead>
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

function characterPinStyle(
  column: TableColumnState,
  ranked: boolean
): React.CSSProperties | undefined {
  if (column.pinned !== 'left') {
    return undefined
  }

  if (ranked) {
    return { left: '76px' }
  }

  return column.pinStyle
}

function CharacterTablePinHeader({
  column,
  ranked,
  onTogglePin
}: {
  column: TableColumnState
  ranked: boolean
  onTogglePin: (pinned: boolean) => void
}): React.JSX.Element {
  const pinned = column.pinned === 'left'
  const isEdge = column.isLastPinnedLeft || column.isFirstPinnedRight
  const pinLabel = pinned ? '캐릭터 열 고정 해제' : '캐릭터 열 고정'
  const pinnedAttr = column.pinned || undefined
  const edgeAttr = isEdge ? 'true' : undefined
  const pinStyle = characterPinStyle(column, ranked)

  function handlePin(): void {
    onTogglePin(pinned)
  }

  return (
    <th scope="col" data-pinned={pinnedAttr} data-pinned-edge={edgeAttr} style={pinStyle}>
      <div className="flex items-center justify-between gap-1">
        <span>캐릭터</span>
        <span className="max-sm:hidden">
          <IconButton
            size="sm"
            type="button"
            aria-label={pinLabel}
            title={pinLabel}
            pressed={pinned}
            icon={<PinIcon filled={pinned} />}
            onClick={handlePin}
          />
        </span>
      </div>
    </th>
  )
}

function NumberHeading({
  label,
  column,
  sortedBy,
  onSortChange,
  className = ''
}: {
  label: string
  column: SortedColumn
  sortedBy: SortedColumn | undefined
  onSortChange: ((column: SortedColumn) => void) | undefined
  className?: string
}): React.JSX.Element {
  function handleSort(): void {
    onSortChange?.(column)
  }

  return (
    <SortableHeading
      label={label}
      direction="descending"
      sorted={sortedBy === column}
      onSort={onSortChange === undefined ? undefined : handleSort}
      className={`table-num ${className}`}
    />
  )
}

function AffiliationLink({
  affiliation,
  character
}: {
  affiliation: Affiliation
  character: CharacterTableRow
}): React.JSX.Element | string {
  if (affiliation === 'adventure') {
    if (character.adventureName == null) {
      return MISSING_VALUE
    }

    return (
      <AdventureLink
        name={character.adventureName}
        serverId={character.serverId}
        characterId={character.characterId}
      />
    )
  }

  if (character.guildName == null) {
    return MISSING_VALUE
  }

  if (character.guildId == null) {
    return character.guildName
  }

  return (
    <Link to="/guilds/$guildId" params={{ guildId: character.guildId }} className="link">
      {character.guildName}
    </Link>
  )
}

export function SkeletonRow({
  ranked = true,
  rankOnNarrow = true,
  detail = false,
  scorePlacement,
  affiliations = ALL_AFFILIATIONS
}: {
  ranked?: boolean
  rankOnNarrow?: boolean
  detail?: boolean
  scorePlacement?: ScorePlacement
  affiliations?: readonly Affiliation[]
}): React.JSX.Element {
  return (
    <tr aria-hidden="true">
      {ranked && (
        <td className={rankOnNarrow ? undefined : WIDE_ONLY}>
          <span className="skeleton-text ml-auto w-[12px]" />
        </td>
      )}
      <td className={PORTRAIT_CELL}>
        <div className="flex items-center gap-3">
          <span className="skeleton portrait-sm" />
          <span className="skeleton-text w-[88px]" />
        </div>
      </td>
      {detail && (
        <td className={DETAIL_CELL}>
          <span className="skeleton-text w-[56px]" />
        </td>
      )}
      <td className={WIDE_ONLY}>
        <span className="skeleton-text ml-auto w-[56px]" />
        {scorePlacement === 'belowFame' && <span className="skeleton-text mt-1 ml-auto w-[48px]" />}
      </td>
      {scorePlacement === 'column' && (
        <td className={WIDE_ONLY}>
          <span className="skeleton-text ml-auto w-[88px]" />
        </td>
      )}
      {affiliations.map((affiliation) => (
        <td key={affiliation} className={WIDE_ONLY}>
          <span className="skeleton-text mx-auto w-[56px]" />
        </td>
      ))}
    </tr>
  )
}

// 600px 미만에서 캐릭터 칸 둘째 줄에 두는 명성, 점수, 모험단이다. 점수는 색으로 장비, 버프를 구분한다.
export function NarrowStats({
  fame,
  score,
  showsScore = true,
  adventure
}: {
  fame: number | null
  score?: ListScore
  showsScore?: boolean
  adventure?: CharacterTableRow
}): React.JSX.Element {
  return (
    <>
      <CharacterMetric kind="fame" value={fame} />
      {showsScore && (
        <>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <ScoreLine score={score} />
        </>
      )}
      {adventure !== undefined && (
        <>
          <span aria-hidden="true" className="h-[10px] w-px bg-line-strong" />
          <span className="min-w-0 truncate text-fg-adventure">
            <AffiliationLink affiliation="adventure" character={adventure} />
          </span>
        </>
      )}
    </>
  )
}
