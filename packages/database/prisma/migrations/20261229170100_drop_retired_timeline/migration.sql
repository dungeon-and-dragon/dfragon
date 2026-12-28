BEGIN;

DELETE FROM "timeline_events"
WHERE "occurred_at" < TIMESTAMPTZ '2025-01-09 06:00:00+09'
    AND "code" NOT BETWEEN 100 AND 199 AND "code" NOT IN (401, 402);

-- 원래 id와 index 정의로 복사한다. 시작과 끝을 CHECK로 먼저 검증하면 ATTACH가 사본을 다시 읽지 않는다.

CREATE TABLE "timeline_items_season_5_retained" (
    LIKE "timeline_items_season_5" INCLUDING ALL EXCLUDING IDENTITY,
    CHECK ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402)),
    CHECK ("occurred_at" >= TIMESTAMPTZ '2017-09-21 00:00:00+09'
        AND "occurred_at" < TIMESTAMPTZ '2018-08-09 06:00:00+09')
);
INSERT INTO "timeline_items_season_5_retained"
SELECT * FROM "timeline_items_season_5" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402);

CREATE TABLE "timeline_items_season_6_retained" (
    LIKE "timeline_items_season_6" INCLUDING ALL EXCLUDING IDENTITY,
    CHECK ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402)),
    CHECK ("occurred_at" >= TIMESTAMPTZ '2018-08-09 06:00:00+09'
        AND "occurred_at" < TIMESTAMPTZ '2020-01-09 06:00:00+09')
);
INSERT INTO "timeline_items_season_6_retained"
SELECT * FROM "timeline_items_season_6" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402);

CREATE TABLE "timeline_items_season_7_retained" (
    LIKE "timeline_items_season_7" INCLUDING ALL EXCLUDING IDENTITY,
    CHECK ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402)),
    CHECK ("occurred_at" >= TIMESTAMPTZ '2020-01-09 06:00:00+09'
        AND "occurred_at" < TIMESTAMPTZ '2022-03-17 06:00:00+09')
);
INSERT INTO "timeline_items_season_7_retained"
SELECT * FROM "timeline_items_season_7" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402);

CREATE TABLE "timeline_items_season_8_retained" (
    LIKE "timeline_items_season_8" INCLUDING ALL EXCLUDING IDENTITY,
    CHECK ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402)),
    CHECK ("occurred_at" >= TIMESTAMPTZ '2022-03-17 06:00:00+09'
        AND "occurred_at" < TIMESTAMPTZ '2023-09-14 06:00:00+09')
);
INSERT INTO "timeline_items_season_8_retained"
SELECT * FROM "timeline_items_season_8" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402);

CREATE TABLE "timeline_items_season_9_retained" (
    LIKE "timeline_items_season_9" INCLUDING ALL EXCLUDING IDENTITY,
    CHECK ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402)),
    CHECK ("occurred_at" >= TIMESTAMPTZ '2023-09-14 06:00:00+09'
        AND "occurred_at" < TIMESTAMPTZ '2025-01-09 06:00:00+09')
);
INSERT INTO "timeline_items_season_9_retained"
SELECT * FROM "timeline_items_season_9" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402);

-- 대조가 끝날 때까지 쓰기를 막는다. 복사 중 원본이 바뀌었다면 교체 전에 migration을 실패시킨다.
LOCK TABLE ONLY "timeline_items" IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE
    "timeline_items_season_5",
    "timeline_items_season_6",
    "timeline_items_season_7",
    "timeline_items_season_8",
    "timeline_items_season_9"
IN SHARE MODE;

CREATE TABLE "timeline_retirement_verification" (
    "verified" BOOLEAN NOT NULL CHECK ("verified")
);

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1
    FROM (SELECT * FROM "timeline_items_season_5" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)) AS original
    FULL JOIN "timeline_items_season_5_retained" AS retained USING ("id", "occurred_at")
    WHERE ROW(original.*) IS DISTINCT FROM ROW(retained.*)
);

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1
    FROM (SELECT * FROM "timeline_items_season_6" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)) AS original
    FULL JOIN "timeline_items_season_6_retained" AS retained USING ("id", "occurred_at")
    WHERE ROW(original.*) IS DISTINCT FROM ROW(retained.*)
);

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1
    FROM (SELECT * FROM "timeline_items_season_7" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)) AS original
    FULL JOIN "timeline_items_season_7_retained" AS retained USING ("id", "occurred_at")
    WHERE ROW(original.*) IS DISTINCT FROM ROW(retained.*)
);

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1
    FROM (SELECT * FROM "timeline_items_season_8" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)) AS original
    FULL JOIN "timeline_items_season_8_retained" AS retained USING ("id", "occurred_at")
    WHERE ROW(original.*) IS DISTINCT FROM ROW(retained.*)
);

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1
    FROM (SELECT * FROM "timeline_items_season_9" WHERE "code" BETWEEN 100 AND 199 OR "code" IN (401, 402)) AS original
    FULL JOIN "timeline_items_season_9_retained" AS retained USING ("id", "occurred_at")
    WHERE ROW(original.*) IS DISTINCT FROM ROW(retained.*)
);

LOCK TABLE ONLY "timeline_item_counts" IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE
    "timeline_item_counts_season_5",
    "timeline_item_counts_season_6",
    "timeline_item_counts_season_7",
    "timeline_item_counts_season_8",
    "timeline_item_counts_season_9"
IN SHARE MODE;

INSERT INTO "timeline_retirement_verification"
SELECT NOT EXISTS (
    SELECT 1 FROM "timeline_item_counts"
    WHERE "occurred_at" < TIMESTAMPTZ '2025-01-09 06:00:00+09'
        AND ("code" BETWEEN 100 AND 199 OR "code" IN (401, 402))
);

DROP TABLE "timeline_retirement_verification";

-- 부모 테이블의 배타적 lock은 복사와 대조가 끝난 뒤 파티션을 교체할 때만 잡는다.

ALTER TABLE "timeline_items" DETACH PARTITION "timeline_items_season_5";
ALTER TABLE "timeline_items" ATTACH PARTITION "timeline_items_season_5_retained"
    FOR VALUES FROM ('2017-09-21 00:00:00+09') TO ('2018-08-09 06:00:00+09');
DROP TABLE "timeline_items_season_5";
ALTER TABLE "timeline_items_season_5_retained" RENAME TO "timeline_items_season_5";

ALTER TABLE "timeline_items" DETACH PARTITION "timeline_items_season_6";
ALTER TABLE "timeline_items" ATTACH PARTITION "timeline_items_season_6_retained"
    FOR VALUES FROM ('2018-08-09 06:00:00+09') TO ('2020-01-09 06:00:00+09');
DROP TABLE "timeline_items_season_6";
ALTER TABLE "timeline_items_season_6_retained" RENAME TO "timeline_items_season_6";

ALTER TABLE "timeline_items" DETACH PARTITION "timeline_items_season_7";
ALTER TABLE "timeline_items" ATTACH PARTITION "timeline_items_season_7_retained"
    FOR VALUES FROM ('2020-01-09 06:00:00+09') TO ('2022-03-17 06:00:00+09');
DROP TABLE "timeline_items_season_7";
ALTER TABLE "timeline_items_season_7_retained" RENAME TO "timeline_items_season_7";

ALTER TABLE "timeline_items" DETACH PARTITION "timeline_items_season_8";
ALTER TABLE "timeline_items" ATTACH PARTITION "timeline_items_season_8_retained"
    FOR VALUES FROM ('2022-03-17 06:00:00+09') TO ('2023-09-14 06:00:00+09');
DROP TABLE "timeline_items_season_8";
ALTER TABLE "timeline_items_season_8_retained" RENAME TO "timeline_items_season_8";

ALTER TABLE "timeline_items" DETACH PARTITION "timeline_items_season_9";
ALTER TABLE "timeline_items" ATTACH PARTITION "timeline_items_season_9_retained"
    FOR VALUES FROM ('2023-09-14 06:00:00+09') TO ('2025-01-09 06:00:00+09');
DROP TABLE "timeline_items_season_9";
ALTER TABLE "timeline_items_season_9_retained" RENAME TO "timeline_items_season_9";

DROP TABLE
    "timeline_item_counts_season_5",
    "timeline_item_counts_season_6",
    "timeline_item_counts_season_7",
    "timeline_item_counts_season_8",
    "timeline_item_counts_season_9";

COMMIT;
