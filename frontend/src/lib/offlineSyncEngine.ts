import { ApiError, apiRequest } from './apiClient';
import {
  offlineDb,
  type IdMappingEntry,
  type LocalGoatOverlayRecord,
  type OfflineConflictDetails,
  type OfflineSyncItem,
} from './offlineDb';
import type {
  BirthKidItem,
  BirthOverviewResponse,
  BirthRecordItem,
  FeedingOverviewResponse,
  FeedingRecordItem,
  GoatListResponse,
  GoatParentRef,
  GoatProfileResponse,
  GoatSummary,
  HealthExamItem,
  ParentOptionsResponse,
  VetDewormingItem,
  VeterinaryOverviewResponse,
  VetTreatmentItem,
  VetVaccinationItem,
  WeightHistoryItem,
  WeightOverviewResponse,
} from '../types/goats';

export interface SyncRunSummary {
  attempted: number;
  synced: number;
  deduplicated: number;
  conflicts: number;
  failed: number;
  stoppedByOffline: boolean;
  stoppedByAuth: boolean;
}

interface SyncPushResponse {
  status: 'APPLIED' | 'ALREADY_APPLIED';
  deduplicated: boolean;
  clientEventId: string;
  entityId: string;
  tagNumber?: string | null;
  kidTags?: Array<{ goatId: string | null; kidRecordId: string; tagNumber: string }>;
  record: unknown;
  syncedAt: string;
}

interface OfflinePackResponse {
  generatedAt: string;
  nextTagNumber?: string;
  nextKidTagNumber?: string;
  goatsList?: GoatListResponse;
  parentOptions?: ParentOptionsResponse;
  goatProfiles?: GoatProfileResponse[];
  births?: BirthOverviewResponse | null;
  veterinary?: VeterinaryOverviewResponse | null;
  feeding?: FeedingOverviewResponse | null;
  weight?: WeightOverviewResponse | null;
}

export function isOfflineNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof ApiError) {
    return (
      err.status === 0 ||
      err.status === 408 ||
      err.code === 'NETWORK_UNREACHABLE' ||
      err.code === 'TIMEOUT'
    );
  }
  return false;
}

export function formatOfflineTemporaryTag(sequenceNumber: number): string {
  return `LOCAL-${String(sequenceNumber).padStart(4, '0')}`;
}

export function computeNextProvisionalTag(
  baseServerTag: string,
  localCreateCount: number
): string {
  const match = /^([A-Za-z-]+?)(\d+)$/.exec(baseServerTag.trim());
  if (!match) return `LOCAL-${localCreateCount + 1}`;
  const nextNum = Number.parseInt(match[2], 10) + localCreateCount;
  return `${match[1]}${String(nextNum).padStart(match[2].length, '0')} (Offline Draft)`;
}

export function resolveMappedId(
  candidate: unknown,
  mappings: Map<string, IdMappingEntry>
): string | null {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;
  const mapped = mappings.get(candidate);
  return mapped ? mapped.serverId : candidate;
}

export function resolveMutationIdReferences(
  item: OfflineSyncItem,
  mappings: Map<string, IdMappingEntry>
): {
  targetEntityId: string | null;
  payload: Record<string, unknown>;
} {
  const nextPayload: Record<string, unknown> = { ...item.payload };

  for (const key of [
    'goatId',
    'motherId',
    'fatherId',
    'fosterMotherId',
  ] as const) {
    if (typeof nextPayload[key] === 'string') {
      nextPayload[key] = resolveMappedId(nextPayload[key], mappings);
    }
  }

  if (Array.isArray(nextPayload.kids)) {
    nextPayload.kids = nextPayload.kids.map((kid) => {
      if (kid && typeof kid === 'object') {
        const kidObj = { ...(kid as Record<string, unknown>) };
        if (typeof kidObj.fosterMotherId === 'string') {
          kidObj.fosterMotherId = resolveMappedId(
            kidObj.fosterMotherId,
            mappings
          );
        }
        return kidObj;
      }
      return kid;
    });
  }

  const resolvedTarget = resolveMappedId(item.targetEntityId ?? null, mappings);
  return {
    targetEntityId: resolvedTarget,
    payload: nextPayload,
  };
}

export async function downloadOfflinePack(): Promise<string | null> {
  try {
    const pack = await apiRequest<OfflinePackResponse>('/sync/offline-pack', {
      timeoutMs: 12000,
    });

    const ops: Array<Promise<void>> = [];
    if (pack.goatsList) {
      ops.push(offlineDb.saveGoatListSnapshot(pack.goatsList));
      ops.push(offlineDb.saveGoatDirectory(pack.goatsList.items));
    }
    if (pack.parentOptions) {
      ops.push(offlineDb.saveParentOptionsSnapshot(pack.parentOptions));
    }
    if (pack.nextTagNumber || pack.nextKidTagNumber) {
      ops.push(
        offlineDb.saveNextIdsSnapshot({
          nextTagNumber: pack.nextTagNumber,
          nextKidTagNumber: pack.nextKidTagNumber,
        })
      );
    }
    if (Array.isArray(pack.goatProfiles)) {
      for (const profile of pack.goatProfiles) {
        ops.push(offlineDb.saveGoatProfileSnapshot(profile));
      }
    }
    if (pack.births) {
      ops.push(offlineDb.saveBirthsSnapshot(pack.births));
    }
    if (pack.veterinary) {
      ops.push(offlineDb.saveVeterinarySnapshot(pack.veterinary));
    }
    if (pack.feeding) {
      ops.push(offlineDb.saveFeedingSnapshot(pack.feeding));
    }
    if (pack.weight) {
      ops.push(offlineDb.saveWeightSnapshot(pack.weight));
    }
    ops.push(
      offlineDb.saveModuleSnapshot('offlinePack:meta', {
        updatedAt: pack.generatedAt,
      })
    );

    await Promise.all(ops);
    return pack.generatedAt;
  } catch {
    return null;
  }
}

export async function runOfflineSyncQueue(options?: {
  onProgress?: () => Promise<void>;
  refreshPackAfter?: boolean;
}): Promise<SyncRunSummary> {
  const summary: SyncRunSummary = {
    attempted: 0,
    synced: 0,
    deduplicated: 0,
    conflicts: 0,
    failed: 0,
    stoppedByOffline: false,
    stoppedByAuth: false,
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    summary.stoppedByOffline = true;
    return summary;
  }

  const queue = await offlineDb.listSyncQueue();
  const pendingItems = queue.filter((item) => item.status === 'pending');
  if (pendingItems.length === 0) {
    return summary;
  }

  const mappings = await offlineDb.getIdMappingsMap();

  for (const item of pendingItems) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      summary.stoppedByOffline = true;
      break;
    }

    summary.attempted += 1;
    const nowIso = new Date().toISOString();

    await offlineDb.updateSyncMutation({
      ...item,
      status: 'syncing',
      attempts: item.attempts + 1,
      lastAttemptAt: nowIso,
      errorMessage: null,
    });
    if (options?.onProgress) {
      await options.onProgress();
    }

    const { targetEntityId, payload } = resolveMutationIdReferences(
      item,
      mappings
    );

    // If a child operation depends on an offline parent goat whose sync failed/conflicted,
    // wait safely without discarding user data.
    const unresolvedTempRef = [
      targetEntityId,
      payload.goatId,
      payload.motherId,
      payload.fatherId,
    ].find(
      (val) => typeof val === 'string' && val.startsWith('offline-goat-')
    );

    if (unresolvedTempRef) {
      await offlineDb.updateSyncMutation({
        ...item,
        status: 'pending',
        errorMessage:
          'Waiting for newly registered offline goat to finish syncing first.',
      });
      continue;
    }

    try {
      const response = await apiRequest<SyncPushResponse>('/sync/push', {
        method: 'POST',
        timeoutMs: 10000,
        body: {
          clientEventId: item.clientEventId,
          deviceId: item.deviceId,
          moduleName: item.module,
          operation: item.operation,
          targetEntityId,
          localTempId: item.localTempId ?? null,
          expectedUpdatedAt: item.expectedUpdatedAt ?? null,
          forceOverwrite: Boolean(item.forceOverwrite),
          payload,
        },
      });

      if (item.localTempId && response.entityId) {
        const mappingEntry: IdMappingEntry = {
          localTempId: item.localTempId,
          serverId: response.entityId,
          serverTagNumber: response.tagNumber ?? null,
          resolvedAt: response.syncedAt,
        };
        mappings.set(item.localTempId, mappingEntry);
        await offlineDb.saveIdMapping(mappingEntry);
        await offlineDb.removeLocalGoatOverlay(item.localTempId);

        const cachedTempProfile = await offlineDb.getGoatProfileSnapshot(
          item.localTempId
        );
        if (cachedTempProfile) {
          const updatedProfile: GoatProfileResponse = {
            ...cachedTempProfile.profile,
            goat: {
              ...cachedTempProfile.profile.goat,
              id: response.entityId,
              tagNumber:
                response.tagNumber ?? cachedTempProfile.profile.goat.tagNumber,
            },
          };
          await offlineDb.saveGoatProfileSnapshot(updatedProfile);
          await offlineDb.removeGoatProfileSnapshot(item.localTempId);
        }
      } else if (item.operation === 'GOAT_UPDATE' && targetEntityId) {
        await offlineDb.removeLocalGoatOverlay(targetEntityId);
      }

      await offlineDb.updateSyncMutation({
        ...item,
        targetEntityId,
        payload,
        status: 'synced',
        syncedAt: response.syncedAt,
        errorMessage: null,
        conflictDetails: null,
        resolvedEntityId: response.entityId,
        resolvedTagNumber: response.tagNumber ?? null,
      });

      summary.synced += 1;
      if (response.deduplicated) {
        summary.deduplicated += 1;
      }
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        // Interrupted connection mid-sync: revert back to pending safely for automatic resume
        await offlineDb.updateSyncMutation({
          ...item,
          status: 'pending',
          errorMessage: 'Connection interrupted during sync; queued to resume automatically.',
        });
        summary.stoppedByOffline = true;
        break;
      }

      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        await offlineDb.updateSyncMutation({
          ...item,
          status: 'pending',
          errorMessage:
            err.status === 401
              ? 'Session expired. Sign in again to resume syncing this record.'
              : err.message,
        });
        summary.stoppedByAuth = true;
        break;
      }

      if (
        err instanceof ApiError &&
        (err.status === 409 || err.code === 'SYNC_CONFLICT')
      ) {
        await offlineDb.updateSyncMutation({
          ...item,
          status: 'conflict',
          errorMessage: err.message,
          conflictDetails:
            (err.details as OfflineConflictDetails | undefined) ?? {
              conflictType: 'DOMAIN_CONFLICT',
              operation: item.operation,
              targetEntityId,
              localPayload: payload,
            },
        });
        summary.conflicts += 1;
      } else {
        await offlineDb.updateSyncMutation({
          ...item,
          status: 'failed',
          errorMessage:
            err instanceof Error ? err.message : 'Synchronization failed.',
        });
        summary.failed += 1;
      }
    }

    if (options?.onProgress) {
      await options.onProgress();
    }
  }

  if (options?.refreshPackAfter !== false && summary.synced > 0 && !summary.stoppedByOffline && !summary.stoppedByAuth) {
    await downloadOfflinePack();
  }

  return summary;
}

export function mergeGoatsWithLocalOverlays(
  serverItems: GoatSummary[],
  overlays: LocalGoatOverlayRecord[]
): Array<GoatSummary & { _syncState?: 'pending_create' | 'pending_update' }> {
  const map = new Map<
    string,
    GoatSummary & { _syncState?: 'pending_create' | 'pending_update' }
  >();
  for (const item of serverItems) {
    map.set(item.id, item);
  }
  for (const ov of overlays) {
    const existing = map.get(ov.id);
    if (existing && ov.syncState === 'pending_update') {
      map.set(ov.id, {
        ...existing,
        ...ov.goat,
        _syncState: 'pending_update',
      });
    } else if (!existing) {
      map.set(ov.id, {
        ...ov.goat,
        _syncState: ov.syncState,
      });
    }
  }
  return [...map.values()];
}

export function buildGoatSummaryFromOfflineCreate(params: {
  tempId: string;
  provisionalTag: string;
  payload: Record<string, unknown>;
  parentOptions?: ParentOptionsResponse | null;
  primaryPhotoDataUrl?: string | null;
}): GoatSummary {
  const nowIso = new Date().toISOString();
  const findParent = (id: unknown): GoatParentRef | null => {
    if (typeof id !== 'string' || !id || !params.parentOptions) return null;
    return (
      params.parentOptions.does.find((g) => g.id === id) ??
      params.parentOptions.bucks.find((g) => g.id === id) ??
      null
    );
  };

  const mother = findParent(params.payload.motherId);
  const father = findParent(params.payload.fatherId);
  const initialWeight =
    typeof params.payload.initialWeightKg === 'number'
      ? params.payload.initialWeightKg
      : null;

  return {
    id: params.tempId,
    tagNumber: params.provisionalTag,
    name: typeof params.payload.name === 'string' ? params.payload.name : null,
    primaryPhotoUrl: params.primaryPhotoDataUrl ?? null,
    sex: (params.payload.sex as GoatSummary['sex']) ?? 'UNKNOWN',
    breed:
      typeof params.payload.breed === 'string'
        ? params.payload.breed
        : 'Unknown',
    dateOfBirth:
      typeof params.payload.dateOfBirth === 'string'
        ? params.payload.dateOfBirth
        : null,
    isBirthDateEstimated: Boolean(params.payload.isBirthDateEstimated),
    ageDisplay: params.payload.dateOfBirth ? 'Recorded offline' : 'Unknown',
    ageMonths: null,
    acquisitionDate:
      typeof params.payload.acquisitionDate === 'string'
        ? params.payload.acquisitionDate
        : null,
    acquisitionSource:
      (params.payload.acquisitionSource as GoatSummary['acquisitionSource']) ??
      'BORN_ON_FARM',
    acquisitionSourceDetail:
      typeof params.payload.acquisitionSourceDetail === 'string'
        ? params.payload.acquisitionSourceDetail
        : null,
    acquisitionPriceEtb:
      typeof params.payload.acquisitionPriceEtb === 'number'
        ? params.payload.acquisitionPriceEtb
        : null,
    initialWeightKg: initialWeight,
    currentWeightKg: initialWeight,
    status: (params.payload.status as GoatSummary['status']) ?? 'ACTIVE',
    penName:
      typeof params.payload.penName === 'string' ? params.payload.penName : null,
    motherId: mother?.id ?? null,
    motherTagNumber: mother?.tagNumber ?? null,
    motherName: mother?.name ?? null,
    fatherId: father?.id ?? null,
    fatherTagNumber: father?.tagNumber ?? null,
    fatherName: father?.name ?? null,
    fosterMotherId: null,
    fosterMotherTagNumber: null,
    fosterMotherName: null,
    notes:
      typeof params.payload.notes === 'string' ? params.payload.notes : null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildProfileWithPendingMutations(
  baseProfile: GoatProfileResponse,
  queue: OfflineSyncItem[]
): GoatProfileResponse {
  const goatId = baseProfile.goat.id;
  const relevant = queue.filter((q) => {
    if (q.status === 'synced') return false;
    return (
      q.targetEntityId === goatId ||
      q.localTempId === goatId ||
      q.payload?.goatId === goatId ||
      q.payload?.motherId === goatId
    );
  });

  if (relevant.length === 0) {
    return baseProfile;
  }

  let nextGoat = { ...baseProfile.goat };
  const clinicalCases = [...baseProfile.healthHistory.clinicalCases];
  const treatments = [...baseProfile.healthHistory.treatments];
  const dewormings = [...baseProfile.healthHistory.dewormings];
  const vaccinationHistory = [...baseProfile.vaccinationHistory];
  const weightHistory = [...baseProfile.weightHistory];
  const asParent = [...baseProfile.birthHistory.asParent];

  for (const item of relevant) {
    const p = item.payload;
    if (item.operation === 'GOAT_UPDATE' && item.targetEntityId === goatId) {
      nextGoat = {
        ...nextGoat,
        name: p.name !== undefined ? (p.name as string | null) : nextGoat.name,
        breed: typeof p.breed === 'string' ? p.breed : nextGoat.breed,
        status:
          typeof p.status === 'string'
            ? (p.status as GoatSummary['status'])
            : nextGoat.status,
        penName:
          p.penName !== undefined
            ? (p.penName as string | null)
            : nextGoat.penName,
        notes: p.notes !== undefined ? (p.notes as string | null) : nextGoat.notes,
      };
    } else if (item.operation === 'WEIGHT_CREATE' && p.goatId === goatId) {
      const wKg = Number(p.weightKg);
      if (Number.isFinite(wKg)) {
        nextGoat.currentWeightKg = wKg;
        weightHistory.unshift({
          id: item.clientEventId,
          measuredAt: String(p.measuredAt ?? item.createdAt.slice(0, 10)),
          weightKg: wKg,
          bodyConditionScore:
            p.bodyConditionScore != null ? Number(p.bodyConditionScore) : null,
          measurementMethod: String(p.measurementMethod ?? 'DIGITAL_SCALE'),
          changeKg: null,
          adgGramsPerDay: null,
          recordedByName: 'Pending Sync (Offline)',
          notes: typeof p.notes === 'string' ? p.notes : null,
        });
      }
    } else if (item.operation === 'HEALTH_EXAM_CREATE' && p.goatId === goatId) {
      clinicalCases.unshift({
        id: item.clientEventId,
        recordedAt: String(p.recordedAt ?? item.createdAt.slice(0, 10)),
        symptomSummary: `[Pending Sync] ${String(p.symptomSummary ?? '')}`,
        diagnosis: typeof p.diagnosis === 'string' ? p.diagnosis : null,
        severity: String(p.severity ?? 'MODERATE'),
        temperatureC: p.temperatureC != null ? Number(p.temperatureC) : null,
        quarantineRequired: Boolean(p.quarantineRequired),
        status: String(p.status ?? 'OPEN'),
        resolvedAt: null,
        recordedByName: 'Pending Sync (Offline)',
        notes: typeof p.notes === 'string' ? p.notes : null,
      });
    } else if (item.operation === 'TREATMENT_CREATE' && p.goatId === goatId) {
      treatments.unshift({
        id: item.clientEventId,
        healthRecordId:
          typeof p.healthRecordId === 'string' ? p.healthRecordId : null,
        medicationName: `[Pending Sync] ${String(p.medicationName ?? '')}`,
        activeIngredient: null,
        dosage: String(p.dosage ?? ''),
        route: String(p.route ?? 'INTRAMUSCULAR'),
        frequency: null,
        startDate: String(p.startDate ?? item.createdAt.slice(0, 10)),
        endDate: null,
        withdrawalDays:
          p.withdrawalDays != null ? Number(p.withdrawalDays) : null,
        withdrawalUntil: null,
        costEtb: p.costEtb != null ? Number(p.costEtb) : null,
        administeredByName: 'Pending Sync (Offline)',
        notes: typeof p.notes === 'string' ? p.notes : null,
      });
    } else if (item.operation === 'VACCINATION_CREATE' && p.goatId === goatId) {
      vaccinationHistory.unshift({
        id: item.clientEventId,
        vaccineName: `[Pending Sync] ${String(p.vaccineName ?? '')}`,
        diseaseTarget: String(p.diseaseTarget ?? ''),
        batchNumber: typeof p.batchNumber === 'string' ? p.batchNumber : null,
        manufacturer: null,
        dosage: typeof p.dosage === 'string' ? p.dosage : null,
        administeredDate: String(p.administeredDate ?? item.createdAt.slice(0, 10)),
        nextDueDate: typeof p.nextDueDate === 'string' ? p.nextDueDate : null,
        campaignName: null,
        costEtb: p.costEtb != null ? Number(p.costEtb) : null,
        administeredByName: 'Pending Sync (Offline)',
        notes: typeof p.notes === 'string' ? p.notes : null,
      });
    } else if (item.operation === 'DEWORMING_CREATE' && p.goatId === goatId) {
      dewormings.unshift({
        id: item.clientEventId,
        productName: `[Pending Sync] ${String(p.productName ?? '')}`,
        activeIngredient: null,
        parasiteTarget:
          typeof p.parasiteTarget === 'string' ? p.parasiteTarget : null,
        dosage: String(p.dosage ?? ''),
        famachaScore: p.famachaScore != null ? Number(p.famachaScore) : null,
        bodyConditionScore: null,
        administeredDate: String(p.administeredDate ?? item.createdAt.slice(0, 10)),
        nextDueDate: typeof p.nextDueDate === 'string' ? p.nextDueDate : null,
        costEtb: p.costEtb != null ? Number(p.costEtb) : null,
        administeredByName: 'Pending Sync (Offline)',
        notes: typeof p.notes === 'string' ? p.notes : null,
      });
    } else if (item.operation === 'BIRTH_CREATE' && p.motherId === goatId) {
      const kidsArr = Array.isArray(p.kids)
        ? (p.kids as Array<Record<string, unknown>>)
        : [];
      asParent.unshift({
        id: item.clientEventId,
        roleAsParent: 'MOTHER',
        otherParent: null,
        kiddingDate: String(p.kiddingDate ?? item.createdAt.slice(0, 10)),
        birthType: String(p.birthType ?? 'SINGLE'),
        deliveryType: String(p.deliveryType ?? 'NORMAL'),
        totalKidsBorn: kidsArr.length,
        liveKidsCount: kidsArr.filter((k) => k.birthStatus !== 'STILLBORN').length,
        stillbornCount: kidsArr.filter((k) => k.birthStatus === 'STILLBORN').length,
        complications:
          typeof p.complications === 'string' ? p.complications : null,
        attendedByName: 'Pending Sync (Offline)',
        kids: kidsArr.map((k, idx) => ({
          id: `${item.clientEventId}-kid-${idx}`,
          kidTagNumber: `PENDING-KID-${idx + 1}`,
          kidGoatId: null,
          temporaryName: typeof k.name === 'string' ? k.name : null,
          sex: String(k.sex ?? 'UNKNOWN'),
          birthWeightKg:
            k.birthWeightKg != null ? Number(k.birthWeightKg) : null,
          birthStatus: String(k.birthStatus ?? 'ALIVE'),
          colostrumGiven: Boolean(k.colostrumGiven),
        })),
      });
    }
  }

  return {
    ...baseProfile,
    goat: nextGoat,
    birthHistory: {
      ...baseProfile.birthHistory,
      asParent,
    },
    healthHistory: {
      clinicalCases,
      treatments,
      dewormings,
    },
    vaccinationHistory,
    weightHistory,
  };
}

export function createEmptyProfileFromSummary(
  goat: GoatSummary,
  canEdit: boolean,
  canViewFinance: boolean
): GoatProfileResponse {
  return {
    goat: {
      ...goat,
      soldAt: null,
      deceasedAt: null,
    },
    photos: goat.primaryPhotoUrl
      ? [
          {
            id: `${goat.id}-local-photo`,
            photoUrl: goat.primaryPhotoUrl,
            caption: 'Pending offline registration photograph',
            isPrimary: true,
            takenAt: null,
            createdAt: goat.createdAt,
            uploadedByName: 'Saved locally offline',
          },
        ]
      : [],
    family: {
      mother: goat.motherId
        ? {
            id: goat.motherId,
            tagNumber: goat.motherTagNumber ?? 'MOTHER',
            name: goat.motherName,
            sex: 'FEMALE',
            breed: goat.breed,
            status: 'ACTIVE',
            primaryPhotoUrl: null,
          }
        : null,
      father: goat.fatherId
        ? {
            id: goat.fatherId,
            tagNumber: goat.fatherTagNumber ?? 'FATHER',
            name: goat.fatherName,
            sex: 'MALE',
            breed: goat.breed,
            status: 'ACTIVE',
            primaryPhotoUrl: null,
          }
        : null,
      fosterMother: null,
      grandparents: {
        maternalGrandmother: null,
        maternalGrandfather: null,
        paternalGrandmother: null,
        paternalGrandfather: null,
      },
      offspring: [],
      birthKids: [],
      fosteredKids: [],
      siblings: [],
      originBirth: null,
    },
    breedingHistory: [],
    pregnancyHistory: [],
    birthHistory: {
      asParent: [],
      ownBirth: null,
    },
    healthHistory: {
      clinicalCases: [],
      treatments: [],
      dewormings: [],
    },
    vaccinationHistory: [],
    weightHistory:
      goat.initialWeightKg != null
        ? [
            {
              id: `${goat.id}-init-weight`,
              measuredAt:
                goat.acquisitionDate ??
                goat.dateOfBirth ??
                goat.createdAt.slice(0, 10),
              weightKg: goat.initialWeightKg,
              bodyConditionScore: null,
              measurementMethod: 'DIGITAL_SCALE',
              changeKg: null,
              adgGramsPerDay: null,
              recordedByName: 'Saved locally offline',
              notes: 'Initial registration weight',
            },
          ]
        : [],
    financialHistory: canViewFinance
      ? {
          currency: 'ETB',
          acquisitionPriceEtb: goat.acquisitionPriceEtb,
          totalIncomeEtb: 0,
          totalExpenseEtb: goat.acquisitionPriceEtb ?? 0,
          netEtb: -(goat.acquisitionPriceEtb ?? 0),
          transactions: [],
        }
      : null,
    permissions: {
      canEdit,
      canViewFinance,
    },
  };
}

function findGoatSummary(
  goatId: unknown,
  goats: GoatSummary[]
): GoatSummary | undefined {
  if (typeof goatId !== 'string' || !goatId) return undefined;
  return goats.find((g) => g.id === goatId);
}

export function mergeBirthOverviewWithQueue(
  base: BirthOverviewResponse | null,
  queue: OfflineSyncItem[],
  does: GoatParentRef[],
  bucks: GoatParentRef[] = []
): BirthOverviewResponse | null {
  const pendingBirthOps = queue.filter(
    (q) =>
      q.status !== 'synced' &&
      (q.operation === 'BIRTH_CREATE' ||
        q.operation === 'BIRTH_POST_DELIVERY_UPDATE' ||
        q.operation === 'BIRTH_KID_UPDATE')
  );
  if (!base && pendingBirthOps.length === 0) return null;

  const emptyBase: BirthOverviewResponse = base ?? {
    asOfDate: new Date().toISOString().slice(0, 10),
    stats: {
      totalBirthEvents: 0,
      successfulBirths: 0,
      totalKidsBorn: 0,
      liveKidsBorn: 0,
      stillbirths: 0,
      neonatalDeaths: 0,
      singleBirths: 0,
      twinBirths: 0,
      tripletBirths: 0,
      multipleBirths: 0,
      vetAssistedCount: 0,
    },
    births: [],
    motherSummaries: [],
    alerts: {
      mothersRequiringPostDeliveryCheck: [],
      kidsRequiringMonitoring: [],
      mothersWithInsufficientMilk: [],
      weakNewbornKids: [],
    },
  };

  let births: BirthRecordItem[] = emptyBase.births.map((b) => ({
    ...b,
    kids: [...b.kids],
  }));
  const stats = { ...emptyBase.stats };

  for (const item of pendingBirthOps) {
    const p = item.payload;
    if (item.operation === 'BIRTH_CREATE') {
      const mother = does.find((d) => d.id === p.motherId);
      const father = bucks.find((b) => b.id === p.fatherId);
      const kidsInput = Array.isArray(p.kids)
        ? (p.kids as Array<Record<string, unknown>>)
        : [];
      const liveKidsCount = kidsInput.filter(
        (k) => k.birthStatus !== 'STILLBORN'
      ).length;
      const stillbornCount = kidsInput.filter(
        (k) => k.birthStatus === 'STILLBORN'
      ).length;
      const kiddingDate = String(p.kiddingDate ?? item.createdAt.slice(0, 10));

      const kidsItems: BirthKidItem[] = kidsInput.map((k, idx) => {
        const foster = does.find((d) => d.id === k.fosterMotherId);
        return {
          id: `${item.clientEventId}-kid-${idx}`,
          birthRecordId: item.clientEventId,
          kidTagNumber: `PENDING-KID-${idx + 1}`,
          kidGoatId: null,
          name: typeof k.name === 'string' ? k.name : null,
          photoUrl:
            typeof k.photoDataUrl === 'string' ? k.photoDataUrl : null,
          sex: String(k.sex ?? 'UNKNOWN'),
          birthWeightKg:
            k.birthWeightKg != null ? Number(k.birthWeightKg) : null,
          birthStatus: String(k.birthStatus ?? 'ALIVE'),
          healthCondition: String(k.healthCondition ?? 'HEALTHY'),
          requiresMonitoring: Boolean(k.requiresMonitoring),
          monitoringNotes:
            typeof k.monitoringNotes === 'string' ? k.monitoringNotes : null,
          nursingStatus: String(k.nursingStatus ?? 'NURSING_MOTHER'),
          biologicalMotherId: String(p.motherId ?? ''),
          biologicalMotherTagNumber: mother?.tagNumber ?? 'MOTHER',
          biologicalMotherName: mother?.name ?? null,
          fatherId: typeof p.fatherId === 'string' ? p.fatherId : null,
          fatherTagNumber: father?.tagNumber ?? null,
          fosterMotherId: foster?.id ?? null,
          fosterMotherTagNumber: foster?.tagNumber ?? null,
          fosterMotherName: foster?.name ?? null,
          colostrumGiven: Boolean(k.colostrumGiven),
          kiddingDate,
          notes: typeof k.notes === 'string' ? k.notes : null,
        };
      });

      const pendingBirth: BirthRecordItem = {
        id: item.clientEventId,
        motherId: String(p.motherId ?? ''),
        motherTagNumber: mother?.tagNumber ?? 'OFFLINE-DOE',
        motherName: mother?.name ?? null,
        motherBreed: mother?.breed ?? 'Unknown',
        motherPhotoUrl: mother?.primaryPhotoUrl ?? null,
        motherStatus: mother?.status ?? 'ACTIVE',
        fatherId: typeof p.fatherId === 'string' ? p.fatherId : null,
        fatherTagNumber: father?.tagNumber ?? null,
        fatherName: father?.name ?? null,
        kiddingDate,
        kiddingTime: typeof p.kiddingTime === 'string' ? p.kiddingTime : null,
        birthType: String(p.birthType ?? 'SINGLE'),
        deliveryType: String(p.deliveryType ?? 'NORMAL'),
        assistanceProvided:
          typeof p.assistanceProvided === 'string'
            ? p.assistanceProvided
            : null,
        vetInvolved: Boolean(p.vetInvolved),
        vetName: typeof p.vetName === 'string' ? p.vetName : null,
        motherCondition: String(p.motherCondition ?? 'GOOD'),
        motherPostDeliveryCheckDone: Boolean(p.motherPostDeliveryCheckDone),
        motherInsufficientMilk: Boolean(p.motherInsufficientMilk),
        postDeliveryNotes:
          typeof p.postDeliveryNotes === 'string' ? p.postDeliveryNotes : null,
        totalKidsBorn: kidsInput.length,
        liveKidsCount,
        stillbornCount,
        complications:
          typeof p.complications === 'string' ? p.complications : null,
        notes:
          `[Pending Sync] ${typeof p.notes === 'string' ? p.notes : 'Recorded offline in IndexedDB'}`.trim(),
        attendedByName: 'Saved locally offline (Pending Sync)',
        kids: kidsItems,
      };

      births = [pendingBirth, ...births];
      stats.totalBirthEvents += 1;
      if (liveKidsCount > 0) stats.successfulBirths += 1;
      stats.totalKidsBorn += kidsInput.length;
      stats.liveKidsBorn += liveKidsCount;
      stats.stillbirths += stillbornCount;
    } else if (
      item.operation === 'BIRTH_POST_DELIVERY_UPDATE' &&
      item.targetEntityId
    ) {
      births = births.map((b) =>
        b.id === item.targetEntityId
          ? {
              ...b,
              motherPostDeliveryCheckDone:
                typeof p.motherPostDeliveryCheckDone === 'boolean'
                  ? p.motherPostDeliveryCheckDone
                  : b.motherPostDeliveryCheckDone,
            }
          : b
      );
    } else if (item.operation === 'BIRTH_KID_UPDATE' && item.targetEntityId) {
      births = births.map((b) => ({
        ...b,
        kids: b.kids.map((k) =>
          k.id === item.targetEntityId
            ? {
                ...k,
                healthCondition:
                  typeof p.healthCondition === 'string'
                    ? p.healthCondition
                    : k.healthCondition,
                requiresMonitoring:
                  typeof p.requiresMonitoring === 'boolean'
                    ? p.requiresMonitoring
                    : k.requiresMonitoring,
                nursingStatus:
                  typeof p.nursingStatus === 'string'
                    ? p.nursingStatus
                    : k.nursingStatus,
                colostrumGiven:
                  typeof p.colostrumGiven === 'boolean'
                    ? p.colostrumGiven
                    : k.colostrumGiven,
              }
            : k
        ),
      }));
    }
  }

  return {
    ...emptyBase,
    stats,
    births,
  };
}

export function mergeVeterinaryOverviewWithQueue(
  base: VeterinaryOverviewResponse | null,
  queue: OfflineSyncItem[],
  goats: GoatSummary[]
): VeterinaryOverviewResponse | null {
  const healthOps = queue.filter(
    (q) =>
      q.status !== 'synced' &&
      (q.operation === 'HEALTH_EXAM_CREATE' ||
        q.operation === 'HEALTH_EXAM_UPDATE' ||
        q.operation === 'TREATMENT_CREATE' ||
        q.operation === 'TREATMENT_UPDATE' ||
        q.operation === 'VACCINATION_CREATE' ||
        q.operation === 'DEWORMING_CREATE')
  );
  if (!base && healthOps.length === 0) return null;

  const emptyBase: VeterinaryOverviewResponse = base ?? {
    asOfDate: new Date().toISOString().slice(0, 10),
    reminderLeadDays: 7,
    stats: {
      openCases: 0,
      underTreatmentCases: 0,
      quarantineCases: 0,
      resolvedCases: 0,
      activeTreatmentsCount: 0,
      activeWithdrawalHolds: 0,
      vaccinationsDueOrOverdue: 0,
      dewormingsDueOrOverdue: 0,
      followUpsDueOrOverdue: 0,
      totalMortalityCount: 0,
    },
    protocols: [],
    examinations: [],
    treatments: [],
    vaccinations: [],
    dewormings: [],
    alerts: {
      sickAndOpenCases: [],
      followUpsDue: [],
      activeWithdrawals: [],
      vaccinationsDue: [],
      dewormingsDue: [],
    },
    reports: {
      commonDiseases: [],
      treatmentsSummary: [],
      mortalitySummary: { totalDeaths: 0, necropsyCount: 0, byCause: [], recentDeaths: [] },
    },
  };

  let examinations: HealthExamItem[] = [...emptyBase.examinations];
  let treatments: VetTreatmentItem[] = [...emptyBase.treatments];
  let vaccinations: VetVaccinationItem[] = [...emptyBase.vaccinations];
  let dewormings: VetDewormingItem[] = [...emptyBase.dewormings];

  for (const item of healthOps) {
    const p = item.payload;
    const goat = findGoatSummary(p.goatId, goats);

    if (item.operation === 'HEALTH_EXAM_CREATE') {
      examinations = [
        {
          id: item.clientEventId,
          goatId: String(p.goatId ?? ''),
          goatTagNumber: goat?.tagNumber ?? 'OFFLINE-GOAT',
          goatName: goat?.name ?? null,
          goatBreed: goat?.breed ?? 'Unknown',
          goatPhotoUrl: goat?.primaryPhotoUrl ?? null,
          parentHealthRecordId:
            typeof p.parentHealthRecordId === 'string'
              ? p.parentHealthRecordId
              : null,
          examinationType: String(p.examinationType ?? 'INITIAL'),
          recordedAt: String(p.recordedAt ?? item.createdAt.slice(0, 10)),
          symptomSummary: `[Pending Sync] ${String(p.symptomSummary ?? '')}`,
          diagnosis: typeof p.diagnosis === 'string' ? p.diagnosis : null,
          severity: String(p.severity ?? 'MODERATE'),
          temperatureC: p.temperatureC != null ? Number(p.temperatureC) : null,
          quarantineRequired: Boolean(p.quarantineRequired),
          status: String(p.status ?? 'OPEN'),
          treatmentOutcome:
            typeof p.treatmentOutcome === 'string' ? p.treatmentOutcome : null,
          followUpDate:
            typeof p.followUpDate === 'string' ? p.followUpDate : null,
          followUpCompleted: false,
          followUpNotes: null,
          isVetExam: Boolean(p.isVetExam),
          examinerName:
            typeof p.examinerName === 'string' ? p.examinerName : null,
          resolvedAt: null,
          recordedByName: 'Pending Sync (Offline)',
          treatmentsCount: 0,
          notes: typeof p.notes === 'string' ? p.notes : null,
        },
        ...examinations,
      ];
    } else if (item.operation === 'HEALTH_EXAM_UPDATE' && item.targetEntityId) {
      examinations = examinations.map((ex) =>
        ex.id === item.targetEntityId
          ? {
              ...ex,
              status:
                typeof p.status === 'string' ? p.status : ex.status,
              followUpCompleted:
                typeof p.followUpCompleted === 'boolean'
                  ? p.followUpCompleted
                  : ex.followUpCompleted,
              treatmentOutcome:
                typeof p.treatmentOutcome === 'string'
                  ? p.treatmentOutcome
                  : ex.treatmentOutcome,
            }
          : ex
      );
    } else if (item.operation === 'TREATMENT_CREATE') {
      treatments = [
        {
          id: item.clientEventId,
          goatId: String(p.goatId ?? ''),
          goatTagNumber: goat?.tagNumber ?? 'OFFLINE-GOAT',
          goatName: goat?.name ?? null,
          healthRecordId:
            typeof p.healthRecordId === 'string' ? p.healthRecordId : null,
          protocolId: typeof p.protocolId === 'string' ? p.protocolId : null,
          protocolName: null,
          medicationName: `[Pending Sync] ${String(p.medicationName ?? '')}`,
          activeIngredient: null,
          dosage: String(p.dosage ?? ''),
          route: String(p.route ?? 'INTRAMUSCULAR'),
          frequency: null,
          durationDays: p.durationDays != null ? Number(p.durationDays) : null,
          startDate: String(p.startDate ?? item.createdAt.slice(0, 10)),
          endDate: null,
          withdrawalDays:
            p.withdrawalDays != null ? Number(p.withdrawalDays) : null,
          withdrawalUntil: null,
          withdrawalActive: false,
          outcome: String(p.outcome ?? 'ONGOING'),
          prescribedByVetName:
            typeof p.prescribedByVetName === 'string'
              ? p.prescribedByVetName
              : null,
          followUpDate:
            typeof p.followUpDate === 'string' ? p.followUpDate : null,
          costEtb: p.costEtb != null ? Number(p.costEtb) : null,
          administeredByName: 'Pending Sync (Offline)',
          notes: typeof p.notes === 'string' ? p.notes : null,
        },
        ...treatments,
      ];
    } else if (item.operation === 'TREATMENT_UPDATE' && item.targetEntityId) {
      treatments = treatments.map((tr) =>
        tr.id === item.targetEntityId
          ? {
              ...tr,
              outcome: typeof p.outcome === 'string' ? p.outcome : tr.outcome,
            }
          : tr
      );
    } else if (item.operation === 'VACCINATION_CREATE') {
      vaccinations = [
        {
          id: item.clientEventId,
          goatId: String(p.goatId ?? ''),
          goatTagNumber: goat?.tagNumber ?? 'OFFLINE-GOAT',
          goatName: goat?.name ?? null,
          protocolId: typeof p.protocolId === 'string' ? p.protocolId : null,
          protocolName: null,
          vaccineName: `[Pending Sync] ${String(p.vaccineName ?? '')}`,
          diseaseTarget: String(p.diseaseTarget ?? ''),
          batchNumber:
            typeof p.batchNumber === 'string' ? p.batchNumber : null,
          manufacturer: null,
          dosage: typeof p.dosage === 'string' ? p.dosage : null,
          administeredDate: String(
            p.administeredDate ?? item.createdAt.slice(0, 10)
          ),
          nextDueDate:
            typeof p.nextDueDate === 'string' ? p.nextDueDate : null,
          scheduleStatus: 'UP_TO_DATE',
          daysUntilDue: null,
          campaignName: null,
          costEtb: p.costEtb != null ? Number(p.costEtb) : null,
          administeredByName: 'Pending Sync (Offline)',
          notes: typeof p.notes === 'string' ? p.notes : null,
        },
        ...vaccinations,
      ];
    } else if (item.operation === 'DEWORMING_CREATE') {
      dewormings = [
        {
          id: item.clientEventId,
          goatId: String(p.goatId ?? ''),
          goatTagNumber: goat?.tagNumber ?? 'OFFLINE-GOAT',
          goatName: goat?.name ?? null,
          protocolId: typeof p.protocolId === 'string' ? p.protocolId : null,
          protocolName: null,
          productName: `[Pending Sync] ${String(p.productName ?? '')}`,
          activeIngredient: null,
          parasiteTarget:
            typeof p.parasiteTarget === 'string' ? p.parasiteTarget : null,
          dosage: String(p.dosage ?? ''),
          famachaScore: p.famachaScore != null ? Number(p.famachaScore) : null,
          bodyConditionScore: null,
          administeredDate: String(
            p.administeredDate ?? item.createdAt.slice(0, 10)
          ),
          nextDueDate:
            typeof p.nextDueDate === 'string' ? p.nextDueDate : null,
          scheduleStatus: 'UP_TO_DATE',
          daysUntilDue: null,
          costEtb: p.costEtb != null ? Number(p.costEtb) : null,
          administeredByName: 'Pending Sync (Offline)',
          notes: typeof p.notes === 'string' ? p.notes : null,
        },
        ...dewormings,
      ];
    }
  }

  return {
    ...emptyBase,
    examinations,
    treatments,
    vaccinations,
    dewormings,
  };
}

export function mergeFeedingOverviewWithQueue(
  base: FeedingOverviewResponse | null,
  queue: OfflineSyncItem[],
  goats: GoatSummary[]
): FeedingOverviewResponse | null {
  const feedOps = queue.filter(
    (q) => q.status !== 'synced' && q.operation === 'FEEDING_CREATE'
  );
  if (!base && feedOps.length === 0) return null;

  const emptyBase: FeedingOverviewResponse = base ?? {
    asOfDate: new Date().toISOString().slice(0, 10),
    stats: {
      totalRecords: 0,
      entriesLast30Days: 0,
      totalCostEtb: 0,
      waterLogsCount: 0,
      distinctGroupsCount: 0,
      individualGoatsFedCount: 0,
    },
    byFeedType: [],
    records: [],
  };

  let records: FeedingRecordItem[] = [...emptyBase.records];
  const stats = { ...emptyBase.stats };

  for (const item of feedOps) {
    const p = item.payload;
    const goat = findGoatSummary(p.goatId, goats);
    const estCost =
      p.estimatedCostEtb != null ? Number(p.estimatedCostEtb) : null;
    const rec: FeedingRecordItem = {
      id: item.clientEventId,
      feedingDate: String(p.feedingDate ?? item.createdAt.slice(0, 10)),
      feedType: String(p.feedType ?? 'GREEN_GRASS'),
      forageSource: typeof p.forageSource === 'string' ? p.forageSource : null,
      concentrateType:
        typeof p.concentrateType === 'string' ? p.concentrateType : null,
      quantity: Number(p.quantity ?? 0),
      unit: String(p.unit ?? 'KG'),
      estimatedCostEtb: estCost,
      targetType: p.goatId ? 'INDIVIDUAL' : 'GROUP',
      goatId: typeof p.goatId === 'string' ? p.goatId : null,
      goatTagNumber: goat?.tagNumber ?? null,
      goatName: goat?.name ?? null,
      penGroup: typeof p.penGroup === 'string' ? p.penGroup : null,
      recordedByName: 'Pending Sync (Offline)',
      notes: typeof p.notes === 'string' ? p.notes : null,
    };

    records = [rec, ...records];
    stats.totalRecords += 1;
    stats.entriesLast30Days += 1;
    if (estCost && Number.isFinite(estCost)) {
      stats.totalCostEtb = Number((stats.totalCostEtb + estCost).toFixed(2));
    }
    if (rec.feedType === 'CLEAN_WATER') {
      stats.waterLogsCount += 1;
    }
  }

  return {
    ...emptyBase,
    stats,
    records,
  };
}

export function mergeWeightOverviewWithQueue(
  base: WeightOverviewResponse | null,
  queue: OfflineSyncItem[],
  goats: GoatSummary[]
): WeightOverviewResponse | null {
  const weightOps = queue.filter(
    (q) => q.status !== 'synced' && q.operation === 'WEIGHT_CREATE'
  );
  if (!base && weightOps.length === 0) return null;

  const emptyBase: WeightOverviewResponse = base ?? {
    asOfDate: new Date().toISOString().slice(0, 10),
    stats: {
      weighedGoatsCount: 0,
      totalWeightRecordsCount: 0,
      averageCurrentWeightKg: null,
      averageDailyGainGrams: null,
      gainingCount: 0,
      losingCount: 0,
      unexpectedLossAlertsCount: 0,
    },
    records: [],
    unexpectedWeightLossAlerts: [],
    reports: {
      individualGrowth: [],
      kidDevelopment: [],
      motherRecovery: [],
      herdGrowth: { cohorts: [] },
    },
  };

  let records: WeightHistoryItem[] = [...emptyBase.records];
  const stats = { ...emptyBase.stats };

  for (const item of weightOps) {
    const p = item.payload;
    const goat = findGoatSummary(p.goatId, goats);
    const weightKg = Number(p.weightKg ?? 0);
    const rec: WeightHistoryItem = {
      id: item.clientEventId,
      goatId: String(p.goatId ?? ''),
      tagNumber: goat?.tagNumber ?? 'OFFLINE-GOAT',
      name: goat?.name ?? null,
      measuredAt: String(p.measuredAt ?? item.createdAt.slice(0, 10)),
      weightKg,
      previousWeightKg: null,
      changeKg: null,
      changePct: null,
      adgGramsPerDay: null,
      bodyConditionScore:
        p.bodyConditionScore != null ? Number(p.bodyConditionScore) : null,
      measurementMethod: String(p.measurementMethod ?? 'DIGITAL_SCALE'),
      measurementSchedule: String(p.measurementSchedule ?? 'WEEKLY'),
      isUnexpectedLoss: false,
      recordedByName: 'Pending Sync (Offline)',
      notes: typeof p.notes === 'string' ? p.notes : null,
    };

    records = [rec, ...records];
    stats.totalWeightRecordsCount += 1;
  }

  return {
    ...emptyBase,
    stats,
    records,
  };
}
