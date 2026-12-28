BEGIN;

-- 정리 중에도 이전 버전이 삭제 대상 이벤트를 다시 넣지 못하게 먼저 적용한다.
ALTER TABLE "timeline_events" ADD CONSTRAINT "timeline_events_collection_start_check"
    CHECK (
        "occurred_at" >= TIMESTAMPTZ '2025-01-09 06:00:00+09'
        OR "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)
    ) NOT VALID;

LOCK TABLE "timeline_sync_requests", "timeline_season_backfill" IN SHARE ROW EXCLUSIVE MODE;

DELETE FROM "timeline_sync_requests"
WHERE "kind" = 'enhancement-backfill' OR ("kind" = 'season-backfill' AND "season_id" < 10);

ALTER TABLE "timeline_sync_requests" ADD CONSTRAINT "timeline_sync_requests_retained_season_check"
    CHECK ("kind" <> 'enhancement-backfill' AND ("kind" <> 'season-backfill' OR "season_id" >= 10));

DELETE FROM "timeline_season_backfill" WHERE "season_id" < 10;

ALTER TABLE "timeline_season_backfill" ADD CONSTRAINT "timeline_season_backfill_retained_season_check"
    CHECK ("season_id" >= 10);

COMMIT;
