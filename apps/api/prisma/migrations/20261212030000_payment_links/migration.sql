-- Payment links: shareable Razorpay payment URLs created by farmhouse/super admins
CREATE TABLE "payment_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "token" VARCHAR(64) NOT NULL,
  "farmhouse_id" UUID NOT NULL,
  "booking_id" UUID,
  "created_by_id" UUID NOT NULL,
  "amount_paise" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "note" VARCHAR(200),
  "guest_name" VARCHAR(120),
  "guest_phone" VARCHAR(20),
  "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  "gateway_order_id" VARCHAR(128),
  "gateway_payment_id" VARCHAR(128),
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "paid_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_links_token_key" UNIQUE ("token"),
  CONSTRAINT "payment_links_gateway_order_id_key" UNIQUE ("gateway_order_id"),
  CONSTRAINT "payment_links_farmhouse_id_fkey" FOREIGN KEY ("farmhouse_id")
    REFERENCES "farmhouses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payment_links_booking_id_fkey" FOREIGN KEY ("booking_id")
    REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "payment_links_created_by_id_fkey" FOREIGN KEY ("created_by_id")
    REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "payment_links_farmhouse_id_status_created_at_idx"
  ON "payment_links" ("farmhouse_id", "status", "created_at");
CREATE INDEX "payment_links_created_by_id_idx" ON "payment_links" ("created_by_id");
