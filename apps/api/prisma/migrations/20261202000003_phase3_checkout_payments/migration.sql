-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('SMS', 'EMAIL', 'PUSH');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'DEAD');

-- AlterTable: bookings
ALTER TABLE "bookings"
  ADD COLUMN "booking_mode" "BookingMode" NOT NULL DEFAULT 'INSTANT',
  ADD COLUMN "paid_paise" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "customer_name" VARCHAR(120),
  ADD COLUMN "customer_phone" VARCHAR(20),
  ADD COLUMN "customer_email" VARCHAR(255),
  ADD COLUMN "cancelled_at" TIMESTAMPTZ(6),
  ADD COLUMN "cancelled_by_id" UUID,
  ADD COLUMN "cancellation_reason" VARCHAR(500),
  ADD COLUMN "cancellation_fee_paise" INTEGER;

CREATE INDEX "bookings_booking_state_expires_at_idx" ON "bookings"("booking_state", "expires_at");

-- AlterTable: payment_orders
CREATE INDEX "payment_orders_status_created_at_idx" ON "payment_orders"("status", "created_at");

-- AlterTable: payment_transactions
ALTER TABLE "payment_transactions"
  ADD COLUMN "booking_id" UUID,
  ADD COLUMN "is_offline" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "offline_mode" VARCHAR(40),
  ADD COLUMN "offline_reference" VARCHAR(128),
  ADD COLUMN "recorded_by_id" UUID,
  ALTER COLUMN "payment_order_id" DROP NOT NULL;

CREATE INDEX "payment_transactions_booking_id_idx" ON "payment_transactions"("booking_id");

ALTER TABLE "payment_transactions"
  ADD CONSTRAINT "payment_transactions_booking_id_fkey"
  FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable: refunds
ALTER TABLE "refunds"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_error" TEXT,
  ADD COLUMN "next_retry_at" TIMESTAMPTZ(6);

CREATE INDEX "refunds_status_next_retry_at_idx" ON "refunds"("status", "next_retry_at");

-- CreateTable: notification_outbox
CREATE TABLE "notification_outbox" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "booking_id" UUID,
  "recipient_user_id" UUID,
  "channel" "NotificationChannel" NOT NULL,
  "template" VARCHAR(80) NOT NULL,
  "recipient_address" VARCHAR(255) NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "last_error" TEXT,
  "sent_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "notification_outbox_status_created_at_idx" ON "notification_outbox"("status", "created_at");
CREATE INDEX "notification_outbox_booking_id_idx" ON "notification_outbox"("booking_id");

ALTER TABLE "notification_outbox"
  ADD CONSTRAINT "notification_outbox_booking_id_fkey"
  FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
