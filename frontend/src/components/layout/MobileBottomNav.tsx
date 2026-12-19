import { NavLink } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { NAVIGATION_MODULES } from '../../config/navigation';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ModuleIcon } from './ModuleIcon';

interface MobileBottomNavProps {
  onOpenDrawer: () => void;
}

export function MobileBottomNav({ onOpenDrawer }: MobileBottomNavProps) {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const allowedPrimary = NAVIGATION_MODULES.filter(
    (m) => m.mobilePrimary && hasPermission(m.requiredPermission)
  );
  const fallbackModule = NAVIGATION_MODULES.find((m) => m.id === 'settings');
  const primaryItems =
    allowedPrimary.length < 4 && fallbackModule
      ? [...allowedPrimary, fallbackModule].slice(0, 4)
      : allowedPrimary.slice(0, 4);

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E6DC] bg-white/95 backdrop-blur-md lg:hidden print:hidden pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 gap-1 px-1.5 py-1.5">
        {primaryItems.map((item) => (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'bg-[#EEF7F0] text-[#1B4332] font-semibold'
                  : 'text-[#54625A] hover:bg-[#F6F7F4]'
              }`
            }
          >
            <ModuleIcon name={item.iconName} className="h-4 w-4" />
            <span className="max-w-full truncate">
              {t.modules[item.id].title}
            </span>
          </NavLink>
        ))}

        <button
          type="button"
          onClick={onOpenDrawer}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-medium text-[#54625A] hover:bg-[#F6F7F4] cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span className="truncate">{t.common.menu}</span>
        </button>
      </div>
    </nav>
  );
}
