BEGIN;

CREATE TABLE "world_boss_rankings" (
    "week_start" DATE NOT NULL,
    "job_name" TEXT NOT NULL,
    "job_grow_name" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" BIGINT NOT NULL,
    "server_id" TEXT NOT NULL,
    "character_name" TEXT NOT NULL,

    CONSTRAINT "world_boss_rankings_pkey" PRIMARY KEY ("week_start", "job_name", "job_grow_name", "rank"),
    CONSTRAINT "world_boss_rankings_week_start_check" CHECK (EXTRACT(ISODOW FROM "week_start") = 4),
    CONSTRAINT "world_boss_rankings_rank_check" CHECK ("rank" > 0)
);

CREATE INDEX "world_boss_rankings_week_score_idx" ON "world_boss_rankings"("week_start", "score" DESC, "rank", "job_name", "job_grow_name", "server_id", "character_name");

COMMIT;
