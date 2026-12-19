import { Router } from 'express';

export const registryRouter = Router();

const AGFMS_MODULES = [
  { id: 'dashboard', order: 1, name: 'Dashboard', status: 'active' },
  { id: 'goats', order: 2, name: 'Goat Management', status: 'active' },
  { id: 'breeding', order: 3, name: 'Breeding Management', status: 'active' },
  { id: 'pregnancy', order: 4, name: 'Pregnancy Monitoring', status: 'active' },
  { id: 'births', order: 5, name: 'Birth Management', status: 'active' },
  { id: 'health', order: 6, name: 'Health Management', status: 'active' },
  { id: 'vaccination', order: 7, name: 'Vaccination', status: 'active' },
  { id: 'deworming', order: 8, name: 'Deworming', status: 'active' },
  { id: 'feeding', order: 9, name: 'Feeding Management', status: 'active' },
  { id: 'weight', order: 10, name: 'Weight Tracking', status: 'active' },
  { id: 'deaths', order: 11, name: 'Death Records', status: 'architecture_ready' },
  { id: 'finance', order: 12, name: 'Financial Management', status: 'active' },
  { id: 'reports', order: 13, name: 'Reports and Analytics', status: 'active' },
  { id: 'settings', order: 14, name: 'Settings', status: 'active_foundation' },
];

registryRouter.get('/', (_req, res) => {
  res.status(200).json({
    system: 'AGFMS',
    moduleCount: AGFMS_MODULES.length,
    modules: AGFMS_MODULES,
  });
});
