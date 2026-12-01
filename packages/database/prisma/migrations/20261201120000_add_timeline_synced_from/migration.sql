BEGIN;

ALTER TABLE "timeline_sync_state" ADD COLUMN "synced_from" TIMESTAMPTZ(3);

-- 이 column 전의 첫 동기화는 중천 시즌 시작부터 받았고, 이어지는 동기화가 synced_until 뒤를 이어 받았다.
UPDATE "timeline_sync_state" SET "synced_from" = '2025-01-09 06:00:00+09' WHERE "synced_until" IS NOT NULL;

COMMIT;
