import type { ModuleGroupKey, ModuleId, Permission } from '../types/common';

export interface NavModuleItem {
  id: ModuleId;
  path: string;
  group: ModuleGroupKey;
  iconName:
    | 'LayoutDashboard'
    | 'Tag'
    | 'HeartHandshake'
    | 'Baby'
    | 'Sparkles'
    | 'Stethoscope'
    | 'Syringe'
    | 'ShieldAlert'
    | 'Wheat'
    | 'Scale'
    | 'FileWarning'
    | 'Wallet'
    | 'BarChart3'
    | 'Settings';
  status: 'active_foundation' | 'architecture_ready';
  plannedEntities: string[];
  requiredPermission: Permission;
  mobilePrimary?: boolean;
}

export const MODULE_GROUPS: { key: ModuleGroupKey; order: number }[] = [
  { key: 'overview', order: 1 },
  { key: 'herd_reproduction', order: 2 },
  { key: 'veterinary', order: 3 },
  { key: 'nutrition_growth', order: 4 },
  { key: 'records_finance', order: 5 },
];

export const NAVIGATION_MODULES: NavModuleItem[] = [
  {
    id: 'dashboard',
    path: '/',
    group: 'overview',
    iconName: 'LayoutDashboard',
    status: 'active_foundation',
    plannedEntities: ['HerdStats', 'HealthStats', 'ReproductionStats', 'FinancialStats', 'Alerts'],
    requiredPermission: 'dashboard:read',
    mobilePrimary: true,
  },
  {
    id: 'goats',
    path: '/goats',
    group: 'herd_reproduction',
    iconName: 'Tag',
    status: 'active_foundation',
    plannedEntities: ['Goat', 'GoatPhoto', 'GoatIdSequence', 'Lineage'],
    requiredPermission: 'herd:read',
    mobilePrimary: true,
  },
  {
    id: 'breeding',
    path: '/breeding',
    group: 'herd_reproduction',
    iconName: 'HeartHandshake',
    status: 'active_foundation',
    plannedEntities: ['BreedingRecord'],
    requiredPermission: 'breeding:read',
  },
  {
    id: 'pregnancy',
    path: '/pregnancy',
    group: 'herd_reproduction',
    iconName: 'Sparkles',
    status: 'active_foundation',
    plannedEntities: ['PregnancyRecord'],
    requiredPermission: 'breeding:read',
  },
  {
    id: 'births',
    path: '/births',
    group: 'herd_reproduction',
    iconName: 'Baby',
    status: 'active_foundation',
    plannedEntities: ['BirthRecord', 'KidRecord'],
    requiredPermission: 'breeding:read',
  },
  {
    id: 'health',
    path: '/health',
    group: 'veterinary',
    iconName: 'Stethoscope',
    status: 'active_foundation',
    plannedEntities: ['HealthRecord', 'TreatmentRecord'],
    requiredPermission: 'health:read',
    mobilePrimary: true,
  },
  {
    id: 'vaccination',
    path: '/vaccination',
    group: 'veterinary',
    iconName: 'Syringe',
    status: 'active_foundation',
    plannedEntities: ['VaccinationRecord'],
    requiredPermission: 'health:read',
  },
  {
    id: 'deworming',
    path: '/deworming',
    group: 'veterinary',
    iconName: 'ShieldAlert',
    status: 'active_foundation',
    plannedEntities: ['DewormingRecord'],
    requiredPermission: 'health:read',
  },
  {
    id: 'feeding',
    path: '/feeding',
    group: 'nutrition_growth',
    iconName: 'Wheat',
    status: 'active_foundation',
    plannedEntities: ['FeedingRecord'],
    requiredPermission: 'herd:read',
  },
  {
    id: 'weight',
    path: '/weight',
    group: 'nutrition_growth',
    iconName: 'Scale',
    status: 'active_foundation',
    plannedEntities: ['WeightRecord'],
    requiredPermission: 'herd:read',
  },
  {
    id: 'deaths',
    path: '/deaths',
    group: 'records_finance',
    iconName: 'FileWarning',
    status: 'architecture_ready',
    plannedEntities: ['DeathRecord'],
    requiredPermission: 'herd:read',
  },
  {
    id: 'finance',
    path: '/finance',
    group: 'records_finance',
    iconName: 'Wallet',
    status: 'active_foundation',
    plannedEntities: ['FinancialTransaction'],
    requiredPermission: 'finance:read',
    mobilePrimary: true,
  },
  {
    id: 'reports',
    path: '/reports',
    group: 'records_finance',
    iconName: 'BarChart3',
    status: 'active_foundation',
    plannedEntities: ['HerdAnalytics', 'KiddingRateReport', 'ProfitLoss'],
    requiredPermission: 'reports:read',
  },
  {
    id: 'settings',
    path: '/settings',
    group: 'records_finance',
    iconName: 'Settings',
    status: 'active_foundation',
    plannedEntities: ['FarmSetting', 'User', 'UserSession', 'OfflineSyncSettings'],
    requiredPermission: 'settings:read',
  },
];
