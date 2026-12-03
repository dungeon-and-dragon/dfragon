BEGIN;

CREATE TABLE "patch_skill_visibility" (
    "job_id" TEXT NOT NULL,
    "job_grow_id" TEXT NOT NULL,
    "skill_name" TEXT NOT NULL,
    "shown" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "patch_skill_visibility_pkey" PRIMARY KEY ("job_id", "job_grow_id", "skill_name")
);

COMMIT;
