-- Settlements: superadmin collects payment from customer, settles net to farmhouse admin

-- CreateTable
CREATE TABLE "settlements" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "farmhouse_id" UUID NOT NULL,
    "gross_paise" INTEGER NOT NULL,
    "commission_paise" INTEGER NOT NULL,
    "net_paise" INTEGER NOT NULL,
    "commission_percent" DECIMAL(5,2),
    "method" VARCHAR(40),
    "reference" VARCHAR(128),
    "notes" VARCHAR(500),
    "settled_by_id" UUID,
    "settled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "settlements_booking_id_key" ON "settlements"("booking_id");

-- CreateIndex
CREATE INDEX "settlements_farmhouse_id_settled_at_idx" ON "settlements"("farmhouse_id", "settled_at");

-- CreateIndex
CREATE INDEX "settlements_settled_at_idx" ON "settlements"("settled_at");

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_farmhouse_id_fkey" FOREIGN KEY ("farmhouse_id") REFERENCES "farmhouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- settlement:manage permission for SUPER_ADMIN only
INSERT INTO "permissions" ("id", "key", "description", "created_at")
VALUES (gen_random_uuid(), 'settlement:manage', 'Manage guest-to-farmhouse settlements', now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."farmhouse_id" IS NULL
  AND r."name" = 'SUPER_ADMIN'
  AND p."key" = 'settlement:manage'
ON CONFLICT DO NOTHING;
