-- Existing entries are demo data. They have no local day or time zone, and both
-- are required from here on, so they are removed instead of guessed.
DELETE FROM "entries";

-- CreateEnum
CREATE TYPE "dose_status" AS ENUM ('TAKEN', 'SKIPPED');

-- AlterTable
ALTER TABLE "entries" ADD COLUMN     "local_date" DATE NOT NULL,
ADD COLUMN     "mood" SMALLINT,
ADD COLUMN     "time_zone" TEXT NOT NULL,
ALTER COLUMN "note" DROP NOT NULL;

-- CreateTable
CREATE TABLE "symptoms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID,
    "patient_id" UUID,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "symptoms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entry_symptoms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "symptom_id" UUID NOT NULL,
    "severity" SMALLINT NOT NULL,

    CONSTRAINT "entry_symptoms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "dose" TEXT,
    "times" TEXT[],
    "reason" TEXT,
    "started_on" DATE NOT NULL,
    "ended_on" DATE,
    "replaces_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "medications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "medication_id" UUID NOT NULL,
    "local_date" DATE NOT NULL,
    "scheduled_time" TEXT,
    "status" "dose_status" NOT NULL,
    "taken_at" TIMESTAMPTZ(3),
    "time_zone" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "doses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sleep_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "clinic_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "bed_at" TIMESTAMPTZ(3) NOT NULL,
    "woke_at" TIMESTAMPTZ(3) NOT NULL,
    "local_date" DATE NOT NULL,
    "time_zone" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sleep_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "symptoms_clinic_id_patient_id_idx" ON "symptoms"("clinic_id", "patient_id");

-- CreateIndex
CREATE INDEX "entry_symptoms_clinic_id_patient_id_symptom_id_idx" ON "entry_symptoms"("clinic_id", "patient_id", "symptom_id");

-- CreateIndex
CREATE INDEX "entry_symptoms_symptom_id_idx" ON "entry_symptoms"("symptom_id");

-- CreateIndex
CREATE UNIQUE INDEX "entry_symptoms_entry_id_symptom_id_key" ON "entry_symptoms"("entry_id", "symptom_id");

-- CreateIndex
CREATE UNIQUE INDEX "medications_clinic_id_patient_id_id_key" ON "medications"("clinic_id", "patient_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "medications_clinic_id_patient_id_replaces_id_key" ON "medications"("clinic_id", "patient_id", "replaces_id");

-- CreateIndex
CREATE INDEX "doses_clinic_id_patient_id_local_date_idx" ON "doses"("clinic_id", "patient_id", "local_date");

-- CreateIndex
CREATE UNIQUE INDEX "doses_medication_id_local_date_scheduled_time_key" ON "doses"("medication_id", "local_date", "scheduled_time");

-- CreateIndex
CREATE INDEX "sleep_records_clinic_id_patient_id_local_date_idx" ON "sleep_records"("clinic_id", "patient_id", "local_date");

-- CreateIndex
CREATE INDEX "entries_clinic_id_patient_id_local_date_idx" ON "entries"("clinic_id", "patient_id", "local_date");

-- CreateIndex
CREATE UNIQUE INDEX "entries_clinic_id_patient_id_id_key" ON "entries"("clinic_id", "patient_id", "id");

-- AddForeignKey
ALTER TABLE "symptoms" ADD CONSTRAINT "symptoms_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "symptoms" ADD CONSTRAINT "symptoms_clinic_id_patient_id_fkey" FOREIGN KEY ("clinic_id", "patient_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entry_symptoms" ADD CONSTRAINT "entry_symptoms_clinic_id_patient_id_entry_id_fkey" FOREIGN KEY ("clinic_id", "patient_id", "entry_id") REFERENCES "entries"("clinic_id", "patient_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entry_symptoms" ADD CONSTRAINT "entry_symptoms_symptom_id_fkey" FOREIGN KEY ("symptom_id") REFERENCES "symptoms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medications" ADD CONSTRAINT "medications_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medications" ADD CONSTRAINT "medications_clinic_id_patient_id_fkey" FOREIGN KEY ("clinic_id", "patient_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medications" ADD CONSTRAINT "medications_clinic_id_patient_id_replaces_id_fkey" FOREIGN KEY ("clinic_id", "patient_id", "replaces_id") REFERENCES "medications"("clinic_id", "patient_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doses" ADD CONSTRAINT "doses_clinic_id_patient_id_medication_id_fkey" FOREIGN KEY ("clinic_id", "patient_id", "medication_id") REFERENCES "medications"("clinic_id", "patient_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_clinic_id_patient_id_fkey" FOREIGN KEY ("clinic_id", "patient_id") REFERENCES "memberships"("clinic_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rules Prisma cannot express. docs/schema.md lists them.

ALTER TABLE "entries" ADD CONSTRAINT "entries_mood_range"
  CHECK ("mood" BETWEEN 1 AND 5);

ALTER TABLE "entry_symptoms" ADD CONSTRAINT "entry_symptoms_severity_range"
  CHECK ("severity" BETWEEN 1 AND 5);

ALTER TABLE "medications" ADD CONSTRAINT "medications_times_not_null"
  CHECK ("times" IS NOT NULL);
ALTER TABLE "medications" ADD CONSTRAINT "medications_dates_in_order"
  CHECK ("ended_on" >= "started_on");

-- Taken: has the moment it was taken. Skipped: has none, and only a scheduled
-- dose can be skipped.
ALTER TABLE "doses" ADD CONSTRAINT "doses_status_matches" CHECK (
  ("status" = 'TAKEN' AND "taken_at" IS NOT NULL)
  OR ("status" = 'SKIPPED' AND "taken_at" IS NULL AND "scheduled_time" IS NOT NULL)
);

ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_length"
  CHECK ("woke_at" > "bed_at" AND "woke_at" <= "bed_at" + INTERVAL '24 hours');

-- One patient's sleep periods cannot overlap. btree_gist lets the constraint
-- compare the patient's ID as well as the time range.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_no_overlap"
  EXCLUDE USING gist ("patient_id" WITH =, tstzrange("bed_at", "woke_at") WITH &&);

-- A symptom is in the library (no clinic, no patient) or one patient's own (both).
ALTER TABLE "symptoms" ADD CONSTRAINT "symptoms_library_or_owned"
  CHECK (("clinic_id" IS NULL) = ("patient_id" IS NULL));

-- Names are unique per owner, ignoring case. NULLS NOT DISTINCT covers the library.
CREATE UNIQUE INDEX "symptoms_owner_name_key"
  ON "symptoms" ("clinic_id", "patient_id", lower("name")) NULLS NOT DISTINCT;

-- The symptom library: reference data, so every environment gets it here and not
-- from the seed.
INSERT INTO "symptoms" ("name") VALUES
  ('Headache'),
  ('Migraine'),
  ('Fatigue'),
  ('Nausea'),
  ('Neck pain'),
  ('Light sensitivity'),
  ('Dizziness'),
  ('Back pain'),
  ('Anxiety');
