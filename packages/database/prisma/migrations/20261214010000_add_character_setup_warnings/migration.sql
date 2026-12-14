CREATE TABLE "character_setup_warnings" (
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "observed_at" TIMESTAMPTZ(3) NOT NULL,
    "warnings" JSONB NOT NULL,

    CONSTRAINT "character_setup_warnings_pkey" PRIMARY KEY ("server_id", "character_id"),
    CONSTRAINT "character_setup_warnings_character_fkey" FOREIGN KEY ("server_id", "character_id")
        REFERENCES "characters"("server_id", "character_id") ON DELETE CASCADE ON UPDATE CASCADE
);
