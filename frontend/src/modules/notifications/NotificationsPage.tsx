import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  MailOpen,
  RotateCcw,
  Settings2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  NotificationAlertTypeValue,
  NotificationCenterResponse,
  NotificationItem,
  NotificationPreferenceConfig,
  NotificationPriorityValue,
} from '../../types/notifications';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FormSelect, FormTextarea } from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';

type NotificationsTabKey = 'active' | 'history' | 'preferences';

const ALL_ALERT_TYPES: NotificationAlertTypeValue[] = [
  'EXPECTED_DELIVERY',
  'UPCOMING_VACCINATION',
  'UPCOMING_DEWORMING',
  'SCHEDULED_HEALTH_EXAM',
  'MISSED_TREATMENT_FOLLOWUP',
  'UNUSUAL_WEIGHT_LOSS',
  'SICK_GOAT',
  'PREGNANCY_COMPLICATION',
  'NEWBORN_MONITORING',
];

const PREF_FIELD_MAP: Record<
  NotificationAlertTypeValue,
  keyof NotificationPreferenceConfig
> = {
  EXPECTED_DELIVERY: 'enableExpectedDelivery',
  UPCOMING_VACCINATION: 'enableUpcomingVaccination',
  UPCOMING_DEWORMING: 'enableUpcomingDeworming',
  SCHEDULED_HEALTH_EXAM: 'enableScheduledHealthExam',
  MISSED_TREATMENT_FOLLOWUP: 'enableMissedTreatmentFollowup',
  UNUSUAL_WEIGHT_LOSS: 'enableUnusualWeightLoss',
  SICK_GOAT: 'enableSickGoat',
  PREGNANCY_COMPLICATION: 'enablePregnancyComplication',
  NEWBORN_MONITORING: 'enableNewbornMonitoring',
};

function PriorityBadge({
  priority,
  label,
}: {
  priority: NotificationPriorityValue;
  label: string;
}) {
  const styles =
    priority === 'URGENT'
      ? 'border-[#DC2626] bg-[#FEE2E2] text-[#991B1B]'
      : priority === 'HIGH'
        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
        : priority === 'MEDIUM'
          ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1E40AF]'
          : 'border-[#D1D5DB] bg-[#F3F4F6] text-[#374151]';

  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${styles}`}
    >
      {label}
    </span>
  );
}

export function NotificationsPage() {
  const { language, t } = useI18n();
  const [activeTab, setActiveTab] = useState<NotificationsTabKey>('active');
  const [data, setData] = useState<NotificationCenterResponse | null>(null);
  const [prefsDraft, setPrefsDraft] =
    useState<NotificationPreferenceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [readFilter, setReadFilter] = useState('ALL');

  // Resolve modal
  const [resolveTarget, setResolveTarget] = useState<NotificationItem | null>(
    null
  );
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [resolving, setResolving] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadCenter = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (typeFilter !== 'ALL') qs.set('alertType', typeFilter);
      if (priorityFilter !== 'ALL') qs.set('priority', priorityFilter);
      if (readFilter !== 'ALL') qs.set('readState', readFilter);
      const res = await apiRequest<NotificationCenterResponse>(
        `/notifications?${qs.toString()}`
      );
      setData(res);
      setPrefsDraft((prev) => prev ?? res.preferences);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load farm notifications.'
      );
    } finally {
      setLoading(false);
    }
  }, [typeFilter, priorityFilter, readFilter]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  const handleToggleRead = async (item: NotificationItem) => {
    setErrorMsg(null);
    try {
      await apiRequest(
        `/notifications/${item.id}/${item.isRead ? 'unread' : 'read'}`,
        { method: 'POST' }
      );
      await loadCenter();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to update read status.'
      );
    }
  };

  const handleMarkAllRead = async () => {
    setErrorMsg(null);
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      await loadCenter();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to mark notifications as read.'
      );
    }
  };

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setResolving(true);
    setErrorMsg(null);
    try {
      await apiRequest(`/notifications/${resolveTarget.id}/resolve`, {
        method: 'POST',
        body: { resolutionNotes: resolutionNotes.trim() || null },
      });
      setResolveTarget(null);
      setResolutionNotes('');
      setSuccessMsg('Alert marked as resolved and logged in notification history.');
      await loadCenter();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to resolve alert.'
      );
    } finally {
      setResolving(false);
    }
  };

  const handleReopen = async (item: NotificationItem) => {
    setErrorMsg(null);
    try {
      await apiRequest(`/notifications/${item.id}/reopen`, { method: 'POST' });
      await loadCenter();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to reopen alert.'
      );
    }
  };

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (!prefsDraft) return;
    setSavingPrefs(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiRequest<{ preferences: NotificationPreferenceConfig }>(
        '/notifications/preferences',
        {
          method: 'PUT',
          body: prefsDraft,
        }
      );
      setPrefsDraft(res.preferences);
      setSuccessMsg('Notification preferences saved.');
      await loadCenter();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to update notification preferences.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const activeItems = (data?.notifications ?? []).filter(
    (n) => n.status === 'ACTIVE'
  );
  const historyItems = (data?.notifications ?? []).filter(
    (n) => n.status === 'RESOLVED'
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.notifications.pageTitle}
        subtitle={t.notifications.pageSubtitle}
        actions={
          data && data.summary.unreadActive > 0 ? (
            <Button
              variant="outline"
              size="md"
              leftIcon={<CheckCheck className="h-4 w-4 text-[#2D6A4F]" />}
              onClick={() => void handleMarkAllRead()}
            >
              {t.notifications.markAllRead} ({data.summary.unreadActive})
            </Button>
          ) : undefined
        }
      />

      {/* Clinical Non-Diagnostic Safety Banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] px-4 py-3 text-xs text-[#1B4332]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]" />
        <p className="font-medium">{t.notifications.nonDiagnosticNote}</p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-xl border border-[#B7DFC3] bg-[#EEF7F0] px-4 py-3 text-xs font-medium text-[#1B4332]"
        >
          {successMsg}
        </div>
      )}

      {/* Summary KPIs */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              Active Alerts
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {data.summary.totalActive}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#92400E]">
              Unread Alerts
            </p>
            <p className="mt-1 text-2xl font-bold text-[#92400E]">
              {data.summary.unreadActive}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#991B1B]">
              Urgent / High Priority
            </p>
            <p className="mt-1 text-2xl font-bold text-[#991B1B]">
              {data.summary.urgentActive + data.summary.highActive}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
              Resolved History
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {data.summary.resolvedHistoryCount}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE2D7] pb-2">
        {(
          [
            {
              key: 'active',
              label: `${t.notifications.tabs.active} (${data?.summary.totalActive ?? 0})`,
              icon: Bell,
            },
            {
              key: 'history',
              label: `${t.notifications.tabs.history} (${data?.summary.resolvedHistoryCount ?? 0})`,
              icon: Clock,
            },
            {
              key: 'preferences',
              label: t.notifications.tabs.preferences,
              icon: Settings2,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1B4332] text-white'
                  : 'border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filters for Active & History */}
      {activeTab !== 'preferences' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by alert type"
            className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
          >
            <option value="ALL">All 9 Alert Categories</option>
            {ALL_ALERT_TYPES.map((typeKey) => (
              <option key={typeKey} value={typeKey}>
                {t.notifications.types[typeKey]}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">{t.notifications.priorities.URGENT}</option>
            <option value="HIGH">{t.notifications.priorities.HIGH}</option>
            <option value="MEDIUM">{t.notifications.priorities.MEDIUM}</option>
            <option value="LOW">{t.notifications.priorities.LOW}</option>
          </select>

          <select
            value={readFilter}
            onChange={(e) => setReadFilter(e.target.value)}
            aria-label="Filter by read status"
            className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
          >
            <option value="ALL">All Read / Unread</option>
            <option value="UNREAD">Unread Only</option>
            <option value="READ">Read Only</option>
          </select>
        </div>
      )}

      {loading && (
        <div className="h-48 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {/* Tab 1: Active Alerts */}
      {!loading && data && activeTab === 'active' && (
        <Card>
          <CardHeader title={t.notifications.tabs.active} />
          {activeItems.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6 text-[#2D6A4F]" />}
              title="No active alerts matching your filters."
            />
          ) : (
            <ul className="space-y-3">
              {activeItems.map((item) => {
                const displayTitle =
                  language === 'am' && item.titleAm ? item.titleAm : item.title;
                const displayMsg =
                  language === 'am' && item.messageAm
                    ? item.messageAm
                    : item.message;

                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      item.isRead
                        ? 'border-[#E2E6DC] bg-[#FAFBF9]'
                        : 'border-[#1B4332]/35 bg-white shadow-xs'
                    }`}
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span
                              className="inline-block h-2 w-2 rounded-full bg-[#D97706]"
                              title="Unread"
                            />
                          )}
                          <PriorityBadge
                            priority={item.priority}
                            label={t.notifications.priorities[item.priority]}
                          />
                          <span className="rounded-md border border-[#DCE2D7] bg-[#F6F7F4] px-2 py-0.5 text-[10px] font-semibold text-[#3E4C43]">
                            {t.notifications.types[item.alertType]}
                          </span>
                          {item.goatId && item.goatTagNumber && (
                            <Link
                              to={`/goats/${item.goatId}`}
                              className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1B4332] hover:underline"
                            >
                              {item.goatTagNumber}
                            </Link>
                          )}
                          {item.dueDate && (
                            <span className="text-[11px] text-[#64746A]">
                              Due/Event: {item.dueDate}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-[#132A1F]">
                          {displayTitle}
                        </p>
                        <p className="text-xs leading-relaxed text-[#54625A]">
                          {displayMsg}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleRead(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#3E4C43] hover:bg-[#F6F7F4]"
                        >
                          <MailOpen className="h-3.5 w-3.5" />
                          {item.isRead ? 'Mark Unread' : 'Mark Read'}
                        </button>
                        {data.permissions.canResolve && (
                          <button
                            type="button"
                            onClick={() => {
                              setResolveTarget(item);
                              setResolutionNotes('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#B7DFC3] bg-[#EEF7F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#1B4332] hover:bg-[#DCF0E2]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Resolve Alert
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {/* Tab 2: Notification History */}
      {!loading && data && activeTab === 'history' && (
        <Card>
          <CardHeader
            title={t.notifications.tabs.history}
            subtitle="Previously resolved or operationally completed farm notifications."
          />
          {historyItems.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-6 w-6" />}
              title="No resolved notification history yet."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Category / Priority</th>
                    <th className="px-4 py-3">Alert Summary</th>
                    <th className="px-4 py-3">Resolved By &amp; Date</th>
                    <th className="px-4 py-3">Resolution Notes</th>
                    {data.permissions.canResolve && (
                      <th className="px-4 py-3 text-right">Action</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {historyItems.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <PriorityBadge
                          priority={item.priority}
                          label={t.notifications.priorities[item.priority]}
                        />
                        <p className="mt-1 font-semibold text-[#132A1F]">
                          {t.notifications.types[item.alertType]}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        <p className="font-semibold text-[#132A1F]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#54625A]">
                          {item.message}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#54625A]">
                        <p className="font-medium">
                          {item.resolvedByName || 'System Auto-Cleared'}
                        </p>
                        <p className="text-[11px]">
                          {item.resolvedAt ? item.resolvedAt.slice(0, 10) : '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 max-w-xs text-[#54625A]">
                        {item.resolutionNotes || '—'}
                      </td>
                      {data.permissions.canResolve && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleReopen(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3E4C43] hover:bg-[#F6F7F4]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Reopen
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Preferences */}
      {!loading && prefsDraft && activeTab === 'preferences' && (
        <Card>
          <CardHeader
            title={t.notifications.tabs.preferences}
            subtitle="Customize alert lead-day windows, minimum priority threshold, and category toggles for your account."
          />
          <form
            onSubmit={(e) => void handleSavePreferences(e)}
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormSelect
                id="np-min-priority"
                label="Minimum Priority Level"
                value={prefsDraft.minPriority}
                onChange={(e) =>
                  setPrefsDraft({
                    ...prefsDraft,
                    minPriority: e.target.value as NotificationPriorityValue,
                  })
                }
              >
                <option value="LOW">LOW (All Alerts)</option>
                <option value="MEDIUM">MEDIUM &amp; Above</option>
                <option value="HIGH">HIGH &amp; URGENT Only</option>
                <option value="URGENT">URGENT Only</option>
              </FormSelect>

              <div>
                <label
                  htmlFor="np-deliv-days"
                  className="mb-1 block text-xs font-semibold text-[#132A1F]"
                >
                  Delivery Reminder Lead (Days)
                </label>
                <input
                  id="np-deliv-days"
                  type="number"
                  min={1}
                  max={60}
                  value={prefsDraft.deliveryLeadDays}
                  onChange={(e) =>
                    setPrefsDraft({
                      ...prefsDraft,
                      deliveryLeadDays: Number(e.target.value) || 14,
                    })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="np-vax-days"
                  className="mb-1 block text-xs font-semibold text-[#132A1F]"
                >
                  Vaccination Lead (Days)
                </label>
                <input
                  id="np-vax-days"
                  type="number"
                  min={1}
                  max={60}
                  value={prefsDraft.vaccinationLeadDays}
                  onChange={(e) =>
                    setPrefsDraft({
                      ...prefsDraft,
                      vaccinationLeadDays: Number(e.target.value) || 7,
                    })
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="np-dew-days"
                  className="mb-1 block text-xs font-semibold text-[#132A1F]"
                >
                  Deworming / Exam Lead (Days)
                </label>
                <input
                  id="np-dew-days"
                  type="number"
                  min={1}
                  max={60}
                  value={prefsDraft.dewormingLeadDays}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 7;
                    setPrefsDraft({
                      ...prefsDraft,
                      dewormingLeadDays: val,
                      healthExamLeadDays: val,
                    });
                  }}
                  className="min-h-[40px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-sm"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4 space-y-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#132A1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefsDraft.showOnDashboard}
                  onChange={(e) =>
                    setPrefsDraft({
                      ...prefsDraft,
                      showOnDashboard: e.target.checked,
                    })
                  }
                />
                <span>Display Smart Notifications feed on main Dashboard</span>
              </label>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 pt-2 border-t border-[#E2E6DC]">
                {ALL_ALERT_TYPES.map((typeKey) => {
                  const field = PREF_FIELD_MAP[typeKey];
                  const enabled = Boolean(prefsDraft[field]);
                  return (
                    <label
                      key={typeKey}
                      className="flex items-center gap-2 rounded-lg border border-[#DCE2D7] bg-white px-3 py-2 text-xs font-medium text-[#132A1F] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) =>
                          setPrefsDraft({
                            ...prefsDraft,
                            [field]: e.target.checked,
                          })
                        }
                      />
                      <span>{t.notifications.types[typeKey]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={savingPrefs}>
                Save Preferences
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Resolve Alert Modal */}
      {resolveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#132A1F]">
                <AlertTriangle className="h-4 w-4 text-[#2D6A4F]" />
                <span>Resolve Alert</span>
              </h2>
              <button
                type="button"
                onClick={() => setResolveTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleResolveSubmit(e)}
              className="space-y-4 p-5"
            >
              <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3 text-xs">
                <p className="font-bold text-[#132A1F]">
                  {resolveTarget.title}
                </p>
                <p className="mt-1 text-[#54625A]">{resolveTarget.message}</p>
              </div>

              <FormTextarea
                id="notif-resolve-notes"
                rows={3}
                label="Resolution Notes (Optional)"
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="e.g., Maternity pen prepared, veterinary re-exam completed, or booster scheduled."
              />

              <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
                <Button
                  variant="outline"
                  onClick={() => setResolveTarget(null)}
                  disabled={resolving}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={resolving}>
                  Mark Resolved
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
