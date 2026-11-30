-- Initial schema: User, Clinic, Membership, CareAssignment, Entry (core-schema-v3).

CREATE TYPE "Role" AS ENUM ('PATIENT', 'DOCTOR', 'ADMIN');
CREATE TABLE "User" ("id" UUID NOT NULL, "email" TEXT NOT NULL, "passwordHash" TEXT NOT NULL, "name" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "User_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Clinic" ("id" UUID NOT NULL, "name" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Clinic_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Membership" ("id" UUID NOT NULL, "clinicId" UUID NOT NULL, "userId" UUID NOT NULL, "roles" "Role"[], "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "removedAt" TIMESTAMP(3), CONSTRAINT "Membership_pkey" PRIMARY KEY ("id"));
CREATE TABLE "CareAssignment" ("id" UUID NOT NULL, "clinicId" UUID NOT NULL, "doctorId" UUID NOT NULL, "patientId" UUID NOT NULL, "sharesEntries" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "CareAssignment_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Entry" ("id" UUID NOT NULL, "clinicId" UUID NOT NULL, "patientId" UUID NOT NULL, "occurredAt" TIMESTAMP(3) NOT NULL, "note" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Entry_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Membership_userId_idx" ON "Membership"("userId");
CREATE UNIQUE INDEX "Membership_clinicId_userId_key" ON "Membership"("clinicId", "userId");
CREATE UNIQUE INDEX "Membership_clinicId_id_key" ON "Membership"("clinicId", "id");
CREATE INDEX "CareAssignment_clinicId_patientId_idx" ON "CareAssignment"("clinicId", "patientId");
CREATE UNIQUE INDEX "CareAssignment_clinicId_doctorId_patientId_key" ON "CareAssignment"("clinicId", "doctorId", "patientId");
CREATE INDEX "Entry_clinicId_patientId_occurredAt_idx" ON "Entry"("clinicId", "patientId", "occurredAt");
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CareAssignment" ADD CONSTRAINT "CareAssignment_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CareAssignment" ADD CONSTRAINT "CareAssignment_clinicId_doctorId_fkey" FOREIGN KEY ("clinicId", "doctorId") REFERENCES "Membership"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CareAssignment" ADD CONSTRAINT "CareAssignment_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Membership"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Entry" ADD CONSTRAINT "Entry_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Membership"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
