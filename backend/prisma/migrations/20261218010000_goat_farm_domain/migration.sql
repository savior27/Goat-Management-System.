-- CreateEnum
CREATE TYPE "GoatSex" AS ENUM ('FEMALE', 'MALE', 'CASTRATED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AcquisitionSource" AS ENUM ('BORN_ON_FARM', 'PURCHASED', 'GIFT', 'EXCHANGE', 'GOVERNMENT_PROGRAM', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "GoatStatus" AS ENUM ('ACTIVE', 'PREGNANT', 'LACTATING', 'SICK', 'QUARANTINE', 'SOLD', 'DECEASED', 'MISSING', 'CULLED');

-- CreateEnum
CREATE TYPE "BreedingMethod" AS ENUM ('NATURAL', 'ARTIFICIAL_INSEMINATION', 'SYNCHRONIZED');

-- CreateEnum
CREATE TYPE "BreedingOutcome" AS ENUM ('PENDING', 'CONCEIVED', 'NOT_CONCEIVED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PregnancyCheckMethod" AS ENUM ('ULTRASOUND', 'PALPATION', 'BLOOD_TEST', 'OBSERVATION', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PregnancyStatus" AS ENUM ('SUSPECTED', 'CONFIRMED', 'NOT_PREGNANT', 'MISCARRIED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "BirthType" AS ENUM ('SINGLE', 'TWINS', 'TRIPLETS', 'QUADRUPLETS', 'OTHER');

-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('NORMAL', 'ASSISTED', 'CAESAREAN');

-- CreateEnum
CREATE TYPE "KidBirthStatus" AS ENUM ('ALIVE', 'STILLBORN', 'DIED_NEONATAL');

-- CreateEnum
CREATE TYPE "HealthSeverity" AS ENUM ('LOW', 'MODERATE', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "HealthCaseStatus" AS ENUM ('OPEN', 'UNDER_TREATMENT', 'RECOVERED', 'CHRONIC', 'FATAL');

-- CreateEnum
CREATE TYPE "AdministrationRoute" AS ENUM ('ORAL', 'INTRAMUSCULAR', 'SUBCUTANEOUS', 'TOPICAL', 'INTRAVENOUS', 'INTRAUTERINE', 'OTHER');

-- CreateEnum
CREATE TYPE "WeightMethod" AS ENUM ('DIGITAL_SCALE', 'SPRING_SCALE', 'HEART_GIRTH_TAPE', 'ESTIMATED');

-- CreateEnum
CREATE TYPE "DeathCauseCategory" AS ENUM ('DISEASE', 'PARASITE', 'PREDATOR', 'BIRTHING_COMPLICATION', 'ACCIDENT', 'NUTRITIONAL', 'AGE', 'UNKNOWN', 'OTHER');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "TransactionCategory" AS ENUM ('GOAT_SALE', 'MILK_SALE', 'MANURE_SALE', 'GOAT_PURCHASE', 'FEED', 'VETERINARY', 'VACCINE', 'DEWORMER', 'LABOR', 'EQUIPMENT', 'INFRASTRUCTURE', 'TRANSPORT', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY', 'CREDIT', 'OTHER');

-- CreateEnum
CREATE TYPE "ReminderCategory" AS ENUM ('VACCINATION', 'DEWORMING', 'PREGNANCY_CHECK', 'EXPECTED_KIDDING', 'WEANING', 'HEALTH_FOLLOWUP', 'WITHDRAWAL_END', 'FEED_RESTOCK', 'GENERAL');

-- CreateEnum
CREATE TYPE "ReminderPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "ReminderStatus" AS ENUM ('PENDING', 'COMPLETED', 'OVERDUE', 'DISMISSED');

-- AlterTable
ALTER TABLE "farm_settings" ADD COLUMN     "gestationDays" INTEGER NOT NULL DEFAULT 150,
ADD COLUMN     "reminderLeadDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "weaningAgeDays" INTEGER NOT NULL DEFAULT 90;

-- CreateTable
CREATE TABLE "goats" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "tagNumber" TEXT NOT NULL,
    "primaryPhotoUrl" TEXT,
    "sex" "GoatSex" NOT NULL DEFAULT 'UNKNOWN',
    "breed" TEXT NOT NULL DEFAULT 'Unknown',
    "dateOfBirth" DATE,
    "isBirthDateEstimated" BOOLEAN NOT NULL DEFAULT false,
    "acquisitionDate" DATE,
    "acquisitionSource" "AcquisitionSource" NOT NULL DEFAULT 'BORN_ON_FARM',
    "acquisitionSourceDetail" TEXT,
    "initialWeightKg" DECIMAL(6,2),
    "status" "GoatStatus" NOT NULL DEFAULT 'ACTIVE',
    "penName" TEXT,
    "motherId" TEXT,
    "fatherId" TEXT,
    "soldAt" DATE,
    "deceasedAt" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goat_photos" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "photoUrl" TEXT NOT NULL,
    "storageKey" TEXT,
    "caption" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "takenAt" TIMESTAMP(3),
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "goat_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "breeding_records" (
    "id" TEXT NOT NULL,
    "doeId" TEXT NOT NULL,
    "sireId" TEXT,
    "sireExternalInfo" TEXT,
    "breedingMethod" "BreedingMethod" NOT NULL DEFAULT 'NATURAL',
    "breedingDate" DATE NOT NULL,
    "breedingEndDate" DATE,
    "heatObservedAt" TIMESTAMP(3),
    "expectedCheckDate" DATE,
    "expectedDueDate" DATE,
    "outcome" "BreedingOutcome" NOT NULL DEFAULT 'PENDING',
    "recordedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "breeding_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pregnancy_records" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "breedingRecordId" TEXT,
    "checkDate" DATE NOT NULL,
    "confirmationMethod" "PregnancyCheckMethod" NOT NULL DEFAULT 'OBSERVATION',
    "status" "PregnancyStatus" NOT NULL DEFAULT 'SUSPECTED',
    "estimatedFetusCount" INTEGER,
    "expectedKiddingDate" DATE,
    "checkedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pregnancy_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "birth_records" (
    "id" TEXT NOT NULL,
    "motherId" TEXT NOT NULL,
    "fatherId" TEXT,
    "breedingRecordId" TEXT,
    "pregnancyRecordId" TEXT,
    "kiddingDate" DATE NOT NULL,
    "birthType" "BirthType" NOT NULL DEFAULT 'SINGLE',
    "deliveryType" "DeliveryType" NOT NULL DEFAULT 'NORMAL',
    "totalKidsBorn" INTEGER NOT NULL,
    "liveKidsCount" INTEGER NOT NULL,
    "stillbornCount" INTEGER NOT NULL DEFAULT 0,
    "attendedById" TEXT,
    "complications" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "birth_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kid_records" (
    "id" TEXT NOT NULL,
    "birthRecordId" TEXT NOT NULL,
    "kidTagNumber" TEXT NOT NULL,
    "kidGoatId" TEXT,
    "temporaryName" TEXT,
    "sex" "GoatSex" NOT NULL DEFAULT 'UNKNOWN',
    "birthWeightKg" DECIMAL(5,2),
    "birthStatus" "KidBirthStatus" NOT NULL DEFAULT 'ALIVE',
    "colostrumGiven" BOOLEAN NOT NULL DEFAULT false,
    "weaningDate" DATE,
    "weaningWeightKg" DECIMAL(6,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kid_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "health_records" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "symptomSummary" TEXT NOT NULL,
    "diagnosis" TEXT,
    "severity" "HealthSeverity" NOT NULL DEFAULT 'MODERATE',
    "temperatureC" DECIMAL(4,1),
    "quarantineRequired" BOOLEAN NOT NULL DEFAULT false,
    "status" "HealthCaseStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMP(3),
    "recordedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatments" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "healthRecordId" TEXT,
    "medicationName" TEXT NOT NULL,
    "activeIngredient" TEXT,
    "dosage" TEXT NOT NULL,
    "route" "AdministrationRoute" NOT NULL DEFAULT 'INTRAMUSCULAR',
    "frequency" TEXT,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "withdrawalDays" INTEGER,
    "withdrawalUntil" DATE,
    "costEtb" DECIMAL(12,2),
    "administeredById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "treatments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vaccinations" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "vaccineName" TEXT NOT NULL,
    "diseaseTarget" TEXT NOT NULL,
    "batchNumber" TEXT,
    "manufacturer" TEXT,
    "dosage" TEXT,
    "administeredDate" DATE NOT NULL,
    "nextDueDate" DATE,
    "campaignName" TEXT,
    "costEtb" DECIMAL(12,2),
    "administeredById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vaccinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dewormings" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "activeIngredient" TEXT,
    "parasiteTarget" TEXT,
    "dosage" TEXT NOT NULL,
    "famachaScore" INTEGER,
    "bodyConditionScore" DECIMAL(3,1),
    "administeredDate" DATE NOT NULL,
    "nextDueDate" DATE,
    "costEtb" DECIMAL(12,2),
    "administeredById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dewormings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feeding_records" (
    "id" TEXT NOT NULL,
    "goatId" TEXT,
    "penGroup" TEXT,
    "feedingDate" DATE NOT NULL,
    "feedType" TEXT NOT NULL,
    "forageSource" TEXT,
    "concentrateType" TEXT,
    "quantityKg" DECIMAL(8,2) NOT NULL,
    "unitCostEtb" DECIMAL(10,2),
    "totalCostEtb" DECIMAL(12,2),
    "recordedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feeding_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weight_records" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "measuredAt" DATE NOT NULL,
    "weightKg" DECIMAL(6,2) NOT NULL,
    "bodyConditionScore" DECIMAL(3,1),
    "measurementMethod" "WeightMethod" NOT NULL DEFAULT 'DIGITAL_SCALE',
    "recordedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "weight_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "death_records" (
    "id" TEXT NOT NULL,
    "goatId" TEXT NOT NULL,
    "deathDate" DATE NOT NULL,
    "causeCategory" "DeathCauseCategory" NOT NULL DEFAULT 'UNKNOWN',
    "causeDetail" TEXT,
    "necropsyPerformed" BOOLEAN NOT NULL DEFAULT false,
    "necropsyFindings" TEXT,
    "disposalMethod" TEXT,
    "estimatedLossEtb" DECIMAL(12,2),
    "recordedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "death_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_transactions" (
    "id" TEXT NOT NULL,
    "transactionDate" DATE NOT NULL,
    "type" "TransactionType" NOT NULL,
    "category" "TransactionCategory" NOT NULL,
    "amountEtb" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ETB',
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "referenceNumber" TEXT,
    "counterparty" TEXT,
    "goatId" TEXT,
    "treatmentId" TEXT,
    "vaccinationId" TEXT,
    "dewormingId" TEXT,
    "feedingRecordId" TEXT,
    "recordedById" TEXT,
    "description" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminders" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleAm" TEXT,
    "description" TEXT,
    "category" "ReminderCategory" NOT NULL DEFAULT 'GENERAL',
    "priority" "ReminderPriority" NOT NULL DEFAULT 'MEDIUM',
    "dueDate" DATE NOT NULL,
    "status" "ReminderStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "goatId" TEXT,
    "assignedToId" TEXT,
    "createdById" TEXT,
    "sourceTable" TEXT,
    "sourceRecordId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "goats_tagNumber_key" ON "goats"("tagNumber");

-- CreateIndex
CREATE INDEX "goats_status_idx" ON "goats"("status");

-- CreateIndex
CREATE INDEX "goats_sex_idx" ON "goats"("sex");

-- CreateIndex
CREATE INDEX "goats_breed_idx" ON "goats"("breed");

-- CreateIndex
CREATE INDEX "goats_penName_idx" ON "goats"("penName");

-- CreateIndex
CREATE INDEX "goats_motherId_idx" ON "goats"("motherId");

-- CreateIndex
CREATE INDEX "goats_fatherId_idx" ON "goats"("fatherId");

-- CreateIndex
CREATE INDEX "goats_dateOfBirth_idx" ON "goats"("dateOfBirth");

-- CreateIndex
CREATE INDEX "goats_createdAt_idx" ON "goats"("createdAt");

-- CreateIndex
CREATE INDEX "goat_photos_goatId_isPrimary_idx" ON "goat_photos"("goatId", "isPrimary");

-- CreateIndex
CREATE INDEX "goat_photos_goatId_createdAt_idx" ON "goat_photos"("goatId", "createdAt");

-- CreateIndex
CREATE INDEX "breeding_records_doeId_breedingDate_idx" ON "breeding_records"("doeId", "breedingDate");

-- CreateIndex
CREATE INDEX "breeding_records_sireId_breedingDate_idx" ON "breeding_records"("sireId", "breedingDate");

-- CreateIndex
CREATE INDEX "breeding_records_outcome_expectedDueDate_idx" ON "breeding_records"("outcome", "expectedDueDate");

-- CreateIndex
CREATE INDEX "pregnancy_records_goatId_checkDate_idx" ON "pregnancy_records"("goatId", "checkDate");

-- CreateIndex
CREATE INDEX "pregnancy_records_status_expectedKiddingDate_idx" ON "pregnancy_records"("status", "expectedKiddingDate");

-- CreateIndex
CREATE INDEX "pregnancy_records_breedingRecordId_idx" ON "pregnancy_records"("breedingRecordId");

-- CreateIndex
CREATE UNIQUE INDEX "birth_records_pregnancyRecordId_key" ON "birth_records"("pregnancyRecordId");

-- CreateIndex
CREATE INDEX "birth_records_motherId_kiddingDate_idx" ON "birth_records"("motherId", "kiddingDate");

-- CreateIndex
CREATE INDEX "birth_records_fatherId_kiddingDate_idx" ON "birth_records"("fatherId", "kiddingDate");

-- CreateIndex
CREATE INDEX "birth_records_kiddingDate_idx" ON "birth_records"("kiddingDate");

-- CreateIndex
CREATE UNIQUE INDEX "kid_records_kidTagNumber_key" ON "kid_records"("kidTagNumber");

-- CreateIndex
CREATE UNIQUE INDEX "kid_records_kidGoatId_key" ON "kid_records"("kidGoatId");

-- CreateIndex
CREATE INDEX "kid_records_birthRecordId_idx" ON "kid_records"("birthRecordId");

-- CreateIndex
CREATE INDEX "kid_records_birthStatus_idx" ON "kid_records"("birthStatus");

-- CreateIndex
CREATE INDEX "health_records_goatId_recordedAt_idx" ON "health_records"("goatId", "recordedAt");

-- CreateIndex
CREATE INDEX "health_records_status_severity_idx" ON "health_records"("status", "severity");

-- CreateIndex
CREATE INDEX "treatments_goatId_startDate_idx" ON "treatments"("goatId", "startDate");

-- CreateIndex
CREATE INDEX "treatments_healthRecordId_idx" ON "treatments"("healthRecordId");

-- CreateIndex
CREATE INDEX "treatments_withdrawalUntil_idx" ON "treatments"("withdrawalUntil");

-- CreateIndex
CREATE INDEX "vaccinations_goatId_administeredDate_idx" ON "vaccinations"("goatId", "administeredDate");

-- CreateIndex
CREATE INDEX "vaccinations_nextDueDate_idx" ON "vaccinations"("nextDueDate");

-- CreateIndex
CREATE INDEX "vaccinations_diseaseTarget_idx" ON "vaccinations"("diseaseTarget");

-- CreateIndex
CREATE INDEX "dewormings_goatId_administeredDate_idx" ON "dewormings"("goatId", "administeredDate");

-- CreateIndex
CREATE INDEX "dewormings_nextDueDate_idx" ON "dewormings"("nextDueDate");

-- CreateIndex
CREATE INDEX "feeding_records_feedingDate_idx" ON "feeding_records"("feedingDate");

-- CreateIndex
CREATE INDEX "feeding_records_goatId_feedingDate_idx" ON "feeding_records"("goatId", "feedingDate");

-- CreateIndex
CREATE INDEX "feeding_records_penGroup_feedingDate_idx" ON "feeding_records"("penGroup", "feedingDate");

-- CreateIndex
CREATE INDEX "weight_records_goatId_measuredAt_idx" ON "weight_records"("goatId", "measuredAt");

-- CreateIndex
CREATE INDEX "weight_records_measuredAt_idx" ON "weight_records"("measuredAt");

-- CreateIndex
CREATE UNIQUE INDEX "death_records_goatId_key" ON "death_records"("goatId");

-- CreateIndex
CREATE INDEX "death_records_deathDate_idx" ON "death_records"("deathDate");

-- CreateIndex
CREATE INDEX "death_records_causeCategory_idx" ON "death_records"("causeCategory");

-- CreateIndex
CREATE INDEX "financial_transactions_transactionDate_type_idx" ON "financial_transactions"("transactionDate", "type");

-- CreateIndex
CREATE INDEX "financial_transactions_category_transactionDate_idx" ON "financial_transactions"("category", "transactionDate");

-- CreateIndex
CREATE INDEX "financial_transactions_goatId_idx" ON "financial_transactions"("goatId");

-- CreateIndex
CREATE INDEX "reminders_status_dueDate_idx" ON "reminders"("status", "dueDate");

-- CreateIndex
CREATE INDEX "reminders_assignedToId_status_idx" ON "reminders"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "reminders_goatId_status_idx" ON "reminders"("goatId", "status");

-- CreateIndex
CREATE INDEX "reminders_category_dueDate_idx" ON "reminders"("category", "dueDate");

-- CreateIndex
CREATE INDEX "users_isActive_idx" ON "users"("isActive");

-- CreateIndex
CREATE INDEX "sync_queue_logs_deviceId_createdAt_idx" ON "sync_queue_logs"("deviceId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "goats" ADD CONSTRAINT "goats_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goats" ADD CONSTRAINT "goats_fatherId_fkey" FOREIGN KEY ("fatherId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goat_photos" ADD CONSTRAINT "goat_photos_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goat_photos" ADD CONSTRAINT "goat_photos_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeding_records" ADD CONSTRAINT "breeding_records_doeId_fkey" FOREIGN KEY ("doeId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeding_records" ADD CONSTRAINT "breeding_records_sireId_fkey" FOREIGN KEY ("sireId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "breeding_records" ADD CONSTRAINT "breeding_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_records" ADD CONSTRAINT "pregnancy_records_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_records" ADD CONSTRAINT "pregnancy_records_breedingRecordId_fkey" FOREIGN KEY ("breedingRecordId") REFERENCES "breeding_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_records" ADD CONSTRAINT "pregnancy_records_checkedById_fkey" FOREIGN KEY ("checkedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_records" ADD CONSTRAINT "birth_records_motherId_fkey" FOREIGN KEY ("motherId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_records" ADD CONSTRAINT "birth_records_fatherId_fkey" FOREIGN KEY ("fatherId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_records" ADD CONSTRAINT "birth_records_breedingRecordId_fkey" FOREIGN KEY ("breedingRecordId") REFERENCES "breeding_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_records" ADD CONSTRAINT "birth_records_pregnancyRecordId_fkey" FOREIGN KEY ("pregnancyRecordId") REFERENCES "pregnancy_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_records" ADD CONSTRAINT "birth_records_attendedById_fkey" FOREIGN KEY ("attendedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kid_records" ADD CONSTRAINT "kid_records_birthRecordId_fkey" FOREIGN KEY ("birthRecordId") REFERENCES "birth_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kid_records" ADD CONSTRAINT "kid_records_kidGoatId_fkey" FOREIGN KEY ("kidGoatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_records" ADD CONSTRAINT "health_records_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_records" ADD CONSTRAINT "health_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_healthRecordId_fkey" FOREIGN KEY ("healthRecordId") REFERENCES "health_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatments" ADD CONSTRAINT "treatments_administeredById_fkey" FOREIGN KEY ("administeredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccinations" ADD CONSTRAINT "vaccinations_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vaccinations" ADD CONSTRAINT "vaccinations_administeredById_fkey" FOREIGN KEY ("administeredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dewormings" ADD CONSTRAINT "dewormings_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dewormings" ADD CONSTRAINT "dewormings_administeredById_fkey" FOREIGN KEY ("administeredById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feeding_records" ADD CONSTRAINT "feeding_records_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feeding_records" ADD CONSTRAINT "feeding_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weight_records" ADD CONSTRAINT "weight_records_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weight_records" ADD CONSTRAINT "weight_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "death_records" ADD CONSTRAINT "death_records_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "death_records" ADD CONSTRAINT "death_records_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "treatments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_vaccinationId_fkey" FOREIGN KEY ("vaccinationId") REFERENCES "vaccinations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_dewormingId_fkey" FOREIGN KEY ("dewormingId") REFERENCES "dewormings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_feedingRecordId_fkey" FOREIGN KEY ("feedingRecordId") REFERENCES "feeding_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_goatId_fkey" FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================================================
-- PostgreSQL Domain Integrity Constraints, Normalized Unique Indexes & Triggers
-- ============================================================================

-- Case-insensitive trimmed uniqueness for goat and kid identification numbers
CREATE UNIQUE INDEX "goats_tag_number_normalized_uidx"
  ON "goats" (UPPER(TRIM("tagNumber")));

CREATE UNIQUE INDEX "kid_records_kid_tag_normalized_uidx"
  ON "kid_records" (UPPER(TRIM("kidTagNumber")));

-- Prevent blank tags, self-parenting, same-parent assignment, and negative weights
ALTER TABLE "goats"
  ADD CONSTRAINT "goats_tag_number_not_blank_chk" CHECK (LENGTH(TRIM("tagNumber")) > 0),
  ADD CONSTRAINT "goats_no_self_mother_chk" CHECK ("motherId" IS NULL OR "motherId" <> "id"),
  ADD CONSTRAINT "goats_no_self_father_chk" CHECK ("fatherId" IS NULL OR "fatherId" <> "id"),
  ADD CONSTRAINT "goats_distinct_parents_chk" CHECK ("motherId" IS NULL OR "fatherId" IS NULL OR "motherId" <> "fatherId"),
  ADD CONSTRAINT "goats_initial_weight_nonneg_chk" CHECK ("initialWeightKg" IS NULL OR "initialWeightKg" >= 0);

-- Prevent doe and sire from being the same animal in breeding and birth records
ALTER TABLE "breeding_records"
  ADD CONSTRAINT "breeding_records_distinct_parents_chk" CHECK ("sireId" IS NULL OR "doeId" <> "sireId");

ALTER TABLE "birth_records"
  ADD CONSTRAINT "birth_records_distinct_parents_chk" CHECK ("fatherId" IS NULL OR "motherId" <> "fatherId"),
  ADD CONSTRAINT "birth_records_counts_chk" CHECK (
    "totalKidsBorn" >= 1
    AND "liveKidsCount" >= 0
    AND "stillbornCount" >= 0
    AND ("liveKidsCount" + "stillbornCount") = "totalKidsBorn"
  );

ALTER TABLE "kid_records"
  ADD CONSTRAINT "kid_records_tag_not_blank_chk" CHECK (LENGTH(TRIM("kidTagNumber")) > 0),
  ADD CONSTRAINT "kid_records_birth_weight_pos_chk" CHECK ("birthWeightKg" IS NULL OR "birthWeightKg" > 0),
  ADD CONSTRAINT "kid_records_weaning_weight_pos_chk" CHECK ("weaningWeightKg" IS NULL OR "weaningWeightKg" > 0);

ALTER TABLE "dewormings"
  ADD CONSTRAINT "dewormings_famacha_range_chk" CHECK ("famachaScore" IS NULL OR ("famachaScore" >= 1 AND "famachaScore" <= 5));

ALTER TABLE "feeding_records"
  ADD CONSTRAINT "feeding_records_target_chk" CHECK ("goatId" IS NOT NULL OR ("penGroup" IS NOT NULL AND LENGTH(TRIM("penGroup")) > 0)),
  ADD CONSTRAINT "feeding_records_qty_pos_chk" CHECK ("quantityKg" > 0);

ALTER TABLE "weight_records"
  ADD CONSTRAINT "weight_records_weight_pos_chk" CHECK ("weightKg" > 0);

ALTER TABLE "financial_transactions"
  ADD CONSTRAINT "financial_transactions_amount_pos_chk" CHECK ("amountEtb" > 0);

-- Prevent circular family relationships across maternal and paternal lineage edges
CREATE OR REPLACE FUNCTION prevent_goat_lineage_cycle()
RETURNS TRIGGER AS $$
DECLARE
  cycle_found BOOLEAN := FALSE;
BEGIN
  IF NEW."motherId" IS NULL AND NEW."fatherId" IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW."motherId" = NEW."id" OR NEW."fatherId" = NEW."id" THEN
    RAISE EXCEPTION 'A goat (%) cannot be its own parent.', NEW."id"
      USING ERRCODE = '23514';
  END IF;

  IF NEW."motherId" IS NOT NULL AND NEW."fatherId" IS NOT NULL AND NEW."motherId" = NEW."fatherId" THEN
    RAISE EXCEPTION 'Mother and father cannot be the same goat (%).', NEW."motherId"
      USING ERRCODE = '23514';
  END IF;

  WITH RECURSIVE ancestors(goat_id, path) AS (
    SELECT g."id", ARRAY[NEW."id", g."id"]::TEXT[]
    FROM "goats" g
    WHERE g."id" IN (NEW."motherId", NEW."fatherId")

    UNION ALL

    SELECT p."id", a.path || p."id"
    FROM ancestors a
    JOIN "goats" cur ON cur."id" = a.goat_id
    JOIN "goats" p ON p."id" IN (cur."motherId", cur."fatherId")
    WHERE NOT (p."id" = ANY(a.path))
  )
  SELECT EXISTS (
    SELECT 1
    FROM ancestors a
    JOIN "goats" cur ON cur."id" = a.goat_id
    WHERE cur."motherId" = NEW."id" OR cur."fatherId" = NEW."id"
  ) INTO cycle_found;

  IF cycle_found THEN
    RAISE EXCEPTION 'Circular family relationship detected for goat %.', NEW."id"
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_goat_lineage_cycle
  BEFORE INSERT OR UPDATE OF "motherId", "fatherId" ON "goats"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_goat_lineage_cycle();

-- Preserve historical livestock records: prevent hard deletes on goats
CREATE OR REPLACE FUNCTION prevent_goat_hard_delete()
RETURNS TRIGGER AS $$
BEGIN
  IF current_setting('agfms.allow_goat_delete', true) = 'true' THEN
    RETURN OLD;
  END IF;

  RAISE EXCEPTION 'Goats cannot be permanently deleted (tag: %). Update status to SOLD, DECEASED, or CULLED instead.', OLD."tagNumber"
    USING ERRCODE = '23503';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prevent_goat_hard_delete
  BEFORE DELETE ON "goats"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_goat_hard_delete();
