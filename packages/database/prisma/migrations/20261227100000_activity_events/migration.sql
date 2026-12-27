-- CreateEnum
CREATE TYPE "activity_action" AS ENUM ('INVITATION_SENT', 'INVITATION_CANCELLED', 'MEMBER_JOINED', 'DOCTOR_ASSIGNED', 'DOCTOR_UNASSIGNED');

-- CreateTable
CREATE TABLE "activity_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" "activity_action" NOT NULL,
    "email" TEXT,
    "roles" "role"[],
    "doctor_id" UUID,
    "patient_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_events_clinic_id_created_at_idx" ON "activity_events"("clinic_id", "created_at");

-- CreateIndex
CREATE INDEX "activity_events_clinic_id_actor_id_idx" ON "activity_events"("clinic_id", "actor_id");

-- CreateIndex
CREATE INDEX "activity_events_clinic_id_doctor_id_idx" ON "activity_events"("clinic_id", "doctor_id");

-- CreateIndex
CREATE INDEX "activity_events_clinic_id_patient_id_idx" ON "activity_events"("clinic_id", "patient_id");

-- AddForeignKey
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_clinic_id_actor_id_fkey" FOREIGN KEY ("clinic_id", "actor_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_clinic_id_doctor_id_fkey" FOREIGN KEY ("clinic_id", "doctor_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_clinic_id_patient_id_fkey" FOREIGN KEY ("clinic_id", "patient_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma cannot express.
-- Each action has exactly the details that belong to it.
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_details_match" CHECK (
  ("action" IN ('INVITATION_SENT', 'INVITATION_CANCELLED')) = ("email" IS NOT NULL)
  AND ("action" IN ('DOCTOR_ASSIGNED', 'DOCTOR_UNASSIGNED')) = ("doctor_id" IS NOT NULL)
  AND ("doctor_id" IS NULL) = ("patient_id" IS NULL)
);
