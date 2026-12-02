import { Tooltip, WarningIcon } from '@dfragon/ui'
import { Link } from '@tanstack/react-router'
import { CHARACTER_PAGE_PATHS, type ListScore, ServerBadge } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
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

// 버퍼의 버프 점수는 장비 점수와 단위가 달라 이 열에 두지 않고 빈칸으로 둔다.
function equipmentScoreOf({ maxScore }: RankingRow): ListScore {
  if (maxScore?.calculator !== 'equipment') {
    return null
  }

  return maxScore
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
  return (
    <div className="table-scroll">
      <table className={`table table-fixed ${TABLE_MIN_WIDTH}`}>
        <colgroup>
          <col className={RANK_COLUMN} />
          <col />
          {TRIALS.map((trial) => (
            <col key={trial} className={TRIAL_COLUMN} />
          ))}
          <col className={ACTION_POINT_COLUMN} />
          <col className={SCORE_COLUMN} />
          <col className={FAME_COLUMN} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="table-num">
              #
            </th>
            <th scope="col">캐릭터</th>
            {TRIALS.map((trial) => (
              <th key={trial} scope="col" className="text-center">
                {trial}
              </th>
            ))}
            <th scope="col" className="table-num">
              액션 포인트
            </th>
            <th scope="col" className="table-num">
              <span className="inline-flex items-center gap-1">
                장비 점수
                <ScoreNoticeIcon />
              </span>
            </th>
            <th scope="col" className="table-num">
              명성
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={`${row.serverId}/${row.characterName}`}
              className={row.cleared ? undefined : UNCLEARED_ROW}
            >
              <td className="table-num">
                <RankNumber rank={row.rank} />
              </td>
              <td>
                <span className="flex min-w-0 items-center gap-2">
                  <ServerBadge serverId={row.serverId} />
                  <CharacterName row={row} />
                  {showsGrow && (
                    <span className="min-w-0 truncate text-xs text-fg-subtle">{row.growName}</span>
                  )}
                </span>
              </td>
              {TRIALS.map((trial, index) => (
                <td key={trial} className="text-center">
                  <TrialLevel level={row.trials[index] ?? 0} />
                </td>
              ))}
              <td className="table-num font-semibold">{integer.format(row.actionPoint)}</td>
              <td className="table-num">
                <ScoreValue score={equipmentScoreOf(row)} />
              </td>
              <td className="table-num font-semibold text-game-fame">
                {row.maxFame != null ? integer.format(row.maxFame) : MISSING_VALUE}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
