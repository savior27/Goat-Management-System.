export type NotificationAlertTypeValue =
  | 'EXPECTED_DELIVERY'
  | 'UPCOMING_VACCINATION'
  | 'UPCOMING_DEWORMING'
  | 'SCHEDULED_HEALTH_EXAM'
  | 'MISSED_TREATMENT_FOLLOWUP'
  | 'UNUSUAL_WEIGHT_LOSS'
  | 'SICK_GOAT'
  | 'PREGNANCY_COMPLICATION'
  | 'NEWBORN_MONITORING';

export type NotificationPriorityValue = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type NotificationStatusValue = 'ACTIVE' | 'RESOLVED';

export interface NotificationPreferenceConfig {
  showOnDashboard: boolean;
  minPriority: NotificationPriorityValue;
  deliveryLeadDays: number;
  vaccinationLeadDays: number;
  dewormingLeadDays: number;
  healthExamLeadDays: number;
  enableExpectedDelivery: boolean;
  enableUpcomingVaccination: boolean;
  enableUpcomingDeworming: boolean;
  enableScheduledHealthExam: boolean;
  enableMissedTreatmentFollowup: boolean;
  enableUnusualWeightLoss: boolean;
  enableSickGoat: boolean;
  enablePregnancyComplication: boolean;
  enableNewbornMonitoring: boolean;
}

export interface NotificationItem {
  id: string;
  alertKey: string;
  alertType: NotificationAlertTypeValue;
  priority: NotificationPriorityValue;
  status: NotificationStatusValue;
  title: string;
  titleAm: string | null;
  message: string;
  messageAm: string | null;
  goatId: string | null;
  goatTagNumber: string | null;
  goatName: string | null;
  sourceTable: string | null;
  sourceRecordId: string | null;
  dueDate: string | null;
  lastTriggeredAt: string;
  createdAt: string;
  isRead: boolean;
  readAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolutionNotes: string | null;
}

export interface NotificationCenterResponse {
  asOfDate: string;
  permissions: {
    canResolve: boolean;
  };
  preferences: NotificationPreferenceConfig;
  summary: {
    totalActive: number;
    unreadActive: number;
    urgentActive: number;
    highActive: number;
    resolvedHistoryCount: number;
    byType: Record<NotificationAlertTypeValue, number>;
  };
  notifications: NotificationItem[];
}
