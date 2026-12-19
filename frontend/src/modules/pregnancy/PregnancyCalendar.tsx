import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import type {
  PregnancyCalendarEvent,
  PregnancyCalendarEventType,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';

interface PregnancyCalendarProps {
  events: PregnancyCalendarEvent[];
  asOfDate: string;
}

const EVENT_BADGE_STYLES: Record<PregnancyCalendarEventType, string> = {
  MATING: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]',
  PREGNANCY_CHECK: 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
  VET_EXAM: 'border-[#C4B5FD] bg-[#F5F3FF] text-[#5B21B6]',
  EXPECTED_DELIVERY: 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332]',
  OVERDUE_DELIVERY: 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]',
  PREGNANCY_LOSS: 'border-[#FDA4AF] bg-[#FFE4E6] text-[#9F1239]',
};

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toYmd(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function PregnancyCalendar({
  events,
  asOfDate,
}: PregnancyCalendarProps) {
  const { t } = useI18n();

  const initialMonth = useMemo(() => {
    const parsed = new Date(`${asOfDate}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      const now = new Date();
      return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
    }
    return { year: parsed.getUTCFullYear(), month: parsed.getUTCMonth() };
  }, [asOfDate]);

  const [cursor, setCursor] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState<string>(asOfDate);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, PregnancyCalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const monthTitle = useMemo(() => {
    const d = new Date(Date.UTC(cursor.year, cursor.month, 1));
    return d.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [cursor]);

  const gridCells = useMemo(() => {
    const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const daysInMonth = new Date(
      Date.UTC(cursor.year, cursor.month + 1, 0)
    ).getUTCDate();
    // Monday-first grid offset (0..6)
    const offset = (firstDay.getUTCDay() + 6) % 7;
    const cells: Array<{ date: string; dayNumber: number } | null> = [];
    for (let i = 0; i < offset; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        date: toYmd(cursor.year, cursor.month, d),
        dayNumber: d,
      });
    }
    return cells;
  }, [cursor]);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const nextDate = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return {
        year: nextDate.getUTCFullYear(),
        month: nextDate.getUTCMonth(),
      };
    });
  };

  const selectedEvents = eventsByDate.get(selectedDay) ?? [];

  return (
    <div className="space-y-4">
      {/* Toolbar & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(-1)}
            leftIcon={<ChevronLeft className="h-4 w-4" />}
          >
            {t.pregnancy.calendar.prevMonth}
          </Button>
          <span className="min-w-[150px] text-center text-sm font-bold text-[#132A1F]">
            {monthTitle}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => shiftMonth(1)}
            leftIcon={<ChevronRight className="h-4 w-4" />}
          >
            {t.pregnancy.calendar.nextMonth}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCursor(initialMonth);
              setSelectedDay(asOfDate);
            }}
          >
            {t.pregnancy.calendar.today}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(Object.keys(EVENT_BADGE_STYLES) as PregnancyCalendarEventType[]).map(
            (typeKey) => (
              <span
                key={typeKey}
                className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${EVENT_BADGE_STYLES[typeKey]}`}
              >
                {t.pregnancy.calendar.legend[typeKey]}
              </span>
            )
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Monthly Grid */}
        <div className="lg:col-span-2 overflow-hidden rounded-xl border border-[#DCE2D7] bg-white">
          <div className="grid grid-cols-7 border-b border-[#E2E6DC] bg-[#F6F7F4]">
            {WEEKDAY_LABELS.map((day) => (
              <div
                key={day}
                className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#54625A]"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#ECEFE8]">
            {gridCells.map((cell, idx) => {
              if (!cell) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[76px] bg-[#FAFBF9]"
                  />
                );
              }
              const dayEvents = eventsByDate.get(cell.date) ?? [];
              const isToday = cell.date === asOfDate;
              const isSelected = cell.date === selectedDay;

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedDay(cell.date)}
                  className={`flex min-h-[76px] flex-col items-stretch p-1.5 text-left transition-colors hover:bg-[#FAFBF9] ${
                    isSelected
                      ? 'bg-[#EEF7F0] ring-2 ring-inset ring-[#1B4332]'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold ${
                        isToday
                          ? 'bg-[#1B4332] text-white'
                          : 'text-[#3E4C43]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-semibold text-[#54625A]">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded border px-1 py-0.5 text-[10px] font-semibold ${EVENT_BADGE_STYLES[ev.type]}`}
                      >
                        {ev.tagNumber}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <div className="text-[10px] font-medium text-[#54625A]">
                        +{dayEvents.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4">
          <div className="mb-3 flex items-center gap-2 border-b border-[#E2E6DC] pb-2.5">
            <CalendarIcon
              className="h-4 w-4 text-[#2D6A4F]"
              aria-hidden="true"
            />
            <h3 className="text-sm font-bold text-[#132A1F]">
              {t.pregnancy.calendar.selectedDayTitle} {selectedDay}
            </h3>
          </div>

          {selectedEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64746A]">
              {t.pregnancy.calendar.noDayEvents}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {selectedEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-[#DCE2D7] bg-white p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${EVENT_BADGE_STYLES[ev.type]}`}
                    >
                      {t.pregnancy.calendar.legend[ev.type]}
                    </span>
                    <Link
                      to={`/goats/${ev.goatId}`}
                      className="font-mono font-bold text-[#1B4332] hover:underline"
                    >
                      {ev.tagNumber}
                    </Link>
                  </div>
                  <p className="mt-1.5 font-semibold text-[#132A1F]">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-[#54625A]">{ev.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
