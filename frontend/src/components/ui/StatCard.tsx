import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  meta?: string;
  icon: ReactNode;
  accent?: 'forest' | 'ochre' | 'sky' | 'neutral';
}

const ACCENT_MAP = {
  forest: 'bg-[#EEF7F0] text-[#1B4332] border-[#C5E3CB]',
  ochre: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  sky: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
  neutral: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
};

export function StatCard({
  label,
  value,
  meta,
  icon,
  accent = 'forest',
}: StatCardProps) {
  return (
    <div className="rounded-2xl border border-[#E2E6DC] bg-white p-4 shadow-[0_1px_2px_rgba(19,42,31,0.04)] transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6B60]">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[#132A1F]">
            {value}
          </p>
          {meta && (
            <p className="mt-1 text-xs text-[#64746A] line-clamp-2">{meta}</p>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${ACCENT_MAP[accent]}`}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
