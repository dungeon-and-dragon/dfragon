BEGIN;

CREATE TABLE "package_market_quote_history" (
    "slug" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "market_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('listing', 'sales')),
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "gold" DOUBLE PRECISION CHECK ("gold" > 0),
    "checked_at" TIMESTAMPTZ(3) NOT NULL CHECK ("checked_at" >= "scheduled_at"),
    PRIMARY KEY ("slug", "revision", "market_id", "kind", "scheduled_at")
);

CREATE INDEX "package_market_quote_history_slug_revision_scheduled_at_idx"
    ON "package_market_quote_history" ("slug", "revision", "scheduled_at");

COMMIT;
