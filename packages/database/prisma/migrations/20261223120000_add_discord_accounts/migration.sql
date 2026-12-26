BEGIN;

CREATE TABLE "accounts" (
    "id" BIGSERIAL NOT NULL,
    "discord_user_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "terms_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "privacy_acknowledged_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "account_sessions" (
    "token_hash" TEXT NOT NULL,
    "account_id" BIGINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "account_sessions_pkey" PRIMARY KEY ("token_hash"),
    CONSTRAINT "account_sessions_account_id_fkey" FOREIGN KEY ("account_id")
        REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "discord_login_requests" (
    "token_hash" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "code_verifier" TEXT NOT NULL,
    "return_to" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discord_login_requests_pkey" PRIMARY KEY ("token_hash")
);

CREATE TABLE "discord_pending_signups" (
    "token_hash" TEXT NOT NULL,
    "discord_user_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "return_to" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discord_pending_signups_pkey" PRIMARY KEY ("token_hash")
);

CREATE UNIQUE INDEX "accounts_discord_user_id_key" ON "accounts"("discord_user_id");
CREATE INDEX "account_sessions_account_id_idx" ON "account_sessions"("account_id");
CREATE INDEX "account_sessions_expires_at_idx" ON "account_sessions"("expires_at");
CREATE INDEX "discord_login_requests_expires_at_idx" ON "discord_login_requests"("expires_at");
CREATE INDEX "discord_pending_signups_discord_user_id_idx" ON "discord_pending_signups"("discord_user_id");
CREATE INDEX "discord_pending_signups_expires_at_idx" ON "discord_pending_signups"("expires_at");

COMMIT;
