-- Manual / walk-in bookings created by farmhouse staff + booking:create_manual permission

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "is_manual" BOOLEAN NOT NULL DEFAULT false;

-- booking:create_manual permission for FARMHOUSE_ADMIN and SUPER_ADMIN
INSERT INTO "permissions" ("id", "key", "description", "created_at")
VALUES (gen_random_uuid(), 'booking:create_manual', 'Create manual / walk-in bookings', now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."farmhouse_id" IS NULL
  AND r."name" IN ('FARMHOUSE_ADMIN', 'SUPER_ADMIN')
  AND p."key" = 'booking:create_manual'
ON CONFLICT DO NOTHING;
