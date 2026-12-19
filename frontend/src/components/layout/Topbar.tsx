import { Link } from 'react-router-dom';
import {
  Bell,
  Download,
  Globe,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { apiRequest } from '../../lib/apiClient';
import type { NotificationCenterResponse } from '../../types/notifications';

interface TopbarProps {
  currentTitle: string;
  onOpenMobileMenu: () => void;
}

export function Topbar({ currentTitle, onOpenMobileMenu }: TopbarProps) {
  const { language, setLanguage, t } = useI18n();
  const {
    isOnline,
    apiReachable,
    pendingCount,
    conflictCount,
    failedCount,
    isSyncing,
    canInstallPwa,
    installPwa,
    setSyncDrawerOpen,
    checkingHealth,
  } = useNetwork();
  const { user, isAuthenticated, signOut } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    apiRequest<NotificationCenterResponse>('/notifications?status=ACTIVE')
      .then((res) => {
        if (!cancelled) setUnreadCount(res.summary.unreadActive);
      })
      .catch(() => {
        // Ignore silent badge failures when offline
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentTitle]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E6DC] bg-white/95 backdrop-blur-sm print:hidden">
      <div className="flex min-h-[64px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: mobile menu trigger + active module label */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t.common.openMenu}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE2D7] bg-white text-[#132A1F] hover:bg-[#F6F7F4] lg:hidden cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#132A1F] sm:text-base">
              {currentTitle}
            </p>
            <p className="hidden truncate text-xs text-[#64746A] sm:block">
              {t.app.fullName}
            </p>
          </div>
        </div>

        {/* Right: connectivity, sync queue, language switcher, install & auth */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Online / Offline & Sync Pill */}
          <button
            type="button"
            onClick={() => setSyncDrawerOpen(true)}
            title={t.dashboard.recheckHealth}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              conflictCount > 0 || failedCount > 0
                ? 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]'
                : isOnline && apiReachable
                  ? 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332] hover:bg-[#DFF1E3]'
                  : 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {isOnline && apiReachable ? (
              <Wifi className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isSyncing
                ? 'Syncing...'
                : conflictCount > 0
                  ? 'Sync Conflict'
                  : isOnline && apiReachable
                    ? t.topbar.online
                    : t.topbar.offline}
            </span>
            {pendingCount > 0 && (
              <span className="ml-0.5 rounded-full bg-[#D97706] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {pendingCount}
              </span>
            )}
            {(conflictCount > 0 || failedCount > 0) && (
              <span className="ml-0.5 rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                {conflictCount + failedCount}
              </span>
            )}
            {(checkingHealth || isSyncing) && (
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
            )}
          </button>

          {/* Smart Notifications Bell */}
          {isAuthenticated && (
            <Link
              to="/notifications"
              title={t.notifications.navLabel}
              aria-label={`${t.notifications.navLabel} (${unreadCount} unread)`}
              className="relative inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-[#DCE2D7] bg-white px-2 text-[#132A1F] hover:bg-[#EEF7F0]"
            >
              <Bell className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="ml-1 rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          )}

          {/* Language Switcher: English / Amharic */}
          <div
            role="group"
            aria-label={t.topbar.languageLabel}
            className="inline-flex items-center rounded-xl border border-[#DCE2D7] bg-[#F6F7F4] p-0.5"
          >
            <Globe
              className="mx-1.5 hidden h-3.5 w-3.5 text-[#54625A] sm:block"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[30px] rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer ${
                language === 'en'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#54625A] hover:text-[#132A1F]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`min-h-[30px] rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer ${
                language === 'am'
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#54625A] hover:text-[#132A1F]'
              }`}
            >
              አማ
            </button>
          </div>

          {/* PWA Install button when browser supports prompt */}
          {canInstallPwa && (
            <button
              type="button"
              onClick={() => void installPwa()}
              className="hidden md:inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#B45309]/30 bg-[#FEF3C7] px-3 text-xs font-semibold text-[#92400E] hover:bg-[#FDE68A] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.topbar.installApp}</span>
            </button>
          )}

          {/* Staff auth status */}
          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <div className="hidden md:flex items-center gap-2 rounded-xl border border-[#D4E6D8] bg-[#EEF7F0] px-2.5 py-1">
                <span className="text-xs font-semibold text-[#132A1F]">
                  {user.fullName}
                </span>
                <span className="rounded-md bg-[#1B4332] px-1.5 py-0.5 text-[10px] font-semibold text-[#FDE68A]">
                  {t.roles[user.role]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                title={t.topbar.signOut}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DCE2D7] bg-white px-2.5 text-xs font-medium text-[#17211B] hover:bg-[#F6F7F4] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t.topbar.signOut}</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#DCE2D7] bg-white px-3 text-xs font-medium text-[#132A1F] hover:bg-[#F6F7F4]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
              <span className="hidden sm:inline">{t.topbar.signIn}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
