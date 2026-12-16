-- Valid role sets (core schema v3): PATIENT alone, DOCTOR, ADMIN, or DOCTOR with ADMIN.
-- A patient can never also be staff at the same clinic. Prisma can't express this.
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_roles_valid" CHECK (
  "roles" IS NOT NULL AND (
    "roles" = ARRAY['PATIENT']::"role"[]
    OR "roles" = ARRAY['DOCTOR']::"role"[]
    OR "roles" = ARRAY['ADMIN']::"role"[]
    OR "roles" = ARRAY['DOCTOR', 'ADMIN']::"role"[]
    OR "roles" = ARRAY['ADMIN', 'DOCTOR']::"role"[]
  )
);