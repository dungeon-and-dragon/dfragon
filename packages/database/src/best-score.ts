import { Prisma } from './generated/prisma/client.js'

// 점수는 지금 점수와 같은 종류, 엔진 버전의 이력 가운데 최고치를 쓴다. 클리어 뒤 장비를 갈아 낀 상태로 계산한 점수가
// 클리어 점수에 남지 않게 하고, 엔진 버전이 다른 점수는 기준이 달라 섞지 않는다.
export function bestScoreJoinSql(
  character: 'clear' | 'c',
  score: 'copied_score' | 'score'
): Prisma.Sql {
  const characterAlias = Prisma.raw(character)
  const scoreAlias = Prisma.raw(score)

  return Prisma.sql`
    LEFT JOIN LATERAL (
      SELECT max(history.score) AS score
      FROM "character_score_history" AS history
      JOIN "score_engines" AS history_engine ON history_engine.id = history.engine_id
      WHERE history.server_id = ${characterAlias}.server_id
        AND history.character_id = ${characterAlias}.character_id
        AND history.kind = ${scoreAlias}.kind
        AND history_engine.package = ${scoreAlias}.engine_package
        AND history_engine.rules_rev = ${scoreAlias}.engine_rules_rev
        AND history_engine.bundle_id = ${scoreAlias}.engine_bundle_id
        AND history.approximate_source IS NOT DISTINCT FROM ${scoreAlias}.approximate_source
    ) AS best_score ON TRUE`
}
