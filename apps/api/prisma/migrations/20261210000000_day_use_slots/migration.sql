-- Day-use (half-day / full-day) booking slots

-- 1. Booking kind enum + columns
CREATE TYPE "BookingKind" AS ENUM ('OVERNIGHT', 'DAY_USE');

ALTER TABLE "bookings"
  ADD COLUMN "booking_kind" "BookingKind" NOT NULL DEFAULT 'OVERNIGHT';

ALTER TABLE "inventory_holds"
  ADD COLUMN "booking_kind" "BookingKind" NOT NULL DEFAULT 'OVERNIGHT';

-- 2. Day-use slot definitions per farmhouse
CREATE TABLE "day_use_slots" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "farmhouse_id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "start_time" VARCHAR(5) NOT NULL,
  "end_time" VARCHAR(5) NOT NULL,
  "price_paise" INTEGER NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "day_use_slots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "day_use_slots_farmhouse_id_fkey" FOREIGN KEY ("farmhouse_id")
    REFERENCES "farmhouses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "day_use_slots_farmhouse_id_is_active_idx"
  ON "day_use_slots" ("farmhouse_id", "is_active");

-- 3. Slot usages: which slot is occupied on which date, by a booking or a hold
CREATE TABLE "slot_usages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slot_id" UUID NOT NULL,
  "usage_date" DATE NOT NULL,
  "booking_id" UUID,
  "hold_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "slot_usages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "slot_usages_slot_id_fkey" FOREIGN KEY ("slot_id")
    REFERENCES "day_use_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "slot_usages_booking_id_fkey" FOREIGN KEY ("booking_id")
    REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "slot_usages_hold_id_fkey" FOREIGN KEY ("hold_id")
    REFERENCES "inventory_holds"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "slot_usages_one_owner" CHECK ("booking_id" IS NOT NULL OR "hold_id" IS NOT NULL)
);

CREATE INDEX "slot_usages_slot_id_usage_date_idx" ON "slot_usages" ("slot_id", "usage_date");
CREATE INDEX "slot_usages_booking_id_idx" ON "slot_usages" ("booking_id");
CREATE INDEX "slot_usages_hold_id_idx" ON "slot_usages" ("hold_id");

-- 4. Exclude DAY_USE rows from night-range exclusion constraints:
--    pure day-use bookings share dates legitimately (different slots), and an
--    overnight stay's slot usages are tracked in slot_usages instead.
ALTER TABLE "bookings" DROP CONSTRAINT "no_overlapping_active_bookings";
ALTER TABLE "bookings"
  ADD CONSTRAINT "no_overlapping_active_bookings"
  EXCLUDE USING gist ("farmhouse_id" WITH =, "stay_range" WITH &&)
  WHERE ("booking_state" IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
         AND "booking_kind" = 'OVERNIGHT');

ALTER TABLE "inventory_holds" DROP CONSTRAINT "no_overlapping_active_holds";
ALTER TABLE "inventory_holds"
  ADD CONSTRAINT "no_overlapping_active_holds"
  EXCLUDE USING gist ("farmhouse_id" WITH =, "stay_range" WITH &&)
  WHERE ("status" = 'ACTIVE' AND "booking_kind" = 'OVERNIGHT');
