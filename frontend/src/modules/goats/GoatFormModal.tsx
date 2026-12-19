import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, ImagePlus, Lock, Trash2, X } from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import {
  formatImageBytes,
  prepareGoatPhotoPreview,
  type PreparedPhotoPreview,
} from '../../lib/imageUtils';
import { createTempEntityId, offlineDb } from '../../lib/offlineDb';
import {
  buildGoatSummaryFromOfflineCreate,
  computeNextProvisionalTag,
  createEmptyProfileFromSummary,
  isOfflineNetworkError,
} from '../../lib/offlineSyncEngine';
import type {
  AcquisitionSourceValue,
  GoatSexValue,
  GoatStatusValue,
  GoatSummary,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { FormInput, FormSelect, FormTextarea } from '../../components/ui/FormField';

interface GoatFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialGoat?: GoatSummary & {
    acquisitionSourceDetail?: string | null;
    notes?: string | null;
  };
  onClose: () => void;
  onSuccess: (savedGoat: GoatSummary) => void;
}

export function GoatFormModal({
  open,
  mode,
  initialGoat,
  onClose,
  onSuccess,
}: GoatFormModalProps) {
  const { t } = useI18n();
  const { isOnline, queueMutation } = useNetwork();

  const [nextTagPreview, setNextTagPreview] = useState<string>('GOAT-0001');
  const [parentOptions, setParentOptions] = useState<ParentOptionsResponse>({
    does: [],
    bucks: [],
  });

  const [name, setName] = useState('');
  const [sex, setSex] = useState<GoatSexValue>('FEMALE');
  const [breed, setBreed] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [isBirthDateEstimated, setIsBirthDateEstimated] = useState(false);
  const [acquisitionDate, setAcquisitionDate] = useState('');
  const [acquisitionSource, setAcquisitionSource] =
    useState<AcquisitionSourceValue>('BORN_ON_FARM');
  const [acquisitionSourceDetail, setAcquisitionSourceDetail] = useState('');
  const [acquisitionPriceEtb, setAcquisitionPriceEtb] = useState('');
  const [initialWeightKg, setInitialWeightKg] = useState('');
  const [status, setStatus] = useState<GoatStatusValue>('ACTIVE');
  const [penName, setPenName] = useState('');
  const [motherId, setMotherId] = useState('');
  const [fatherId, setFatherId] = useState('');
  const [notes, setNotes] = useState('');
  const [photoPreview, setPhotoPreview] =
    useState<PreparedPhotoPreview | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);

    if (mode === 'edit' && initialGoat) {
      setName(initialGoat.name ?? '');
      setSex(initialGoat.sex);
      setBreed(initialGoat.breed);
      setDateOfBirth(initialGoat.dateOfBirth ?? '');
      setIsBirthDateEstimated(initialGoat.isBirthDateEstimated);
      setAcquisitionDate(initialGoat.acquisitionDate ?? '');
      setAcquisitionSource(initialGoat.acquisitionSource);
      setAcquisitionSourceDetail(initialGoat.acquisitionSourceDetail ?? '');
      setAcquisitionPriceEtb(
        initialGoat.acquisitionPriceEtb !== null
          ? String(initialGoat.acquisitionPriceEtb)
          : ''
      );
      setInitialWeightKg(
        initialGoat.initialWeightKg !== null
          ? String(initialGoat.initialWeightKg)
          : ''
      );
      setStatus(initialGoat.status);
      setPenName(initialGoat.penName ?? '');
      setMotherId(initialGoat.motherId ?? '');
      setFatherId(initialGoat.fatherId ?? '');
      setNotes(initialGoat.notes ?? '');
      setPhotoPreview(null);
    } else {
      const todayIso = new Date().toISOString().slice(0, 10);
      setName('');
      setSex('FEMALE');
      setBreed('');
      setDateOfBirth('');
      setIsBirthDateEstimated(false);
      setAcquisitionDate(todayIso);
      setAcquisitionSource('BORN_ON_FARM');
      setAcquisitionSourceDetail('');
      setAcquisitionPriceEtb('');
      setInitialWeightKg('');
      setStatus('ACTIVE');
      setPenName('');
      setMotherId('');
      setFatherId('');
      setNotes('');
      setPhotoPreview(null);

      void offlineDb.getNextIdsSnapshot().then((ids) => {
        setNextTagPreview(ids.nextTagNumber);
      });
      if (isOnline) {
        void apiRequest<{ nextTagNumber: string }>('/goats/next-id')
          .then((res) => {
            setNextTagPreview(res.nextTagNumber);
            void offlineDb.saveNextIdsSnapshot({ nextTagNumber: res.nextTagNumber });
          })
          .catch(() => {});
      }
    }

    const excludeQuery =
      mode === 'edit' && initialGoat
        ? `?excludeId=${encodeURIComponent(initialGoat.id)}`
        : '';
    void offlineDb.getParentOptionsSnapshot().then((cachedOpts) => {
      if (cachedOpts) setParentOptions(cachedOpts);
    });
    if (isOnline) {
      void apiRequest<ParentOptionsResponse>(`/goats/parent-options${excludeQuery}`)
        .then((res) => {
          setParentOptions(res);
          if (!excludeQuery) {
            void offlineDb.saveParentOptionsSnapshot(res);
          }
        })
        .catch(() => {});
    }
  }, [open, mode, initialGoat, isOnline]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const prepared = await prepareGoatPhotoPreview(file);
      setPhotoPreview(prepared);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process image'
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (acquisitionPriceEtb !== '' && Number(acquisitionPriceEtb) < 0) {
      setErrorMsg('Acquisition price must be 0 or greater.');
      return;
    }
    if (initialWeightKg !== '' && Number(initialWeightKg) < 0) {
      setErrorMsg('Initial weight must be 0 or greater.');
      return;
    }
    if (motherId && fatherId && motherId === fatherId) {
      setErrorMsg('Mother and Father cannot reference the same goat.');
      return;
    }

    setSubmitting(true);
    const payload = {
      name: name.trim() || null,
      sex,
      breed: breed.trim() || 'Unknown',
      dateOfBirth: dateOfBirth || null,
      isBirthDateEstimated,
      acquisitionDate: acquisitionDate || null,
      acquisitionSource,
      acquisitionSourceDetail: acquisitionSourceDetail.trim() || null,
      acquisitionPriceEtb:
        acquisitionPriceEtb.trim() !== '' ? Number(acquisitionPriceEtb) : null,
      initialWeightKg:
        initialWeightKg.trim() !== '' ? Number(initialWeightKg) : null,
      status,
      penName: penName.trim() || null,
      motherId: motherId || null,
      fatherId: fatherId || null,
      notes: notes.trim() || null,
    };

    const queueOffline = async (): Promise<GoatSummary> => {
      if (mode === 'create') {
        const tempId = createTempEntityId('offline-goat');
        const [nextIds, existingOverlays] = await Promise.all([
          offlineDb.getNextIdsSnapshot(),
          offlineDb.listLocalGoatOverlays(),
        ]);
        const provisionalTag = computeNextProvisionalTag(
          nextIds.nextTagNumber,
          existingOverlays.filter((o) => o.syncState === 'pending_create').length
        );
        const createBody = {
          ...payload,
          primaryPhotoDataUrl: photoPreview?.dataUrl ?? null,
        };
        const summary = buildGoatSummaryFromOfflineCreate({
          tempId,
          provisionalTag,
          payload: createBody,
          parentOptions,
          primaryPhotoDataUrl: photoPreview?.dataUrl ?? null,
        });

        await queueMutation({
          module: 'goats',
          operation: 'GOAT_CREATE',
          action: 'CREATE',
          localTempId: tempId,
          payloadSummary: `Register Goat ${summary.name || summary.breed} (${provisionalTag})`,
          payload: createBody,
        });
        await offlineDb.upsertLocalGoatOverlay({
          id: tempId,
          goat: summary,
          syncState: 'pending_create',
          clientEventId: tempId,
          updatedAtLocal: summary.updatedAt,
        });
        const cachedProfile = createEmptyProfileFromSummary(summary, true, true);
        await offlineDb.saveGoatProfileSnapshot(cachedProfile);
        return summary;
      }

      const existing = initialGoat!;
      const updatedSummary: GoatSummary = {
        ...existing,
        name: payload.name,
        sex: payload.sex,
        breed: payload.breed,
        dateOfBirth: payload.dateOfBirth,
        isBirthDateEstimated: payload.isBirthDateEstimated,
        acquisitionDate: payload.acquisitionDate,
        acquisitionSource: payload.acquisitionSource,
        acquisitionSourceDetail: payload.acquisitionSourceDetail,
        acquisitionPriceEtb: payload.acquisitionPriceEtb,
        initialWeightKg: payload.initialWeightKg,
        status: payload.status,
        penName: payload.penName,
        motherId: payload.motherId,
        fatherId: payload.fatherId,
        notes: payload.notes,
      };
      await queueMutation({
        module: 'goats',
        operation: 'GOAT_UPDATE',
        action: 'UPDATE',
        targetEntityId: existing.id,
        expectedUpdatedAt: existing.updatedAt,
        payloadSummary: `Update Goat ${existing.tagNumber}${payload.name ? ` (${payload.name})` : ''}`,
        payload,
      });
      await offlineDb.upsertLocalGoatOverlay({
        id: existing.id,
        goat: updatedSummary,
        syncState: 'pending_update',
        clientEventId: existing.id,
        updatedAtLocal: new Date().toISOString(),
      });
      return updatedSummary;
    };

    try {
      if (!isOnline) {
        const offlineGoat = await queueOffline();
        onSuccess(offlineGoat);
        return;
      }

      let res: { goat: GoatSummary };
      if (mode === 'create') {
        res = await apiRequest<{ goat: GoatSummary }>('/goats', {
          method: 'POST',
          body: {
            ...payload,
            primaryPhotoDataUrl: photoPreview?.dataUrl ?? null,
          },
        });
      } else {
        res = await apiRequest<{ goat: GoatSummary }>(
          `/goats/${initialGoat!.id}`,
          {
            method: 'PATCH',
            body: payload,
          }
        );
      }

      onSuccess(res.goat);
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        const offlineGoat = await queueOffline();
        onSuccess(offlineGoat);
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to save goat record. Verify connectivity and database configuration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1F17]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goat-form-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-2xl border border-[#E2E6DC] bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="goat-form-modal-title"
              className="text-lg font-bold text-[#132A1F]"
            >
              {mode === 'create'
                ? t.goats.form.registerTitle
                : t.goats.form.editTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              {mode === 'create'
                ? t.goats.form.registerSubtitle
                : t.goats.form.editSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54625A] hover:bg-[#F6F7F4] hover:text-[#17211B] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
        >
          {/* Auto-Generated / Immutable Goat ID */}
          <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#1B4332]">
                  {t.goats.form.autoIdLabel}
                </p>
                <p className="text-[11px] text-[#2D6A4F]">
                  {mode === 'create'
                    ? t.goats.form.autoIdHint
                    : t.goats.form.immutableIdHint}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D6A4F]/30 bg-white px-3 py-1.5 font-mono text-sm font-bold text-[#132A1F]">
                <Lock className="h-3.5 w-3.5 text-[#2D6A4F]" aria-hidden="true" />
                {mode === 'edit' && initialGoat
                  ? initialGoat.tagNumber
                  : nextTagPreview}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="goat-name"
              label={t.goats.form.nameLabel}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.goats.form.namePlaceholder}
            />

            <FormSelect
              id="goat-sex"
              label={t.goats.form.sexLabel}
              value={sex}
              onChange={(e) => setSex(e.target.value as GoatSexValue)}
              required
            >
              <option value="FEMALE">{t.goats.sexLabels.FEMALE}</option>
              <option value="MALE">{t.goats.sexLabels.MALE}</option>
              <option value="CASTRATED">{t.goats.sexLabels.CASTRATED}</option>
              <option value="UNKNOWN">{t.goats.sexLabels.UNKNOWN}</option>
            </FormSelect>

            <FormInput
              id="goat-breed"
              label={t.goats.form.breedLabel}
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              placeholder={t.goats.form.breedPlaceholder}
              list="agaro-goat-breeds"
            />
            <datalist id="agaro-goat-breeds">
              <option value="Hararghe Highland" />
              <option value="Boer × Local Cross" />
              <option value="Woyto-Guji" />
              <option value="Arsi-Bale" />
              <option value="Central Highland" />
              <option value="Western Highland" />
            </datalist>

            <FormSelect
              id="goat-status"
              label={t.goats.form.statusLabel}
              value={status}
              onChange={(e) => setStatus(e.target.value as GoatStatusValue)}
              required
            >
              <option value="ACTIVE">{t.goats.statusLabels.ACTIVE}</option>
              <option value="PREGNANT">{t.goats.statusLabels.PREGNANT}</option>
              <option value="LACTATING">{t.goats.statusLabels.LACTATING}</option>
              <option value="SICK">{t.goats.statusLabels.SICK}</option>
              <option value="QUARANTINE">{t.goats.statusLabels.QUARANTINE}</option>
              <option value="SOLD">{t.goats.statusLabels.SOLD}</option>
              <option value="DECEASED">{t.goats.statusLabels.DECEASED}</option>
              <option value="MISSING">{t.goats.statusLabels.MISSING}</option>
              <option value="CULLED">{t.goats.statusLabels.CULLED}</option>
            </FormSelect>

            <div className="space-y-2">
              <FormInput
                id="goat-dob"
                type="date"
                label={t.goats.form.dobLabel}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#54625A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBirthDateEstimated}
                  onChange={(e) => setIsBirthDateEstimated(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
                />
                <span>{t.goats.form.dobEstimatedLabel}</span>
              </label>
            </div>

            <FormInput
              id="goat-acq-date"
              type="date"
              label={t.goats.form.acqDateLabel}
              value={acquisitionDate}
              onChange={(e) => setAcquisitionDate(e.target.value)}
            />

            <FormSelect
              id="goat-acq-source"
              label={t.goats.form.acqSourceLabel}
              value={acquisitionSource}
              onChange={(e) =>
                setAcquisitionSource(e.target.value as AcquisitionSourceValue)
              }
            >
              <option value="BORN_ON_FARM">
                {t.goats.sourceLabels.BORN_ON_FARM}
              </option>
              <option value="PURCHASED">{t.goats.sourceLabels.PURCHASED}</option>
              <option value="GIFT">{t.goats.sourceLabels.GIFT}</option>
              <option value="EXCHANGE">{t.goats.sourceLabels.EXCHANGE}</option>
              <option value="GOVERNMENT_PROGRAM">
                {t.goats.sourceLabels.GOVERNMENT_PROGRAM}
              </option>
              <option value="UNKNOWN">{t.goats.sourceLabels.UNKNOWN}</option>
            </FormSelect>

            <FormInput
              id="goat-acq-price"
              type="number"
              step="0.01"
              min="0"
              label={t.goats.form.acqPriceLabel}
              value={acquisitionPriceEtb}
              onChange={(e) => setAcquisitionPriceEtb(e.target.value)}
              placeholder="0.00"
            />

            <FormInput
              id="goat-initial-weight"
              type="number"
              step="0.01"
              min="0"
              label={t.goats.form.initialWeightLabel}
              value={initialWeightKg}
              onChange={(e) => setInitialWeightKg(e.target.value)}
              placeholder="e.g., 28.5"
            />

            <FormInput
              id="goat-pen"
              label={t.goats.form.penLabel}
              value={penName}
              onChange={(e) => setPenName(e.target.value)}
              placeholder={t.goats.form.penPlaceholder}
            />

            <FormInput
              id="goat-acq-detail"
              label={t.goats.form.acqDetailLabel}
              value={acquisitionSourceDetail}
              onChange={(e) => setAcquisitionSourceDetail(e.target.value)}
            />

            <FormSelect
              id="goat-mother"
              label={t.goats.form.motherLabel}
              value={motherId}
              onChange={(e) => setMotherId(e.target.value)}
            >
              <option value="">{t.goats.form.unknownParent}</option>
              {parentOptions.does.map((doe) => (
                <option key={doe.id} value={doe.id}>
                  {doe.tagNumber}
                  {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                </option>
              ))}
            </FormSelect>

            <FormSelect
              id="goat-father"
              label={t.goats.form.fatherLabel}
              value={fatherId}
              onChange={(e) => setFatherId(e.target.value)}
            >
              <option value="">{t.goats.form.unknownParent}</option>
              {parentOptions.bucks.map((buck) => (
                <option key={buck.id} value={buck.id}>
                  {buck.tagNumber}
                  {buck.name ? ` — ${buck.name}` : ''} ({buck.breed})
                </option>
              ))}
            </FormSelect>
          </div>

          <p className="rounded-lg border border-[#E2E6DC] bg-[#FAFBF9] px-3 py-2 text-[11px] text-[#54625A]">
            {t.goats.form.fosterMotherNotice}
          </p>

          {mode === 'create' && (
            <div className="space-y-2.5 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
              <div>
                <p className="text-sm font-medium text-[#17211B]">
                  {t.goats.form.photoLabel}
                </p>
                <p className="text-[11px] text-[#64746A]">
                  {t.goats.form.photoValidationHint}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#D4DBD0] bg-white px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#F6F7F4] cursor-pointer">
                  <ImagePlus
                    className="h-4 w-4 text-[#2D6A4F]"
                    aria-hidden="true"
                  />
                  <span>{t.goats.form.photoChoose}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="sr-only"
                  />
                </label>

                <label className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#D4DBD0] bg-white px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#F6F7F4] cursor-pointer">
                  <Camera className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>{t.goats.form.photoCaptureCamera}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handlePhotoChange(e)}
                    className="sr-only"
                  />
                </label>
              </div>

              {photoPreview && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={photoPreview.dataUrl}
                      alt="Selected goat preview"
                      className="h-16 w-16 rounded-lg border border-[#D4DBD0] object-cover"
                    />
                    <div className="text-xs text-[#1B4332]">
                      <p className="font-semibold">
                        {t.goats.form.photoPreviewTitle}
                      </p>
                      <p className="text-[11px] text-[#2D6A4F]">
                        {photoPreview.width}×{photoPreview.height} px •{' '}
                        {formatImageBytes(photoPreview.compressedBytes)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setPhotoPreview(null)}
                  >
                    {t.goats.form.photoRemove}
                  </Button>
                </div>
              )}
            </div>
          )}

          <FormTextarea
            id="goat-notes"
            rows={3}
            label={t.goats.form.notesLabel}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t.goats.form.notesPlaceholder}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              {t.goats.form.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting
                ? t.goats.form.saving
                : mode === 'create'
                  ? t.goats.form.saveRegister
                  : t.goats.form.saveChanges}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
