BEGIN;

CREATE TABLE "profession_recipe_visibility" (
    "recipe_key" TEXT NOT NULL,
    "shown" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profession_recipe_visibility_pkey" PRIMARY KEY ("recipe_key")
);

COMMIT;
