BEGIN;

-- 직전 API가 읽는 column은 이전 버전 호환을 위해 두고 과거 수집 위치만 비운다.
UPDATE "timeline_sync_state" SET "enhancement_backfilled_until" = NULL
WHERE "enhancement_backfilled_until" IS NOT NULL;

COMMIT;
