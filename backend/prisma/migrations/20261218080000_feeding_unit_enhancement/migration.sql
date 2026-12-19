-- Task 9: Support explicit quantity and measurement units (KG, G, LITERS, BALES, BUNDLES, BUCKETS, SCOOPS)
-- across green grass, tree leaves, hay, concentrates, minerals, and clean drinking water,
-- plus weight measurement schedule tracking (INITIAL, WEEKLY, MONTHLY, ROUTINE).

ALTER TABLE "feeding_records"
ADD COLUMN "quantity" DECIMAL(10,2),
ADD COLUMN "unit" TEXT NOT NULL DEFAULT 'KG';

UPDATE "feeding_records"
SET "quantity" = "quantityKg"
WHERE "quantity" IS NULL;

ALTER TABLE "feeding_records"
ADD CONSTRAINT "feeding_records_entered_qty_pos_chk"
CHECK ("quantity" IS NULL OR "quantity" > 0);

ALTER TABLE "weight_records"
ADD COLUMN "measurementSchedule" TEXT NOT NULL DEFAULT 'ROUTINE';

ALTER TABLE "weight_records"
ADD CONSTRAINT "weight_records_schedule_chk"
CHECK ("measurementSchedule" IN ('INITIAL', 'WEEKLY', 'MONTHLY', 'ROUTINE'));
