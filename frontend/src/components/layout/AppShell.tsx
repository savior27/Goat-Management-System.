import { useState, type ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { NAVIGATION_MODULES } from '../../config/navigation';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { MobileBottomNav } from './MobileBottomNav';
import { Sidebar } from './Sidebar';
import { SyncStatusDrawer } from './SyncStatusDrawer';
import { Topbar } from './Topbar';

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {
    isOnline,
    apiReachable,
    pendingCount,
    conflictCount,
    setSyncDrawerOpen,
  } = useNetwork();
  const { t } = useI18n();
  const location = useLocation();

  const currentModule = NAVIGATION_MODULES.find((item) =>
    item.path === '/'
      ? location.pathname === '/'
      : location.pathname === item.path ||
        location.pathname.startsWith(`${item.path}/`)
  );
  const currentTitle = currentModule
    ? t.modules[currentModule.id].title
    : t.app.shortName;

  return (
    <div className="flex min-h-screen bg-[#F6F7F4] text-[#17211B]">
      <a
        href="#agfms-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1B4332] focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        {t.app.skipToContent}
      </a>

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        <Topbar
          currentTitle={currentTitle}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {(!isOnline || !apiReachable || pendingCount > 0 || conflictCount > 0) && (
          <div
            role="status"
            className="border-b border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs text-[#92400E] sm:px-6 print:hidden"
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5 sm:items-center">
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" aria-hidden="true" />
                <div>
                  <span className="font-semibold">
                    {!isOnline || !apiReachable
                      ? `${t.offlineBanner.title}: `
                      : 'Offline Sync Status: '}
                  </span>
                  <span>
                    {!isOnline || !apiReachable
                      ? t.offlineBanner.description
                      : `${pendingCount} pending record(s)${conflictCount > 0 ? `, ${conflictCount} conflict(s) needing review` : ''}.`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncDrawerOpen(true)}
                className="rounded-lg border border-[#D97706]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#FFFBEB] cursor-pointer"
              >
                Open Sync Center ({pendingCount + conflictCount})
              </button>
            </div>
          </div>
        )}

        <main
          id="agfms-main-content"
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:px-0 print:py-0"
        >
          {children}
        </main>
      </div>

      <MobileBottomNav onOpenDrawer={() => setMobileMenuOpen(true)} />
      <SyncStatusDrawer />
    </div>
  );
}
