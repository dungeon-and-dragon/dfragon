BEGIN;

CREATE TABLE "adventure_owners" (
    "adventure_id" BIGINT NOT NULL,
    "account_id" BIGINT NOT NULL,
    "anchor_server_id" TEXT NOT NULL,
    "anchor_character_id" TEXT NOT NULL,
    "verified_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "adventure_owners_pkey" PRIMARY KEY ("adventure_id"),
    CONSTRAINT "adventure_owners_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_owners_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "adventure_verifications" (
    "id" UUID NOT NULL,
    "adventure_id" BIGINT NOT NULL,
    "account_id" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "character_name" TEXT NOT NULL,
    "job_name" TEXT NOT NULL,
    "fame" INTEGER NOT NULL,
    "slot_id" TEXT NOT NULL,
    "equipment_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "last_attempt_at" TIMESTAMPTZ(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "adventure_verifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "adventure_verifications_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_verifications_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_verifications_attempt_count_check"
        CHECK ("attempt_count" BETWEEN 0 AND 10),
    CONSTRAINT "adventure_verifications_expiration_check"
        CHECK ("expires_at" > "created_at"),
    CONSTRAINT "adventure_verifications_snapshot_check"
        CHECK (jsonb_typeof("equipment_snapshot") = 'object' AND "equipment_snapshot" ? "slot_id")
);

CREATE INDEX "adventure_owners_account_id_idx" ON "adventure_owners"("account_id");
CREATE INDEX "adventure_verifications_account_id_created_at_idx"
    ON "adventure_verifications"("account_id", "created_at");
CREATE INDEX "adventure_verifications_adventure_id_idx" ON "adventure_verifications"("adventure_id");
CREATE INDEX "adventure_verifications_created_at_idx" ON "adventure_verifications"("created_at");
CREATE UNIQUE INDEX "adventure_verifications_open_account_adventure_key"
    ON "adventure_verifications"("account_id", "adventure_id") WHERE "resolved_at" IS NULL;
CREATE UNIQUE INDEX "adventure_verifications_open_character_slot_key"
    ON "adventure_verifications"("server_id", "character_id", "slot_id") WHERE "resolved_at" IS NULL;

COMMIT;
