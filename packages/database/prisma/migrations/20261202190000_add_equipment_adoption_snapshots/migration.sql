BEGIN;

-- item_adoption, set_adoption은 매일 덮어써 지난 값이 남지 않는다. 패치 전후를 비교할 날짜의 장비, 서약 집계를 고정 저장한다(#2285).
CREATE TABLE "equipment_adoption_snapshots" (
    "snapshot_date" DATE NOT NULL,
    "job_id" TEXT NOT NULL,
    "job_grow_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,
    "min_fame" INTEGER,
    "sample_size" INTEGER NOT NULL,
    "items" JSONB NOT NULL,
    "equipment_sets" JSONB NOT NULL,
    "oath_sets" JSONB NOT NULL,
    "oath_upgrades" JSONB NOT NULL,

    CONSTRAINT "equipment_adoption_snapshots_pkey" PRIMARY KEY ("snapshot_date","job_id","job_grow_id","role"),
    CONSTRAINT "equipment_adoption_snapshots_role_check" CHECK ("role" IN ('all', 'dealer', 'buffer'))
);

COMMIT;
