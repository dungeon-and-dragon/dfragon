BEGIN;

ALTER TABLE "dnf_maintenance_windows" ADD COLUMN "news_confirmed_at" TIMESTAMPTZ(3);

CREATE TABLE "dnf_news_links" (
    "normalized_url" TEXT PRIMARY KEY,
    "source" TEXT NOT NULL CHECK ("source" IN ('seriashop', 'event')),
    "title" TEXT NOT NULL,
    "first_seen_at" TIMESTAMPTZ(3) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL,
    "first_notice_id" TEXT,

    CONSTRAINT "dnf_news_links_seen_check" CHECK ("first_seen_at" <= "last_seen_at")
);

COMMIT;
