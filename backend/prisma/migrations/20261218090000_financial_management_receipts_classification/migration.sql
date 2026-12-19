-- Task 10: Financial Management enhancements
-- 1. Expand TransactionCategory enum with KID_SALE, MEDICINE, and CONSTRUCTION
ALTER TYPE "TransactionCategory" ADD VALUE IF NOT EXISTS 'KID_SALE';
ALTER TYPE "TransactionCategory" ADD VALUE IF NOT EXISTS 'MEDICINE';
ALTER TYPE "TransactionCategory" ADD VALUE IF NOT EXISTS 'CONSTRUCTION';

-- 2. Add FinancialClassification enum to separate operating income, operating cash expenses, and capital investments
CREATE TYPE "FinancialClassification" AS ENUM ('OPERATING_INCOME', 'CASH_EXPENSE', 'INVESTMENT');

-- 3. Optional per-goat non-cash estimated biological asset valuation
ALTER TABLE "goats"
ADD COLUMN "estimatedValueEtb" DECIMAL(12,2);

ALTER TABLE "goats"
ADD CONSTRAINT "goats_estimated_value_nonneg_chk"
CHECK ("estimatedValueEtb" IS NULL OR "estimatedValueEtb" >= 0);

-- 4. Add classification, receipt attachment metadata, and deduplication constraints to financial_transactions
ALTER TABLE "financial_transactions"
ADD COLUMN "classification" "FinancialClassification" NOT NULL DEFAULT 'CASH_EXPENSE',
ADD COLUMN "receiptUrl" TEXT,
ADD COLUMN "receiptStorageKey" TEXT,
ADD COLUMN "receiptFileName" TEXT,
ADD COLUMN "receiptMimeType" TEXT,
ADD COLUMN "idempotencyKey" TEXT;

-- Backfill and enum-filtered partial indexes run in 20261218095000_financial_classification_backfill_and_indexes
-- after PostgreSQL commits the new TransactionCategory enum values (SQLSTATE 55P04 requires commit before use).

-- Prevent double-counting linked operational records or replayed mutations
CREATE UNIQUE INDEX "financial_transactions_treatmentId_key" ON "financial_transactions"("treatmentId");
CREATE UNIQUE INDEX "financial_transactions_vaccinationId_key" ON "financial_transactions"("vaccinationId");
CREATE UNIQUE INDEX "financial_transactions_dewormingId_key" ON "financial_transactions"("dewormingId");
CREATE UNIQUE INDEX "financial_transactions_feedingRecordId_key" ON "financial_transactions"("feedingRecordId");
CREATE UNIQUE INDEX "financial_transactions_idempotencyKey_key" ON "financial_transactions"("idempotencyKey");

CREATE INDEX "financial_transactions_classification_transactionDate_idx"
  ON "financial_transactions"("classification", "transactionDate");
