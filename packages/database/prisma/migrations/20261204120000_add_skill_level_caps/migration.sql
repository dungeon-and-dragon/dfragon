BEGIN;

CREATE TABLE "skill_level_caps" (
    "job_id" TEXT NOT NULL,
    "job_grow_id" TEXT NOT NULL,
    "skill_name" TEXT NOT NULL,
    "max_level" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "skill_level_caps_pkey" PRIMARY KEY ("job_id", "job_grow_id", "skill_name")
);

COMMIT;
