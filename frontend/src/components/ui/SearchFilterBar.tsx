import { Search, X } from 'lucide-react';
import { Button } from './Button';

export interface FilterSelectOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  id: string;
  label: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
}

interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  filters?: FilterConfig[];
  onReset?: () => void;
  resetLabel?: string;
}

export function SearchFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filters = [],
  onReset,
  resetLabel = 'Reset',
}: SearchFilterBarProps) {
  const hasActiveFilters =
    searchValue.trim().length > 0 || filters.some((f) => f.value !== 'all');

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="relative flex-1 min-w-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64746A]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="w-full min-h-[40px] rounded-lg border border-[#D4DBD0] bg-white pl-9 pr-3 text-sm text-[#17211B] placeholder:text-[#7D8C83] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#D8F3DC]"
        />
      </div>

      {filters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          {filters.map((filter) => (
            <select
              key={filter.id}
              aria-label={filter.label}
              value={filter.value}
              onChange={(e) => filter.onChange(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[#D4DBD0] bg-white px-3 text-sm text-[#17211B] focus:border-[#2D6A4F] focus:outline-none focus:ring-2 focus:ring-[#D8F3DC]"
            >
              {filter.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ))}

          {hasActiveFilters && onReset && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              leftIcon={<X className="h-3.5 w-3.5" />}
            >
              {resetLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
