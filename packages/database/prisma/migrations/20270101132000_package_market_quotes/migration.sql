BEGIN;

CREATE TABLE "package_market_quotes" (
    "slug" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "market_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('listing', 'sales')),
    "gold" DOUBLE PRECISION CHECK ("gold" > 0),
    "checked_at" TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY ("slug", "revision", "market_id", "kind")
);

INSERT INTO "site_posts" ("kind", "slug", "title", "summary", "published_at", "analysis_key", "body_markdown")
VALUES ('blog', '2027-awakening', '2027 각성의 서 패키지 주또주 분석',
    '36,800세라 × 10개, 2027-01-01 ~ 2027-01-28 점검 전',
    '2027-01-01T09:00:00+09:00', '2027-awakening', '패키지 10개를 구매할 때 통판매, 상자 분리 판매, 코인 교환 중 실질 부담액이 가장 낮은 경로를 계산합니다.')
ON CONFLICT ("kind", "slug") DO NOTHING;

COMMIT;
