BEGIN;

ALTER TABLE "adventure_settings" ADD COLUMN "character_order" JSONB;

COMMIT;
