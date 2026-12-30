BEGIN;

CREATE TABLE "stats_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "skill_top_count" INTEGER NOT NULL DEFAULT 500,
    "set_top_count" INTEGER NOT NULL DEFAULT 500,
    "min_fame" INTEGER NOT NULL DEFAULT 117014,
    "min_sample" INTEGER NOT NULL DEFAULT 20,
    "skill_chain_top_count" INTEGER NOT NULL DEFAULT 5,
    -- Prisma가 DB 세션 시간대와 관계없이 UTC로 읽도록 시각을 UTC로 저장한다.
    "last_patch_started_at" TIMESTAMP(3) NOT NULL DEFAULT '2026-12-02T20:00:00',
    "nightmare_merged_ranking_size" INTEGER NOT NULL DEFAULT 100,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stats_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stats_settings_singleton" CHECK ("id" = 'default'),
    CONSTRAINT "stats_settings_counts" CHECK (
        "skill_top_count" BETWEEN 1 AND 1000
        AND "set_top_count" BETWEEN 1 AND 1000
        AND "min_fame" >= 0
        AND "min_sample" BETWEEN 1 AND "skill_top_count"
        AND "skill_chain_top_count" BETWEEN 1 AND LEAST(20, "skill_top_count")
        AND "nightmare_merged_ranking_size" BETWEEN 1 AND 100
    )
);

COMMIT;
