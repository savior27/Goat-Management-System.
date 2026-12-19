import { useI18n } from '../../i18n';
import type { LivestockStatus } from '../../types/common';

interface StatusBadgeProps {
  status: LivestockStatus;
  size?: 'sm' | 'md';
}

const STATUS_STYLES: Record<
  LivestockStatus,
  { bg: string; text: string; dot: string }
> = {
  healthy: {
    bg: 'bg-[#E6F4EA] border-[#B7DFC3]',
    text: 'text-[#1B4332]',
    dot: 'bg-[#2D6A4F]',
  },
  pregnant: {
    bg: 'bg-[#FEF3C7] border-[#FDE68A]',
    text: 'text-[#92400E]',
    dot: 'bg-[#D97706]',
  },
  lactating: {
    bg: 'bg-[#E0F2FE] border-[#BAE6FD]',
    text: 'text-[#075985]',
    dot: 'bg-[#0284C7]',
  },
  treatment: {
    bg: 'bg-[#FFEDD5] border-[#FED7AA]',
    text: 'text-[#9A3412]',
    dot: 'bg-[#EA580C]',
  },
  quarantine: {
    bg: 'bg-[#FEE2E2] border-[#FECACA]',
    text: 'text-[#991B1B]',
    dot: 'bg-[#DC2626]',
  },
  dry: {
    bg: 'bg-[#F3F4F6] border-[#E5E7EB]',
    text: 'text-[#374151]',
    dot: 'bg-[#6B7280]',
  },
  sold: {
    bg: 'bg-[#ECFDF5] border-[#A7F3D0]',
    text: 'text-[#065F46]',
    dot: 'bg-[#10B981]',
  },
  deceased: {
    bg: 'bg-[#F5F5F4] border-[#D6D3D1]',
    text: 'text-[#44403C]',
    dot: 'bg-[#57534E]',
  },
  scheduled: {
    bg: 'bg-[#EFF6FF] border-[#BFDBFE]',
    text: 'text-[#1E40AF]',
    dot: 'bg-[#3B82F6]',
  },
  overdue: {
    bg: 'bg-[#FEE2E2] border-[#FCA5A5]',
    text: 'text-[#991B1B]',
    dot: 'bg-[#B91C1C]',
  },
  pending_sync: {
    bg: 'bg-[#FEF3C7] border-[#FCD34D]',
    text: 'text-[#92400E]',
    dot: 'bg-[#D97706]',
  },
  synced: {
    bg: 'bg-[#EEF7F0] border-[#C5E3CB]',
    text: 'text-[#1B4332]',
    dot: 'bg-[#40916C]',
  },
};

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const { t } = useI18n();
  const styles = STATUS_STYLES[status];
  const label = t.statuses[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${
        size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${styles.bg} ${styles.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
