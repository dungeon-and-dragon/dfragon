BEGIN;

CREATE TABLE "simulator_catalog_items" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "item_id" TEXT,
    "item_name" TEXT,
    "item_rarity" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'ready',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "simulator_catalog_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "simulator_catalog_scopes" (
    "id" SERIAL NOT NULL,
    "catalog_id" TEXT NOT NULL,
    "slot_color" TEXT,
    "usage" TEXT,
    "job_id" TEXT,
    "job_grow_id" TEXT,
    "role" TEXT,
    "main_stat" TEXT,

    CONSTRAINT "simulator_catalog_scopes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "simulator_catalog_scopes_catalog_id_fkey" FOREIGN KEY ("catalog_id")
        REFERENCES "simulator_catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "simulator_catalog_items_kind_enabled_idx" ON "simulator_catalog_items"("kind", "enabled");
CREATE INDEX "simulator_catalog_scopes_catalog_id_idx" ON "simulator_catalog_scopes"("catalog_id");

COMMIT;
