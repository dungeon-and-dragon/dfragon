import type { DatabaseClient } from './client.js'
import { awakenedSql } from './awakened.js'
import { Prisma } from './generated/prisma/client.js'
import type {
  ClearAdventureSize,
  ClearContentScoreSample,
  ClearFameBandCount,
  ClearFameSample,
  ClearJobFameSample,
  ClearJobScoreSample,
  ClearScoreBandCount,
  ClearStreakCount,
  ClearTimeCount,
  ClearWeekGroupSample,
  ClearWeekGroupScoreSample,
  ClearWeekMoveSelection,
  ClearWeekMoveCount
} from './content-clear.js'

export type ClearContentWeekSamples = {
  jobFames: ClearJobFameSample[]
  jobScores: ClearJobScoreSample[]
  adventures: ClearAdventureSize[]
  fameBands: ClearFameBandCount[]
  scoreBands: ClearScoreBandCount[]
  times: ClearTimeCount[]
  weekGroups: ClearWeekGroupSample[] | null
  weekGroupScores: ClearWeekGroupScoreSample[] | null
  weekMoves: ClearWeekMoveCount[] | null
  streaks: ClearStreakCount[] | null
}

export type ClearOverviewWeekSamples = {
  fames: ClearFameSample[]
  jobFames: ClearJobFameSample[]
  scores: ClearContentScoreSample[]
  jobScores: ClearJobScoreSample[]
  raidTimes: ClearTimeCount[]
}

export type ClearContentWeek = {
  contentId: string
  weekStart: Date
  minFame: number
  moves?: Pick<
    ClearWeekMoveSelection,
    'hardContentId' | 'normalContentId' | 'raidName' | 'matchingModeNames'
  >
}

// 저장한 표본에는 캐릭터 키가 없다. 해당 주의 클리어에 제거 캐릭터가 섞였으면 원본으로 다시 계산한다.
const removedCharacters = Prisma.sql`
  FROM adventure_removed_characters removed
  JOIN characters c USING (adventure_id, server_id, character_id)`

// 상세는 클리어하지 않은 모집단과 전주 대비 난이도 이동(싱글, 매칭 포함)에도 영향을 받는다.
function canUseWeekSamples({ contentId, weekStart, minFame, moves }: ClearContentWeek) {
  const ids = moves !== undefined ? [moves.hardContentId, moves.normalContentId] : [contentId]
  const weeks = Prisma.sql`(${weekStart}, ${weekStart}::timestamptz - interval '7 days')`
  const matching =
    moves !== undefined
      ? Prisma.sql`OR EXISTS (
        SELECT 1 FROM clear_records raid
        WHERE raid.server_id = c.server_id AND raid.character_id = c.character_id AND raid.kind = 'raid'
          AND raid.name = ${moves.raidName} AND raid.mode_name = ANY(${[...moves.matchingModeNames]}::text[])
          AND raid.week_start IN ${weeks}
      )`
      : Prisma.empty

  return Prisma.sql`NOT EXISTS (
    SELECT 1 ${removedCharacters}
    WHERE (c.max_fame >= ${minFame} AND ${awakenedSql})
      OR EXISTS (
        SELECT 1 FROM content_clears history
        WHERE history.server_id = c.server_id AND history.character_id = c.character_id
          AND history.content_id = ANY(${ids}::text[])
          AND (history.week_start IN ${weeks}
            OR (history.kind = 'challenge' AND history.week_start <= ${weekStart}))
      )
      ${matching}
  )`
}

// 분모를 다시 수집하기 전에 계산한 집계는 그 분모와 맞지 않아 읽지 않는다.
export async function readContentClearWeekSamples(
  client: DatabaseClient,
  week: ClearContentWeek,
  computedSince: Date
): Promise<ClearContentWeekSamples | null> {
  const [row] = await client.$queryRaw<{ samples: ClearContentWeekSamples }[]>`
    SELECT samples
    FROM content_clear_week_samples
    WHERE content_id = ${week.contentId} AND week_start = ${week.weekStart}
      AND computed_at >= ${computedSince} AND ${canUseWeekSamples(week)}`

  if (row === undefined) {
    return null
  }

  return row.samples
}

export async function readContentClearOverviewSamples(
  client: DatabaseClient,
  weekStart: Date
): Promise<ClearOverviewWeekSamples | null> {
  const [row] = await client.$queryRaw<{ samples: ClearOverviewWeekSamples }[]>`
    SELECT samples
    FROM content_clear_overview_samples
    WHERE week_start = ${weekStart}
      AND NOT EXISTS (
        SELECT 1 ${removedCharacters}
        JOIN content_clears history ON history.server_id = c.server_id AND history.character_id = c.character_id
        WHERE (history.kind = 'raid' AND history.week_start = ${weekStart})
          OR (history.kind = 'challenge' AND history.week_start <= ${weekStart})
      )`

  if (row === undefined) {
    return null
  }

  return row.samples
}
