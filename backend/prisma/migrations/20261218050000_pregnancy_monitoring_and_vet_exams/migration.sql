-- Task 6: Breeding & Pregnancy Monitoring veterinary examination,
-- complication tracking, and veterinarian expected delivery adjustment fields.

ALTER TABLE "pregnancy_records"
ADD COLUMN "isVetExam" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "examinerName" TEXT,
ADD COLUMN "complicationsObserved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "complicationNotes" TEXT,
ADD COLUMN "dueDateAdjustedReason" TEXT,
ADD COLUMN "vetAdjustedAt" TIMESTAMP(3);

CREATE INDEX "pregnancy_records_complicationsObserved_idx"
ON "pregnancy_records"("complicationsObserved");

ALTER TABLE "pregnancy_records"
ADD CONSTRAINT "pregnancy_records_fetus_count_non_negative_chk"
CHECK ("estimatedFetusCount" IS NULL OR ("estimatedFetusCount" >= 0 AND "estimatedFetusCount" <= 8));
