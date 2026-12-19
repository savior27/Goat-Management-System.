-- AlterTable
ALTER TABLE "goats" ADD COLUMN     "acquisitionPriceEtb" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "goat_id_sequences" (
    "id" TEXT NOT NULL DEFAULT 'GOAT',
    "prefix" TEXT NOT NULL DEFAULT 'GOAT',
    "lastValue" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goat_id_sequences_pkey" PRIMARY KEY ("id")
);


-- Ensure non-negative acquisition price
ALTER TABLE "goats"
  ADD CONSTRAINT "goats_acquisition_price_nonneg_chk" CHECK ("acquisitionPriceEtb" IS NULL OR "acquisitionPriceEtb" >= 0);

-- Initialize monotonic GOAT-XXXX sequence row (syncing above any existing GOAT-N records)
INSERT INTO "goat_id_sequences" ("id", "prefix", "lastValue", "updatedAt")
VALUES (
  'GOAT',
  'GOAT',
  COALESCE(
    (
      SELECT MAX(CAST(SUBSTRING("tagNumber" FROM '^GOAT-([0-9]+)$') AS INTEGER))
      FROM "goats"
      WHERE "tagNumber" ~ '^GOAT-[0-9]+$'
    ),
    0
  ),
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO NOTHING;
