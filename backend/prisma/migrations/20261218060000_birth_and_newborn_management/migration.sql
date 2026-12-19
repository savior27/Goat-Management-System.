-- Task 7: Birth and Newborn Management enhancements on birth_records and kid_records

ALTER TABLE "birth_records"
ADD COLUMN "kiddingTime" TEXT,
ADD COLUMN "assistanceProvided" TEXT,
ADD COLUMN "vetInvolved" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "vetName" TEXT,
ADD COLUMN "motherCondition" TEXT NOT NULL DEFAULT 'GOOD',
ADD COLUMN "motherPostDeliveryCheckDone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "motherInsufficientMilk" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "postDeliveryNotes" TEXT;

CREATE INDEX "birth_records_motherInsufficientMilk_idx"
ON "birth_records"("motherInsufficientMilk");

ALTER TABLE "kid_records"
ADD COLUMN "fosterMotherId" TEXT,
ADD COLUMN "photoUrl" TEXT,
ADD COLUMN "healthCondition" TEXT NOT NULL DEFAULT 'HEALTHY',
ADD COLUMN "requiresMonitoring" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "monitoringNotes" TEXT,
ADD COLUMN "nursingStatus" TEXT NOT NULL DEFAULT 'NURSING_MOTHER';

ALTER TABLE "kid_records"
ADD CONSTRAINT "kid_records_fosterMotherId_fkey"
FOREIGN KEY ("fosterMotherId") REFERENCES "goats"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "kid_records_fosterMotherId_idx" ON "kid_records"("fosterMotherId");
CREATE INDEX "kid_records_requiresMonitoring_idx" ON "kid_records"("requiresMonitoring");
