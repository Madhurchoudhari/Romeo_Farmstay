-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED');

-- AlterTable: farmhouses
ALTER TABLE "farmhouses"
  ADD COLUMN "max_nights" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "booking_horizon_days" INTEGER NOT NULL DEFAULT 365,
  ADD COLUMN "allow_extra_guests" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "extra_guest_limit" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "extra_guest_charge_paise" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: inventory_holds
ALTER TABLE "inventory_holds"
  ADD COLUMN "idempotency_key" VARCHAR(128),
  ADD COLUMN "quote_snapshot" JSONB;

CREATE UNIQUE INDEX "inventory_holds_idempotency_key_key" ON "inventory_holds"("idempotency_key");

-- CreateTable: add_ons
CREATE TABLE "add_ons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "farmhouse_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "amount_paise" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "per_night" BOOLEAN NOT NULL DEFAULT false,
  "per_guest" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable: coupons
CREATE TABLE "coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL,
  "farmhouse_id" UUID,
  "discount_type" "DiscountType" NOT NULL,
  "discount_value" INTEGER NOT NULL,
  "max_discount_paise" INTEGER,
  "min_booking_paise" INTEGER,
  "usage_limit" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "valid_from" TIMESTAMPTZ(6),
  "valid_until" TIMESTAMPTZ(6),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "farmhouses_is_active_is_published_location_id_max_guests_idx"
  ON "farmhouses"("is_active", "is_published", "location_id", "max_guests");

CREATE INDEX "add_ons_farmhouse_id_is_active_idx" ON "add_ons"("farmhouse_id", "is_active");

CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");
CREATE INDEX "coupons_code_is_active_idx" ON "coupons"("code", "is_active");
CREATE INDEX "coupons_farmhouse_id_is_active_idx" ON "coupons"("farmhouse_id", "is_active");

-- GiST indexes for fast single-query availability & search range checks
CREATE INDEX "idx_date_blocks_farmhouse_stay_range_gist"
  ON "date_blocks" USING gist ("farmhouse_id", "stay_range");

CREATE INDEX "idx_bookings_active_farmhouse_stay_range_gist"
  ON "bookings" USING gist ("farmhouse_id", "stay_range")
  WHERE ("booking_state" IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN'));

-- AddForeignKey
ALTER TABLE "add_ons"
  ADD CONSTRAINT "add_ons_farmhouse_id_fkey"
  FOREIGN KEY ("farmhouse_id") REFERENCES "farmhouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "coupons"
  ADD CONSTRAINT "coupons_farmhouse_id_fkey"
  FOREIGN KEY ("farmhouse_id") REFERENCES "farmhouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
