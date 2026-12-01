-- 각인된 악몽 클리어 가운데 처음 저장할 때 캐릭터 점수가 없어 비어 있던 행을 지금 점수로 채운다(저장소 소유자 결정 2026-12-01).
-- 값은 클리어를 저장할 때와 같게 지금 점수와 같은 종류, 엔진 버전, 근사 방식의 이력 최고치 가운데 높은 값이다.
UPDATE "content_clears" AS clear
SET
  "score" = GREATEST(stored.score, best_score.score),
  "score_kind" = stored.kind,
  "score_engine_package" = stored.engine_package,
  "score_engine_rules_rev" = stored.engine_rules_rev,
  "score_engine_bundle_id" = stored.engine_bundle_id
FROM "character_scores" AS stored
LEFT JOIN LATERAL (
  SELECT max(history.score) AS score
  FROM "character_score_history" AS history
  JOIN "score_engines" AS history_engine ON history_engine.id = history.engine_id
  WHERE history.server_id = stored.server_id
    AND history.character_id = stored.character_id
    AND history.kind = stored.kind
    AND history_engine.package = stored.engine_package
    AND history_engine.rules_rev = stored.engine_rules_rev
    AND history_engine.bundle_id = stored.engine_bundle_id
    AND history.approximate_source IS NOT DISTINCT FROM stored.approximate_source
) AS best_score ON TRUE
WHERE clear.content_id = 'engraved-nightmare-1'
  AND clear.score IS NULL
  AND stored.server_id = clear.server_id
  AND stored.character_id = clear.character_id;

-- 채운 점수로 다시 계산하도록 각인된 악몽 상세와 출시 주부터의 전체 개요 저장 집계를 지운다.
DELETE FROM "content_clear_week_samples" WHERE "content_id" = 'engraved-nightmare-1';
DELETE FROM "content_clear_overview_samples" WHERE "week_start" >= '2026-11-04 21:00:00+00';
