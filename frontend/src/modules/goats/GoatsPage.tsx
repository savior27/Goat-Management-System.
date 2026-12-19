import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Baby,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  HardDrive,
  Plus,
  Tag,
} from 'lucide-react';
import { clientEnv } from '../../config/env';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import {
  ApiError,
  apiRequest,
  getStoredToken,
} from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import { mergeGoatsWithLocalOverlays } from '../../lib/offlineSyncEngine';
import type { GoatListResponse, GoatSummary } from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { GoatAvatar } from './GoatAvatar';
import { GoatFormModal } from './GoatFormModal';
import { GoatStatusBadge } from './GoatStatusBadge';
import { NewbornKidModal } from './NewbornKidModal';

type SortPreset =
  | 'newest'
  | 'tagAsc'
  | 'tagDesc'
  | 'nameAsc'
  | 'dobDesc'
  | 'dobAsc'
  | 'weightDesc';

const SORT_PRESETS: Record<
  SortPreset,
  { sortBy: string; sortOrder: 'asc' | 'desc' }
> = {
  newest: { sortBy: 'createdAt', sortOrder: 'desc' },
  tagAsc: { sortBy: 'tagNumber', sortOrder: 'asc' },
  tagDesc: { sortBy: 'tagNumber', sortOrder: 'desc' },
  nameAsc: { sortBy: 'name', sortOrder: 'asc' },
  dobDesc: { sortBy: 'dateOfBirth', sortOrder: 'desc' },
  dobAsc: { sortBy: 'dateOfBirth', sortOrder: 'asc' },
  weightDesc: { sortBy: 'currentWeight', sortOrder: 'desc' },
};

export function GoatsPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const { syncQueue } = useNetwork();
  const navigate = useNavigate();

  const canWrite = hasPermission('herd:write');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sexFilter, setSexFilter] = useState('ALL');
  const [breedFilter, setBreedFilter] = useState('ALL');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [sortPreset, setSortPreset] = useState<SortPreset>('tagAsc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<GoatListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState(false);

  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [newbornModalOpen, setNewbornModalOpen] = useState(false);
  const [editingGoat, setEditingGoat] = useState<GoatSummary | null>(null);
  const [exporting, setExporting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const buildQueryString = useCallback(
    (overridePage?: number) => {
      const sort = SORT_PRESETS[sortPreset];
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      params.set('status', statusFilter);
      params.set('sex', sexFilter);
      if (breedFilter !== 'ALL') params.set('breed', breedFilter);
      params.set('includeArchived', includeArchived ? 'true' : 'false');
      params.set('sortBy', sort.sortBy);
      params.set('sortOrder', sort.sortOrder);
      params.set('page', String(overridePage ?? page));
      params.set('pageSize', '10');
      return params.toString();
    },
    [
      debouncedSearch,
      statusFilter,
      sexFilter,
      breedFilter,
      includeArchived,
      sortPreset,
      page,
    ]
  );

  const fetchGoats = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setOfflineNotice(false);

    const applyOfflineOverlays = async (base: GoatListResponse): Promise<GoatListResponse> => {
      const overlays = await offlineDb.listLocalGoatOverlays();
      const merged = mergeGoatsWithLocalOverlays(base.items, overlays);
      const term = debouncedSearch.trim().toLowerCase();
      const filtered = merged.filter((g) => {
        if (statusFilter !== 'ALL' && g.status !== statusFilter) return false;
        if (
          statusFilter === 'ALL' &&
          !includeArchived &&
          ['SOLD', 'DECEASED', 'CULLED', 'MISSING'].includes(g.status)
        ) {
          return false;
        }
        if (sexFilter !== 'ALL' && g.sex !== sexFilter) return false;
        if (
          breedFilter !== 'ALL' &&
          g.breed.toLowerCase() !== breedFilter.toLowerCase()
        ) {
          return false;
        }
        if (term) {
          const hay = [g.tagNumber, g.name, g.breed, g.penName, g.notes]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
      return {
        ...base,
        items: filtered,
        pagination: {
          ...base.pagination,
          total: Math.max(base.pagination.total, filtered.length),
        },
      };
    };

    try {
      const qs = buildQueryString();
      const res = await apiRequest<GoatListResponse>(`/goats?${qs}`);
      const overlays = await offlineDb.listLocalGoatOverlays();
      if (overlays.length > 0) {
        setData(await applyOfflineOverlays(res));
      } else {
        setData(res);
      }
      await offlineDb.saveGoatListSnapshot(res);
      await offlineDb.saveGoatDirectory(res.items);
    } catch (err) {
      const cached = await offlineDb.getGoatListSnapshot();
      const overlays = await offlineDb.listLocalGoatOverlays();
      if (cached) {
        setData(await applyOfflineOverlays(cached.data));
        setOfflineNotice(true);
      } else if (overlays.length > 0) {
        const fallback: GoatListResponse = {
          items: [],
          pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 },
          facets: { breeds: [], pens: [] },
        };
        setData(await applyOfflineOverlays(fallback));
        setOfflineNotice(true);
      } else {
        setData(null);
      }

      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to load goats from server.');
      }
    } finally {
      setLoading(false);
    }
  }, [
    buildQueryString,
    debouncedSearch,
    statusFilter,
    sexFilter,
    breedFilter,
    includeArchived,
  ]);

  useEffect(() => {
    void fetchGoats();
  }, [fetchGoats]);

  useEffect(() => {
    const onSynced = () => {
      void fetchGoats();
    };
    window.addEventListener('agfms:sync-completed', onSynced);
    return () => window.removeEventListener('agfms:sync-completed', onSynced);
  }, [fetchGoats]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const qs = buildQueryString(1);
      const token = getStoredToken();
      const response = await fetch(`${clientEnv.apiBaseUrl}/goats/export?${qs}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!response.ok) {
        throw new Error('Failed to export goat list');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agfms-goats-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Unable to export CSV right now.');
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setSexFilter('ALL');
    setBreedFilter('ALL');
    setIncludeArchived(true);
    setSortPreset('tagAsc');
    setPage(1);
  };

  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const breeds = data?.facets.breeds ?? [];
  const pendingGoatIds = new Set(
    syncQueue
      .filter((q) => q.status === 'pending' || q.status === 'syncing' || q.status === 'conflict')
      .flatMap((q) => [q.localTempId, q.targetEntityId].filter((x): x is string => Boolean(x)))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.modules.goats.title}
        subtitle={t.modules.goats.subtitle}
        actions={
          <>
            <Button
              variant="outline"
              size="md"
              loading={exporting}
              onClick={() => void handleExportCsv()}
              leftIcon={<Download className="h-4 w-4" />}
            >
              {t.goats.exportCsvButton}
            </Button>
            {canWrite && (
              <>
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setNewbornModalOpen(true)}
                  leftIcon={<Baby className="h-4 w-4" />}
                >
                  {t.goats.registerKidButton}
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setRegisterModalOpen(true)}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  {t.goats.registerButton}
                </Button>
              </>
            )}
          </>
        }
      />

      {offlineNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs font-medium text-[#92400E]"
        >
          <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.goats.offlineCachedNotice}</span>
        </div>
      )}

      {errorMsg && !offlineNotice && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      <Card>
        <div className="space-y-4">
          {/* Search, Filter & Sort Toolbar */}
          <SearchFilterBar
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            searchPlaceholder={t.goats.searchPlaceholder}
            resetLabel={t.dashboard.resetFilters}
            onReset={resetFilters}
            filters={[
              {
                id: 'goat-status-filter',
                label: t.goats.columns.status,
                value: statusFilter,
                onChange: (v) => {
                  setStatusFilter(v);
                  setPage(1);
                },
                options: [
                  { value: 'ALL', label: t.goats.allStatuses },
                  { value: 'ACTIVE', label: t.goats.statusLabels.ACTIVE },
                  { value: 'PREGNANT', label: t.goats.statusLabels.PREGNANT },
                  { value: 'LACTATING', label: t.goats.statusLabels.LACTATING },
                  { value: 'SICK', label: t.goats.statusLabels.SICK },
                  { value: 'QUARANTINE', label: t.goats.statusLabels.QUARANTINE },
                  { value: 'SOLD', label: t.goats.statusLabels.SOLD },
                  { value: 'DECEASED', label: t.goats.statusLabels.DECEASED },
                ],
              },
              {
                id: 'goat-sex-filter',
                label: t.goats.columns.sex,
                value: sexFilter,
                onChange: (v) => {
                  setSexFilter(v);
                  setPage(1);
                },
                options: [
                  { value: 'ALL', label: t.goats.allSexes },
                  { value: 'FEMALE', label: t.goats.sexLabels.FEMALE },
                  { value: 'MALE', label: t.goats.sexLabels.MALE },
                  { value: 'CASTRATED', label: t.goats.sexLabels.CASTRATED },
                  { value: 'UNKNOWN', label: t.goats.sexLabels.UNKNOWN },
                ],
              },
              {
                id: 'goat-breed-filter',
                label: t.goats.columns.breed,
                value: breedFilter,
                onChange: (v) => {
                  setBreedFilter(v);
                  setPage(1);
                },
                options: [
                  { value: 'ALL', label: t.goats.allBreeds },
                  ...breeds.map((b) => ({ value: b, label: b })),
                ],
              },
              {
                id: 'goat-sort-filter',
                label: t.goats.sortLabel,
                value: sortPreset,
                onChange: (v) => {
                  setSortPreset(v as SortPreset);
                  setPage(1);
                },
                options: [
                  { value: 'tagAsc', label: t.goats.sortOptions.tagAsc },
                  { value: 'tagDesc', label: t.goats.sortOptions.tagDesc },
                  { value: 'newest', label: t.goats.sortOptions.newest },
                  { value: 'nameAsc', label: t.goats.sortOptions.nameAsc },
                  { value: 'dobDesc', label: t.goats.sortOptions.dobDesc },
                  { value: 'dobAsc', label: t.goats.sortOptions.dobAsc },
                  { value: 'weightDesc', label: t.goats.sortOptions.weightDesc },
                ],
              },
            ]}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#54625A]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
              />
              <span>{t.goats.includeArchived}</span>
            </label>

            {pagination && (
              <span>
                {t.goats.pagination.showing}{' '}
                <strong className="text-[#132A1F]">{items.length}</strong>{' '}
                {t.goats.pagination.of}{' '}
                <strong className="text-[#132A1F]">{pagination.total}</strong>{' '}
                {t.goats.pagination.goatsUnit}
              </span>
            )}
          </div>

          {/* Loading State */}
          {loading && !data ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl border border-[#E2E6DC] bg-[#FAFBF9]"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Tag className="h-6 w-6" />}
              title={t.goats.noGoatsTitle}
              description={t.goats.noGoatsDesc}
              action={
                canWrite ? (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={() => setRegisterModalOpen(true)}
                  >
                    {t.goats.registerButton}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Desktop & Tablet Structured Table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E6DC] bg-[#F6F7F4] text-xs font-semibold uppercase tracking-wider text-[#54625A]">
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.photo}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.id}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.name}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.sex}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.age}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.breed}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        {t.goats.columns.weight}
                      </th>
                      <th scope="col" className="px-4 py-3">
                        {t.goats.columns.status}
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        {t.goats.columns.actions}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8] bg-white">
                    {items.map((goat) => (
                      <tr
                        key={goat.id}
                        onClick={() => navigate(`/goats/${goat.id}`)}
                        className="cursor-pointer transition-colors hover:bg-[#FAFBF8]"
                      >
                        <td className="px-4 py-3">
                          <GoatAvatar
                            photoUrl={goat.primaryPhotoUrl}
                            name={goat.name}
                            tagNumber={goat.tagNumber}
                            size="sm"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-1 font-mono text-xs font-bold text-[#132A1F]">
                            {goat.tagNumber}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#132A1F]">
                            {goat.name || '—'}
                          </p>
                          {goat.penName && (
                            <p className="text-xs text-[#64746A]">
                              {goat.penName}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#34433B]">
                          {t.goats.sexLabels[goat.sex] ?? goat.sex}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#34433B]">
                          {goat.ageDisplay}
                          {goat.isBirthDateEstimated && goat.dateOfBirth
                            ? ' (Est.)'
                            : ''}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-[#17211B]">
                          {goat.breed}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#132A1F]">
                          {goat.currentWeightKg !== null
                            ? `${goat.currentWeightKg.toFixed(1)} kg`
                            : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <GoatStatusBadge status={goat.status} />
                            {(goat.id.startsWith('offline-goat-') || pendingGoatIds.has(goat.id)) && (
                              <span className="rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                                Pending Sync
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link to={`/goats/${goat.id}`}>
                              <Button
                                variant="ghost"
                                size="sm"
                                leftIcon={<Eye className="h-3.5 w-3.5" />}
                              >
                                {t.goats.viewProfile}
                              </Button>
                            </Link>
                            {canWrite && (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                                onClick={() => setEditingGoat(goat)}
                              >
                                {t.goats.editGoat}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile / Android Responsive Cards */}
              <div className="space-y-3 md:hidden">
                {items.map((goat) => (
                  <div
                    key={goat.id}
                    onClick={() => navigate(`/goats/${goat.id}`)}
                    className="rounded-xl border border-[#E2E6DC] bg-white p-4 shadow-2xs cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-[#ECEFE8] pb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <GoatAvatar
                          photoUrl={goat.primaryPhotoUrl}
                          name={goat.name}
                          tagNumber={goat.tagNumber}
                          size="md"
                        />
                        <div className="min-w-0">
                          <span className="inline-block rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                            {goat.tagNumber}
                          </span>
                          <p className="mt-1 truncate text-sm font-bold text-[#132A1F]">
                            {goat.name || goat.tagNumber}
                          </p>
                        </div>
                      </div>
                      <GoatStatusBadge status={goat.status} />
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      <div>
                        <dt className="text-[#64746A]">{t.goats.columns.sex}</dt>
                        <dd className="font-medium text-[#132A1F]">
                          {t.goats.sexLabels[goat.sex] ?? goat.sex}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64746A]">{t.goats.columns.age}</dt>
                        <dd className="font-medium text-[#132A1F]">
                          {goat.ageDisplay}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64746A]">
                          {t.goats.columns.breed}
                        </dt>
                        <dd className="font-medium text-[#132A1F]">
                          {goat.breed}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64746A]">
                          {t.goats.columns.weight}
                        </dt>
                        <dd className="font-mono font-semibold text-[#132A1F]">
                          {goat.currentWeightKg !== null
                            ? `${goat.currentWeightKg.toFixed(1)} kg`
                            : '—'}
                        </dd>
                      </div>
                    </dl>

                    <div
                      className="mt-3 flex items-center justify-end gap-2 border-t border-[#ECEFE8] pt-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Link to={`/goats/${goat.id}`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                        >
                          {t.goats.viewProfile}
                        </Button>
                      </Link>
                      {canWrite && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => setEditingGoat(goat)}
                        >
                          {t.goats.editGoat}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination Controls */}
              {pagination && pagination.totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEFE8] pt-4">
                  <p className="text-xs text-[#54625A]">
                    {t.goats.pagination.page}{' '}
                    <strong className="text-[#132A1F]">
                      {pagination.page}
                    </strong>{' '}
                    {t.goats.pagination.of}{' '}
                    <strong className="text-[#132A1F]">
                      {pagination.totalPages}
                    </strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      leftIcon={<ChevronLeft className="h-4 w-4" />}
                    >
                      {t.goats.pagination.previous}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(pagination.totalPages, p + 1))
                      }
                      leftIcon={<ChevronRight className="h-4 w-4" />}
                    >
                      {t.goats.pagination.next}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Register Goat Modal */}
      <GoatFormModal
        open={registerModalOpen}
        mode="create"
        onClose={() => setRegisterModalOpen(false)}
        onSuccess={(created) => {
          setRegisterModalOpen(false);
          navigate(`/goats/${created.id}`);
        }}
      />

      {/* Edit Goat Modal */}
      <GoatFormModal
        open={Boolean(editingGoat)}
        mode="edit"
        initialGoat={editingGoat ?? undefined}
        onClose={() => setEditingGoat(null)}
        onSuccess={() => {
          setEditingGoat(null);
          void fetchGoats();
        }}
      />

      {/* Register Newborn Kid Modal */}
      <NewbornKidModal
        open={newbornModalOpen}
        onClose={() => setNewbornModalOpen(false)}
        onSuccess={(result) => {
          setNewbornModalOpen(false);
          const firstLiveKid = result.kids.find((k) => k.goat !== null);
          if (firstLiveKid?.goat) {
            navigate(`/goats/${firstLiveKid.goat.id}`);
          } else {
            void fetchGoats();
          }
        }}
      />
    </div>
  );
}
