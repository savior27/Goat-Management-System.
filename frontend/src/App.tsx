import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { NAVIGATION_MODULES } from './config/navigation';
import { AuthProvider } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import { I18nProvider } from './i18n';
import { LoginPage } from './modules/auth/LoginPage';
import { BirthsPage } from './modules/births/BirthsPage';
import { BreedingPage } from './modules/breeding/BreedingPage';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { FinancePage } from './modules/finance/FinancePage';
import { GoatProfilePage } from './modules/goats/GoatProfilePage';
import { GoatsPage } from './modules/goats/GoatsPage';
import { HealthPage } from './modules/health/HealthPage';
import { NotificationsPage } from './modules/notifications/NotificationsPage';
import { FeedingPage } from './modules/nutrition/FeedingPage';
import { WeightPage } from './modules/nutrition/WeightPage';
import { PregnancyPage } from './modules/pregnancy/PregnancyPage';
import { ReportsPage } from './modules/reports/ReportsPage';
import { SettingsPage } from './modules/settings/SettingsPage';
import { ModuleBlueprintPage } from './modules/shared/ModuleBlueprintPage';

export function App() {
  const blueprintModules = NAVIGATION_MODULES.filter(
    (m) =>
      m.id !== 'dashboard' &&
      m.id !== 'goats' &&
      m.id !== 'breeding' &&
      m.id !== 'pregnancy' &&
      m.id !== 'births' &&
      m.id !== 'health' &&
      m.id !== 'vaccination' &&
      m.id !== 'deworming' &&
      m.id !== 'feeding' &&
      m.id !== 'weight' &&
      m.id !== 'finance' &&
      m.id !== 'reports' &&
      m.id !== 'settings'
  );

  return (
    <I18nProvider>
      <NetworkProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/*"
                element={
                  <ProtectedRoute requiredPermission="dashboard:read">
                    <AppShell>
                      <Routes>
                        <Route path="/" element={<DashboardPage />} />
                        <Route
                          path="/goats"
                          element={
                            <ProtectedRoute requiredPermission="herd:read">
                              <GoatsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/goats/:id"
                          element={
                            <ProtectedRoute requiredPermission="herd:read">
                              <GoatProfilePage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/breeding"
                          element={
                            <ProtectedRoute requiredPermission="breeding:read">
                              <BreedingPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/pregnancy"
                          element={
                            <ProtectedRoute requiredPermission="breeding:read">
                              <PregnancyPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/births"
                          element={
                            <ProtectedRoute requiredPermission="breeding:read">
                              <BirthsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/health"
                          element={
                            <ProtectedRoute requiredPermission="health:read">
                              <HealthPage defaultTab="examinations" />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/vaccination"
                          element={
                            <ProtectedRoute requiredPermission="health:read">
                              <HealthPage defaultTab="vaccination" />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/deworming"
                          element={
                            <ProtectedRoute requiredPermission="health:read">
                              <HealthPage defaultTab="deworming" />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/feeding"
                          element={
                            <ProtectedRoute requiredPermission="herd:read">
                              <FeedingPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/weight"
                          element={
                            <ProtectedRoute requiredPermission="herd:read">
                              <WeightPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/finance"
                          element={
                            <ProtectedRoute requiredPermission="finance:read">
                              <FinancePage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/reports"
                          element={
                            <ProtectedRoute requiredPermission="reports:read">
                              <ReportsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/notifications"
                          element={
                            <ProtectedRoute requiredPermission="dashboard:read">
                              <NotificationsPage />
                            </ProtectedRoute>
                          }
                        />
                        <Route
                          path="/settings"
                          element={
                            <ProtectedRoute requiredPermission="settings:read">
                              <SettingsPage />
                            </ProtectedRoute>
                          }
                        />
                        {blueprintModules.map((mod) => (
                          <Route
                            key={mod.id}
                            path={mod.path}
                            element={
                              <ProtectedRoute
                                requiredPermission={mod.requiredPermission}
                              >
                                <ModuleBlueprintPage moduleItem={mod} />
                              </ProtectedRoute>
                            }
                          />
                        ))}
                        <Route path="*" element={<Navigate to="/" replace />} />
                      </Routes>
                    </AppShell>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </NetworkProvider>
    </I18nProvider>
  );
}

export default App;
