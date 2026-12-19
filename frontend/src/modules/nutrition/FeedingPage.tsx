import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Droplets,
  Plus,
  Users,
  Wheat,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import {
  isOfflineNetworkError,
  mergeFeedingOverviewWithQueue,
  mergeGoatsWithLocalOverlays,
} from '../../lib/offlineSyncEngine';
import type {
  FeedingOverviewResponse,
  FeedTypeValue,
  FeedUnitValue,
  GoatListResponse,
  GoatSummary,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';

const DEFAULT_UNITS_BY_FEED: Record<FeedTypeValue, FeedUnitValue> = {
  GREEN_GRASS: 'KG',
  TREE_LEAVES: 'KG',
  HAY: 'BALES',
  CONCENTRATES: 'KG',
  MINERAL_SUPPLEMENTS: 'G',
  CLEAN_WATER: 'LITERS',
  OTHER: 'KG',
};

export function FeedingPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const { isOnline, queueMutation } = useNetwork();
  const canWrite = hasPermission('feeding:write');

  const [overview, setOverview] = useState<FeedingOverviewResponse | null>(
    null
  );
  const [goats, setGoats] = useState<GoatSummary[]>([]);
  const [pens, setPens] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [filterFeedType, setFilterFeedType] = useState('ALL');
  const [searchTarget, setSearchTarget] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [feedingDate, setFeedingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [feedType, setFeedType] = useState<FeedTypeValue>('GREEN_GRASS');
  const [targetMode, setTargetMode] = useState<'GROUP' | 'INDIVIDUAL'>('GROUP');
  const [penGroup, setPenGroup] = useState('');
  const [goatId, setGoatId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<FeedUnitValue>('KG');
  const [estimatedCostEtb, setEstimatedCostEtb] = useState('');
  const [forageSource, setForageSource] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setOfflineNotice(null);
    try {
      const [feedRes, goatsRes, overlays, queue] = await Promise.all([
        apiRequest<FeedingOverviewResponse>('/nutrition/feeding'),
        apiRequest<GoatListResponse>('/goats?pageSize=200&includeArchived=false'),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
      ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(goatsRes.items, overlays);
      await Promise.all([
        offlineDb.saveFeedingSnapshot(feedRes),
        offlineDb.saveGoatDirectory(goatsRes.items),
      ]);
      setGoats(mergedGoats);
      setPens(goatsRes.facets.pens);
      setOverview(mergeFeedingOverviewWithQueue(feedRes, queue, mergedGoats));
    } catch (err) {
      const [cachedFeed, cachedList, cachedDir, overlays, queue] =
        await Promise.all([
          offlineDb.getFeedingSnapshot(),
          offlineDb.getGoatListSnapshot(),
          offlineDb.getGoatDirectory(),
          offlineDb.listLocalGoatOverlays(),
          offlineDb.listSyncQueue(),
        ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(cachedDir, overlays);
      setGoats(mergedGoats);
      if (cachedList?.data.facets.pens) {
        setPens(cachedList.data.facets.pens);
      }
      const merged = mergeFeedingOverviewWithQueue(
        cachedFeed?.data ?? null,
        queue,
        mergedGoats
      );
      if (merged) {
        setOverview(merged);
        setOfflineNotice(
          cachedFeed
            ? `Showing offline feeding logs from IndexedDB (${new Date(cachedFeed.cachedAt).toLocaleString()}). Offline feeding entries sync automatically when online.`
            : 'Showing locally queued offline feeding logs waiting to synchronize.'
        );
      } else {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load feeding and nutrition logs.'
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

  const openModal = (presetType?: FeedTypeValue) => {
    const selectedType = presetType ?? 'GREEN_GRASS';
    setFormError(null);
    setFeedingDate(new Date().toISOString().slice(0, 10));
    setFeedType(selectedType);
    setUnit(DEFAULT_UNITS_BY_FEED[selectedType]);
    setTargetMode('GROUP');
    setPenGroup(pens[0] ?? 'Main Pen A');
    setGoatId('');
    setQuantity('');
    setEstimatedCostEtb('');
    setForageSource('');
    setNotes('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (targetMode === 'INDIVIDUAL' && !goatId) {
      setFormError('Select the individual goat receiving feed.');
      return;
    }
    if (targetMode === 'GROUP' && !penGroup.trim()) {
      setFormError('Enter or select the pen / group receiving feed.');
      return;
    }

    setSubmitting(true);
    const bodyPayload = {
      feedingDate,
      feedType,
      goatId: targetMode === 'INDIVIDUAL' ? goatId : null,
      penGroup: targetMode === 'GROUP' ? penGroup.trim() : null,
      quantity: Number(quantity),
      unit,
      estimatedCostEtb:
        estimatedCostEtb === '' ? null : Number(estimatedCostEtb),
      forageSource:
        feedType !== 'CONCENTRATES' ? forageSource.trim() || null : null,
      concentrateType:
        feedType === 'CONCENTRATES' ? forageSource.trim() || null : null,
      notes: notes.trim() || null,
    };

    const selectedGoat = goats.find((g) => g.id === goatId);
    const queueFeedingOffline = async () => {
      const targetLabel =
        targetMode === 'INDIVIDUAL'
          ? (selectedGoat?.tagNumber ?? goatId)
          : penGroup.trim();
      await queueMutation({
        module: 'feeding',
        operation: 'FEEDING_CREATE',
        action: 'CREATE',
        payloadSummary: `Feeding (${quantity} ${unit} ${feedType}) — ${targetLabel}`,
        payload: bodyPayload,
      });
    };

    try {
      if (!isOnline) {
        await queueFeedingOffline();
        setModalOpen(false);
        await loadData();
        return;
      }

      await apiRequest('/nutrition/feeding', {
        method: 'POST',
        body: bodyPayload,
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueFeedingOffline();
        setModalOpen(false);
        await loadData();
        return;
      }
      setFormError(
        err instanceof ApiError
          ? err.message
          : 'Failed to save feeding record.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRecords = (overview?.records ?? []).filter((r) => {
    if (filterFeedType !== 'ALL' && r.feedType !== filterFeedType) {
      return false;
    }
    if (searchTarget.trim().length > 0) {
      const q = searchTarget.trim().toLowerCase();
      const haystack = [
        r.goatTagNumber,
        r.goatName,
        r.penGroup,
        r.forageSource,
        r.concentrateType,
        r.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.feeding.pageTitle}
        subtitle={t.feeding.pageSubtitle}
        actions={
          canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="md"
                leftIcon={<Droplets className="h-4 w-4 text-[#0284C7]" />}
                onClick={() => openModal('CLEAN_WATER')}
              >
                {t.feeding.feedTypes.CLEAN_WATER}
              </Button>
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => openModal('GREEN_GRASS')}
              >
                {t.feeding.recordButton}
              </Button>
            </div>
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

      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.feeding.stats.totalRecords}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.totalRecords}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
              {t.feeding.stats.recent30}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.entriesLast30Days}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.feeding.stats.totalCost}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {overview.stats.totalCostEtb.toLocaleString()} ETB
            </p>
          </div>
          <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
            <p className="text-[11px] font-semibold uppercase text-[#1E40AF]">
              {t.feeding.stats.waterLogs}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1E3A8A]">
              {overview.stats.waterLogsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.feeding.stats.groupsFed}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.distinctGroupsCount}
            </p>
          </div>
        </div>
      )}

      {/* Breakdown Cards across Supported Feed Types */}
      {overview && overview.byFeedType.length > 0 && (
        <Card>
          <CardHeader title="Ration Summary by Feed / Water Type" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {overview.byFeedType.map((item) => (
              <div
                key={item.feedType}
                className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#132A1F]">
                    {t.feeding.feedTypes[
                      item.feedType as keyof typeof t.feeding.feedTypes
                    ] ?? item.feedType}
                  </span>
                  <span className="rounded-full bg-[#EEF7F0] px-2 py-0.5 font-semibold text-[#1B4332]">
                    {item.entriesCount} logs
                  </span>
                </div>
                <p className="mt-1 text-[#54625A]">{item.unitBreakdown}</p>
                <p className="mt-1 font-mono font-semibold text-[#1B4332]">
                  {item.totalCostEtb.toFixed(2)} ETB
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Feeding Ledger */}
      <Card>
        <CardHeader
          title="Daily Feeding & Watering Ledger"
          action={
            <div className="flex flex-wrap gap-2">
              <input
                type="search"
                value={searchTarget}
                onChange={(e) => setSearchTarget(e.target.value)}
                placeholder="Search goat, pen, or source..."
                aria-label="Search feeding records"
                className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
              />
              <select
                value={filterFeedType}
                onChange={(e) => setFilterFeedType(e.target.value)}
                aria-label="Filter by feed type"
                className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
              >
                <option value="ALL">All Feed Types</option>
                {(Object.keys(t.feeding.feedTypes) as FeedTypeValue[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {t.feeding.feedTypes[key]}
                    </option>
                  )
                )}
              </select>
            </div>
          }
        />

        {loading ? (
          <div className="h-48 animate-pulse rounded-xl bg-[#F6F7F4]" />
        ) : filteredRecords.length === 0 ? (
          <EmptyState
            icon={<Wheat className="h-6 w-6" />}
            title="No feeding or watering records logged yet."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Feed / Water Type</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Recipient (Goat / Group)</th>
                  <th className="px-4 py-3">Est. Cost</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE8]">
                {filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-4 py-3 font-medium">{rec.feedingDate}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-[#132A1F]">
                        {t.feeding.feedTypes[
                          rec.feedType as keyof typeof t.feeding.feedTypes
                        ] ?? rec.feedType}
                      </span>
                      {(rec.forageSource || rec.concentrateType) && (
                        <p className="text-[11px] text-[#64746A]">
                          {[rec.forageSource, rec.concentrateType]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#1B4332]">
                      {rec.quantity} {rec.unit}
                    </td>
                    <td className="px-4 py-3">
                      {rec.goatId ? (
                        <Link
                          to={`/goats/${rec.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {rec.goatTagNumber}
                          {rec.goatName ? ` (${rec.goatName})` : ''}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-[#DCE2D7] bg-[#FAFBF9] px-2 py-0.5 font-semibold text-[#3E4C43]">
                          <Users className="h-3 w-3" />
                          {rec.penGroup}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {rec.estimatedCostEtb !== null
                        ? `${rec.estimatedCostEtb.toFixed(2)} ETB`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 max-w-xs text-[#54625A]">
                      {rec.notes || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record Feeding / Water Ration Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
                <Wheat className="h-5 w-5 text-[#2D6A4F]" />
                <span>{t.feeding.recordButton}</span>
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="space-y-4 p-5"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  id="fd-date"
                  type="date"
                  required
                  label="Feeding Date *"
                  value={feedingDate}
                  onChange={(e) => setFeedingDate(e.target.value)}
                />
                <FormSelect
                  id="fd-type"
                  label="Feed / Water Type *"
                  value={feedType}
                  onChange={(e) => {
                    const ft = e.target.value as FeedTypeValue;
                    setFeedType(ft);
                    setUnit(DEFAULT_UNITS_BY_FEED[ft]);
                  }}
                >
                  <option value="GREEN_GRASS">
                    {t.feeding.feedTypes.GREEN_GRASS}
                  </option>
                  <option value="TREE_LEAVES">
                    {t.feeding.feedTypes.TREE_LEAVES}
                  </option>
                  <option value="HAY">{t.feeding.feedTypes.HAY}</option>
                  <option value="CONCENTRATES">
                    {t.feeding.feedTypes.CONCENTRATES}
                  </option>
                  <option value="MINERAL_SUPPLEMENTS">
                    {t.feeding.feedTypes.MINERAL_SUPPLEMENTS}
                  </option>
                  <option value="CLEAN_WATER">
                    {t.feeding.feedTypes.CLEAN_WATER}
                  </option>
                  <option value="OTHER">{t.feeding.feedTypes.OTHER}</option>
                </FormSelect>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormInput
                  id="fd-qty"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  label="Quantity *"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g., 15"
                />
                <FormSelect
                  id="fd-unit"
                  label="Unit *"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as FeedUnitValue)}
                >
                  <option value="KG">Kilograms (KG)</option>
                  <option value="G">Grams (G)</option>
                  <option value="LITERS">Liters (Water)</option>
                  <option value="BALES">Bales (Hay)</option>
                  <option value="BUNDLES">Bundles (Leaves/Grass)</option>
                  <option value="BUCKETS">Buckets</option>
                  <option value="SCOOPS">Scoops</option>
                </FormSelect>
                <FormInput
                  id="fd-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  label="Estimated Cost (ETB)"
                  value={estimatedCostEtb}
                  onChange={(e) => setEstimatedCostEtb(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3.5">
                <p className="text-xs font-semibold text-[#132A1F]">
                  Recipient Target *
                </p>
                <div className="flex gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={targetMode === 'GROUP'}
                      onChange={() => setTargetMode('GROUP')}
                    />
                    <span>Pen / Group</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={targetMode === 'INDIVIDUAL'}
                      onChange={() => setTargetMode('INDIVIDUAL')}
                    />
                    <span>Individual Goat</span>
                  </label>
                </div>

                {targetMode === 'GROUP' ? (
                  <FormInput
                    id="fd-pen"
                    required
                    label="Pen / Group Name *"
                    list="agfms-pens-list"
                    value={penGroup}
                    onChange={(e) => setPenGroup(e.target.value)}
                    placeholder="e.g., Maternity Pen B, Breeding Pen A"
                  />
                ) : (
                  <FormSelect
                    id="fd-goat"
                    required
                    label="Individual Goat *"
                    value={goatId}
                    onChange={(e) => setGoatId(e.target.value)}
                  >
                    <option value="">Select individual goat...</option>
                    {goats.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.tagNumber}
                        {g.name ? ` — ${g.name}` : ''}
                      </option>
                    ))}
                  </FormSelect>
                )}
                <datalist id="agfms-pens-list">
                  {pens.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>

              <FormInput
                id="fd-source"
                label="Source / Composition Detail (Optional)"
                value={forageSource}
                onChange={(e) => setForageSource(e.target.value)}
                placeholder="e.g., Acacia/Sesbania browse leaves, Teff straw, Borehole water"
              />

              <FormTextarea
                id="fd-notes"
                rows={2}
                label="Feeding Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
                >
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
                <Button
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  Save Feeding Record
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
