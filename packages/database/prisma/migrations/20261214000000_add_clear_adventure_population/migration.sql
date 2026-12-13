BEGIN;

ALTER TABLE "content_clear_populations" ADD COLUMN "adventure_population" INTEGER;

-- 이미 저장한 주는 그때의 모험단 수를 다시 셀 수 없어, 지금 캐릭터 가운데 그 주 분모 기준 명성 이상 眞 각성 캐릭터의 모험단 수로 채운다(저장소 소유자 결정 2026-12-14).
-- 분모 기준 명성이 없는 옛 주는 비워 둔다.
-- 기준 명성마다 캐릭터와 모험단을 다시 이어 이름을 정렬하면 운영 DB에서 API 시작 제한 5분을 넘긴다.
WITH floor AS (
  SELECT DISTINCT "min_fame" FROM "content_clear_populations" WHERE "min_fame" IS NOT NULL
),
adventure_top AS (
  SELECT character."adventure_id", max(character."max_fame") AS top
  FROM "characters" character
  WHERE character."job_grow_name" LIKE '眞%'
    AND character."max_fame" >= (SELECT min("min_fame") FROM floor)
  GROUP BY character."adventure_id"
),
name_top AS MATERIALIZED (
  SELECT max(adventure_top.top) AS top
  FROM adventure_top
  JOIN "adventures" adventure ON adventure."id" = adventure_top."adventure_id"
  GROUP BY adventure."name"
),
counted AS (
  SELECT floor."min_fame", (SELECT count(*)::int FROM name_top WHERE name_top.top >= floor."min_fame") AS adventures
  FROM floor
)
UPDATE "content_clear_populations" population
SET "adventure_population" = counted.adventures
FROM counted
WHERE population."min_fame" = counted."min_fame";

COMMIT;
