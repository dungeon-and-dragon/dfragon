BEGIN;

ALTER TABLE "content_clear_populations" ADD COLUMN "adventure_population" INTEGER;

-- 이미 저장한 주는 그때의 모험단 수를 다시 셀 수 없어, 지금 캐릭터 가운데 그 주 분모 기준 명성 이상 眞 각성 캐릭터의 모험단 수로 채운다(저장소 소유자 결정 2026-12-14).
-- 분모 기준 명성이 없는 옛 주는 비워 둔다.
UPDATE "content_clear_populations" population
SET "adventure_population" = counted.adventures
FROM (
  SELECT floor."min_fame", count(DISTINCT adventure."name")::int AS adventures
  FROM (
    SELECT DISTINCT "min_fame" FROM "content_clear_populations" WHERE "min_fame" IS NOT NULL
  ) floor
  JOIN "characters" character
    ON character."max_fame" >= floor."min_fame" AND character."job_grow_name" LIKE '眞%'
  JOIN "adventures" adventure ON adventure."id" = character."adventure_id"
  GROUP BY floor."min_fame"
) counted
WHERE population."min_fame" = counted."min_fame";

COMMIT;
