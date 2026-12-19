-- AlterTable
ALTER TABLE "goats" ADD COLUMN     "fosterMotherId" TEXT;

-- AlterTable
ALTER TABLE "breeding_records" ADD COLUMN     "inbreedingRiskLevel" TEXT,
ADD COLUMN     "inbreedingWarningSummary" TEXT,
ADD COLUMN     "riskAcknowledged" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "riskOverrideReason" TEXT;

-- CreateIndex
CREATE INDEX "goats_fosterMotherId_idx" ON "goats"("fosterMotherId");

-- AddForeignKey
ALTER TABLE "goats" ADD CONSTRAINT "goats_fosterMotherId_fkey" FOREIGN KEY ("fosterMotherId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prevent a goat from being assigned as its own foster/nursing mother
ALTER TABLE "goats"
  ADD CONSTRAINT "goats_no_self_foster_mother_chk" CHECK ("fosterMotherId" IS NULL OR "fosterMotherId" <> "id"),
  ADD CONSTRAINT "goats_distinct_foster_father_chk" CHECK ("fosterMotherId" IS NULL OR "fatherId" IS NULL OR "fosterMotherId" <> "fatherId");

-- Initialize monotonic KID-XXXX sequence row (syncing above any existing KID-N tags)
INSERT INTO "goat_id_sequences" ("id", "prefix", "lastValue", "updatedAt")
VALUES (
  'KID',
  'KID',
  GREATEST(
    COALESCE(
      (
        SELECT MAX(CAST(SUBSTRING("tagNumber" FROM '^KID-([0-9]+)$') AS INTEGER))
        FROM "goats"
        WHERE "tagNumber" ~ '^KID-[0-9]+$'
      ),
      0
    ),
    COALESCE(
      (
        SELECT MAX(CAST(SUBSTRING("kidTagNumber" FROM '^KID-([0-9]+)$') AS INTEGER))
        FROM "kid_records"
        WHERE "kidTagNumber" ~ '^KID-[0-9]+$'
      ),
      0
    )
  ),
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;
