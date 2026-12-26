BEGIN;

CREATE TABLE "adventure_settings" (
    "account_id" BIGINT NOT NULL,
    "adventure_id" BIGINT NOT NULL,
    "alias" TEXT,
    "sort_order" SMALLINT,
    "color" TEXT NOT NULL DEFAULT 'blue',
    "default_visible" BOOLEAN NOT NULL DEFAULT TRUE,
    "default_weekly" BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT "adventure_settings_pkey" PRIMARY KEY ("account_id", "adventure_id"),
    CONSTRAINT "adventure_settings_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_settings_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "adventure_settings_color_check"
        CHECK ("color" IN ('blue', 'green', 'yellow', 'pink', 'purple', 'gray')),
    CONSTRAINT "adventure_settings_sort_order_check" CHECK ("sort_order" BETWEEN 0 AND 9)
);

CREATE INDEX "adventure_settings_adventure_id_idx" ON "adventure_settings"("adventure_id");

CREATE TABLE "adventure_hidden_characters" (
    "adventure_id" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,

    CONSTRAINT "adventure_hidden_characters_pkey" PRIMARY KEY ("adventure_id", "server_id", "character_id"),
    CONSTRAINT "adventure_hidden_characters_adventure_id_fkey" FOREIGN KEY ("adventure_id")
        REFERENCES "adventures"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "adventure_excluded_characters" (
    "account_id" BIGINT NOT NULL,
    "adventure_id" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,

    CONSTRAINT "adventure_excluded_characters_pkey"
        PRIMARY KEY ("account_id", "adventure_id", "server_id", "character_id"),
    CONSTRAINT "adventure_excluded_characters_settings_fkey" FOREIGN KEY ("account_id", "adventure_id")
        REFERENCES "adventure_settings"("account_id", "adventure_id") ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
