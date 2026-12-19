import type {
  AuthUser,
  DashboardSummaryResponse,
  Language,
  SessionInfo,
} from '../types/common';
import type {
  BirthOverviewResponse,
  FeedingOverviewResponse,
  GoatListResponse,
  GoatProfileResponse,
  GoatSummary,
  ParentOptionsResponse,
  VeterinaryOverviewResponse,
  WeightOverviewResponse,
} from '../types/goats';

const DB_NAME = 'agfms_offline_db';
const DB_VERSION = 2;

export type SyncModuleName =
  | 'goats'
  | 'births'
  | 'health'
  | 'feeding'
  | 'weight';

export type SyncOperationName =
  | 'GOAT_CREATE'
  | 'GOAT_UPDATE'
  | 'BIRTH_CREATE'
  | 'BIRTH_POST_DELIVERY_UPDATE'
  | 'BIRTH_KID_UPDATE'
  | 'HEALTH_EXAM_CREATE'
  | 'HEALTH_EXAM_UPDATE'
  | 'TREATMENT_CREATE'
  | 'TREATMENT_UPDATE'
  | 'VACCINATION_CREATE'
  | 'DEWORMING_CREATE'
  | 'FEEDING_CREATE'
  | 'WEIGHT_CREATE';

export interface OfflineConflictDetails {
  conflictType: 'VERSION_MISMATCH' | 'MISSING_TARGET' | 'DOMAIN_CONFLICT';
  operation: SyncOperationName;
  targetEntityId?: string | null;
  expectedUpdatedAt?: string | null;
  serverUpdatedAt?: string | null;
  serverSnapshot?: unknown;
  localPayload: Record<string, unknown>;
}

export interface OfflineSyncItem {
  id: string; // Equals clientEventId
  clientEventId: string;
  deviceId: string;
  sequence: number;
  module: SyncModuleName | string;
  operation: SyncOperationName;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  targetEntityId?: string | null;
  localTempId?: string | null;
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
  payload: Record<string, unknown>;
  payloadSummary: string;
  createdAt: string;
  status: 'pending' | 'syncing' | 'synced' | 'conflict' | 'failed';
  attempts: number;
  lastAttemptAt?: string | null;
  syncedAt?: string | null;
  errorMessage?: string | null;
  conflictDetails?: OfflineConflictDetails | null;
  resolvedEntityId?: string | null;
  resolvedTagNumber?: string | null;
}

export interface LocalGoatOverlayRecord {
  id: string;
  goat: GoatSummary;
  syncState: 'pending_create' | 'pending_update';
  clientEventId: string;
  updatedAtLocal: string;
}

export interface IdMappingEntry {
  localTempId: string;
  serverId: string;
  serverTagNumber?: string | null;
  resolvedAt: string;
}

export interface CachedAuthSession {
  id: 'auth:session';
  user: AuthUser;
  session: SessionInfo | null;
  cachedAt: string;
}

export interface CachedDashboardSnapshot {
  id: string;
  cachedAt: string;
  summary: DashboardSummaryResponse;
}

export interface CachedGoatListSnapshot {
  id: 'goats:latest';
  cachedAt: string;
  data: GoatListResponse;
}

export interface CachedModuleSnapshot<T = unknown> {
  id: string;
  cachedAt: string;
  data: T;
}

export interface CachedGoatProfileEntry {
  id: string;
  cachedAt: string;
  profile: GoatProfileResponse;
}

export interface CachedNextIdsSnapshot {
  nextTagNumber: string;
  nextKidTagNumber: string;
}

export interface FarmPreferences {
  id: 'primary';
  farmName: string;
  location: string;
  language: Language;
  currency: 'ETB';
  weightUnit: 'KG';
  updatedAt: string;
}

const DEFAULT_PREFERENCES: FarmPreferences = {
  id: 'primary',
  farmName: 'Agaro Highland Goat Farm',
  location: 'Agaro, Jimma Zone, Oromia',
  language: 'en',
  currency: 'ETB',
  weightUnit: 'KG',
  updatedAt: new Date().toISOString(),
};

const STORE_PREFERENCES = 'preferences';
const STORE_SYNC_QUEUE = 'syncQueue';
const STORE_CACHED_RECORDS = 'cachedRecords';
const STORE_GOAT_PROFILES = 'goatProfiles';
const STORE_LOCAL_GOATS = 'localGoats';
const STORE_ID_MAPPINGS = 'idMappings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PREFERENCES)) {
        db.createObjectStore(STORE_PREFERENCES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        const store = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
        store.createIndex('by_createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains(STORE_CACHED_RECORDS)) {
        db.createObjectStore(STORE_CACHED_RECORDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GOAT_PROFILES)) {
        db.createObjectStore(STORE_GOAT_PROFILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LOCAL_GOATS)) {
        db.createObjectStore(STORE_LOCAL_GOATS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ID_MAPPINGS)) {
        db.createObjectStore(STORE_ID_MAPPINGS, { keyPath: 'localTempId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = executor(store);

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('IndexedDB request failed.'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export function createClientEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `evt-${crypto.randomUUID()}`;
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createTempEntityId(prefix = 'offline-goat'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'device-server-ssr';
  const key = 'agfms_device_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev-${crypto.randomUUID()}`
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

function getNextQueueSequence(): number {
  const now = Date.now();
  if (typeof window === 'undefined') return now;
  const key = 'agfms_sync_seq';
  const prev = Number(window.localStorage.getItem(key) || '0');
  const next = Math.max(now, prev + 1);
  window.localStorage.setItem(key, String(next));
  return next;
}

export const offlineDb = {
  async isAvailable(): Promise<boolean> {
    try {
      const db = await openDatabase();
      db.close();
      return true;
    } catch {
      return false;
    }
  },

  // --------------------------------------------------------------------------
  // Preferences & Auth Session Cache
  // --------------------------------------------------------------------------

  async getPreferences(): Promise<FarmPreferences> {
    try {
      const saved = await runTransaction<FarmPreferences | undefined>(
        STORE_PREFERENCES,
        'readonly',
        (store) => store.get('primary')
      );
      return saved ?? DEFAULT_PREFERENCES;
    } catch {
      return DEFAULT_PREFERENCES;
    }
  },

  async savePreferences(
    patch: Partial<Omit<FarmPreferences, 'id'>>
  ): Promise<FarmPreferences> {
    const current = await this.getPreferences();
    const updated: FarmPreferences = {
      ...current,
      ...patch,
      id: 'primary',
      updatedAt: new Date().toISOString(),
    };
    await runTransaction(STORE_PREFERENCES, 'readwrite', (store) =>
      store.put(updated)
    );
    return updated;
  },

  async saveAuthSessionSnapshot(
    user: AuthUser,
    session: SessionInfo | null
  ): Promise<void> {
    try {
      const entry: CachedAuthSession = {
        id: 'auth:session',
        user,
        session,
        cachedAt: new Date().toISOString(),
      };
      await runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
        store.put(entry)
      );
    } catch {
      // Ignore storage errors
    }
  },

  async getAuthSessionSnapshot(): Promise<CachedAuthSession | null> {
    try {
      const saved = await runTransaction<CachedAuthSession | undefined>(
        STORE_CACHED_RECORDS,
        'readonly',
        (store) => store.get('auth:session')
      );
      return saved ?? null;
    } catch {
      return null;
    }
  },

  async clearAuthSessionSnapshot(): Promise<void> {
    try {
      await runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
        store.delete('auth:session')
      );
    } catch {
      // Ignore
    }
  },

  // --------------------------------------------------------------------------
  // Sync Queue (Persistent Idempotent Mutation Queue)
  // --------------------------------------------------------------------------

  async listSyncQueue(): Promise<OfflineSyncItem[]> {
    try {
      const raw = await runTransaction<OfflineSyncItem[]>(
        STORE_SYNC_QUEUE,
        'readonly',
        (store) => store.getAll()
      );
      const normalized = raw.map((item) => ({
        ...item,
        clientEventId: item.clientEventId || item.id,
        deviceId: item.deviceId || 'legacy-device',
        sequence: typeof item.sequence === 'number' ? item.sequence : 0,
        operation: item.operation || 'GOAT_CREATE',
        payload: item.payload || {},
        attempts: typeof item.attempts === 'number' ? item.attempts : 0,
      }));
      return normalized.sort((a, b) => a.sequence - b.sequence || a.createdAt.localeCompare(b.createdAt));
    } catch {
      return [];
    }
  },

  async enqueueMutation(input: {
    module: SyncModuleName;
    operation: SyncOperationName;
    action: 'CREATE' | 'UPDATE';
    payloadSummary: string;
    payload: Record<string, unknown>;
    targetEntityId?: string | null;
    localTempId?: string | null;
    expectedUpdatedAt?: string | null;
  }): Promise<OfflineSyncItem> {
    const clientEventId = createClientEventId();
    const entry: OfflineSyncItem = {
      id: clientEventId,
      clientEventId,
      deviceId: getOrCreateDeviceId(),
      sequence: getNextQueueSequence(),
      module: input.module,
      operation: input.operation,
      action: input.action,
      targetEntityId: input.targetEntityId ?? null,
      localTempId: input.localTempId ?? null,
      expectedUpdatedAt: input.expectedUpdatedAt ?? null,
      forceOverwrite: false,
      payload: input.payload,
      payloadSummary: input.payloadSummary,
      createdAt: new Date().toISOString(),
      status: 'pending',
      attempts: 0,
      lastAttemptAt: null,
      syncedAt: null,
      errorMessage: null,
      conflictDetails: null,
      resolvedEntityId: null,
      resolvedTagNumber: null,
    };
    await runTransaction(STORE_SYNC_QUEUE, 'readwrite', (store) =>
      store.put(entry)
    );
    return entry;
  },

  async updateSyncMutation(item: OfflineSyncItem): Promise<void> {
    await runTransaction(STORE_SYNC_QUEUE, 'readwrite', (store) =>
      store.put(item)
    );
  },

  async removeSyncMutation(clientEventId: string): Promise<void> {
    await runTransaction(STORE_SYNC_QUEUE, 'readwrite', (store) =>
      store.delete(clientEventId)
    );
  },

  async clearCompletedSyncMutations(): Promise<void> {
    const items = await this.listSyncQueue();
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SYNC_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      for (const item of items) {
        if (item.status === 'synced') {
          store.delete(item.id);
        }
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to prune completed sync history.'));
      };
    });
  },

  // --------------------------------------------------------------------------
  // Persistent Temp ID -> Canonical Server ID Mappings
  // --------------------------------------------------------------------------

  async saveIdMapping(entry: IdMappingEntry): Promise<void> {
    await runTransaction(STORE_ID_MAPPINGS, 'readwrite', (store) =>
      store.put(entry)
    );
  },

  async listIdMappings(): Promise<IdMappingEntry[]> {
    try {
      return await runTransaction<IdMappingEntry[]>(
        STORE_ID_MAPPINGS,
        'readonly',
        (store) => store.getAll()
      );
    } catch {
      return [];
    }
  },

  async getIdMappingsMap(): Promise<Map<string, IdMappingEntry>> {
    const list = await this.listIdMappings();
    return new Map(list.map((m) => [m.localTempId, m]));
  },

  // --------------------------------------------------------------------------
  // Local Provisional Goats & Full Herd/Profile Caches
  // --------------------------------------------------------------------------

  async upsertLocalGoatOverlay(record: LocalGoatOverlayRecord): Promise<void> {
    await runTransaction(STORE_LOCAL_GOATS, 'readwrite', (store) =>
      store.put(record)
    );
  },

  async listLocalGoatOverlays(): Promise<LocalGoatOverlayRecord[]> {
    try {
      return await runTransaction<LocalGoatOverlayRecord[]>(
        STORE_LOCAL_GOATS,
        'readonly',
        (store) => store.getAll()
      );
    } catch {
      return [];
    }
  },

  async removeLocalGoatOverlay(id: string): Promise<void> {
    try {
      await runTransaction(STORE_LOCAL_GOATS, 'readwrite', (store) =>
        store.delete(id)
      );
    } catch {
      // Ignore
    }
  },

  async saveGoatProfileSnapshot(profile: GoatProfileResponse): Promise<void> {
    try {
      const entry: CachedGoatProfileEntry = {
        id: profile.goat.id,
        cachedAt: new Date().toISOString(),
        profile,
      };
      await runTransaction(STORE_GOAT_PROFILES, 'readwrite', (store) =>
        store.put(entry)
      );
    } catch {
      // Ignore
    }
  },

  async getGoatProfileSnapshot(
    goatId: string
  ): Promise<CachedGoatProfileEntry | null> {
    try {
      const saved = await runTransaction<CachedGoatProfileEntry | undefined>(
        STORE_GOAT_PROFILES,
        'readonly',
        (store) => store.get(goatId)
      );
      return saved ?? null;
    } catch {
      return null;
    }
  },

  async removeGoatProfileSnapshot(goatId: string): Promise<void> {
    try {
      await runTransaction(STORE_GOAT_PROFILES, 'readwrite', (store) =>
        store.delete(goatId)
      );
    } catch {
      // Ignore
    }
  },

  async listAllGoatProfileSnapshots(): Promise<CachedGoatProfileEntry[]> {
    try {
      return await runTransaction<CachedGoatProfileEntry[]>(
        STORE_GOAT_PROFILES,
        'readonly',
        (store) => store.getAll()
      );
    } catch {
      return [];
    }
  },

  // --------------------------------------------------------------------------
  // Generic Module Snapshots
  // --------------------------------------------------------------------------

  async saveModuleSnapshot<T>(key: string, data: T): Promise<void> {
    try {
      const entry: CachedModuleSnapshot<T> = {
        id: key,
        cachedAt: new Date().toISOString(),
        data,
      };
      await runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
        store.put(entry)
      );
    } catch {
      // Ignore
    }
  },

  async getModuleSnapshot<T>(key: string): Promise<CachedModuleSnapshot<T> | null> {
    try {
      const saved = await runTransaction<CachedModuleSnapshot<T> | undefined>(
        STORE_CACHED_RECORDS,
        'readonly',
        (store) => store.get(key)
      );
      return saved ?? null;
    } catch {
      return null;
    }
  },

  async saveDashboardSnapshot(
    userId: string,
    summary: DashboardSummaryResponse
  ): Promise<void> {
    const entry: CachedDashboardSnapshot = {
      id: `dashboard:${userId}`,
      cachedAt: new Date().toISOString(),
      summary,
    };
    await runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
      store.put(entry)
    );
  },

  async getDashboardSnapshot(
    userId: string
  ): Promise<CachedDashboardSnapshot | null> {
    try {
      const saved = await runTransaction<CachedDashboardSnapshot | undefined>(
        STORE_CACHED_RECORDS,
        'readonly',
        (store) => store.get(`dashboard:${userId}`)
      );
      return saved ?? null;
    } catch {
      return null;
    }
  },

  async saveGoatListSnapshot(data: GoatListResponse): Promise<void> {
    const entry: CachedGoatListSnapshot = {
      id: 'goats:latest',
      cachedAt: new Date().toISOString(),
      data,
    };
    await runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
      store.put(entry)
    );
  },

  async getGoatListSnapshot(): Promise<CachedGoatListSnapshot | null> {
    try {
      const saved = await runTransaction<CachedGoatListSnapshot | undefined>(
        STORE_CACHED_RECORDS,
        'readonly',
        (store) => store.get('goats:latest')
      );
      return saved ?? null;
    } catch {
      return null;
    }
  },

  async saveGoatDirectory(goats: GoatSummary[]): Promise<void> {
    await this.saveModuleSnapshot('goats:directory', goats);
  },

  async getGoatDirectory(): Promise<GoatSummary[]> {
    const snap = await this.getModuleSnapshot<GoatSummary[]>('goats:directory');
    return snap?.data ?? [];
  },

  async saveParentOptionsSnapshot(options: ParentOptionsResponse): Promise<void> {
    await this.saveModuleSnapshot('goats:parent-options', options);
  },

  async getParentOptionsSnapshot(): Promise<ParentOptionsResponse | null> {
    const snap = await this.getModuleSnapshot<ParentOptionsResponse>(
      'goats:parent-options'
    );
    return snap?.data ?? null;
  },

  async saveNextIdsSnapshot(ids: Partial<CachedNextIdsSnapshot>): Promise<void> {
    const existing =
      (await this.getModuleSnapshot<CachedNextIdsSnapshot>('goats:next-ids'))
        ?.data ?? {
        nextTagNumber: 'GOAT-0001',
        nextKidTagNumber: 'KID-0001',
      };
    await this.saveModuleSnapshot('goats:next-ids', {
      ...existing,
      ...ids,
    });
  },

  async getNextIdsSnapshot(): Promise<CachedNextIdsSnapshot> {
    const snap = await this.getModuleSnapshot<CachedNextIdsSnapshot>(
      'goats:next-ids'
    );
    return (
      snap?.data ?? {
        nextTagNumber: 'GOAT-0001',
        nextKidTagNumber: 'KID-0001',
      }
    );
  },

  async saveBirthsSnapshot(data: BirthOverviewResponse): Promise<void> {
    await this.saveModuleSnapshot('births:overview', data);
  },

  async getBirthsSnapshot(): Promise<CachedModuleSnapshot<BirthOverviewResponse> | null> {
    return this.getModuleSnapshot<BirthOverviewResponse>('births:overview');
  },

  async saveVeterinarySnapshot(data: VeterinaryOverviewResponse): Promise<void> {
    await this.saveModuleSnapshot('veterinary:overview', data);
  },

  async getVeterinarySnapshot(): Promise<CachedModuleSnapshot<VeterinaryOverviewResponse> | null> {
    return this.getModuleSnapshot<VeterinaryOverviewResponse>('veterinary:overview');
  },

  async saveFeedingSnapshot(data: FeedingOverviewResponse): Promise<void> {
    await this.saveModuleSnapshot('nutrition:feeding', data);
  },

  async getFeedingSnapshot(): Promise<CachedModuleSnapshot<FeedingOverviewResponse> | null> {
    return this.getModuleSnapshot<FeedingOverviewResponse>('nutrition:feeding');
  },

  async saveWeightSnapshot(data: WeightOverviewResponse): Promise<void> {
    await this.saveModuleSnapshot('nutrition:weight', data);
  },

  async getWeightSnapshot(): Promise<CachedModuleSnapshot<WeightOverviewResponse> | null> {
    return this.getModuleSnapshot<WeightOverviewResponse>('nutrition:weight');
  },

  async clearCachedRecords(): Promise<void> {
    try {
      await Promise.all([
        runTransaction(STORE_CACHED_RECORDS, 'readwrite', (store) =>
          store.clear()
        ),
        runTransaction(STORE_GOAT_PROFILES, 'readwrite', (store) =>
          store.clear()
        ),
      ]);
    } catch {
      // Ignore if IndexedDB is unavailable
    }
  },
};
