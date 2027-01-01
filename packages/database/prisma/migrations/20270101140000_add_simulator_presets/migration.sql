BEGIN;

CREATE TABLE "simulator_presets" (
    "account_id" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "slot_no" SMALLINT NOT NULL,
    "name" TEXT,
    "changes_json" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulator_presets_pkey" PRIMARY KEY ("account_id", "server_id", "character_id", "slot_no"),
    CONSTRAINT "simulator_presets_slot_no_check" CHECK ("slot_no" >= 1 AND "slot_no" <= 3),
    CONSTRAINT "simulator_presets_name_check" CHECK ("name" = btrim("name") AND char_length("name") BETWEEN 1 AND 20),
    CONSTRAINT "simulator_presets_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
