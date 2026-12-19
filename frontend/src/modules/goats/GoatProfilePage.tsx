import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Baby,
  Camera,
  CheckCircle2,
  Edit3,
  HeartHandshake,
  Image as ImageIcon,
  ImagePlus,
  Lock,
  RefreshCw,
  Scale,
  Sparkles,
  Star,
  Stethoscope,
  Syringe,
  Tag,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { resolveMediaUrl } from '../../config/env';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import {
  formatImageBytes,
  prepareGoatPhotoPreview,
  type PreparedPhotoPreview,
} from '../../lib/imageUtils';
import { offlineDb } from '../../lib/offlineDb';
import {
  buildProfileWithPendingMutations,
  createEmptyProfileFromSummary,
} from '../../lib/offlineSyncEngine';
import type {
  GoatParentRef,
  GoatProfileResponse,
  GoatStatusValue,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { FamilyTreeDiagram } from './FamilyTreeDiagram';
import { GoatAvatar } from './GoatAvatar';
import { GoatFormModal } from './GoatFormModal';
import { GoatStatusBadge } from './GoatStatusBadge';
import { NewbornKidModal } from './NewbornKidModal';

type ProfileTabKey =
  | 'overview'
  | 'photos'
  | 'family'
  | 'breeding'
  | 'pregnancy'
  | 'births'
  | 'health'
  | 'vaccination'
  | 'weight'
  | 'financial';

function formatEtb(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} ETB`;
}

function WeightSparkline({
  points,
}: {
  points: Array<{ measuredAt: string; weightKg: number }>;
}) {
  if (points.length < 2) return null;

  const width = 620;
  const height = 170;
  const padX = 36;
  const padY = 22;

  const weights = points.map((p) => p.weightKg);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const span = Math.max(0.5, maxW - minW);

  const coords = points.map((p, idx) => {
    const x =
      padX +
      (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((p.weightKg - minW) / span) * (height - padY * 2);
    return { ...p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div className="mb-5 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-[#54625A]">
        <span className="font-semibold text-[#132A1F]">
          Weight Growth Trajectory (kg)
        </span>
        <span>
          {minW.toFixed(1)} kg – {maxW.toFixed(1)} kg
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-40 w-full overflow-visible"
        role="img"
        aria-label="Goat weight progression chart"
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#DCE2D7"
          strokeWidth="1"
        />
        <polyline
          fill="none"
          stroke="#1B4332"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        {coords.map((pt, i) => (
          <g key={i}>
            <circle cx={pt.x} cy={pt.y} r="4.5" fill="#D97706" stroke="#fff" strokeWidth="1.5" />
            <text
              x={pt.x}
              y={pt.y - 10}
              textAnchor="middle"
              className="fill-[#132A1F] text-[10px] font-semibold"
            >
              {pt.weightKg.toFixed(1)}
            </text>
            <text
              x={pt.x}
              y={height - 4}
              textAnchor="middle"
              className="fill-[#64746A] text-[9px]"
            >
              {pt.measuredAt.slice(2)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function ParentLinkCard({
  title,
  parent,
  emptyLabel,
}: {
  title: string;
  parent: GoatParentRef | null;
  emptyLabel: string;
}) {
  return (
    <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64746A]">
        {title}
      </p>
      {parent ? (
        <Link
          to={`/goats/${parent.id}`}
          className="flex items-center gap-3 rounded-lg border border-[#DCE2D7] bg-white p-3 transition-colors hover:border-[#2D6A4F]"
        >
          <GoatAvatar
            photoUrl={parent.primaryPhotoUrl}
            name={parent.name}
            tagNumber={parent.tagNumber}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
              {parent.tagNumber}
            </span>
            <p className="mt-1 truncate text-sm font-semibold text-[#132A1F]">
              {parent.name || parent.tagNumber}
            </p>
            <p className="truncate text-xs text-[#64746A]">{parent.breed}</p>
          </div>
          <GoatStatusBadge status={parent.status} />
        </Link>
      ) : (
        <p className="rounded-lg border border-dashed border-[#D4DBD0] bg-white px-3 py-4 text-center text-xs text-[#64746A]">
          {emptyLabel}
        </p>
      )}
    </div>
  );
}

export function GoatProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const { isOnline, syncQueue } = useNetwork();

  const [profile, setProfile] = useState<GoatProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineCachedAt, setOfflineCachedAt] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTabKey>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [newbornModalOpen, setNewbornModalOpen] = useState(false);

  const [photoCaption, setPhotoCaption] = useState('');
  const [pendingPhotoPreview, setPendingPhotoPreview] =
    useState<PreparedPhotoPreview | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [replacingPhotoId, setReplacingPhotoId] = useState<string | null>(null);
  const [replacePreview, setReplacePreview] =
    useState<PreparedPhotoPreview | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [fosterOptions, setFosterOptions] = useState<GoatParentRef[]>([]);
  const [selectedFosterId, setSelectedFosterId] = useState<string>('');
  const [savingFoster, setSavingFoster] = useState(false);
  const [fosterNotice, setFosterNotice] = useState<string | null>(null);
  const [fosterError, setFosterError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMsg(null);
    setOfflineCachedAt(null);

    try {
      const mappings = await offlineDb.getIdMappingsMap();
      const mapped = mappings.get(id);
      if (mapped && mapped.serverId !== id) {
        navigate(`/goats/${mapped.serverId}`, { replace: true });
        return;
      }

      const res = await apiRequest<GoatProfileResponse>(`/goats/${id}`);
      await offlineDb.saveGoatProfileSnapshot(res);
      const merged = buildProfileWithPendingMutations(res, await offlineDb.listSyncQueue());
      setProfile(merged);
      setSelectedFosterId(merged.goat.fosterMotherId ?? '');
      setFosterNotice(null);
      setFosterError(null);
    } catch (err) {
      const [cachedSnap, localOverlays, queue, listSnap] = await Promise.all([
        offlineDb.getGoatProfileSnapshot(id),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
        offlineDb.getGoatListSnapshot(),
      ]);

      const localOverlay = localOverlays.find((o) => o.id === id);
      const listMatch = listSnap?.data.items.find((g) => g.id === id);

      if (cachedSnap) {
        let baseProfile = cachedSnap.profile;
        if (localOverlay) {
          baseProfile = {
            ...baseProfile,
            goat: { ...baseProfile.goat, ...localOverlay.goat },
          };
        }
        const merged = buildProfileWithPendingMutations(baseProfile, queue);
        setProfile(merged);
        setSelectedFosterId(merged.goat.fosterMotherId ?? '');
        setOfflineCachedAt(cachedSnap.cachedAt);
        setErrorMsg(null);
      } else if (localOverlay || listMatch) {
        const baseSummary = localOverlay?.goat ?? listMatch!;
        const emptyProfile = createEmptyProfileFromSummary(
          baseSummary,
          hasPermission('herd:write'),
          hasPermission('finance:read')
        );
        const merged = buildProfileWithPendingMutations(emptyProfile, queue);
        setProfile(merged);
        setSelectedFosterId(merged.goat.fosterMotherId ?? '');
        setOfflineCachedAt(localOverlay?.updatedAtLocal ?? new Date().toISOString());
        setErrorMsg(null);
      } else {
        setProfile(null);
        setErrorMsg(
          err instanceof ApiError
            ? `${err.message} (This goat profile was not synchronized before going offline.)`
            : 'Unable to load goat profile offline.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [id, navigate, hasPermission]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    const onSynced = () => {
      void loadProfile();
    };
    window.addEventListener('agfms:sync-completed', onSynced);
    return () => window.removeEventListener('agfms:sync-completed', onSynced);
  }, [loadProfile]);

  useEffect(() => {
    if (!id) return;
    void offlineDb.getParentOptionsSnapshot().then((cached) => {
      if (cached) setFosterOptions(cached.does.filter((d) => d.id !== id));
    });
    if (isOnline) {
      void apiRequest<ParentOptionsResponse>(
        `/goats/parent-options?excludeId=${encodeURIComponent(id)}`
      )
        .then((res) => setFosterOptions(res.does))
        .catch(() => {});
    }
  }, [id, isOnline]);

  const handleSelectNewPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const preview = await prepareGoatPhotoPreview(file);
      setPendingPhotoPreview(preview);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Invalid image file selected.'
      );
    }
  };

  const handleConfirmPhotoUpload = async () => {
    if (!pendingPhotoPreview || !id) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      await apiRequest(`/goats/${id}/photos`, {
        method: 'POST',
        body: {
          dataUrl: pendingPhotoPreview.dataUrl,
          caption: photoCaption.trim() || null,
          isPrimary: (profile?.photos.length ?? 0) === 0,
        },
      });
      setPhotoCaption('');
      setPendingPhotoPreview(null);
      await loadProfile();
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Failed to upload photograph'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSelectReplacePhoto = async (
    photoId: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const preview = await prepareGoatPhotoPreview(file);
      setReplacingPhotoId(photoId);
      setReplacePreview(preview);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Invalid replacement image file.'
      );
    }
  };

  const handleConfirmReplacePhoto = async () => {
    if (!id || !replacingPhotoId || !replacePreview) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      await apiRequest(`/goats/${id}/photos/${replacingPhotoId}`, {
        method: 'PUT',
        body: {
          dataUrl: replacePreview.dataUrl,
        },
      });
      setReplacingPhotoId(null);
      setReplacePreview(null);
      await loadProfile();
    } catch (err) {
      setPhotoError(
        err instanceof ApiError ? err.message : 'Failed to replace photograph'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!id) return;
    if (!window.confirm(t.goats.profile.photos.confirmDeletePhoto)) return;
    setPhotoError(null);
    try {
      await apiRequest(`/goats/${id}/photos/${photoId}`, {
        method: 'DELETE',
      });
      await loadProfile();
    } catch (err) {
      setPhotoError(
        err instanceof ApiError ? err.message : 'Failed to delete photograph'
      );
    }
  };

  const handleSetPrimary = async (photoId: string) => {
    if (!id) return;
    setPhotoError(null);
    try {
      await apiRequest(`/goats/${id}/photos/${photoId}/primary`, {
        method: 'PATCH',
      });
      await loadProfile();
    } catch (err) {
      setPhotoError(
        err instanceof ApiError ? err.message : 'Failed to update primary photo'
      );
    }
  };

  const handleSaveFosterMother = async () => {
    if (!id) return;
    setFosterError(null);
    setFosterNotice(null);
    setSavingFoster(true);
    try {
      await apiRequest(`/goats/${id}/foster-mother`, {
        method: 'PATCH',
        body: {
          fosterMotherId: selectedFosterId || null,
        },
      });
      await loadProfile();
      setFosterNotice(t.goats.profile.family.fosterSavedNotice);
    } catch (err) {
      setFosterError(
        err instanceof ApiError
          ? err.message
          : 'Failed to update foster / nursing mother.'
      );
    } finally {
      setSavingFoster(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      </div>
    );
  }

  if (!profile) {
    return (
      <Card>
        <EmptyState
          icon={<Tag className="h-6 w-6" />}
          title={errorMsg || 'Goat profile not found'}
          action={
            <Link to="/goats">
              <Button variant="primary" size="sm">
                {t.goats.profile.backToList}
              </Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const { goat } = profile;
  const hasPendingForGoat =
    goat.id.startsWith('offline-goat-') ||
    syncQueue.some(
      (q) =>
        q.status !== 'synced' &&
        (q.localTempId === goat.id ||
          q.targetEntityId === goat.id ||
          q.payload?.goatId === goat.id ||
          q.payload?.motherId === goat.id)
    );
  const isArchived =
    goat.status === 'SOLD' ||
    goat.status === 'DECEASED' ||
    goat.status === 'CULLED';

  const tabs: Array<{
    key: ProfileTabKey;
    label: string;
    icon: typeof Tag;
    badge?: number | null;
  }> = [
    { key: 'overview', label: t.goats.profile.tabs.overview, icon: Tag },
    {
      key: 'photos',
      label: t.goats.profile.tabs.photos,
      icon: ImageIcon,
      badge: profile.photos.length,
    },
    {
      key: 'family',
      label: t.goats.profile.tabs.family,
      icon: Users,
      badge: profile.family.offspring.length,
    },
    {
      key: 'breeding',
      label: t.goats.profile.tabs.breeding,
      icon: HeartHandshake,
      badge: profile.breedingHistory.length,
    },
    {
      key: 'pregnancy',
      label: t.goats.profile.tabs.pregnancy,
      icon: Sparkles,
      badge: profile.pregnancyHistory.length,
    },
    {
      key: 'births',
      label: t.goats.profile.tabs.births,
      icon: Baby,
      badge: profile.birthHistory.asParent.length,
    },
    {
      key: 'health',
      label: t.goats.profile.tabs.health,
      icon: Stethoscope,
      badge:
        profile.healthHistory.clinicalCases.length +
        profile.healthHistory.treatments.length +
        profile.healthHistory.dewormings.length,
    },
    {
      key: 'vaccination',
      label: t.goats.profile.tabs.vaccination,
      icon: Syringe,
      badge: profile.vaccinationHistory.length,
    },
    {
      key: 'weight',
      label: t.goats.profile.tabs.weight,
      icon: Scale,
      badge: profile.weightHistory.length,
    },
    {
      key: 'financial',
      label: t.goats.profile.tabs.financial,
      icon: Wallet,
      badge: profile.financialHistory
        ? profile.financialHistory.transactions.length
        : null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('/goats')}
        >
          {t.goats.profile.backToList}
        </Button>

        {profile.permissions.canEdit && (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Edit3 className="h-4 w-4" />}
            onClick={() => setEditOpen(true)}
          >
            {t.goats.profile.editButton}
          </Button>
        )}
      </div>

      {/* Offline Profile Cache Banner */}
      {(offlineCachedAt || hasPendingForGoat) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs text-[#92400E]"
        >
          <span>
            {offlineCachedAt
              ? `Viewing synchronized offline profile from IndexedDB (cached ${new Date(offlineCachedAt).toLocaleString()}).`
              : 'This goat has pending offline changes waiting to synchronize.'}
          </span>
          {hasPendingForGoat && (
            <span className="rounded-full bg-[#D97706] px-2.5 py-0.5 text-[10px] font-bold text-white">
              Pending Sync
            </span>
          )}
        </div>
      )}

      {/* Goat Identity Header Card */}
      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <GoatAvatar
              photoUrl={goat.primaryPhotoUrl}
              name={goat.name}
              tagNumber={goat.tagNumber}
              size="lg"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-[#C5E3CB] bg-[#EEF7F0] px-2.5 py-1 font-mono text-sm font-bold text-[#132A1F]">
                  {goat.tagNumber}
                </span>
                <GoatStatusBadge status={goat.status} />
                {goat.isBirthDateEstimated && goat.dateOfBirth && (
                  <span className="rounded-full border border-[#E2E6DC] bg-[#FAFBF9] px-2 py-0.5 text-[11px] font-medium text-[#54625A]">
                    {t.goats.profile.estimatedBadge} DOB
                  </span>
                )}
              </div>
              <h1 className="truncate text-2xl font-bold text-[#132A1F]">
                {goat.name || goat.tagNumber}
              </h1>
              <p className="text-sm text-[#54625A]">
                {goat.breed} •{' '}
                {t.goats.sexLabels[goat.sex] ?? goat.sex} •{' '}
                {goat.ageDisplay} •{' '}
                {goat.penName || t.goats.profile.penUnassigned}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:text-right shrink-0">
            <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] px-4 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64746A]">
                {t.goats.profile.overview.currentWeight}
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold text-[#132A1F]">
                {goat.currentWeightKg !== null
                  ? `${goat.currentWeightKg.toFixed(1)} kg`
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] px-4 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64746A]">
                {t.goats.profile.overview.offspringCount}
              </p>
              <p className="mt-0.5 font-mono text-lg font-bold text-[#132A1F]">
                {profile.family.offspring.length}
              </p>
            </div>
          </div>
        </div>

        {isArchived && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#D4DBD0] bg-[#FAFBF9] px-3.5 py-2.5 text-xs font-medium text-[#54625A]">
            <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
            <span>
              {t.goats.profile.overview.archivedNotice}{' '}
              <strong className="text-[#132A1F]">
                {t.goats.statusLabels[goat.status]}
              </strong>
              {goat.soldAt ? ` (${goat.soldAt})` : ''}
              {goat.deceasedAt ? ` (${goat.deceasedAt})` : ''}.
            </span>
          </div>
        )}
      </Card>

      {/* 10-Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Goat profile history tabs"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[#E2E6DC] bg-white p-2 shadow-2xs"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'text-[#54625A] hover:bg-[#F6F7F4] hover:text-[#132A1F]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && tab.badge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EEF7F0] text-[#1B4332]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {/* 1. Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t.goats.profile.overview.demographicsTitle} />
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.columns.id}</dt>
                <dd className="mt-0.5 font-mono font-bold text-[#132A1F]">
                  {goat.tagNumber}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.columns.name}</dt>
                <dd className="mt-0.5 font-semibold text-[#132A1F]">
                  {goat.name || '—'}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.columns.sex}</dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {t.goats.sexLabels[goat.sex] ?? goat.sex}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.columns.breed}</dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {goat.breed}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.form.dobLabel}</dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {goat.dateOfBirth || t.goats.profile.ageUnknown}{' '}
                  {goat.dateOfBirth ? `(${goat.ageDisplay})` : ''}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">{t.goats.form.penLabel}</dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {goat.penName || t.goats.profile.penUnassigned}
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title={t.goats.profile.overview.acquisitionTitle} />
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">
                  {t.goats.form.acqDateLabel}
                </dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {goat.acquisitionDate || '—'}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">
                  {t.goats.form.acqSourceLabel}
                </dt>
                <dd className="mt-0.5 font-medium text-[#132A1F]">
                  {t.goats.sourceLabels[goat.acquisitionSource] ??
                    goat.acquisitionSource}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">
                  {t.goats.profile.overview.acquisitionPrice}
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#132A1F]">
                  {formatEtb(goat.acquisitionPriceEtb)}
                </dd>
              </div>
              <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3">
                <dt className="text-xs text-[#64746A]">
                  {t.goats.profile.overview.initialWeight}
                </dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#132A1F]">
                  {goat.initialWeightKg !== null
                    ? `${goat.initialWeightKg.toFixed(1)} kg`
                    : '—'}
                </dd>
              </div>
              {goat.acquisitionSourceDetail && (
                <div className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3 sm:col-span-2">
                  <dt className="text-xs text-[#64746A]">
                    {t.goats.form.acqDetailLabel}
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#132A1F]">
                    {goat.acquisitionSourceDetail}
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader title={t.goats.profile.overview.notesTitle} />
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#34433B]">
              {goat.notes || t.goats.profile.overview.noNotes}
            </p>
          </Card>
        </div>
      )}

      {/* 2. Photos */}
      {activeTab === 'photos' && (
        <Card>
          <CardHeader
            title={t.goats.profile.photos.title}
            subtitle={t.goats.profile.photos.subtitle}
          />

          {profile.permissions.canEdit && (
            <div className="mb-6 space-y-4 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder={t.goats.profile.photos.captionPlaceholder}
                  className="min-h-[40px] flex-1 min-w-[200px] rounded-lg border border-[#CFD7CA] bg-white px-3 text-sm"
                />
                <label className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#CFD7CA] bg-white px-3.5 text-xs font-semibold text-[#132A1F] hover:bg-[#EEF7F0] cursor-pointer">
                  <ImagePlus className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>{t.goats.profile.photos.uploadFromDevice}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleSelectNewPhoto(e)}
                    className="sr-only"
                  />
                </label>

                <label className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1B4332] px-4 text-xs font-semibold text-white hover:bg-[#132A1F] cursor-pointer">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>{t.goats.profile.photos.captureCamera}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handleSelectNewPhoto(e)}
                    className="sr-only"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[#64746A]">
                {t.goats.profile.photos.formatHint}
              </p>

              {pendingPhotoPreview && (
                <div className="flex flex-col gap-4 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <img
                      src={pendingPhotoPreview.dataUrl}
                      alt={t.goats.profile.photos.previewTitle}
                      className="h-24 w-24 rounded-xl border border-[#D4DBD0] object-cover shadow-xs"
                    />
                    <div className="text-xs text-[#1B4332]">
                      <p className="font-bold">
                        {t.goats.profile.photos.previewTitle}
                      </p>
                      <p className="mt-1 text-[11px] text-[#2D6A4F]">
                        {pendingPhotoPreview.width}×{pendingPhotoPreview.height}{' '}
                        px •{' '}
                        {formatImageBytes(pendingPhotoPreview.compressedBytes)}
                      </p>
                      {photoCaption.trim() && (
                        <p className="mt-1 text-[11px] italic text-[#3E4C43]">
                          “{photoCaption.trim()}”
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={uploadingPhoto}
                      onClick={() => setPendingPhotoPreview(null)}
                    >
                      {t.goats.profile.photos.cancelPreview}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={uploadingPhoto}
                      onClick={() => void handleConfirmPhotoUpload()}
                    >
                      {uploadingPhoto
                        ? t.goats.form.saving
                        : t.goats.profile.photos.uploadButton}
                    </Button>
                  </div>
                </div>
              )}

              {replacingPhotoId && replacePreview && (
                <div className="flex flex-col gap-4 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <img
                      src={replacePreview.dataUrl}
                      alt={t.goats.profile.photos.replacingTitle}
                      className="h-24 w-24 rounded-xl border border-[#D97706] object-cover shadow-xs"
                    />
                    <div className="text-xs text-[#78350F]">
                      <p className="font-bold">
                        {t.goats.profile.photos.replacingTitle}
                      </p>
                      <p className="mt-1 text-[11px]">
                        {replacePreview.width}×{replacePreview.height} px •{' '}
                        {formatImageBytes(replacePreview.compressedBytes)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={uploadingPhoto}
                      onClick={() => {
                        setReplacingPhotoId(null);
                        setReplacePreview(null);
                      }}
                    >
                      {t.goats.profile.photos.cancelPreview}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={uploadingPhoto}
                      onClick={() => void handleConfirmReplacePhoto()}
                    >
                      {t.goats.profile.photos.confirmReplace}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {photoError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              {photoError}
            </div>
          )}

          {profile.photos.length === 0 ? (
            <EmptyState
              icon={<ImageIcon className="h-6 w-6" />}
              title={t.goats.profile.photos.empty}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profile.photos.map((photo) => (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-[#E2E6DC] bg-white"
                >
                  <div className="relative aspect-[4/3] bg-[#F6F7F4]">
                    <img
                      src={resolveMediaUrl(photo.photoUrl) ?? photo.photoUrl}
                      alt={photo.caption || goat.tagNumber}
                      className="h-full w-full object-cover"
                    />
                    {photo.isPrimary && (
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#1B4332] px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A] shadow-xs">
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        {t.goats.profile.photos.primaryBadge}
                      </span>
                    )}
                  </div>
                  <div className="space-y-3 p-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#132A1F]">
                        {photo.caption || goat.tagNumber}
                      </p>
                      <p className="text-[11px] text-[#64746A]">
                        {photo.takenAt || photo.createdAt.slice(0, 10)}
                      </p>
                    </div>
                    {profile.permissions.canEdit && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEFE8] pt-2.5">
                        {!photo.isPrimary && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleSetPrimary(photo.id)}
                          >
                            {t.goats.profile.photos.setPrimary}
                          </Button>
                        )}
                        <label className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#CFD7CA] bg-white px-2.5 text-xs font-medium text-[#132A1F] hover:bg-[#F6F7F4] cursor-pointer">
                          <RefreshCw className="h-3 w-3 text-[#2D6A4F]" aria-hidden="true" />
                          <span>{t.goats.profile.photos.replacePhoto}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) =>
                              void handleSelectReplacePhoto(photo.id, e)
                            }
                            className="sr-only"
                          />
                        </label>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" />}
                          onClick={() => void handleDeletePhoto(photo.id)}
                        >
                          <span className="text-[#B91C1C]">
                            {t.goats.profile.photos.deletePhoto}
                          </span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 3. Family */}
      {activeTab === 'family' && (
        <div className="space-y-6">
          {/* Visual Family Tree */}
          <Card>
            <CardHeader
              title={t.goats.profile.family.treeTitle}
              subtitle={t.goats.profile.family.treeSubtitle}
              action={
                profile.permissions.canEdit && goat.sex === 'FEMALE' ? (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Baby className="h-4 w-4" />}
                    onClick={() => setNewbornModalOpen(true)}
                  >
                    {t.goats.profile.family.registerKidForMother}
                  </Button>
                ) : undefined
              }
            />
            <FamilyTreeDiagram profile={profile} />
          </Card>

          {/* Biological Parents & Origin */}
          <Card>
            <CardHeader title={t.goats.profile.family.parentsTitle} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ParentLinkCard
                title={t.goats.profile.family.motherTitle}
                parent={profile.family.mother}
                emptyLabel={t.goats.profile.family.unknownParent}
              />
              <ParentLinkCard
                title={t.goats.profile.family.fatherTitle}
                parent={profile.family.father}
                emptyLabel={t.goats.profile.family.unknownParent}
              />
            </div>

            {profile.family.originBirth && (
              <div className="mt-4 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 text-xs">
                <p className="font-semibold text-[#1B4332]">
                  {t.goats.profile.family.originBirthTitle}
                </p>
                <p className="mt-1 text-[#2D6A4F]">
                  Kidding Date: {profile.family.originBirth.kiddingDate} •{' '}
                  {t.goats.profile.family.birthWeightLabel}:{' '}
                  {profile.family.originBirth.birthWeightKg !== null
                    ? `${profile.family.originBirth.birthWeightKg} kg`
                    : '—'}{' '}
                  • Colostrum:{' '}
                  {profile.family.originBirth.colostrumGiven ? 'Yes' : 'No'}
                  {profile.family.originBirth.weaningDate
                    ? ` • Weaned: ${profile.family.originBirth.weaningDate} (${profile.family.originBirth.weaningWeightKg ?? '—'} kg)`
                    : ''}
                </p>
              </div>
            )}
          </Card>

          {/* Separate Foster / Nursing Mother Management */}
          <Card>
            <CardHeader
              title={t.goats.profile.family.fosterMotherTitle}
              subtitle={t.goats.profile.family.fosterMotherHint}
            />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <ParentLinkCard
                title={t.goats.profile.family.assignFosterLabel}
                parent={profile.family.fosterMother}
                emptyLabel={t.goats.profile.family.noFosterMother}
              />

              {profile.permissions.canEdit && (
                <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="foster-mother-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#54625A]"
                    >
                      {t.goats.profile.family.assignFosterLabel}
                    </label>
                    <select
                      id="foster-mother-select"
                      value={selectedFosterId}
                      onChange={(e) => setSelectedFosterId(e.target.value)}
                      className="block w-full min-h-[40px] rounded-lg border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
                    >
                      <option value="">
                        {t.goats.profile.family.noFosterMother}
                      </option>
                      {fosterOptions.map((doe) => (
                        <option key={doe.id} value={doe.id}>
                          {doe.tagNumber}
                          {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      loading={savingFoster}
                      onClick={() => void handleSaveFosterMother()}
                    >
                      {t.goats.profile.family.saveFosterButton}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {fosterNotice && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-3.5 py-2 text-xs font-medium text-[#1B4332]"
              >
                {fosterNotice}
              </div>
            )}
            {fosterError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
              >
                {fosterError}
              </div>
            )}

            {profile.family.fosteredKids.length > 0 && (
              <div className="mt-5 border-t border-[#ECEFE8] pt-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#54625A]">
                  {t.goats.profile.family.fosteredKidsTitle} (
                  {profile.family.fosteredKids.length})
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {profile.family.fosteredKids.map((fk) => (
                    <Link
                      key={fk.id}
                      to={`/goats/${fk.id}`}
                      className="flex items-center gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 hover:border-[#D97706]"
                    >
                      <GoatAvatar
                        photoUrl={fk.primaryPhotoUrl}
                        name={fk.name}
                        tagNumber={fk.tagNumber}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-xs font-bold text-[#78350F]">
                          {fk.tagNumber}
                        </span>
                        <p className="truncate text-xs font-semibold text-[#92400E]">
                          {fk.name || fk.tagNumber}
                        </p>
                        <p className="text-[11px] text-[#B45309]">
                          Bio Dam: {fk.biologicalMotherTagNumber ?? 'Unknown'}
                        </p>
                      </div>
                      <GoatStatusBadge status={fk.status} />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Two-way Biological Kids / Offspring */}
          <Card>
            <CardHeader title={t.goats.profile.family.offspringTitle} />
            {profile.family.birthKids.length === 0 &&
            profile.family.offspring.length === 0 ? (
              <EmptyState
                icon={<Baby className="h-5 w-5" />}
                title={t.goats.profile.family.noOffspring}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profile.family.birthKids.map((bk) => {
                  const statusValue = bk.currentStatus ?? bk.birthStatus;
                  const isBirthLoss =
                    !bk.currentStatus &&
                    (bk.birthStatus === 'STILLBORN' ||
                      bk.birthStatus === 'DIED_NEONATAL');

                  const content = (
                    <>
                      <GoatAvatar
                        photoUrl={bk.primaryPhotoUrl}
                        name={bk.name}
                        tagNumber={bk.kidTagNumber}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-md border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                          {bk.kidTagNumber}
                        </span>
                        <p className="mt-1 truncate text-sm font-semibold text-[#132A1F]">
                          {bk.name || bk.kidTagNumber}
                        </p>
                        <p className="text-[11px] text-[#64746A]">
                          {t.goats.sexLabels[
                            bk.sex as keyof typeof t.goats.sexLabels
                          ] ?? bk.sex}{' '}
                          • {bk.birthDate}
                          {bk.birthWeightKg !== null
                            ? ` • ${bk.birthWeightKg} kg`
                            : ''}
                        </p>
                      </div>
                      {isBirthLoss ? (
                        <span className="rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                          {bk.birthStatus === 'STILLBORN'
                            ? t.goats.profile.family.stillbornBadge
                            : t.goats.profile.family.deadNeonatalBadge}
                        </span>
                      ) : (
                        <GoatStatusBadge
                          status={statusValue as GoatStatusValue}
                        />
                      )}
                    </>
                  );

                  return bk.kidGoatId ? (
                    <Link
                      key={`bk-${bk.id}`}
                      to={`/goats/${bk.kidGoatId}`}
                      className="flex items-center gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 transition-colors hover:border-[#2D6A4F] hover:bg-white"
                    >
                      {content}
                    </Link>
                  ) : (
                    <div
                      key={`bk-${bk.id}`}
                      className="flex items-center gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 p-3.5"
                    >
                      {content}
                    </div>
                  );
                })}

                {profile.family.offspring
                  .filter(
                    (child) =>
                      !profile.family.birthKids.some(
                        (bk) => bk.kidGoatId === child.id
                      )
                  )
                  .map((kid) => (
                    <Link
                      key={kid.id}
                      to={`/goats/${kid.id}`}
                      className="flex items-center gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 transition-colors hover:border-[#2D6A4F] hover:bg-white"
                    >
                      <GoatAvatar
                        photoUrl={kid.primaryPhotoUrl}
                        name={kid.name}
                        tagNumber={kid.tagNumber}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="inline-block rounded-md border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                          {kid.tagNumber}
                        </span>
                        <p className="mt-1 truncate text-sm font-semibold text-[#132A1F]">
                          {kid.name || kid.tagNumber}
                        </p>
                        <p className="text-[11px] text-[#64746A]">
                          {t.goats.sexLabels[kid.sex]} •{' '}
                          {kid.dateOfBirth || '—'}
                        </p>
                      </div>
                      <GoatStatusBadge status={kid.status} />
                    </Link>
                  ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title={t.goats.profile.family.siblingsTitle} />
            {profile.family.siblings.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title={t.goats.profile.family.noSiblings}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profile.family.siblings.map((sib) => (
                  <Link
                    key={sib.id}
                    to={`/goats/${sib.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 hover:border-[#2D6A4F]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#132A1F]">
                        {sib.tagNumber}
                      </span>
                      <p className="truncate text-sm font-semibold text-[#132A1F]">
                        {sib.name || sib.tagNumber}
                      </p>
                      <p className="text-[11px] text-[#64746A]">
                        Shared: {sib.sharedParent}
                      </p>
                    </div>
                    <GoatStatusBadge status={sib.status} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 4. Breeding History */}
      {activeTab === 'breeding' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.breeding} />
          {profile.breedingHistory.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-5 w-5" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Mate</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Expected Due</th>
                    <th className="px-4 py-3">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {profile.breedingHistory.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-medium">{b.breedingDate}</td>
                      <td className="px-4 py-3">{b.roleInMating}</td>
                      <td className="px-4 py-3">
                        {b.mate ? (
                          <Link
                            to={`/goats/${b.mate.id}`}
                            className="font-semibold text-[#2D6A4F] hover:underline"
                          >
                            {b.mate.tagNumber}
                            {b.mate.name ? ` (${b.mate.name})` : ''}
                          </Link>
                        ) : (
                          b.sireExternalInfo || 'Unknown'
                        )}
                      </td>
                      <td className="px-4 py-3">{b.breedingMethod}</td>
                      <td className="px-4 py-3">{b.expectedDueDate || '—'}</td>
                      <td className="px-4 py-3 font-semibold">{b.outcome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 5. Pregnancy History */}
      {activeTab === 'pregnancy' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.pregnancy} />
          {profile.pregnancyHistory.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="space-y-3">
              {profile.pregnancyHistory.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-[#132A1F]">
                      Check Date: {p.checkDate} • Method: {p.confirmationMethod}
                    </p>
                    <p className="text-[#54625A]">
                      Expected Kidding: {p.expectedKiddingDate || '—'}
                      {p.estimatedFetusCount
                        ? ` • Estimated Kids: ${p.estimatedFetusCount}`
                        : ''}
                      {p.checkedByName ? ` • By: ${p.checkedByName}` : ''}
                    </p>
                    {p.notes && <p className="text-[#34433B]">{p.notes}</p>}
                  </div>
                  <span className="self-start rounded-full border border-[#D4DBD0] bg-white px-3 py-1 text-xs font-bold text-[#1B4332]">
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 6. Birth History */}
      {activeTab === 'births' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.births} />
          {profile.birthHistory.ownBirth && (
            <div className="mb-5 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 text-xs">
              <p className="font-bold text-[#1B4332]">
                Animal&apos;s Own Birth Record
              </p>
              <p className="mt-1 text-[#2D6A4F]">
                Date: {profile.birthHistory.ownBirth.kiddingDate} •{' '}
                {profile.birthHistory.ownBirth.birthType} (
                {profile.birthHistory.ownBirth.deliveryType}) • Birth Weight:{' '}
                {profile.birthHistory.ownBirth.birthWeightKg ?? '—'} kg
              </p>
            </div>
          )}

          {profile.birthHistory.asParent.length === 0 ? (
            <EmptyState
              icon={<Baby className="h-5 w-5" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="space-y-4">
              {profile.birthHistory.asParent.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEFE8] pb-2.5">
                    <p className="text-sm font-bold text-[#132A1F]">
                      {b.kiddingDate} — {b.birthType} ({b.deliveryType})
                    </p>
                    <span className="font-semibold text-[#1B4332]">
                      Live: {b.liveKidsCount} / Total: {b.totalKidsBorn}{' '}
                      {b.stillbornCount > 0
                        ? `(Stillborn: ${b.stillbornCount})`
                        : ''}
                    </span>
                  </div>
                  {b.complications && (
                    <p className="mt-2 font-medium text-[#991B1B]">
                      Complications: {b.complications}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.kids.map((k) =>
                      k.kidGoatId ? (
                        <Link
                          key={k.id}
                          to={`/goats/${k.kidGoatId}`}
                          className="rounded-lg border border-[#C5E3CB] bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-[#132A1F] hover:border-[#2D6A4F]"
                        >
                          {k.kidTagNumber}
                          {k.temporaryName ? ` (${k.temporaryName})` : ''} •{' '}
                          {k.birthStatus}
                        </Link>
                      ) : (
                        <span
                          key={k.id}
                          className="rounded-lg border border-[#E2E6DC] bg-white px-2.5 py-1.5 font-mono text-xs text-[#64746A]"
                        >
                          {k.kidTagNumber} • {k.birthStatus}
                        </span>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 7. Health History */}
      {activeTab === 'health' && (
        <div className="space-y-6">
          <Card>
            <CardHeader title="Clinical Health Cases" />
            {profile.healthHistory.clinicalCases.length === 0 ? (
              <EmptyState
                icon={<Stethoscope className="h-5 w-5" />}
                title={t.goats.profile.emptyTab}
              />
            ) : (
              <div className="space-y-3">
                {profile.healthHistory.clinicalCases.map((hc) => (
                  <div
                    key={hc.id}
                    className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#132A1F]">
                        {hc.diagnosis || hc.symptomSummary}
                      </span>
                      <span className="rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 font-semibold text-[#9A3412]">
                        {hc.severity} • {hc.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[#54625A]">
                      {hc.recordedAt.slice(0, 10)} • Symptoms: {hc.symptomSummary}
                      {hc.temperatureC !== null ? ` • Temp: ${hc.temperatureC}°C` : ''}
                      {hc.quarantineRequired ? ' • Quarantine Required' : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Treatments & Deworming" />
            {profile.healthHistory.treatments.length === 0 &&
            profile.healthHistory.dewormings.length === 0 ? (
              <EmptyState
                icon={<Stethoscope className="h-5 w-5" />}
                title={t.goats.profile.emptyTab}
              />
            ) : (
              <div className="space-y-4">
                {profile.healthHistory.treatments.map((tr) => (
                  <div
                    key={tr.id}
                    className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[#132A1F]">
                      Treatment: {tr.medicationName} ({tr.dosage}, {tr.route})
                    </p>
                    <p className="mt-1 text-[#54625A]">
                      Start: {tr.startDate}
                      {tr.endDate ? ` → ${tr.endDate}` : ''}
                      {tr.withdrawalUntil
                        ? ` • Withdrawal until: ${tr.withdrawalUntil}`
                        : ''}
                    </p>
                  </div>
                ))}
                {profile.healthHistory.dewormings.map((dw) => (
                  <div
                    key={dw.id}
                    className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[#132A1F]">
                      Deworming: {dw.productName} ({dw.dosage})
                    </p>
                    <p className="mt-1 text-[#54625A]">
                      Date: {dw.administeredDate}
                      {dw.nextDueDate ? ` • Next due: ${dw.nextDueDate}` : ''}
                      {dw.famachaScore ? ` • FAMACHA: ${dw.famachaScore}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 8. Vaccination History */}
      {activeTab === 'vaccination' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.vaccination} />
          {profile.vaccinationHistory.length === 0 ? (
            <EmptyState
              icon={<Syringe className="h-5 w-5" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Vaccine</th>
                    <th className="px-4 py-3">Disease Target</th>
                    <th className="px-4 py-3">Batch / Lot</th>
                    <th className="px-4 py-3">Next Due</th>
                    <th className="px-4 py-3">Administered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {profile.vaccinationHistory.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-3 font-medium">
                        {v.administeredDate}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#132A1F]">
                        {v.vaccineName}
                      </td>
                      <td className="px-4 py-3">{v.diseaseTarget}</td>
                      <td className="px-4 py-3 font-mono">
                        {v.batchNumber || '—'}
                      </td>
                      <td className="px-4 py-3">{v.nextDueDate || '—'}</td>
                      <td className="px-4 py-3">{v.administeredByName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 9. Weight History */}
      {activeTab === 'weight' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.weight} />
          {profile.weightHistory.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <>
              <WeightSparkline points={profile.weightHistory} />
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Weight (kg)</th>
                      <th className="px-4 py-3 text-right">Change</th>
                      <th className="px-4 py-3 text-right">ADG (g/day)</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {profile.weightHistory.map((w) => (
                      <tr key={w.id}>
                        <td className="px-4 py-3 font-medium">{w.measuredAt}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-[#132A1F]">
                          {w.weightKg.toFixed(2)} kg
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {w.changeKg !== null
                            ? `${w.changeKg >= 0 ? '+' : ''}${w.changeKg.toFixed(2)} kg`
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">
                          {w.adgGramsPerDay !== null
                            ? `${w.adgGramsPerDay} g/d`
                            : '—'}
                        </td>
                        <td className="px-4 py-3">{w.measurementMethod}</td>
                        <td className="px-4 py-3 text-[#54625A]">
                          {w.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      {/* 10. Financial History */}
      {activeTab === 'financial' && (
        <Card>
          <CardHeader title={t.goats.profile.tabs.financial} />
          {!profile.permissions.canViewFinance || !profile.financialHistory ? (
            <div className="flex items-center gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4 text-xs text-[#54625A]">
              <Lock className="h-5 w-5 shrink-0 text-[#54625A]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#132A1F]">
                  {t.goats.profile.financeRestrictedTitle}
                </p>
                <p className="mt-0.5">{t.goats.profile.financeRestrictedDesc}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#B7DFC3] bg-[#EEF7F0] p-3.5">
                  <p className="text-xs text-[#2D6A4F]">Total Income</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#1B4332]">
                    {formatEtb(profile.financialHistory.totalIncomeEtb)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3.5">
                  <p className="text-xs text-[#92400E]">Total Expenses</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#92400E]">
                    {formatEtb(profile.financialHistory.totalExpenseEtb)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
                  <p className="text-xs text-[#54625A]">Net Balance</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#132A1F]">
                    {formatEtb(profile.financialHistory.netEtb)}
                  </p>
                </div>
              </div>

              {profile.financialHistory.transactions.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="h-5 w-5" />}
                  title={t.goats.profile.emptyTab}
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Description</th>
                        <th className="px-4 py-3">Receipt</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {profile.financialHistory.transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-4 py-3 font-medium">
                            {tx.transactionDate}
                          </td>
                          <td className="px-4 py-3 font-semibold">{tx.type}</td>
                          <td className="px-4 py-3">{tx.category}</td>
                          <td className="px-4 py-3">{tx.description}</td>
                          <td className="px-4 py-3">
                            {tx.receiptUrl ? (
                              <a
                                href={resolveMediaUrl(tx.receiptUrl) ?? '#'}
                                target="_blank"
                                rel="noreferrer"
                                className="font-semibold text-[#1B4332] hover:underline"
                              >
                                {tx.receiptFileName || 'View Receipt'}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#132A1F]">
                            {formatEtb(tx.amountEtb)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Edit Goat Modal */}
      <GoatFormModal
        open={editOpen}
        mode="edit"
        initialGoat={goat}
        onClose={() => setEditOpen(false)}
        onSuccess={() => {
          setEditOpen(false);
          void loadProfile();
        }}
      />

      {/* Register Newborn Kid Modal */}
      <NewbornKidModal
        open={newbornModalOpen}
        defaultMotherId={goat.sex === 'FEMALE' ? goat.id : undefined}
        onClose={() => setNewbornModalOpen(false)}
        onSuccess={() => {
          setNewbornModalOpen(false);
          void loadProfile();
        }}
      />
    </div>
  );
}
