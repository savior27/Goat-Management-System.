import {
  Baby,
  BarChart3,
  FileWarning,
  HeartHandshake,
  LayoutDashboard,
  Scale,
  Settings,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Syringe,
  Tag,
  Wallet,
  Wheat,
} from 'lucide-react';
import type { NavModuleItem } from '../../config/navigation';

const ICON_MAP = {
  LayoutDashboard,
  Tag,
  HeartHandshake,
  Sparkles,
  Baby,
  Stethoscope,
  Syringe,
  ShieldAlert,
  Wheat,
  Scale,
  FileWarning,
  Wallet,
  BarChart3,
  Settings,
} as const;

export function ModuleIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: NavModuleItem['iconName'];
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
