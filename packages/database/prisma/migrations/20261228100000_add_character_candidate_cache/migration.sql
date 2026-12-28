BEGIN;

CREATE TABLE "character_candidate_cache" (
    "character_name" TEXT NOT NULL,
    "candidates" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "character_candidate_cache_pkey" PRIMARY KEY ("character_name"),
    CONSTRAINT "character_candidate_cache_candidates_check" CHECK (jsonb_typeof("candidates") = 'array')
);

CREATE INDEX "character_candidate_cache_expires_at_idx" ON "character_candidate_cache"("expires_at");

COMMIT;
