BEGIN;

CREATE TABLE "gold_exchange_rates" (
    "slug" TEXT NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "won_per_million_gold" INTEGER,
    "sample_count" INTEGER,
    "checked_at" TIMESTAMPTZ(3),
    PRIMARY KEY ("slug", "scheduled_at"),
    CONSTRAINT "gold_exchange_rates_result_check" CHECK (
        ("won_per_million_gold" IS NULL AND "sample_count" IS NULL AND "checked_at" IS NULL)
        OR (
            "won_per_million_gold" IS NOT NULL AND "won_per_million_gold" BETWEEN 1 AND 99999
            AND "sample_count" IS NOT NULL AND "sample_count" >= 5
            AND "checked_at" IS NOT NULL AND "checked_at" >= "scheduled_at"
        )
    )
);

COMMIT;
