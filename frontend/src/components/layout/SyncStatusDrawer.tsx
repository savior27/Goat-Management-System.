import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Download,
  HardDrive,
  RefreshCw,
  Trash2,
  UploadCloud,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import type { OfflineSyncItem } from '../../lib/offlineDb';
import { Button } from '../ui/Button';

function formatCompactRecord(data: unknown): string {
  if (!data || typeof data !== 'object') return '—';
  const obj = data as Record<string, unknown>;
  const entries = Object.entries(obj)
    .filter(
      ([k, v]) =>
        k !== 'primaryPhotoDataUrl' &&
        k !== 'photoDataUrl' &&
        v !== undefined &&
        v !== null &&
        v !== ''
    )
    .slice(0, 6);
  if (entries.length === 0) return '—';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' • ');
}

function SyncItemRow({
  item,
  busy,
  onKeepLocal,
  onKeepServer,
  onRetry,
  onDiscard,
}: {
  item: OfflineSyncItem;
  busy: boolean;
  onKeepLocal: (id: string) => Promise<void>;
  onKeepServer: (id: string) => Promise<void>;
  onRetry: (id: string) => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
}) {
  const badgeClasses: Record<OfflineSyncItem['status'], string> = {
    pending: 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]',
    syncing: 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1E40AF]',
    synced: 'border-[#B7DFC3] bg-[#E6F4EA] text-[#1B4332]',
    conflict: 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]',
    failed: 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]',
  };

  const statusLabels: Record<OfflineSyncItem['status'], string> = {
    pending: 'Pending Sync',
    syncing: 'Syncing...',
    synced: 'Synced',
    conflict: 'Conflict',
    failed: 'Failed',
  };

  return (
    <li className="rounded-xl border border-[#DCE2D7] bg-white p-3.5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#132A1F]">{item.payloadSummary}</p>
          <p className="mt-0.5 text-[11px] text-[#64746A]">
            {item.operation} • Queued {new Date(item.createdAt).toLocaleString()}
            {item.resolvedTagNumber ? ` • Canonical ID: ${item.resolvedTagNumber}` : ''}
          </p>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeClasses[item.status]}`}
        >
          {statusLabels[item.status]}
        </span>
      </div>

      {item.errorMessage && (
        <p className="mt-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#92400E]">
          {item.errorMessage}
        </p>
      )}

      {item.status === 'conflict' && item.conflictDetails && (
        <div className="mt-2.5 space-y-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[11px]">
          <p className="font-semibold text-[#991B1B]">
            Conflict Detected ({item.conflictDetails.conflictType})
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded border border-[#E5E7EB] bg-white p-2">
              <p className="font-semibold text-[#132A1F]">Your Offline Edit</p>
              <p className="mt-1 break-words text-[#4B5563]">
                {formatCompactRecord(item.conflictDetails.localPayload)}
              </p>
            </div>
            <div className="rounded border border-[#E5E7EB] bg-white p-2">
              <p className="font-semibold text-[#132A1F]">Current Server Record</p>
              <p className="mt-1 break-words text-[#4B5563]">
                {formatCompactRecord(item.conflictDetails.serverSnapshot)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() => void onKeepLocal(item.clientEventId)}
            >
              Apply My Offline Changes
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void onKeepServer(item.clientEventId)}
            >
              Keep Server Version
            </Button>
          </div>
        </div>
      )}

      {(item.status === 'failed' || item.status === 'pending') && (
        <div className="mt-2 flex flex-wrap gap-2">
          {item.status === 'failed' && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void onRetry(item.clientEventId)}
            >
              Retry Now
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void onDiscard(item.clientEventId)}
          >
            Discard Local Edit
          </Button>
        </div>
      )}
    </li>
  );
}

export function SyncStatusDrawer() {
  const { language } = useI18n();
  const {
    isOnline,
    apiReachable,
    syncQueue,
    pendingCount,
    conflictCount,
    failedCount,
    syncedHistoryCount,
    isSyncing,
    lastSyncedAt,
    offlinePackUpdatedAt,
    indexedDbReady,
    swState,
    canInstallPwa,
    isStandalone,
    syncDrawerOpen,
    setSyncDrawerOpen,
    syncNow,
    syncOfflinePackNow,
    resolveConflictKeepLocal,
    resolveConflictKeepServer,
    retryFailedItem,
    discardSyncItem,
    clearCompletedHistory,
    installPwa,
  } = useNetwork();

  const [busyAction, setBusyAction] = useState(false);
  const [packMessage, setPackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!syncDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSyncDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [syncDrawerOpen, setSyncDrawerOpen]);

  if (!syncDrawerOpen) return null;

  const handleManualSync = async () => {
    setBusyAction(true);
    setPackMessage(null);
    try {
      const res = await syncNow();
      if (res) {
        setPackMessage(
          `Sync finished: ${res.synced} applied${res.deduplicated ? ` (${res.deduplicated} deduplicated)` : ''}, ${res.conflicts} conflicts, ${res.failed} failed.`
        );
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleRefreshPack = async () => {
    setBusyAction(true);
    setPackMessage(null);
    try {
      const ok = await syncOfflinePackNow();
      setPackMessage(
        ok
          ? 'Offline pack refreshed in IndexedDB: goats, profiles, births, health, feeding & weight cached.'
          : 'Unable to reach server right now. Existing offline cache preserved safely.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const orderedQueue = [...syncQueue].sort((a, b) => b.sequence - a.sequence);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0D1E15]/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agfms-sync-drawer-title"
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-[#F6F7F4] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#DCE2D7] bg-white px-5 py-4">
          <div>
            <h2
              id="agfms-sync-drawer-title"
              className="flex items-center gap-2 text-base font-bold text-[#132A1F]"
            >
              {isOnline && apiReachable ? (
                <Wifi className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
              ) : (
                <WifiOff className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
              )}
              <span>
                {language === 'am'
                  ? 'የመስመር ውጭ ማመሳሰል ማዕከል'
                  : 'Offline Sync & Storage Center'}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64746A]">
              {isOnline && apiReachable
                ? 'Connected to AGFMS PostgreSQL Server — auto-sync enabled.'
                : 'Offline field mode active — changes are saved safely in IndexedDB.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSyncDrawerOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4] cursor-pointer"
            aria-label="Close sync panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
              <p className="text-[11px] text-[#64746A]">Pending</p>
              <p className="mt-1 text-xl font-bold text-[#B45309]">{pendingCount}</p>
            </div>
            <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
              <p className="text-[11px] text-[#64746A]">Conflicts</p>
              <p className="mt-1 text-xl font-bold text-[#991B1B]">{conflictCount}</p>
            </div>
            <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
              <p className="text-[11px] text-[#64746A]">Failed</p>
              <p className="mt-1 text-xl font-bold text-[#991B1B]">{failedCount}</p>
            </div>
            <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
              <p className="text-[11px] text-[#64746A]">Synced Log</p>
              <p className="mt-1 text-xl font-bold text-[#1B4332]">
                {syncedHistoryCount}
              </p>
            </div>
          </div>

          {/* Diagnostics & PWA */}
          <div className="rounded-xl border border-[#DCE2D7] bg-white p-3.5 text-xs text-[#3E4C43] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <HardDrive className="h-3.5 w-3.5 text-[#2D6A4F]" />
                IndexedDB Local Store
              </span>
              <span className="font-semibold text-[#132A1F]">
                {indexedDbReady ? 'Ready' : 'Unavailable'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Service Worker (Offline Shell)</span>
              <span className="font-semibold text-[#132A1F]">{swState}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Offline Pack Cached</span>
              <span className="text-[#132A1F]">
                {offlinePackUpdatedAt
                  ? new Date(offlinePackUpdatedAt).toLocaleString()
                  : 'Cache on load'}
              </span>
            </div>
            {lastSyncedAt && (
              <div className="flex items-center justify-between">
                <span>Last Completed Sync</span>
                <span className="text-[#132A1F]">
                  {new Date(lastSyncedAt).toLocaleString()}
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={busyAction || isSyncing || pendingCount === 0 || !isOnline}
              leftIcon={
                <UploadCloud
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-pulse' : ''}`}
                />
              }
              onClick={() => void handleManualSync()}
            >
              {isSyncing ? 'Syncing Queue...' : `Sync Pending (${pendingCount})`}
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={busyAction || !isOnline}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void handleRefreshPack()}
            >
              Cache Offline Pack
            </Button>

            {canInstallPwa && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={() => void installPwa()}
              >
                Install App
              </Button>
            )}

            {syncedHistoryCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                disabled={busyAction}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => void clearCompletedHistory()}
              >
                Clear Synced History
              </Button>
            )}
          </div>

          {isStandalone && (
            <p className="flex items-center gap-1.5 rounded-lg border border-[#B7DFC3] bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#1B4332]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Running as an installed Progressive Web App.
            </p>
          )}

          {packMessage && (
            <p className="rounded-lg border border-[#C5E3CB] bg-[#EEF7F0] px-3 py-2 text-xs font-medium text-[#1B4332]">
              {packMessage}
            </p>
          )}

          {conflictCount > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {conflictCount} sync conflict(s) paused safely without overwriting data. Choose whether to apply your offline change or keep the server record below.
              </span>
            </div>
          )}

          {/* Queue Items */}
          {orderedQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D4DBD0] bg-white px-4 py-8 text-center text-xs text-[#64746A]">
              <CloudOff className="mx-auto mb-2 h-6 w-6 text-[#9CA3AF]" />
              <p className="font-semibold text-[#132A1F]">
                Offline sync queue is empty
              </p>
              <p className="mt-1">
                Goats, births, health exams, feeding, and weight logs recorded while offline appear here and sync automatically once internet returns.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {orderedQueue.map((item) => (
                <SyncItemRow
                  key={item.clientEventId}
                  item={item}
                  busy={busyAction || isSyncing}
                  onKeepLocal={resolveConflictKeepLocal}
                  onKeepServer={resolveConflictKeepServer}
                  onRetry={retryFailedItem}
                  onDiscard={discardSyncItem}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
