import { type TableColumn, Tooltip, TableScroll, useDataTable, WarningIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { CHARACTER_PAGE_PATHS, ServerBadge } from '#entities/character'
import {
  CharacterMetric,
  FAME_COLUMN,
  RANK_COLUMN,
  RankNumber,
  SCORE_COLUMN,
  ScoreValue
} from '#widgets/character-table'
import { MAX_TRIAL_LEVEL, TRIALS } from './nightmare-ranking'
import type { RankingRow } from './ranking-rows'
import { SCORE_NOTICE } from './ScoreNotice'

const integer = new Intl.NumberFormat('ko-KR')

const TRIAL_COLUMN = 'w-[72px]'
// 일곱 자리 액션 포인트(1,999,999)와 열 제목이 셀 여백 안에 들어가는 폭이다.
const ACTION_POINT_COLUMN = 'w-[112px]'
// 모든 열을 어느 화면에서나 보이고, 캐릭터 칸이 좁아지지 않게 이 폭 아래로는 줄이지 않고 가로로 넘긴다.
const TABLE_MIN_WIDTH = 'min-w-[960px]'

function TrialLevel({ level }: { level: number }): React.JSX.Element {
  const tone = level === MAX_TRIAL_LEVEL ? 'text-fg font-semibold' : 'text-fg-subtle'

  return <span className={`num text-sm ${tone}`}>{level}</span>
}

// 클리어 기록이 없는 캐릭터의 행은 옅은 노란 빗금으로 구분한다.
const UNCLEARED_ROW =
  'bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-fg-warning)_10%,transparent)_0_4px,transparent_4px_10px)]'

const NAME_CLASS = 'min-w-0 truncate text-sm font-semibold text-fg'

// DFragon에 아직 없는 캐릭터는 characterId가 없어 상세로 잇지 않는다.
function CharacterName({ row }: { row: RankingRow }): React.JSX.Element {
  if (row.characterId === null) {
    return <span className={NAME_CLASS}>{row.characterName}</span>
  }

  return (
    <Link
      to={CHARACTER_PAGE_PATHS.detail}
      params={{ serverId: row.serverId, characterId: row.characterId }}
      className={`link ${NAME_CLASS}`}
    >
      {row.characterName}
    </Link>
  )
}

function ScoreNoticeIcon(): React.JSX.Element {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        render={
          <span
            role="img"
            tabIndex={0}
            aria-label={SCORE_NOTICE}
            className="inline-flex text-fg-warning focus-ring"
          />
        }
      >
        <WarningIcon className="size-icon-sm" />
      </Tooltip.Trigger>
      <Tooltip.Popup side="top">{SCORE_NOTICE}</Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function NightmareRankingTable({
  rows,
  showsGrow
}: {
  rows: readonly RankingRow[]
  showsGrow: boolean
}): React.JSX.Element {
  const trialColumns = TRIALS.map<TableColumn<RankingRow>>((trial, index) => ({
    id: trial,
    col: <col className={TRIAL_COLUMN} />,
    header: (
      <th scope="col" className="text-center">
        {trial}
      </th>
    ),
    cell: (row) => (
      <td className="text-center">
        <TrialLevel level={row.trials[index] ?? 0} />
      </td>
    )
  }))

  const table = useDataTable({
    data: rows,
    getRowId: (row) => `${row.serverId}/${row.characterName}`,
    columns: [
      {
        id: 'rank',
        col: <col className={RANK_COLUMN} />,
        header: (
          <th scope="col" className="table-num">
            #
          </th>
        ),
        cell: (row) => (
          <td className="table-num">
            <RankNumber rank={row.rank} />
          </td>
        )
      },
      {
        id: 'character',
        header: <th scope="col">캐릭터</th>,
        cell: (row) => (
          <td>
            <span className="flex min-w-0 items-center gap-2">
              <ServerBadge serverId={row.serverId} />
              <CharacterName row={row} />
              {showsGrow && (
                <span className="min-w-0 truncate text-xs text-fg-subtle">{row.growName}</span>
              )}
            </span>
          </td>
        )
      },
      ...trialColumns,
      {
        id: 'actionPoint',
        col: <col className={ACTION_POINT_COLUMN} />,
        header: (
          <th scope="col" className="table-num">
            액션 포인트
          </th>
        ),
        cell: (row) => (
          <td className="table-num font-semibold">{integer.format(row.actionPoint)}</td>
        )
      },
      {
        id: 'score',
        col: <col className={SCORE_COLUMN} />,
        header: (
          <th scope="col" className="table-num">
            <span className="inline-flex items-center gap-1">
              점수
              <ScoreNoticeIcon />
            </span>
          </th>
        ),
        cell: (row) => (
          <td className="table-num">
            <ScoreValue score={row.maxScore} />
          </td>
        )
      },
      {
        id: 'fame',
        col: <col className={FAME_COLUMN} />,
        header: (
          <th scope="col" className="table-num">
            명성
          </th>
        ),
        cell: (row) => (
          <td className="table-num">
            <CharacterMetric kind="fame" value={row.maxFame} />
          </td>
        )
      }
    ]
  })

  return (
    <TableScroll>
      <table className={`table table-fixed ${TABLE_MIN_WIDTH}`}>
        {table.colgroup}
        <thead>{table.header}</thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.id} className={row.original.cleared ? undefined : UNCLEARED_ROW}>
              {row.cells}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  )
}
