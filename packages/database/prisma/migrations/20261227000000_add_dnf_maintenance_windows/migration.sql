BEGIN;

CREATE TABLE "dnf_maintenance_windows" (
    "notice_id" TEXT PRIMARY KEY,
    "notice_url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT CHECK ("kind" IN ('regular', 'temporary')),
    "scope" TEXT NOT NULL CHECK ("scope" IN ('all', 'partial', 'unknown')),
    "starts_at" TIMESTAMPTZ(3),
    "ends_at" TIMESTAMPTZ(3),
    "parse_status" TEXT NOT NULL,
    "source_hash" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "checked_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dnf_maintenance_windows_schedule_check" CHECK (
        ("parse_status" = 'parsed' AND "kind" IS NOT NULL AND "scope" <> 'unknown'
            AND "starts_at" IS NOT NULL AND "ends_at" IS NOT NULL AND "starts_at" < "ends_at")
        OR ("parse_status" = 'unparsed' AND "scope" = 'unknown'
            AND "starts_at" IS NULL AND "ends_at" IS NULL)
    )
);

COMMIT;
