import { useI18n } from '../../i18n';
import type { GoatStatusValue } from '../../types/goats';

const GOAT_STATUS_CLASSES: Record<
  GoatStatusValue,
  { bg: string; text: string; dot: string }
> = {
  ACTIVE: {
    bg: 'bg-[#E6F4EA] border-[#B7DFC3]',
    text: 'text-[#1B4332]',
    dot: 'bg-[#2D6A4F]',
  },
  PREGNANT: {
    bg: 'bg-[#FEF3C7] border-[#FDE68A]',
    text: 'text-[#92400E]',
    dot: 'bg-[#D97706]',
  },
  LACTATING: {
    bg: 'bg-[#E0F2FE] border-[#BAE6FD]',
    text: 'text-[#075985]',
    dot: 'bg-[#0284C7]',
  },
  SICK: {
    bg: 'bg-[#FFEDD5] border-[#FED7AA]',
    text: 'text-[#9A3412]',
    dot: 'bg-[#EA580C]',
  },
  QUARANTINE: {
    bg: 'bg-[#FEE2E2] border-[#FECACA]',
    text: 'text-[#991B1B]',
    dot: 'bg-[#DC2626]',
  },
  SOLD: {
    bg: 'bg-[#ECFDF5] border-[#A7F3D0]',
    text: 'text-[#065F46]',
    dot: 'bg-[#10B981]',
  },
  DECEASED: {
    bg: 'bg-[#F5F5F4] border-[#D6D3D1]',
    text: 'text-[#44403C]',
    dot: 'bg-[#57534E]',
  },
  MISSING: {
    bg: 'bg-[#FEF2F2] border-[#FCA5A5]',
    text: 'text-[#991B1B]',
    dot: 'bg-[#B91C1C]',
  },
  CULLED: {
    bg: 'bg-[#F3F4F6] border-[#E5E7EB]',
    text: 'text-[#374151]',
    dot: 'bg-[#6B7280]',
  },
};

export function GoatStatusBadge({ status }: { status: GoatStatusValue }) {
  const { t } = useI18n();
  const style = GOAT_STATUS_CLASSES[status] ?? GOAT_STATUS_CLASSES.ACTIVE;
  const label = t.goats.statusLabels[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
