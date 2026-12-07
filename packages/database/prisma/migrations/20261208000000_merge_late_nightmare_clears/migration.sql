BEGIN;

-- 각인된 악몽 첫 미션이 끝난 뒤 보상 상자를 연 캐릭터가 5주차에 들어, 마지막 주인 4주차(2026-11-26 06:00 KST)로 옮긴다(저장소 소유자 결정 2026-12-08).
-- cleared_at은 상자를 연 시각 그대로 둔다.
UPDATE "content_clears"
SET "week_start" = '2026-11-25 21:00:00+00'
WHERE "content_id" = 'engraved-nightmare-1' AND "week_start" > '2026-11-25 21:00:00+00';

DELETE FROM "content_clear_populations"
WHERE "content_id" = 'engraved-nightmare-1' AND "week_start" > '2026-11-25 21:00:00+00';

-- 옮긴 클리어로 다시 계산하도록 4주차부터의 각인된 악몽 상세와 전체 개요 저장 집계를 지우면 worker job이 다시 채운다.
DELETE FROM "content_clear_week_samples"
WHERE "content_id" = 'engraved-nightmare-1' AND "week_start" >= '2026-11-25 21:00:00+00';

DELETE FROM "content_clear_overview_samples" WHERE "week_start" >= '2026-11-25 21:00:00+00';

COMMIT;
