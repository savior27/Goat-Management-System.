import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';
import { MODULE_GROUPS, NAVIGATION_MODULES } from '../../config/navigation';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ModuleIcon } from './ModuleIcon';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useI18n();
  const { hasPermission } = useAuth();

  const sidebarContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[#132A1F] text-[#E6ECE7]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D6A4F] ring-1 ring-white/15">
            <img
              src="/icons/icon-192.svg"
              alt="AGFMS logo"
              className="h-7 w-7"
            />
          </div>
          {(!collapsed || isMobileDrawer) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-wide text-white">
                {t.app.shortName}
              </p>
              <p className="truncate text-[11px] text-[#A8BFB0]">
                {t.app.locationBadge}
              </p>
            </div>
          )}
        </div>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t.common.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#C7D7CC] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              collapsed ? t.common.expandSidebar : t.common.collapseSidebar
            }
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-[#B8CABD] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Grouped 14-module navigation */}
      <nav
        aria-label="Primary livestock modules"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {MODULE_GROUPS.map((group) => {
          const items = NAVIGATION_MODULES.filter((m) => m.group === group.key);
          return (
            <div key={group.key}>
              {(!collapsed || isMobileDrawer) && (
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#8EA898]">
                  {t.navGroups[group.key]}
                </p>
              )}
              <ul className="space-y-1">
                {items.map((item) => {
                  const label = t.modules[item.id].title;
                  const allowed = hasPermission(item.requiredPermission);
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        onClick={isMobileDrawer ? onCloseMobile : undefined}
                        title={collapsed && !isMobileDrawer ? label : undefined}
                        className={({ isActive }) =>
                          `group flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-[#2D6A4F] text-white shadow-xs ring-1 ring-white/15'
                              : allowed
                                ? 'text-[#C8D8CD] hover:bg-white/8 hover:text-white'
                                : 'text-[#7F9889] hover:bg-white/5 hover:text-[#B4C8BB]'
                          } ${collapsed && !isMobileDrawer ? 'justify-center px-2' : ''}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <ModuleIcon
                              name={item.iconName}
                              className={`h-[18px] w-[18px] shrink-0 ${
                                isActive
                                  ? 'text-[#FDE68A]'
                                  : allowed
                                    ? 'text-[#9BB5A5] group-hover:text-white'
                                    : 'text-[#6A8475]'
                              }`}
                            />
                            {(!collapsed || isMobileDrawer) && (
                              <span className="flex-1 truncate">{label}</span>
                            )}
                            {(!collapsed || isMobileDrawer) && !allowed && (
                              <Lock
                                className="h-3.5 w-3.5 shrink-0 text-[#7F9889]"
                                aria-hidden="true"
                              />
                            )}
                            {(!collapsed || isMobileDrawer) &&
                              allowed &&
                              item.status === 'active_foundation' && (
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-[#40916C]"
                                  aria-hidden="true"
                                />
                              )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Footer platform tag */}
      {(!collapsed || isMobileDrawer) && (
        <div className="border-t border-white/10 px-4 py-3 text-[11px] text-[#9AB2A2]">
          <p className="font-medium text-[#D8E5DC] truncate">{t.app.fullName}</p>
          <p className="mt-0.5">{t.app.foundationTag}</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 print:hidden ${
          collapsed ? 'w-[76px]' : 'w-[272px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent(false)}</div>
      </aside>

      {/* Mobile & Tablet slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-[#0D1F17]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[286px] max-w-[85vw] shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
