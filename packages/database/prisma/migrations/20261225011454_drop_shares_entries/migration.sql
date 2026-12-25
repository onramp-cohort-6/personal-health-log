-- Doctors read reports the patient shares, never the diary, so the switch that
-- opened every entry to a doctor goes.

-- AlterTable
ALTER TABLE "care_assignments" DROP COLUMN "shares_entries";
