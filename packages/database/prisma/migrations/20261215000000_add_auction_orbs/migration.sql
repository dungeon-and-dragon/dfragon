BEGIN;

CREATE TABLE "auction_orbs" (
  "id" SERIAL PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "item_id" TEXT UNIQUE,
  "card_name" TEXT NOT NULL,
  "slot" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "icon" TEXT
);

CREATE TABLE "auction_orb_sources" (
  "orb_id" INTEGER NOT NULL REFERENCES "auction_orbs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "position" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "stage" TEXT NOT NULL CHECK ("stage" IN ('unknown', 'max')),
  "starts_on" TEXT,
  "ends_on" TEXT,
  PRIMARY KEY ("orb_id", "position"),
  CHECK (("starts_on" IS NULL AND "ends_on" IS NULL)
    OR ("starts_on" IS NOT NULL AND "ends_on" IS NOT NULL AND "starts_on" < "ends_on"))
);

COMMIT;
