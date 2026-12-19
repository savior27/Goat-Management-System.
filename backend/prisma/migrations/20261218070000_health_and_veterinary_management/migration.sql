-- Task 8: Veterinary Protocols, Follow-up Examinations, Treatment Outcomes,
-- and Scheduled Vaccination / Deworming Configuration.

CREATE TABLE "veterinary_protocols" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "diseaseTarget" TEXT NOT NULL,
    "medicationName" TEXT NOT NULL,
    "activeIngredient" TEXT,
    "approvedDosageSpec" TEXT NOT NULL,
    "defaultRoute" "AdministrationRoute" NOT NULL DEFAULT 'INTRAMUSCULAR',
    "standardDurationDays" INTEGER,
    "defaultWithdrawalDays" INTEGER,
    "scheduleIntervalDays" INTEGER,
    "approvedByVetId" TEXT,
    "approvedByVetName" TEXT NOT NULL,
    "isApproved" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "veterinary_protocols_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "veterinary_protocols_category_isActive_idx" ON "veterinary_protocols"("category", "isActive");
CREATE INDEX "veterinary_protocols_diseaseTarget_idx" ON "veterinary_protocols"("diseaseTarget");

ALTER TABLE "veterinary_protocols"
ADD CONSTRAINT "veterinary_protocols_approvedByVetId_fkey"
FOREIGN KEY ("approvedByVetId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "health_records"
ADD COLUMN "parentHealthRecordId" TEXT,
ADD COLUMN "examinationType" TEXT NOT NULL DEFAULT 'INITIAL',
ADD COLUMN "treatmentOutcome" TEXT,
ADD COLUMN "followUpDate" DATE,
ADD COLUMN "followUpCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "followUpNotes" TEXT,
ADD COLUMN "isVetExam" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "examinerName" TEXT;

ALTER TABLE "health_records"
ADD CONSTRAINT "health_records_parentHealthRecordId_fkey"
FOREIGN KEY ("parentHealthRecordId") REFERENCES "health_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "health_records_followUpDate_followUpCompleted_idx"
ON "health_records"("followUpDate", "followUpCompleted");

ALTER TABLE "treatments"
ADD COLUMN "protocolId" TEXT,
ADD COLUMN "durationDays" INTEGER,
ADD COLUMN "outcome" TEXT NOT NULL DEFAULT 'ONGOING',
ADD COLUMN "prescribedByVetName" TEXT,
ADD COLUMN "followUpDate" DATE;

ALTER TABLE "treatments"
ADD CONSTRAINT "treatments_protocolId_fkey"
FOREIGN KEY ("protocolId") REFERENCES "veterinary_protocols"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "treatments_protocolId_idx" ON "treatments"("protocolId");

ALTER TABLE "vaccinations"
ADD COLUMN "protocolId" TEXT,
ADD COLUMN "administeredByName" TEXT;

ALTER TABLE "vaccinations"
ADD CONSTRAINT "vaccinations_protocolId_fkey"
FOREIGN KEY ("protocolId") REFERENCES "veterinary_protocols"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "vaccinations_protocolId_idx" ON "vaccinations"("protocolId");

ALTER TABLE "dewormings"
ADD COLUMN "protocolId" TEXT,
ADD COLUMN "administeredByName" TEXT;

ALTER TABLE "dewormings"
ADD CONSTRAINT "dewormings_protocolId_fkey"
FOREIGN KEY ("protocolId") REFERENCES "veterinary_protocols"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "dewormings_protocolId_idx" ON "dewormings"("protocolId");
