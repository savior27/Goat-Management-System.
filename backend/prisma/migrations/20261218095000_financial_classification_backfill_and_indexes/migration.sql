-- Backfill classification and create enum-filtered partial unique indexes after TransactionCategory enum commit

UPDATE "financial_transactions"
SET "classification" = CASE
  WHEN "type" = 'INCOME' THEN 'OPERATING_INCOME'::"FinancialClassification"
  WHEN "category" IN ('GOAT_PURCHASE', 'CONSTRUCTION', 'INFRASTRUCTURE', 'EQUIPMENT') THEN 'INVESTMENT'::"FinancialClassification"
  ELSE 'CASH_EXPENSE'::"FinancialClassification"
END;

CREATE UNIQUE INDEX "financial_transactions_unique_goat_purchase_idx"
  ON "financial_transactions"("goatId")
  WHERE "category" = 'GOAT_PURCHASE' AND "goatId" IS NOT NULL;

CREATE UNIQUE INDEX "financial_transactions_unique_goat_sale_idx"
  ON "financial_transactions"("goatId")
  WHERE "category" IN ('GOAT_SALE', 'KID_SALE') AND "goatId" IS NOT NULL;
