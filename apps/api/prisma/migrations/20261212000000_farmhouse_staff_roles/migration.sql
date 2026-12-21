-- Farmhouse-scoped custom staff roles
-- Role.name becomes a free-form string; farmhouse_id NULL = system role.

-- AlterTable
ALTER TABLE "roles" ALTER COLUMN "name" TYPE VARCHAR(64) USING "name"::text;
ALTER TABLE "roles" ADD COLUMN "farmhouse_id" UUID;

-- Drop old single-column unique constraint on name
ALTER TABLE "roles" DROP CONSTRAINT IF EXISTS "roles_name_key";

-- DropEnum
DROP TYPE IF EXISTS "RoleName";

-- CreateIndex
CREATE INDEX "roles_farmhouse_id_idx" ON "roles"("farmhouse_id");
CREATE UNIQUE INDEX "roles_farmhouse_id_name_key" ON "roles"("farmhouse_id", "name");

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_farmhouse_id_fkey" FOREIGN KEY ("farmhouse_id") REFERENCES "farmhouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed staff:manage permission and grant to system staff roles
INSERT INTO "permissions" ("id", "key", "description", "created_at")
VALUES (gen_random_uuid(), 'staff:manage', 'Manage farmhouse staff roles and team members', now())
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."farmhouse_id" IS NULL
  AND r."name" IN ('SUPER_ADMIN', 'FARMHOUSE_ADMIN')
  AND p."key" = 'staff:manage'
ON CONFLICT DO NOTHING;
