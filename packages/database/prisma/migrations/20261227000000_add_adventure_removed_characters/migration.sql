BEGIN;

CREATE TABLE "adventure_removed_characters" (
    "adventure_id" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,

    CONSTRAINT "adventure_removed_characters_pkey" PRIMARY KEY ("adventure_id", "server_id", "character_id"),
    CONSTRAINT "adventure_removed_characters_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "adventure_removed_characters_server_id_character_id_idx"
    ON "adventure_removed_characters"("server_id", "character_id");

COMMIT;
