import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import type { Permission } from '../../types/common';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredPermission?: Permission;
}

export function ProtectedRoute({
  children,
  requiredPermission,
}: ProtectedRouteProps) {
  const { isAuthenticated, loading, user, hasPermission } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F4] p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E2E6DC] bg-white px-5 py-4 shadow-xs">
          <Lock className="h-5 w-5 animate-pulse text-[#2D6A4F]" aria-hidden="true" />
          <span className="text-sm font-medium text-[#132A1F]">
            {t.auth.verifyingSession}
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Card padding="lg">
          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEE2E2] text-[#991B1B]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-bold text-[#132A1F]">
              {t.auth.accessDeniedTitle}
            </h1>
            <p className="mt-1.5 text-sm text-[#54625A]">
              {t.auth.accessDeniedDesc}
            </p>
            <div className="mt-3 rounded-full border border-[#DCE2D7] bg-[#FAFBF9] px-3 py-1 text-xs font-semibold text-[#1B4332]">
              {t.roles[user.role]}
            </div>
            <div className="mt-6">
              <Link to="/">
                <Button variant="primary" size="md">
                  {t.auth.returnDashboard}
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
