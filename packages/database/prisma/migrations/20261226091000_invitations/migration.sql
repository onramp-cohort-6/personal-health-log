-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "roles" "role"[],
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "invited_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_clinic_id_invited_by_id_idx" ON "invitations"("clinic_id", "invited_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_clinic_id_email_key" ON "invitations"("clinic_id", "email");

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_clinic_id_invited_by_id_fkey" FOREIGN KEY ("clinic_id", "invited_by_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules Prisma cannot express.
-- Emails are matched in lowercase, as on "users".
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_email_lowercase" CHECK ("email" = lower("email"));

-- The same valid role sets as "memberships_roles_valid": a patient is never staff.
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_roles_valid" CHECK (
  "roles" IS NOT NULL AND (
    "roles" = ARRAY['PATIENT']::"role"[]
    OR "roles" = ARRAY['DOCTOR']::"role"[]
    OR "roles" = ARRAY['ADMIN']::"role"[]
    OR "roles" = ARRAY['DOCTOR', 'ADMIN']::"role"[]
    OR "roles" = ARRAY['ADMIN', 'DOCTOR']::"role"[]
  )
);
