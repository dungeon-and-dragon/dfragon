BEGIN;

CREATE TABLE "dnf_notifications" (
    "kind" TEXT NOT NULL CHECK ("kind" IN ('maintenance', 'news_link')),
    "target_key" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN (
        'pending', 'sending', 'rate_limited', 'retry', 'sent', 'failed', 'ambiguous'
    )),
    "attempt_count" INTEGER NOT NULL DEFAULT 0 CHECK ("attempt_count" >= 0),
    "next_retry_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "discord_message_id" TEXT,

    PRIMARY KEY ("kind", "target_key"),
    CONSTRAINT "dnf_notifications_retry_check" CHECK (
        ("status" IN ('retry', 'rate_limited')) = ("next_retry_at" IS NOT NULL)
    ),
    CONSTRAINT "dnf_notifications_sent_check" CHECK (
        ("status" = 'sent') = ("sent_at" IS NOT NULL)
        AND ("status" = 'sent') = ("discord_message_id" IS NOT NULL)
    )
);

CREATE INDEX "dnf_notifications_status_next_retry_at_idx"
    ON "dnf_notifications" ("status", "next_retry_at");

COMMIT;
