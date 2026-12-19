export type Language = 'en' | 'am';

export type UserRole = 'ADMIN' | 'MANAGER' | 'VETERINARIAN' | 'ATTENDANT';

export type Permission =
  | 'dashboard:read'
  | 'finance:read'
  | 'finance:write'
  | 'reports:read'
  | 'herd:read'
  | 'herd:write'
  | 'breeding:read'
  | 'breeding:write'
  | 'health:read'
  | 'health:write'
  | 'health:prescribe'
  | 'health:schedule'
  | 'feeding:write'
  | 'weight:write'
  | 'deaths:write'
  | 'notifications:resolve'
  | 'settings:read'
  | 'settings:write'
  | 'users:read'
  | 'users:manage'
  | 'sessions:manage_all';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  roleLabel?: string;
  preferredLang: Language;
  isActive?: boolean;
  permissions: Permission[];
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface SessionInfo {
  id: string;
  expiresAt: string;
  lastUsedAt?: string;
}

export interface StaffSessionItem {
  id: string;
  userId: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt: string | null;
  status: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
}

export type ModuleGroupKey =
  | 'overview'
  | 'herd_reproduction'
  | 'veterinary'
  | 'nutrition_growth'
  | 'records_finance';

export type ModuleId =
  | 'dashboard'
  | 'goats'
  | 'breeding'
  | 'pregnancy'
  | 'births'
  | 'health'
  | 'vaccination'
  | 'deworming'
  | 'feeding'
  | 'weight'
  | 'deaths'
  | 'finance'
  | 'reports'
  | 'settings';

export type LivestockStatus =
  | 'healthy'
  | 'pregnant'
  | 'lactating'
  | 'treatment'
  | 'quarantine'
  | 'dry'
  | 'sold'
  | 'deceased'
  | 'scheduled'
  | 'overdue'
  | 'pending_sync'
  | 'synced';

export interface HealthApiResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  timestamp: string;
  environment: string;
  backend?: {
    status: 'up';
    port: number;
    uptimeSeconds: number;
  };
  database: {
    status: 'connected' | 'disconnected' | 'unconfigured';
    message: string;
  };
  application?: {
    name: string;
    status: 'operational' | 'degraded';
    version: string;
  };
}

export interface HerdStats {
  totalGoats: number;
  adultFemales: number;
  adultMales: number;
  femaleKids: number;
  maleKids: number;
  pregnantGoats: number;
  nursingMothers: number;
  unknownDemographicsCount: number;
  soldCount: number;
  deceasedCount: number;
  kidAgeThresholdDays: number;
}

export interface HealthStats {
  sickGoats: number;
  goatsUnderTreatment: number;
  quarantinedGoats: number;
  vaccinationsDue: number;
  vaccinationsOverdue: number;
  dewormingsDue: number;
  dewormingsOverdue: number;
}

export interface ReproductionStats {
  expectedDeliveries: number;
  successfulBirths: number;
  totalLiveKidsBorn: number;
  stillbirths: number;
  pregnancyLosses: number;
}

export interface FinancialStats {
  currency: string;
  totalExpenses: number;
  totalIncome: number;
  veterinaryExpenses: number;
  feedingExpenses: number;
  netProfitOrLoss: number;
  netStatus: 'PROFIT' | 'LOSS' | 'BREAK_EVEN';
}

export interface UpcomingDeliveryAlert {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  expectedDate: string;
  daysUntil: number;
  fetusCount: number | null;
  confirmationMethod: string;
}

export interface OverdueVaccinationAlert {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  vaccineName: string;
  diseaseTarget: string;
  nextDueDate: string;
  daysOverdue: number;
}

export interface SickAnimalAlert {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  status: string;
  severity: string;
  diagnosis: string | null;
  symptomSummary: string;
  quarantineRequired: boolean;
  recordedAt: string;
}

export interface PregnancyComplicationAlert {
  id: string;
  sourceType: 'PREGNANCY_LOSS' | 'BIRTH_COMPLICATION';
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  eventDate: string;
  summary: string;
  stillbornCount: number;
}

export interface MissingHealthRecordAlert {
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  penName: string | null;
  acquisitionDate: string | null;
  status: string;
}

export interface DashboardAlerts {
  upcomingDeliveries: UpcomingDeliveryAlert[];
  overdueVaccinations: OverdueVaccinationAlert[];
  sickAnimals: SickAnimalAlert[];
  pregnancyComplications: PregnancyComplicationAlert[];
  missingHealthRecords: MissingHealthRecordAlert[];
  totals: {
    upcomingDeliveries: number;
    overdueVaccinations: number;
    sickAnimals: number;
    pregnancyComplications: number;
    missingHealthRecords: number;
    totalAlerts: number;
  };
}

export interface DashboardSummaryResponse {
  generatedAt: string;
  asOfDate: string;
  herd: HerdStats;
  health: HealthStats;
  reproduction: ReproductionStats;
  finance: FinancialStats | null;
  alerts: DashboardAlerts;
  permissions: {
    canViewFinance: boolean;
    canManageHealth: boolean;
    canManageUsers: boolean;
  };
}
