BEGIN;

CREATE TABLE "character_epic_soul_equipment" (
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "equipment" JSONB NOT NULL,

    CONSTRAINT "character_epic_soul_equipment_pkey" PRIMARY KEY ("server_id", "character_id"),
    CONSTRAINT "character_epic_soul_equipment_character_fkey" FOREIGN KEY ("server_id", "character_id")
        REFERENCES "characters"("server_id", "character_id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
