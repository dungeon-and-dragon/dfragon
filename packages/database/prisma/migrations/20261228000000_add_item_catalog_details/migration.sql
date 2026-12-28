BEGIN;

CREATE TABLE "item_catalog_details" (
    "item_id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "item_catalog_details_pkey" PRIMARY KEY ("item_id")
);

COMMIT;
