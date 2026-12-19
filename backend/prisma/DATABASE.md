# AGFMS PostgreSQL Database Architecture & Schema Documentation

The **Agaro Goat Farm Management System (AGFMS)** database is built on **PostgreSQL** with **Prisma ORM**. It is designed to scale cleanly across hundreds or thousands of animals while enforcing strict pedigree integrity, preserving full historical livestock records, and supporting offline-first mobile/tablet workflows.

---

## 1. Core Architectural Principles

1. **Non-Destructive Livestock History**: Goats are **never** permanently deleted when sold, culled, or deceased. Instead, status transitions (`SOLD`, `DECEASED`, `CULLED`, `MISSING`) and timestamps (`soldAt`, `deceasedAt`) preserve lineage, veterinary treatments, weight history, and financial attribution. Enforced via `ON DELETE RESTRICT` foreign keys and the PostgreSQL trigger `trg_prevent_goat_hard_delete`.
2. **Strict Ear-Tag Uniqueness**: Goat and kid identification numbers (`tagNumber`, `kidTagNumber`) are protected by both Prisma `@unique` indexes and PostgreSQL case-insensitive trimmed functional unique indexes (`UPPER(TRIM(...))`) plus non-blank `CHECK` constraints.
3. **Pedigree Integrity, Nursing History & Anti-Cycle Protection**:
   - Self-referencing `motherId` and `fatherId` on `goats` track biological lineage (allowing one mother to have many kids, one father to have many offspring, and unknown parents via `NULL`).
   - A separate self-referencing `fosterMotherId` column records cross-fostering or nursing mothers **without overwriting biological `motherId`**.
   - Database `CHECK` constraints block self-parenting (`motherId <> id`, `fatherId <> id`, `fosterMotherId <> id`), identical biological parents (`motherId <> fatherId`), and matching foster/father links (`fosterMotherId <> fatherId`).
   - PostgreSQL recursive trigger `trg_prevent_goat_lineage_cycle` traverses ancestor edges (`motherId` and `fatherId`) on every `INSERT` or `UPDATE` to reject multi-generation circular pedigrees (`A -> B -> C -> A`).
   - Application-level validation in `backend/src/db/goatTransactions.ts`, `goats.service.ts`, and `breeding/inbreeding.ts` validates sex compatibility, cycles inside `prisma.$transaction`, and close-relative inbreeding risks.
4. **Atomic Multi-Table Operations**: Birth registration (`recordBirthTransaction`), mortality (`recordDeathTransaction`), sales (`recordSaleTransaction`), registration (`registerGoatTransaction`), and pedigree updates (`updateGoatLineageTransaction`) execute inside PostgreSQL ACID transactions with audit trail entries in `audit_logs`.
5. **Safe Handling of Unknown Information**: Birth dates (`dateOfBirth` + `isBirthDateEstimated`), acquisition dates, initial weights, unknown parents (`motherId`/`fatherId`), and external sires (`sireExternalInfo`) accept `NULL` or explicit `UNKNOWN` enum values safely.

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ audit_logs : "records"
    users ||--o{ goat_photos : "uploads"
    users ||--o{ breeding_records : "logs"
    users ||--o{ pregnancy_records : "checks"
    users ||--o{ birth_records : "attends"
    users ||--o{ health_records : "diagnoses"
    users ||--o{ treatments : "administers"
    users ||--o{ vaccinations : "administers"
    users ||--o{ dewormings : "administers"
    users ||--o{ feeding_records : "logs"
    users ||--o{ weight_records : "weighs"
    users ||--o{ death_records : "records"
    users ||--o{ financial_transactions : "records"
    users ||--o{ reminders : "assigned_or_created"
    users ||--o{ user_sessions : "authenticates"

    goats ||--o{ goats : "mother / father"
    goats ||--o{ goat_photos : "has photos"
    goats ||--o{ breeding_records : "doe / sire"
    goats ||--o{ pregnancy_records : "gestation checks"
    goats ||--o{ birth_records : "mother / father"
    goats ||--o| kid_records : "origin kid"
    goats ||--o{ health_records : "clinical cases"
    goats ||--o{ treatments : "medications"
    goats ||--o{ vaccinations : "vaccines"
    goats ||--o{ dewormings : "parasite control"
    goats ||--o{ feeding_records : "individual feed"
    goats ||--o{ weight_records : "weights"
    goats ||--o| death_records : "mortality"
    goats ||--o{ financial_transactions : "sales / costs"
    goats ||--o{ reminders : "alerts"

    breeding_records ||--o{ pregnancy_records : "leads to"
    breeding_records ||--o{ birth_records : "results in"
    pregnancy_records ||--o| birth_records : "completes at"
    birth_records ||--o{ kid_records : "delivers"
    health_records ||--o{ treatments : "prescribes"
    treatments ||--o{ financial_transactions : "cost"
    vaccinations ||--o{ financial_transactions : "cost"
    dewormings ||--o{ financial_transactions : "cost"
    feeding_records ||--o{ financial_transactions : "cost"
```

---

## 3. Table Catalog (21 Tables)

### Herd & Pedigree
| Table (`@@map`) | Prisma Model | Purpose | Key Constraints & Relations |
| :--- | :--- | :--- | :--- |
| `goats` | `Goat` | Master animal registry (`tagNumber`, `name`, `sex`, `breed`, `dateOfBirth`, `acquisitionDate`, `acquisitionSource`, `acquisitionPriceEtb`, `initialWeightKg`, `status`, `penName`, `motherId`, `fatherId`, `fosterMotherId`, `notes`) | Unique normalized `tagNumber`; `CHECK` non-blank tag, non-negative weight/price, non-self & distinct parents (`motherId`, `fatherId`, `fosterMotherId`); recursive cycle trigger; delete protection trigger |
| `goat_id_sequences` | `GoatIdSequence` | Monotonic non-reusable `GOAT-XXXX` & `KID-XXXX` sequential ID generator | Locked with `FOR UPDATE` inside registration transactions (`lastValue` never decrements; keys `'GOAT'` and `'KID'`) |
| `goat_photos` | `GoatPhoto` | Animal photograph gallery & primary image metadata | FK `goatId -> goats.id` (`RESTRICT`), FK `uploadedById -> users.id` (`SET NULL`); binary image files stored on filesystem (`storageKey`), never PostgreSQL blobs |

### Reproduction & Kidding
| Table (`@@map`) | Prisma Model | Purpose | Key Constraints & Relations |
| :--- | :--- | :--- | :--- |
| `breeding_records` | `BreedingRecord` | Natural/AI/synchronized mating events, expected check/due dates, and inbreeding safety audit (`inbreedingRiskLevel`, `inbreedingWarningSummary`, `riskAcknowledged`, `riskOverrideReason`) | FK `doeId -> goats.id`, optional `sireId -> goats.id` (or `sireExternalInfo`); `CHECK (doeId <> sireId)` |
| `pregnancy_records` | `PregnancyRecord` | Pregnancy examinations, confirmations, pregnancy losses (`MISCARRIED`), veterinary exams (`isVetExam`, `examinerName`), complications (`complicationsObserved`, `complicationNotes`), and vet-adjusted expected kidding dates (`dueDateAdjustedReason`, `vetAdjustedAt`) | FK `goatId -> goats.id`, optional `breedingRecordId -> breeding_records.id`; `CHECK` non-negative fetus count; indexed on `complicationsObserved` |
| `birth_records` | `BirthRecord` | Kidding deliveries (`kiddingDate`, `kiddingTime`), delivery assistance, vet involvement (`vetInvolved`, `vetName`), mother post-delivery condition (`motherCondition`, `motherPostDeliveryCheckDone`, `motherInsufficientMilk`), live & stillborn litter counts | FK `motherId`, optional `fatherId`, optional unique `pregnancyRecordId`; `CHECK (live + stillborn = total)`; indexed on `motherInsufficientMilk` |
| `kid_records` | `KidRecord` | Individual newborn records (`kidTagNumber`, `photoUrl`, birth weight, `healthCondition`, `requiresMonitoring`, `nursingStatus`, optional separate `fosterMotherId`, colostrum, weaning) | Unique normalized `kidTagNumber`; optional 1:1 `kidGoatId -> goats.id`; optional `fosterMotherId -> goats.id` (never alters biological `motherId`); positive weight `CHECK`s |

### Veterinary & Biosecurity
| Table (`@@map`) | Prisma Model | Purpose | Key Constraints & Relations |
| :--- | :--- | :--- | :--- |
| `veterinary_protocols` | `VeterinaryProtocol` | Veterinarian-approved clinical treatment, vaccination, and deworming schedules & dosage protocols (`approvedDosageSpec`, `defaultRoute`, `defaultWithdrawalDays`, `scheduleIntervalDays`) | FK `approvedByVetId -> users.id` (`SET NULL`); indexed on `(category, isActive)` and `diseaseTarget` |
| `health_records` | `HealthRecord` | Clinical signs, diagnosis, temperature, quarantine flag, case lifecycle, and follow-up exams (`examinationType`, `parentHealthRecordId`, `followUpDate`, `followUpCompleted`, `treatmentOutcome`, `isVetExam`) | FK `goatId -> goats.id`, self-FK `parentHealthRecordId -> health_records.id`, FK `recordedById -> users.id` |
| `treatments` | `TreatmentRecord` | Medications, approved `protocolId`, dosage, route, `durationDays`, withdrawal period (`withdrawalUntil`), `outcome`, follow-up date, cost | FK `goatId -> goats.id`, optional `healthRecordId`, optional `protocolId -> veterinary_protocols.id` |
| `vaccinations` | `VaccinationRecord` | PPR, CCPP, Pasteurellosis, etc. doses, optional `protocolId` schedule link, batch numbers, booster due dates | FK `goatId -> goats.id`, optional `protocolId`, indexed on `nextDueDate` and `diseaseTarget` |
| `dewormings` | `DewormingRecord` | Anthelmintic dosing, optional `protocolId` schedule link, FAMACHA score (1–5), BCS, next schedule | `CHECK (famachaScore BETWEEN 1 AND 5)`, indexed on `nextDueDate` |

### Nutrition, Growth & Mortality
| Table (`@@map`) | Prisma Model | Purpose | Key Constraints & Relations |
| :--- | :--- | :--- | :--- |
| `feeding_records` | `FeedingRecord` | Daily forage, tree leaves, hay, concentrates, minerals, and clean water rations (`quantity`, `unit`, `quantityKg`, `totalCostEtb`) by individual goat or `penGroup` | `CHECK (goatId IS NOT NULL OR penGroup IS NOT NULL)`, `CHECK (quantityKg > 0)` |
| `weight_records` | `WeightRecord` | Periodic body weights (`INITIAL`, `WEEKLY`, `MONTHLY`, `ROUTINE`), BCS, measurement method | `CHECK (weightKg > 0)`, indexed on `(goatId, measuredAt)` |
| `death_records` | `DeathRecord` | Mortality date, cause category, necropsy findings, disposal, loss (ETB) | 1:1 unique `goatId -> goats.id` (`RESTRICT`) |

### Finance, Reminders & System Governance
| Table (`@@map`) | Prisma Model | Purpose | Key Constraints & Relations |
| :--- | :--- | :--- | :--- |
| `financial_transactions` | `FinancialTransaction` | ETB income, cash expense, and investment ledger (`classification`), optional receipt metadata (`receiptUrl`), unique source FKs & `idempotencyKey` preventing double counting | `CHECK (amountEtb > 0)`, unique source-event & goat purchase/sale indexes, indexed on `(transactionDate, type)` and `(classification, transactionDate)` |
| `reminders` | `Reminder` | Operational alerts (vaccinations, deworming, kidding, weaning, withdrawal) | Bilingual `title` / `titleAm`, indexed on `(status, dueDate)` and `(assignedToId, status)` |
| `farm_notifications` | `FarmNotification` | Smart farm alerts & notification history across 9 operational/clinical alert types (`alertKey` unique, `status`, `priority`, `resolvedById`, `resolutionNotes`) | Unique `alertKey`, indexed on `(status, priority, lastTriggeredAt)` |
| `notification_reads` | `NotificationRead` | Per-user read/unread state tracking for smart notifications | Unique `(notificationId, userId)` |
| `notification_preferences` | `NotificationPreference` | Per-user notification filters, lead-day thresholds, and category toggles | Unique `userId`, lead-day range `CHECK (1..60)` |
| `users` | `User` | Staff accounts (`ADMIN`, `MANAGER`, `VETERINARIAN`, `ATTENDANT`) | Unique `email`, scrypt `passwordHash`, `preferredLang` (`EN` / `AM`) |
| `user_sessions` | `UserSession` | Server-side revocable JWT sessions (`tokenId`, device agent, expiry, `revokedAt`) | FK `userId -> users.id` (`CASCADE`), indexed on `(userId, revokedAt)` and `expiresAt` |
| `farm_settings` | `FarmSetting` | Farm metadata, ETB/KG defaults, `gestationDays` (150), `weaningAgeDays` (90) | Singleton row (`id = 'primary'`) |
| `sync_queue_logs` | `SyncQueueLog` | Idempotent offline synchronization event log (`clientEventId` unique) | Tracks offline PWA queued mutations |
| `audit_logs` | `AuditLog` | Immutable audit log of critical livestock, financial, and auth actions | Indexed on `(entityType, createdAt)` and `(userId, createdAt)` |

---

## 4. Indexing Strategy for Scale

For herds scaling from hundreds to thousands of animals:
- **Pedigree & Herd Filtering**: B-tree indexes on `goats(status)`, `goats(sex)`, `goats(breed)`, `goats(penName)`, `goats(motherId)`, `goats(fatherId)`, `goats(fosterMotherId)`, `goats(dateOfBirth)`, and normalized `UPPER(TRIM("tagNumber"))`.
- **Time-Series & Schedules**: Composite indexes on `(goatId, measuredAt)` (`weight_records`), `(goatId, administeredDate)` and `nextDueDate` (`vaccinations`, `dewormings`), `(status, dueDate)` (`reminders`), and `(transactionDate, type)` (`financial_transactions`).

---

## 5. Migrations & Verification Commands

1. Ensure PostgreSQL credentials are configured in `backend/.env`:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/agfms?schema=public"
   ```
2. Create the database (first time only):
   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -c "CREATE DATABASE agfms;"
   ```
3. Apply versioned migrations:
   ```bash
   npm --workspace=backend run prisma:migrate:deploy
   ```
4. Seed development data (idempotent):
   ```bash
   npm --workspace=backend run prisma:seed
   ```
5. Inspect tables visually or verify migration status:
   ```bash
   npx --workspace=backend prisma migrate status
   npm --workspace=backend run prisma:studio
   ```
