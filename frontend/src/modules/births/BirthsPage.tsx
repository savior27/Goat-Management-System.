import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Baby,
  BellRing,
  CheckCircle2,
  HeartPulse,
  Milk,
  Plus,
  Stethoscope,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import { mergeBirthOverviewWithQueue } from '../../lib/offlineSyncEngine';
import type {
  BirthKidItem,
  BirthOverviewResponse,
  GoatParentRef,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { GoatAvatar } from '../goats/GoatAvatar';
import { RecordBirthModal } from './RecordBirthModal';
import { UpdateKidStatusModal } from './UpdateKidStatusModal';

type BirthTabKey = 'births' | 'kids' | 'alerts' | 'mothers';

function getHealthBadgeStyle(health: string): string {
  switch (health) {
    case 'HEALTHY':
      return 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332]';
    case 'WEAK':
    case 'HYPOTHERMIC':
    case 'INJURED':
      return 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]';
    default:
      return 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]';
  }
}

export function BirthsPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const { isOnline, queueMutation } = useNetwork();
  const canWrite = hasPermission('breeding:write');

  const [activeTab, setActiveTab] = useState<BirthTabKey>('births');
  const [overview, setOverview] = useState<BirthOverviewResponse | null>(null);
  const [does, setDoes] = useState<GoatParentRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const [recordOpen, setRecordOpen] = useState(false);
  const [editingKid, setEditingKid] = useState<BirthKidItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setOfflineNotice(null);
    try {
      const [birthsRes, parentsRes, queue] = await Promise.all([
        apiRequest<BirthOverviewResponse>('/births'),
        apiRequest<ParentOptionsResponse>('/goats/parent-options'),
        offlineDb.listSyncQueue(),
      ]);
      await Promise.all([
        offlineDb.saveBirthsSnapshot(birthsRes),
        offlineDb.saveParentOptionsSnapshot(parentsRes),
      ]);
      setDoes(parentsRes.does);
      setOverview(
        mergeBirthOverviewWithQueue(
          birthsRes,
          queue,
          parentsRes.does,
          parentsRes.bucks
        )
      );
    } catch (err) {
      const [cachedBirths, cachedParents, queue] = await Promise.all([
        offlineDb.getBirthsSnapshot(),
        offlineDb.getParentOptionsSnapshot(),
        offlineDb.listSyncQueue(),
      ]);
      const doeList = cachedParents?.does ?? [];
      const buckList = cachedParents?.bucks ?? [];
      if (doeList.length > 0) setDoes(doeList);

      const merged = mergeBirthOverviewWithQueue(
        cachedBirths?.data ?? null,
        queue,
        doeList,
        buckList
      );
      if (merged) {
        setOverview(merged);
        setOfflineNotice(
          cachedBirths
            ? `Showing offline birth records cached in IndexedDB (${new Date(cachedBirths.cachedAt).toLocaleString()}). New offline births sync automatically when connected.`
            : 'Showing locally queued offline birth records waiting to synchronize.'
        );
      } else {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load birth and newborn records.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onSynced = () => {
      void loadData();
    };
    window.addEventListener('agfms:sync-completed', onSynced);
    return () => window.removeEventListener('agfms:sync-completed', onSynced);
  }, [loadData]);

  const handleMarkMotherCheckDone = async (birthRecordId: string) => {
    setErrorMsg(null);
    const body = { motherPostDeliveryCheckDone: true };
    if (!isOnline) {
      await queueMutation({
        module: 'births',
        operation: 'BIRTH_POST_DELIVERY_UPDATE',
        action: 'UPDATE',
        targetEntityId: birthRecordId,
        payloadSummary: `Mark mother post-delivery check completed`,
        payload: body,
      });
      await loadData();
      return;
    }

    try {
      await apiRequest(`/births/${birthRecordId}`, {
        method: 'PATCH',
        body,
      });
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to update post-delivery check.'
      );
    }
  };

  const allKids: BirthKidItem[] = (overview?.births ?? []).flatMap(
    (b) => b.kids
  );

  const totalAlertCount =
    (overview?.alerts.mothersRequiringPostDeliveryCheck.length ?? 0) +
    (overview?.alerts.kidsRequiringMonitoring.length ?? 0) +
    (overview?.alerts.mothersWithInsufficientMilk.length ?? 0) +
    (overview?.alerts.weakNewbornKids.length ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.births.pageTitle}
        subtitle={t.births.pageSubtitle}
        actions={
          canWrite ? (
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setRecordOpen(true)}
            >
              {t.births.recordBirthButton}
            </Button>
          ) : undefined
        }
      />

      {offlineNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs font-medium text-[#92400E]"
        >
          {offlineNotice}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Herd Birth Statistics Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#54625A]">
              {t.births.stats.totalBirths}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.totalBirthEvents}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2D6A4F]">
              {t.births.stats.successfulBirths}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.successfulBirths}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#54625A]">
              {t.births.stats.liveKids}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {overview.stats.liveKidsBorn}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
              {t.births.stats.stillbirths}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#991B1B]">
              {overview.stats.stillbirths}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#54625A]">
              {t.births.stats.twinsAndMultiples}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.twinBirths + overview.stats.multipleBirths}
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE2D7] pb-2">
        {(
          [
            {
              key: 'births',
              label: t.births.tabs.births,
              icon: Baby,
              badge: overview?.births.length ?? 0,
            },
            {
              key: 'kids',
              label: t.births.tabs.kids,
              icon: Activity,
              badge: allKids.length,
            },
            {
              key: 'alerts',
              label: t.births.tabs.alerts,
              icon: BellRing,
              badge: totalAlertCount,
            },
            {
              key: 'mothers',
              label: t.births.tabs.mothers,
              icon: Users,
              badge: overview?.motherSummaries.length ?? 0,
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
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-[#EEF7F0] text-[#1B4332]'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {/* Tab 1: Birth Records */}
      {!loading && overview && activeTab === 'births' && (
        <div className="space-y-4">
          {overview.births.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Baby className="h-6 w-6" />}
                title={t.goats.profile.emptyTab}
              />
            </Card>
          ) : (
            overview.births.map((birth) => (
              <Card key={birth.id}>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ECEFE8] pb-4">
                  <div className="flex items-start gap-3">
                    <Link to={`/goats/${birth.motherId}`}>
                      <GoatAvatar
                        photoUrl={birth.motherPhotoUrl}
                        name={birth.motherName}
                        tagNumber={birth.motherTagNumber}
                        size="md"
                      />
                    </Link>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/goats/${birth.motherId}`}
                          className="rounded border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F] hover:underline"
                        >
                          {birth.motherTagNumber}
                        </Link>
                        {birth.motherName && (
                          <span className="text-sm font-bold text-[#132A1F]">
                            {birth.motherName}
                          </span>
                        )}
                        <span className="rounded-full border border-[#DCE2D7] bg-[#F6F7F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#3E4C43]">
                          {birth.birthType} • {birth.deliveryType}
                        </span>
                        {birth.vetInvolved && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6]">
                            <Stethoscope className="h-3 w-3" />
                            {birth.vetName || 'Vet Assisted'}
                          </span>
                        )}
                        {birth.motherInsufficientMilk && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                            <Milk className="h-3 w-3" />
                            Insufficient Milk
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#54625A]">
                        Date: <strong>{birth.kiddingDate}</strong>
                        {birth.kiddingTime ? ` at ${birth.kiddingTime}` : ''} •
                        Live: <strong>{birth.liveKidsCount}</strong> / Total:{' '}
                        <strong>{birth.totalKidsBorn}</strong>
                        {birth.stillbornCount > 0
                          ? ` • Stillborn: ${birth.stillbornCount}`
                          : ''}
                        {birth.fatherTagNumber
                          ? ` • Sire: ${birth.fatherTagNumber}`
                          : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-[#3E4C43]">
                        Mother Condition:{' '}
                        <strong>{birth.motherCondition}</strong>
                        {birth.assistanceProvided
                          ? ` • Assistance: ${birth.assistanceProvided}`
                          : ''}
                      </p>
                      {birth.complications && (
                        <p className="mt-1 text-xs font-semibold text-[#991B1B]">
                          Complications: {birth.complications}
                        </p>
                      )}
                    </div>
                  </div>

                  {canWrite && !birth.motherPostDeliveryCheckDone && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => void handleMarkMotherCheckDone(birth.id)}
                    >
                      {t.births.alerts.markCheckDoneButton}
                    </Button>
                  )}
                </div>

                {/* Individual Kids in this Litter */}
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {birth.kids.map((kid) => (
                    <div
                      key={kid.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        kid.birthStatus === 'STILLBORN'
                          ? 'border-[#FECACA] bg-[#FEF2F2]/70'
                          : 'border-[#DCE2D7] bg-[#FAFBF9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <GoatAvatar
                            photoUrl={kid.photoUrl}
                            name={kid.name}
                            tagNumber={kid.kidTagNumber}
                            size="sm"
                          />
                          <div>
                            {kid.kidGoatId ? (
                              <Link
                                to={`/goats/${kid.kidGoatId}`}
                                className="font-mono font-bold text-[#1B4332] hover:underline"
                              >
                                {kid.kidTagNumber}
                              </Link>
                            ) : (
                              <span className="font-mono font-bold text-[#991B1B]">
                                {kid.kidTagNumber}
                              </span>
                            )}
                            <p className="font-semibold text-[#132A1F]">
                              {kid.name || kid.kidTagNumber} ({kid.sex})
                            </p>
                          </div>
                        </div>

                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            kid.birthStatus === 'ALIVE'
                              ? getHealthBadgeStyle(kid.healthCondition)
                              : 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {kid.birthStatus === 'ALIVE'
                            ? kid.healthCondition
                            : kid.birthStatus}
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1 text-[11px] text-[#54625A]">
                        <p>
                          Weight:{' '}
                          <strong>
                            {kid.birthWeightKg !== null
                              ? `${kid.birthWeightKg} kg`
                              : '—'}
                          </strong>{' '}
                          • Nursing: <strong>{kid.nursingStatus}</strong>
                        </p>
                        {kid.fosterMotherTagNumber && (
                          <p className="font-semibold text-[#92400E]">
                            Foster Mother: {kid.fosterMotherTagNumber} (Bio Dam:{' '}
                            {kid.biologicalMotherTagNumber})
                          </p>
                        )}
                      </div>

                      {canWrite && kid.birthStatus === 'ALIVE' && (
                        <div className="mt-2.5 flex justify-end border-t border-[#ECEFE8] pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingKid(kid)}
                          >
                            {t.births.alerts.assignFosterButton}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Newborn Kid Registry */}
      {!loading && overview && activeTab === 'kids' && (
        <Card>
          <CardHeader title={t.births.tabs.kids} />
          {allKids.length === 0 ? (
            <EmptyState
              icon={<Baby className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Kid ID</th>
                    <th className="px-4 py-3">Sex / Weight</th>
                    <th className="px-4 py-3">Biological Parents</th>
                    <th className="px-4 py-3">Outcome & Health</th>
                    <th className="px-4 py-3">Nursing / Foster</th>
                    {canWrite && <th className="px-4 py-3">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {allKids.map((kid) => (
                    <tr key={kid.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <GoatAvatar
                            photoUrl={kid.photoUrl}
                            name={kid.name}
                            tagNumber={kid.kidTagNumber}
                            size="sm"
                          />
                          <div>
                            {kid.kidGoatId ? (
                              <Link
                                to={`/goats/${kid.kidGoatId}`}
                                className="font-mono font-bold text-[#1B4332] hover:underline"
                              >
                                {kid.kidTagNumber}
                              </Link>
                            ) : (
                              <span className="font-mono font-bold text-[#991B1B]">
                                {kid.kidTagNumber}
                              </span>
                            )}
                            <p className="text-[11px] text-[#54625A]">
                              {kid.kiddingDate}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{kid.sex}</p>
                        <p className="text-[11px] text-[#54625A]">
                          {kid.birthWeightKg !== null
                            ? `${kid.birthWeightKg} kg`
                            : '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${kid.biologicalMotherId}`}
                          className="font-mono font-semibold text-[#1B4332] hover:underline"
                        >
                          Dam: {kid.biologicalMotherTagNumber}
                        </Link>
                        {kid.fatherTagNumber && (
                          <p className="font-mono text-[11px] text-[#54625A]">
                            Sire: {kid.fatherTagNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            kid.birthStatus === 'ALIVE'
                              ? getHealthBadgeStyle(kid.healthCondition)
                              : 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {kid.birthStatus} • {kid.healthCondition}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{kid.nursingStatus}</p>
                        {kid.fosterMotherTagNumber && (
                          <p className="text-[11px] font-semibold text-[#92400E]">
                            Foster: {kid.fosterMotherTagNumber}
                          </p>
                        )}
                      </td>
                      {canWrite && (
                        <td className="px-4 py-3">
                          {kid.birthStatus === 'ALIVE' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditingKid(kid)}
                            >
                              {t.goats.editGoat}
                            </Button>
                          )}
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

      {/* Tab 3: All 4 Post-Delivery & Newborn Alerts */}
      {!loading && overview && activeTab === 'alerts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Mothers Requiring Post-Delivery Checks */}
          <Card>
            <CardHeader title={t.births.alerts.postDeliveryTitle} />
            {overview.alerts.mothersRequiringPostDeliveryCheck.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title={t.births.alerts.postDeliveryEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.mothersRequiringPostDeliveryCheck.map(
                  (al) => (
                    <div
                      key={al.birthRecordId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs"
                    >
                      <div>
                        <Link
                          to={`/goats/${al.motherId}`}
                          className="font-mono font-bold text-[#78350F] hover:underline"
                        >
                          {al.tagNumber}
                        </Link>
                        {al.name ? ` (${al.name})` : ''}
                        <p className="mt-0.5 text-[11px] text-[#92400E]">
                          {al.kiddingDate} • {al.reason}
                        </p>
                      </div>
                      {canWrite && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            void handleMarkMotherCheckDone(al.birthRecordId)
                          }
                        >
                          {t.births.alerts.markCheckDoneButton}
                        </Button>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </Card>

          {/* 2. Mothers With Insufficient Milk */}
          <Card>
            <CardHeader title={t.births.alerts.insufficientMilkTitle} />
            {overview.alerts.mothersWithInsufficientMilk.length === 0 ? (
              <EmptyState
                icon={<Milk className="h-5 w-5" />}
                title={t.births.alerts.insufficientMilkEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.mothersWithInsufficientMilk.map((m) => (
                  <div
                    key={m.birthRecordId}
                    className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs"
                  >
                    <Link
                      to={`/goats/${m.motherId}`}
                      className="font-mono font-bold text-[#991B1B] hover:underline"
                    >
                      {m.tagNumber}
                      {m.name ? ` — ${m.name}` : ''}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-[#7F1D1D]">
                      Delivered {m.kiddingDate} • Live kids: {m.liveKidsCount} •{' '}
                      Without foster doe:{' '}
                      <strong>{m.kidsWithoutFosterCount}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 3. Kids Requiring Additional Monitoring */}
          <Card>
            <CardHeader title={t.births.alerts.kidsMonitoringTitle} />
            {overview.alerts.kidsRequiringMonitoring.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title={t.births.alerts.kidsMonitoringEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.kidsRequiringMonitoring.map((k) => {
                  const fullKid = allKids.find((x) => x.id === k.kidRecordId);
                  return (
                    <div
                      key={k.kidRecordId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#9A3412]">
                          {k.kidTagNumber}
                        </span>
                        <span className="ml-1.5 text-[#7C2D12]">
                          (Dam: {k.motherTagNumber})
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#9A3412]">
                          {k.reason}
                        </p>
                      </div>
                      {canWrite && fullKid && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingKid(fullKid)}
                        >
                          {t.births.alerts.assignFosterButton}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* 4. Weak Newborn Kids */}
          <Card>
            <CardHeader title={t.births.alerts.weakKidsTitle} />
            {overview.alerts.weakNewbornKids.length === 0 ? (
              <EmptyState
                icon={<HeartPulse className="h-5 w-5" />}
                title={t.births.alerts.weakKidsEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.weakNewbornKids.map((wk) => {
                  const fullKid = allKids.find((x) => x.id === wk.kidRecordId);
                  return (
                    <div
                      key={wk.kidRecordId}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs"
                    >
                      <div>
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[#991B1B]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {wk.kidTagNumber}
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#7F1D1D]">
                          {wk.reason} • Dam: {wk.motherTagNumber}
                        </p>
                      </div>
                      {canWrite && fullKid && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingKid(fullKid)}
                        >
                          {t.births.alerts.assignFosterButton}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 4: Mother Cumulative Reproductive Summaries */}
      {!loading && overview && activeTab === 'mothers' && (
        <Card>
          <CardHeader title={t.births.tabs.mothers} />
          {overview.motherSummaries.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Mother</th>
                    <th className="px-4 py-3">Birth Events</th>
                    <th className="px-4 py-3">Successful Births</th>
                    <th className="px-4 py-3">Total Offspring</th>
                    <th className="px-4 py-3">Live Kids</th>
                    <th className="px-4 py-3">Stillbirths</th>
                    <th className="px-4 py-3">Latest Birth</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.motherSummaries.map((ms) => (
                    <tr key={ms.motherId} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${ms.motherId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {ms.tagNumber}
                        </Link>
                        {ms.name ? (
                          <span className="ml-1.5 text-[#54625A]">
                            ({ms.name})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {ms.totalBirths}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#1B4332]">
                        {ms.successfulBirths}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {ms.totalOffspring}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#2D6A4F]">
                        {ms.liveOffspring}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#991B1B]">
                        {ms.stillbornCount}
                      </td>
                      <td className="px-4 py-3">{ms.latestBirthDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <RecordBirthModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        onSaved={() => {
          setRecordOpen(false);
          void loadData();
        }}
      />

      <UpdateKidStatusModal
        open={Boolean(editingKid)}
        kid={editingKid}
        does={does}
        onClose={() => setEditingKid(null)}
        onSaved={() => {
          setEditingKid(null);
          void loadData();
        }}
      />
    </div>
  );
}
