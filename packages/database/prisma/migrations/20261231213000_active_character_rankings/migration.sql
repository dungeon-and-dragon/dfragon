BEGIN;

-- 인원 집계에서 모험단 제거 여부를 대조할 키도 함께 읽는다.
CREATE INDEX "characters_active_fame_idx" ON "characters" ("fame" DESC, "server_id", "character_id")
  INCLUDE ("adventure_id") WHERE "inactive_since" IS NULL AND "fame" IS NOT NULL;

CREATE INDEX "characters_active_job_fame_idx" ON "characters" ("job_id", "fame" DESC, "server_id", "character_id")
  INCLUDE ("adventure_id") WHERE "inactive_since" IS NULL AND "fame" IS NOT NULL;

-- 스킬 통계는 전체에서 순위를 매긴 뒤 비활성을 제외하므로 기존 전직 인덱스도 유지한다.
CREATE INDEX "characters_active_job_grow_fame_idx" ON "characters" ("job_id", "job_grow_id", "fame" DESC, "server_id", "character_id")
  INCLUDE ("adventure_id") WHERE "inactive_since" IS NULL AND "fame" IS NOT NULL;

CREATE INDEX "characters_active_equipment_set_fame_idx" ON "characters" ("equipment_set_id", "fame" DESC)
  WHERE "inactive_since" IS NULL AND "equipment_set_id" IS NOT NULL;

CREATE INDEX "characters_active_oath_set_fame_idx" ON "characters" ("oath_set_id", "fame" DESC)
  WHERE "inactive_since" IS NULL AND "oath_set_id" IS NOT NULL;

DROP INDEX "characters_fame_idx", "characters_job_id_fame_idx",
  "characters_equipment_set_id_fame_idx", "characters_oath_set_id_fame_idx";

COMMIT;
