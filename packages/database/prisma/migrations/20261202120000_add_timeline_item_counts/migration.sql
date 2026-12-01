-- 레전더리 같은 획득은 무엇을 얻었는지 두지 않고 갯수만 둔다. 같은 캐릭터, 시각, 코드, 등급, 장비 레벨의 획득을 한 행으로 센다.
-- timeline_items와 같은 시즌 경계로 나눠, 동기화 구간 교체와 시즌 단위 정리가 두 테이블에서 같은 partition을 다룬다.
CREATE TABLE "timeline_item_counts" (
    "server_id" TEXT NOT NULL,
    "character_id" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "code" SMALLINT NOT NULL,
    "item_rarity" TEXT NOT NULL,
    "equipment_level" SMALLINT NOT NULL,
    "count" SMALLINT NOT NULL,

    CONSTRAINT "timeline_item_counts_pkey" PRIMARY KEY ("server_id","character_id","occurred_at","code","item_rarity","equipment_level")
) PARTITION BY RANGE ("occurred_at");

CREATE TABLE "timeline_item_counts_season_5" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2017-09-21 00:00:00+09') TO ('2018-08-09 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_6" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2018-08-09 06:00:00+09') TO ('2020-01-09 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_7" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2020-01-09 06:00:00+09') TO ('2022-03-17 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_8" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2022-03-17 06:00:00+09') TO ('2023-09-14 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_9" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2023-09-14 06:00:00+09') TO ('2025-01-09 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_10" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2025-01-09 06:00:00+09') TO ('2026-03-26 06:00:00+09');

CREATE TABLE "timeline_item_counts_season_11" PARTITION OF "timeline_item_counts"
    FOR VALUES FROM ('2026-03-26 06:00:00+09') TO (MAXVALUE);
