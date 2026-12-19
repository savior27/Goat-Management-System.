-- Task 12: Smart Farm Notifications, Per-User Read Status & Notification Preferences

CREATE TYPE "NotificationAlertType" AS ENUM (
  'EXPECTED_DELIVERY',
  'UPCOMING_VACCINATION',
  'UPCOMING_DEWORMING',
  'SCHEDULED_HEALTH_EXAM',
  'MISSED_TREATMENT_FOLLOWUP',
  'UNUSUAL_WEIGHT_LOSS',
  'SICK_GOAT',
  'PREGNANCY_COMPLICATION',
  'NEWBORN_MONITORING'
);

CREATE TYPE "NotificationStatus" AS ENUM ('ACTIVE', 'RESOLVED');

CREATE TABLE "farm_notifications" (
  "id" TEXT NOT NULL,
  "alertKey" TEXT NOT NULL,
  "alertType" "NotificationAlertType" NOT NULL,
  "priority" "ReminderPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "NotificationStatus" NOT NULL DEFAULT 'ACTIVE',
  "title" TEXT NOT NULL,
  "titleAm" TEXT,
  "message" TEXT NOT NULL,
  "messageAm" TEXT,
  "goatId" TEXT,
  "sourceTable" TEXT,
  "sourceRecordId" TEXT,
  "dueDate" DATE,
  "lastTriggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "resolvedById" TEXT,
  "resolutionNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "farm_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "farm_notifications_alertKey_key" ON "farm_notifications"("alertKey");
CREATE INDEX "farm_notifications_status_priority_lastTriggeredAt_idx"
  ON "farm_notifications"("status", "priority", "lastTriggeredAt");
CREATE INDEX "farm_notifications_alertType_status_idx"
  ON "farm_notifications"("alertType", "status");
CREATE INDEX "farm_notifications_goatId_status_idx"
  ON "farm_notifications"("goatId", "status");

ALTER TABLE "farm_notifications"
  ADD CONSTRAINT "farm_notifications_goatId_fkey"
  FOREIGN KEY ("goatId") REFERENCES "goats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "farm_notifications"
  ADD CONSTRAINT "farm_notifications_resolvedById_fkey"
  FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "notification_reads" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_reads_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notification_reads_notificationId_userId_key"
  ON "notification_reads"("notificationId", "userId");
CREATE INDEX "notification_reads_userId_readAt_idx"
  ON "notification_reads"("userId", "readAt");

ALTER TABLE "notification_reads"
  ADD CONSTRAINT "notification_reads_notificationId_fkey"
  FOREIGN KEY ("notificationId") REFERENCES "farm_notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_reads"
  ADD CONSTRAINT "notification_reads_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "notification_preferences" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "showOnDashboard" BOOLEAN NOT NULL DEFAULT true,
  "minPriority" "ReminderPriority" NOT NULL DEFAULT 'LOW',
  "deliveryLeadDays" INTEGER NOT NULL DEFAULT 14,
  "vaccinationLeadDays" INTEGER NOT NULL DEFAULT 7,
  "dewormingLeadDays" INTEGER NOT NULL DEFAULT 7,
  "healthExamLeadDays" INTEGER NOT NULL DEFAULT 7,
  "enableExpectedDelivery" BOOLEAN NOT NULL DEFAULT true,
  "enableUpcomingVaccination" BOOLEAN NOT NULL DEFAULT true,
  "enableUpcomingDeworming" BOOLEAN NOT NULL DEFAULT true,
  "enableScheduledHealthExam" BOOLEAN NOT NULL DEFAULT true,
  "enableMissedTreatmentFollowup" BOOLEAN NOT NULL DEFAULT true,
  "enableUnusualWeightLoss" BOOLEAN NOT NULL DEFAULT true,
  "enableSickGoat" BOOLEAN NOT NULL DEFAULT true,
  "enablePregnancyComplication" BOOLEAN NOT NULL DEFAULT true,
  "enableNewbornMonitoring" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notification_preferences_userId_key"
  ON "notification_preferences"("userId");

ALTER TABLE "notification_preferences"
  ADD CONSTRAINT "notification_preferences_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_preferences"
  ADD CONSTRAINT "notification_preferences_lead_days_chk"
  CHECK (
    "deliveryLeadDays" BETWEEN 1 AND 60
    AND "vaccinationLeadDays" BETWEEN 1 AND 60
    AND "dewormingLeadDays" BETWEEN 1 AND 60
    AND "healthExamLeadDays" BETWEEN 1 AND 60
  );
