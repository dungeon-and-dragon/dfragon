BEGIN;

CREATE TABLE "adventure_pending_memberships" (
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "adventure_id" BIGINT NOT NULL,
    "observed_name" TEXT NOT NULL,
    "observed_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "adventure_pending_memberships_pkey" PRIMARY KEY ("server_id", "character_id"),
    CONSTRAINT "adventure_pending_memberships_character_fkey" FOREIGN KEY ("server_id", "character_id")
        REFERENCES "characters"("server_id", "character_id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_pending_memberships_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "adventure_pending_memberships_adventure_id_observed_at_idx"
    ON "adventure_pending_memberships"("adventure_id", "observed_at");

COMMIT;
