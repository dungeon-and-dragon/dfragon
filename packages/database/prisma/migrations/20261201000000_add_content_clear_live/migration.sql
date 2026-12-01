BEGIN;

ALTER TABLE "content_clear_settings" ADD COLUMN "live" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
