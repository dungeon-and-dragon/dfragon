BEGIN;

CREATE TYPE "SitePostKind" AS ENUM ('blog', 'notice');

CREATE TABLE "site_posts" (
    "id" SERIAL PRIMARY KEY,
    "kind" "SitePostKind" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body_markdown" TEXT NOT NULL CHECK (octet_length("body_markdown") <= 98304),
    "shown" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "category" TEXT,
    "tool_path" TEXT,
    "baseline_date" DATE,
    "analysis_key" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "site_posts_kind_slug_key" ON "site_posts" ("kind", "slug");
CREATE INDEX "site_posts_shown_sort_order_published_at_id_idx"
    ON "site_posts" ("shown", "sort_order", "published_at" DESC, "id" DESC);

INSERT INTO "site_posts" ("kind", "slug", "title", "summary", "published_at", "analysis_key", "body_markdown")
VALUES ('blog', 'forest-band', '숲속의 유랑악단 패키지 주또주 분석',
    '39,200세라 × 10개, 2026년 12월 31일 점검 전까지',
    '2026-12-27T20:56:24.248+09:00', 'forest-band',
    '## 실반 멜로디 카드 90장을 팔면

세라샵에서 패키지 10개를 사면 상자 5종을 패키지 코인 160개로 바꿔 카드 80장을 얻습니다. 주또주 프리미엄 코인 20개로 카드 10장을 더 교환해 모두 팔면 최저 등록가 기준으로 수수료 3%를 뺀 377,911,922골드를 회수합니다.

상품권으로 월 20만 원까지 6% 할인받으면 실결제액은 38만 원입니다. 100만 골드를 1,000원으로 잡으면 10개 구매에 드는 실질 부담액은 2,088원입니다.

통판매와 상자 분리 판매는 프리미엄 코인 20개를 남깁니다. 이 코인도 카드 10장으로 바꿔 팔면 최저 등록가 기준으로는 상자 분리 판매가, 최근 거래가 기준으로는 카드 90장 판매가 가장 많은 골드를 돌려줍니다. 최근 거래가는 아이템별로 최근 7일 이내 거래 중 최신 30건까지의 단가 중앙값입니다.

## 9회차 칭호와 10회차 크리쳐

최근 거래가는 종이달 오르골 칭호 선택 상자가 8건 기준 36,000,000골드, 플로럴 스태그 플래티넘 크리쳐 알 선택 상자가 30건 기준 33,445,000골드입니다. 두 보상이 모두 필요하면 대체 가치는 69,445,000골드입니다. 귀속 보상은 판매 수입에서 뺐습니다.

첫 구매 변경권은 부화한 페이퍼 폭스나 페이퍼 래빗에만 쓸 수 있습니다. 8회차 레어 무기 클론 아바타는 거래 가능한 상품과 교환, 해체 조건이 달라 두 보상 모두 대체 가치에서 뺐습니다.');

COMMIT;
