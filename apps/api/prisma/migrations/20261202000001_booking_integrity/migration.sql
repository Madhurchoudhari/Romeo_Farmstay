-- Enable btree_gist for exclusion constraints combining UUID (=) and daterange (&&)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Check-out must always be strictly after check-in (check-in inclusive, check-out exclusive)
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_check_out_after_check_in" CHECK ("check_out" > "check_in");

ALTER TABLE "inventory_holds"
  ADD CONSTRAINT "inventory_holds_check_out_after_check_in" CHECK ("check_out" > "check_in");

ALTER TABLE "date_blocks"
  ADD CONSTRAINT "date_blocks_check_out_after_check_in" CHECK ("check_out" > "check_in");

-- 2. Replace placeholder stay_range columns with PostgreSQL stored generated daterange [check_in, check_out)
ALTER TABLE "bookings" DROP COLUMN IF EXISTS "stay_range";
ALTER TABLE "bookings"
  ADD COLUMN "stay_range" daterange GENERATED ALWAYS AS (daterange("check_in", "check_out", '[)')) STORED NOT NULL;

ALTER TABLE "inventory_holds" DROP COLUMN IF EXISTS "stay_range";
ALTER TABLE "inventory_holds"
  ADD COLUMN "stay_range" daterange GENERATED ALWAYS AS (daterange("check_in", "check_out", '[)')) STORED NOT NULL;

ALTER TABLE "date_blocks" DROP COLUMN IF EXISTS "stay_range";
ALTER TABLE "date_blocks"
  ADD COLUMN "stay_range" daterange GENERATED ALWAYS AS (daterange("check_in", "check_out", '[)')) STORED NOT NULL;

-- 3. Exclusion constraints: prevent overlapping active bookings and active holds per farmhouse
ALTER TABLE "bookings"
  ADD CONSTRAINT "no_overlapping_active_bookings"
  EXCLUDE USING gist ("farmhouse_id" WITH =, "stay_range" WITH &&)
  WHERE ("booking_state" IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'));

ALTER TABLE "inventory_holds"
  ADD CONSTRAINT "no_overlapping_active_holds"
  EXCLUDE USING gist ("farmhouse_id" WITH =, "stay_range" WITH &&)
  WHERE ("status" = 'ACTIVE');

-- 4. Partial indexes for fast active-hold expiry and unique global settings
CREATE INDEX "idx_inventory_holds_active_expiry"
  ON "inventory_holds" ("expires_at")
  WHERE ("status" = 'ACTIVE');

CREATE UNIQUE INDEX "idx_settings_global_unique_key"
  ON "settings" ("key")
  WHERE ("scope" = 'GLOBAL' AND "farmhouse_id" IS NULL);
