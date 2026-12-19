import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest, getStoredToken } from '../lib/apiClient';
import {
  offlineDb,
  type OfflineSyncItem,
  type SyncModuleName,
  type SyncOperationName,
} from '../lib/offlineDb';
import {
  downloadOfflinePack,
  runOfflineSyncQueue,
  type SyncRunSummary,
} from '../lib/offlineSyncEngine';
import {
  isRunningStandalone,
  registerServiceWorker,
  type BeforeInstallPromptEvent,
  type SwRegistrationState,
} from '../lib/pwa';
import type { HealthApiResponse } from '../types/common';

export type GlobalSyncStatus =
  | 'offline'
  | 'syncing'
  | 'attention'
  | 'pending'
  | 'synced';

export interface EnqueueMutationInput {
  module: SyncModuleName;
  operation: SyncOperationName;
  action: 'CREATE' | 'UPDATE';
  payloadSummary: string;
  payload: Record<string, unknown>;
  targetEntityId?: string | null;
  localTempId?: string | null;
  expectedUpdatedAt?: string | null;
}

interface NetworkContextValue {
  isOnline: boolean;
  syncQueue: OfflineSyncItem[];
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  syncedHistoryCount: number;
  syncStatus: GlobalSyncStatus;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  offlinePackUpdatedAt: string | null;
  lastSyncSummary: SyncRunSummary | null;
  indexedDbReady: boolean;
  swState: SwRegistrationState;
  apiHealth: HealthApiResponse | null;
  apiReachable: boolean;
  checkingHealth: boolean;
  canInstallPwa: boolean;
  isStandalone: boolean;
  syncDrawerOpen: boolean;
  setSyncDrawerOpen: (open: boolean) => void;
  refreshHealth: () => Promise<boolean>;
  refreshSyncQueue: () => Promise<void>;
  queueMutation: (input: EnqueueMutationInput) => Promise<OfflineSyncItem>;
  syncNow: () => Promise<SyncRunSummary | null>;
  syncOfflinePackNow: () => Promise<boolean>;
  resolveConflictKeepLocal: (clientEventId: string) => Promise<void>;
  resolveConflictKeepServer: (clientEventId: string) => Promise<void>;
  retryFailedItem: (clientEventId: string) => Promise<void>;
  discardSyncItem: (clientEventId: string) => Promise<void>;
  clearCompletedHistory: () => Promise<void>;
  installPwa: () => Promise<void>;
}

const NetworkContext = createContext<NetworkContextValue | null>(null);

function emitSyncCompleted(summary: SyncRunSummary): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SyncRunSummary>('agfms:sync-completed', { detail: summary })
    );
  }
}

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncQueue, setSyncQueue] = useState<OfflineSyncItem[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [offlinePackUpdatedAt, setOfflinePackUpdatedAt] = useState<
    string | null
  >(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncRunSummary | null>(
    null
  );
  const [indexedDbReady, setIndexedDbReady] = useState<boolean>(false);
  const [swState, setSwState] = useState<SwRegistrationState>('pending');
  const [apiHealth, setApiHealth] = useState<HealthApiResponse | null>(null);
  const [apiReachable, setApiReachable] = useState<boolean>(false);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    isRunningStandalone()
  );
  const [syncDrawerOpen, setSyncDrawerOpen] = useState<boolean>(false);

  const syncLockRef = useRef<Promise<SyncRunSummary | null> | null>(null);
  const packFetchedOnceRef = useRef<boolean>(false);

  const refreshSyncQueue = useCallback(async () => {
    const items = await offlineDb.listSyncQueue();
    setSyncQueue(items);
  }, []);

  const refreshHealth = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      setApiHealth(null);
      setApiReachable(false);
      return false;
    }

    setCheckingHealth(true);
    try {
      const data = await apiRequest<HealthApiResponse>('/health', {
        timeoutMs: 4000,
      });
      setIsOnline(true);
      setApiHealth(data);
      setApiReachable(true);
      return true;
    } catch {
      setApiHealth(null);
      setApiReachable(false);
      return false;
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  const syncNow = useCallback(async (): Promise<SyncRunSummary | null> => {
    if (syncLockRef.current) {
      return syncLockRef.current;
    }

    const token = getStoredToken();
    if (!token) {
      return null;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOnline(false);
      return null;
    }

    const run = (async (): Promise<SyncRunSummary | null> => {
      setIsSyncing(true);
      try {
        const result = await runOfflineSyncQueue({
          onProgress: refreshSyncQueue,
          refreshPackAfter: true,
        });
        setLastSyncSummary(result);
        if (result.synced > 0) {
          setLastSyncedAt(new Date().toISOString());
          const packMeta = await offlineDb.getModuleSnapshot<{
            updatedAt: string;
          }>('offlinePack:meta');
          if (packMeta?.data?.updatedAt) {
            setOfflinePackUpdatedAt(packMeta.data.updatedAt);
          }
          emitSyncCompleted(result);
        }
        if (result.stoppedByOffline) {
          setApiReachable(false);
        }
        await refreshSyncQueue();
        return result;
      } finally {
        setIsSyncing(false);
        syncLockRef.current = null;
      }
    })();

    syncLockRef.current = run;
    return run;
  }, [refreshSyncQueue]);

  const syncOfflinePackNow = useCallback(async (): Promise<boolean> => {
    const token = getStoredToken();
    if (!token) return false;
    const reachable = await refreshHealth();
    if (!reachable) return false;
    const updatedAt = await downloadOfflinePack();
    if (updatedAt) {
      setOfflinePackUpdatedAt(updatedAt);
      return true;
    }
    return false;
  }, [refreshHealth]);

  const queueMutation = useCallback(
    async (input: EnqueueMutationInput): Promise<OfflineSyncItem> => {
      const entry = await offlineDb.enqueueMutation(input);
      await refreshSyncQueue();
      return entry;
    },
    [refreshSyncQueue]
  );

  const resolveConflictKeepLocal = useCallback(
    async (clientEventId: string) => {
      const items = await offlineDb.listSyncQueue();
      const target = items.find((i) => i.clientEventId === clientEventId);
      if (!target) return;

      await offlineDb.updateSyncMutation({
        ...target,
        forceOverwrite: true,
        status: 'pending',
        errorMessage: null,
      });
      await refreshSyncQueue();
      await syncNow();
    },
    [refreshSyncQueue, syncNow]
  );

  const resolveConflictKeepServer = useCallback(
    async (clientEventId: string) => {
      const items = await offlineDb.listSyncQueue();
      const target = items.find((i) => i.clientEventId === clientEventId);
      if (!target) return;

      await offlineDb.removeSyncMutation(clientEventId);
      if (target.localTempId) {
        await offlineDb.removeLocalGoatOverlay(target.localTempId);
      } else if (target.targetEntityId && target.operation === 'GOAT_UPDATE') {
        await offlineDb.removeLocalGoatOverlay(target.targetEntityId);
      }
      await refreshSyncQueue();
      await syncOfflinePackNow();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('agfms:sync-completed'));
      }
    },
    [refreshSyncQueue, syncOfflinePackNow]
  );

  const retryFailedItem = useCallback(
    async (clientEventId: string) => {
      const items = await offlineDb.listSyncQueue();
      const target = items.find((i) => i.clientEventId === clientEventId);
      if (!target) return;

      await offlineDb.updateSyncMutation({
        ...target,
        status: 'pending',
        errorMessage: null,
      });
      await refreshSyncQueue();
      await syncNow();
    },
    [refreshSyncQueue, syncNow]
  );

  const discardSyncItem = useCallback(
    async (clientEventId: string) => {
      const items = await offlineDb.listSyncQueue();
      const target = items.find((i) => i.clientEventId === clientEventId);
      await offlineDb.removeSyncMutation(clientEventId);
      if (target?.localTempId) {
        await offlineDb.removeLocalGoatOverlay(target.localTempId);
      } else if (target?.targetEntityId && target.operation === 'GOAT_UPDATE') {
        await offlineDb.removeLocalGoatOverlay(target.targetEntityId);
      }
      await refreshSyncQueue();
    },
    [refreshSyncQueue]
  );

  const clearCompletedHistory = useCallback(async () => {
    await offlineDb.clearCompletedSyncMutations();
    await refreshSyncQueue();
  }, [refreshSyncQueue]);

  // Initial startup + browser online/offline/install listeners
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      const reachable = await refreshHealth();
      if (reachable) {
        await syncNow();
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setApiReachable(false);
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    const handleAuthChanged = () => {
      if (getStoredToken()) {
        void refreshHealth().then(async (reachable) => {
          if (reachable) {
            await syncNow();
            if (!packFetchedOnceRef.current) {
              packFetchedOnceRef.current = true;
              const ts = await downloadOfflinePack();
              if (ts) setOfflinePackUpdatedAt(ts);
            }
          }
        });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('agfms:auth-changed', handleAuthChanged);

    void offlineDb.isAvailable().then(setIndexedDbReady);
    void offlineDb
      .getModuleSnapshot<{ updatedAt: string }>('offlinePack:meta')
      .then((meta) => {
        if (meta?.data?.updatedAt) {
          setOfflinePackUpdatedAt(meta.data.updatedAt);
        }
      });
    void refreshSyncQueue().then(() => {
      void refreshHealth().then((reachable) => {
        if (reachable && getStoredToken()) {
          void syncNow();
        }
      });
    });
    void registerServiceWorker().then(setSwState);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('agfms:auth-changed', handleAuthChanged);
    };
  }, [refreshHealth, refreshSyncQueue, syncNow]);

  // Background connectivity & auto-sync monitor:
  // Recovers automatically when backend/network returns even if navigator.onLine never toggled.
  useEffect(() => {
    const hasPending = syncQueue.some(
      (i) => i.status === 'pending' || i.status === 'syncing'
    );
    if (!hasPending && apiReachable && isOnline) {
      return;
    }

    const timer = window.setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      void refreshHealth().then((reachable) => {
        if (reachable && hasPending && getStoredToken()) {
          void syncNow();
        }
      });
    }, 15000);

    return () => window.clearInterval(timer);
  }, [syncQueue, apiReachable, isOnline, refreshHealth, syncNow]);

  const installPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }, [installPrompt]);

  const pendingCount = useMemo(
    () =>
      syncQueue.filter(
        (i) => i.status === 'pending' || i.status === 'syncing'
      ).length,
    [syncQueue]
  );

  const conflictCount = useMemo(
    () => syncQueue.filter((i) => i.status === 'conflict').length,
    [syncQueue]
  );

  const failedCount = useMemo(
    () => syncQueue.filter((i) => i.status === 'failed').length,
    [syncQueue]
  );

  const syncedHistoryCount = useMemo(
    () => syncQueue.filter((i) => i.status === 'synced').length,
    [syncQueue]
  );

  const syncStatus: GlobalSyncStatus = useMemo(() => {
    if (!isOnline || !apiReachable) return 'offline';
    if (isSyncing) return 'syncing';
    if (conflictCount > 0 || failedCount > 0) return 'attention';
    if (pendingCount > 0) return 'pending';
    return 'synced';
  }, [isOnline, apiReachable, isSyncing, conflictCount, failedCount, pendingCount]);

  const value = useMemo<NetworkContextValue>(
    () => ({
      isOnline,
      syncQueue,
      pendingCount,
      conflictCount,
      failedCount,
      syncedHistoryCount,
      syncStatus,
      isSyncing,
      lastSyncedAt,
      offlinePackUpdatedAt,
      lastSyncSummary,
      indexedDbReady,
      swState,
      apiHealth,
      apiReachable,
      checkingHealth,
      canInstallPwa: Boolean(installPrompt),
      isStandalone,
      syncDrawerOpen,
      setSyncDrawerOpen,
      refreshHealth,
      refreshSyncQueue,
      queueMutation,
      syncNow,
      syncOfflinePackNow,
      resolveConflictKeepLocal,
      resolveConflictKeepServer,
      retryFailedItem,
      discardSyncItem,
      clearCompletedHistory,
      installPwa,
    }),
    [
      isOnline,
      syncQueue,
      pendingCount,
      conflictCount,
      failedCount,
      syncedHistoryCount,
      syncStatus,
      isSyncing,
      lastSyncedAt,
      offlinePackUpdatedAt,
      lastSyncSummary,
      indexedDbReady,
      swState,
      apiHealth,
      apiReachable,
      checkingHealth,
      installPrompt,
      isStandalone,
      syncDrawerOpen,
      refreshHealth,
      refreshSyncQueue,
      queueMutation,
      syncNow,
      syncOfflinePackNow,
      resolveConflictKeepLocal,
      resolveConflictKeepServer,
      retryFailedItem,
      discardSyncItem,
      clearCompletedHistory,
      installPwa,
    ]
  );

  return (
    <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>
  );
}

export function useNetwork(): NetworkContextValue {
  const ctx = useContext(NetworkContext);
  if (!ctx) {
    throw new Error('useNetwork must be used within a NetworkProvider');
  }
  return ctx;
}
