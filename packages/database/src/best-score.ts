import { Prisma } from './generated/prisma/client.js'
import { SCORE_RESET_VERSIONS, scoreVersionSql } from './score-version.js'

const SCORE_ALIASES = {
  weekly: 'score',
  snapshot: 'copied_score',
  bands: 'stored'
} as const

export function bestScoreJoinSql(purpose: keyof typeof SCORE_ALIASES): Prisma.Sql {
  const scoreAlias = Prisma.raw(SCORE_ALIASES[purpose])
  const historyVersion = scoreVersionSql(Prisma.sql`history_engine.package`)
  const storedVersion = scoreVersionSql(Prisma.sql`${scoreAlias}.engine_package`)
  const engineJoin =
    purpose === 'snapshot' || SCORE_RESET_VERSIONS.length > 0
      ? Prisma.sql`JOIN score_engines history_engine ON history_engine.id = history.engine_id`
      : Prisma.empty
  // 점수 구간은 같은 종류의 근사값도 포함한다.
  const approximation =
    purpose === 'bands'
      ? Prisma.empty
      : Prisma.sql`AND history.approximate_source IS NOT DISTINCT FROM ${scoreAlias}.approximate_source`
  const columns =
    purpose === 'snapshot'
      ? Prisma.sql`history.score, history_engine.package, history_engine.rules_rev, history_engine.bundle_id`
      : Prisma.sql`max(history.score) AS score`
  const order =
    purpose === 'snapshot'
      ? Prisma.sql`ORDER BY history.score DESC, history.observed_at DESC LIMIT 1`
      : Prisma.empty

  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT ${columns}
      FROM character_score_history history
      ${engineJoin}
      WHERE history.server_id = ${scoreAlias}.server_id
        AND history.character_id = ${scoreAlias}.character_id
        AND history.kind = ${scoreAlias}.kind
        AND history.score > ${scoreAlias}.score
        AND ${historyVersion} = ${storedVersion}
        ${approximation}
      ${order}
    ) AS best_score ON TRUE`
}
