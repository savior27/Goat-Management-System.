import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Baby,
  Camera,
  ImagePlus,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import {
  formatImageBytes,
  prepareGoatPhotoPreview,
  type PreparedPhotoPreview,
} from '../../lib/imageUtils';
import { createTempEntityId, offlineDb } from '../../lib/offlineDb';
import { isOfflineNetworkError } from '../../lib/offlineSyncEngine';
import type {
  NewbornKidResponse,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';

interface NewbornKidModalProps {
  open: boolean;
  defaultMotherId?: string;
  onClose: () => void;
  onSuccess: (result: NewbornKidResponse) => void;
}

type BirthTypeOption =
  | 'SINGLE'
  | 'TWINS'
  | 'TRIPLETS'
  | 'QUADRUPLETS'
  | 'OTHER';
type DeliveryTypeOption = 'NORMAL' | 'ASSISTED' | 'CAESAREAN';

interface KidDraftRow {
  localKey: string;
  name: string;
  sex: 'FEMALE' | 'MALE' | 'UNKNOWN';
  breed: string;
  birthWeightKg: string;
  birthStatus: 'ALIVE' | 'STILLBORN' | 'DIED_NEONATAL';
  colostrumGiven: boolean;
  notes: string;
  photoPreview: PreparedPhotoPreview | null;
}

function createEmptyKidRow(index: number, defaultBreed = ''): KidDraftRow {
  return {
    localKey: `kid-row-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    sex: 'FEMALE',
    breed: defaultBreed,
    birthWeightKg: '',
    birthStatus: 'ALIVE',
    colostrumGiven: true,
    notes: '',
    photoPreview: null,
  };
}

function computeSequentialPreviewTag(baseTag: string, offset: number): string {
  const match = /^([A-Za-z-]+?)(\d+)$/.exec(baseTag.trim());
  if (!match) return `${baseTag}-${offset + 1}`;
  const prefix = match[1];
  const digits = match[2];
  const num = Number.parseInt(digits, 10) + offset;
  return `${prefix}${String(num).padStart(digits.length, '0')}`;
}

export function NewbornKidModal({
  open,
  defaultMotherId,
  onClose,
  onSuccess,
}: NewbornKidModalProps) {
  const { t } = useI18n();
  const { isOnline, queueMutation } = useNetwork();

  const [baseKidTag, setBaseKidTag] = useState<string>('KID-0001');
  const [parentOptions, setParentOptions] = useState<ParentOptionsResponse>({
    does: [],
    bucks: [],
  });

  const [motherId, setMotherId] = useState('');
  const [fatherId, setFatherId] = useState('');
  const [fosterMotherId, setFosterMotherId] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [birthType, setBirthType] = useState<BirthTypeOption>('SINGLE');
  const [deliveryType, setDeliveryType] = useState<DeliveryTypeOption>('NORMAL');
  const [penName, setPenName] = useState('');
  const [notes, setNotes] = useState('');
  const [kids, setKids] = useState<KidDraftRow[]>([createEmptyKidRow(0)]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    const todayIso = new Date().toISOString().slice(0, 10);
    setErrorMsg(null);
    setMotherId(defaultMotherId ?? '');
    setFatherId('');
    setFosterMotherId('');
    setBirthDate(todayIso);
    setBirthType('SINGLE');
    setDeliveryType('NORMAL');
    setPenName('');
    setNotes('');
    setKids([createEmptyKidRow(0)]);

    void offlineDb.getNextIdsSnapshot().then((ids) => {
      setBaseKidTag(ids.nextKidTagNumber);
    });
    if (isOnline) {
      void apiRequest<{ nextKidTagNumber: string }>('/goats/next-kid-id')
        .then((res) => {
          setBaseKidTag(res.nextKidTagNumber);
          void offlineDb.saveNextIdsSnapshot({
            nextKidTagNumber: res.nextKidTagNumber,
          });
        })
        .catch(() => {});
    }

    void offlineDb.getParentOptionsSnapshot().then((cached) => {
      if (cached) {
        setParentOptions(cached);
        if (defaultMotherId) {
          const matchedMother = cached.does.find((d) => d.id === defaultMotherId);
          if (matchedMother) {
            setKids([createEmptyKidRow(0, matchedMother.breed)]);
          }
        }
      }
    });
    if (isOnline) {
      void apiRequest<ParentOptionsResponse>('/goats/parent-options')
        .then((res) => {
          setParentOptions(res);
          void offlineDb.saveParentOptionsSnapshot(res);
          if (defaultMotherId) {
            const matchedMother = res.does.find((d) => d.id === defaultMotherId);
            if (matchedMother) {
              setKids([createEmptyKidRow(0, matchedMother.breed)]);
            }
          }
        })
        .catch(() => {});
    }
  }, [open, defaultMotherId, isOnline]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedMother = parentOptions.does.find((d) => d.id === motherId);

  const handleMotherSelect = (nextMotherId: string) => {
    setMotherId(nextMotherId);
    if (fosterMotherId === nextMotherId) {
      setFosterMotherId('');
    }
    const doe = parentOptions.does.find((d) => d.id === nextMotherId);
    if (doe) {
      setKids((prev) =>
        prev.map((row) => ({
          ...row,
          breed: row.breed.trim() ? row.breed : doe.breed,
        }))
      );
    }
  };

  const handleBirthTypeChange = (nextType: BirthTypeOption) => {
    setBirthType(nextType);
    const targetCountMap: Record<BirthTypeOption, number | null> = {
      SINGLE: 1,
      TWINS: 2,
      TRIPLETS: 3,
      QUADRUPLETS: 4,
      OTHER: null,
    };
    const desiredCount = targetCountMap[nextType];
    if (!desiredCount) return;

    const defaultBreed = selectedMother?.breed ?? '';
    setKids((prev) => {
      if (prev.length === desiredCount) return prev;
      if (prev.length > desiredCount) return prev.slice(0, desiredCount);
      const added = [...prev];
      while (added.length < desiredCount) {
        added.push(createEmptyKidRow(added.length, defaultBreed));
      }
      return added;
    });
  };

  const updateKidRow = (
    index: number,
    patch: Partial<KidDraftRow>
  ) => {
    setKids((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  };

  const handleKidPhotoSelect = async (
    index: number,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const preview = await prepareGoatPhotoPreview(file);
      updateKidRow(index, { photoPreview: preview });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process kid photo.'
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!motherId) {
      setErrorMsg(t.goats.kidForm.motherLabel);
      return;
    }

    for (let i = 0; i < kids.length; i += 1) {
      const w = kids[i].birthWeightKg;
      if (w !== '' && Number(w) < 0) {
        setErrorMsg(`Kid #${i + 1}: birth weight cannot be negative.`);
        return;
      }
    }

    setSubmitting(true);
    const registerBody = {
      motherId,
      fatherId: fatherId || null,
      fosterMotherId: fosterMotherId || null,
      birthDate,
      birthType,
      deliveryType,
      penName: penName.trim() || null,
      notes: notes.trim() || null,
      kids: kids.map((k) => ({
        name: k.name.trim() || null,
        sex: k.sex,
        breed: k.breed.trim() || selectedMother?.breed || 'Local Breed',
        birthWeightKg: k.birthWeightKg === '' ? null : Number(k.birthWeightKg),
        birthStatus: k.birthStatus,
        colostrumGiven: k.colostrumGiven,
        photoDataUrl: k.photoPreview?.dataUrl ?? null,
        notes: k.notes.trim() || null,
      })),
    };

    const queueBirthOffline = async (): Promise<NewbornKidResponse> => {
      const birthSyncPayload = {
        motherId,
        fatherId: fatherId || null,
        kiddingDate: birthDate,
        birthType,
        deliveryType,
        penName: penName.trim() || null,
        notes: notes.trim() || null,
        kids: kids.map((k) => ({
          name: k.name.trim() || null,
          sex: k.sex,
          breed: k.breed.trim() || selectedMother?.breed || 'Local Breed',
          birthWeightKg: k.birthWeightKg === '' ? null : Number(k.birthWeightKg),
          birthStatus: k.birthStatus,
          healthCondition: k.birthStatus === 'STILLBORN' ? 'CRITICAL' : 'HEALTHY',
          requiresMonitoring: false,
          nursingStatus: fosterMotherId ? 'FOSTER_MOTHER' : 'NURSING_MOTHER',
          fosterMotherId: fosterMotherId || null,
          colostrumGiven: k.colostrumGiven,
          photoDataUrl: k.photoPreview?.dataUrl ?? null,
          notes: k.notes.trim() || null,
        })),
      };

      const queued = await queueMutation({
        module: 'births',
        operation: 'BIRTH_CREATE',
        action: 'CREATE',
        payloadSummary: `Record Birth (${kids.length} kid${kids.length > 1 ? 's' : ''}) for ${selectedMother?.tagNumber ?? 'Doe'}`,
        payload: birthSyncPayload,
      });

      return {
        birthRecordId: queued.clientEventId,
        motherId,
        kids: kids.map((k, idx) => ({
          kidRecordId: createTempEntityId('offline-kid'),
          kidTagNumber: `${computeSequentialPreviewTag(baseKidTag, idx)} (Offline Draft)`,
          birthStatus: k.birthStatus,
          goat: null,
        })),
      };
    };

    try {
      if (!isOnline) {
        const offlineRes = await queueBirthOffline();
        onSuccess(offlineRes);
        return;
      }

      const result = await apiRequest<NewbornKidResponse>(
        '/goats/register-kid',
        {
          method: 'POST',
          body: registerBody,
        }
      );
      onSuccess(result);
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        const offlineRes = await queueBirthOffline();
        onSuccess(offlineRes);
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to register newborn kid(s).'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="newborn-kid-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#ECEFE8] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="newborn-kid-modal-title"
              className="flex items-center gap-2 text-lg font-bold text-[#132A1F]"
            >
              <Baby className="h-5 w-5 text-[#2D6A4F]" aria-hidden="true" />
              <span>{t.goats.kidForm.title}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              {t.goats.kidForm.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE2D7] text-[#3E4C43] hover:bg-[#F6F7F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-5 p-5 sm:p-6"
        >
          {/* Auto-ID & Mother/Father Selection */}
          <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#2D6A4F]">
                  {t.goats.kidForm.autoKidIdLabel}
                </p>
                <p className="text-lg font-bold tracking-tight text-[#132A1F]">
                  {baseKidTag}
                  {kids.length > 1
                    ? ` → ${computeSequentialPreviewTag(baseKidTag, kids.length - 1)}`
                    : ''}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5E3CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B4332]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {t.goats.kidForm.autoKidIdHint}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="kid-mother"
              label={t.goats.kidForm.motherLabel}
              required
              value={motherId}
              onChange={(e) => handleMotherSelect(e.target.value)}
            >
              <option value="">{t.goats.kidForm.motherPlaceholder}</option>
              {parentOptions.does.map((doe) => (
                <option key={doe.id} value={doe.id}>
                  {doe.tagNumber}
                  {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                </option>
              ))}
            </FormSelect>

            <FormSelect
              id="kid-father"
              label={t.goats.kidForm.fatherLabel}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormInput
              id="kid-birth-date"
              type="date"
              required
              label={t.goats.kidForm.birthDateLabel}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />

            <FormSelect
              id="kid-birth-type"
              label={t.goats.kidForm.birthTypeLabel}
              value={birthType}
              onChange={(e) =>
                handleBirthTypeChange(e.target.value as BirthTypeOption)
              }
            >
              <option value="SINGLE">{t.goats.kidForm.birthTypes.SINGLE}</option>
              <option value="TWINS">{t.goats.kidForm.birthTypes.TWINS}</option>
              <option value="TRIPLETS">
                {t.goats.kidForm.birthTypes.TRIPLETS}
              </option>
              <option value="QUADRUPLETS">
                {t.goats.kidForm.birthTypes.QUADRUPLETS}
              </option>
              <option value="OTHER">{t.goats.kidForm.birthTypes.OTHER}</option>
            </FormSelect>

            <FormSelect
              id="kid-delivery-type"
              label={t.goats.kidForm.deliveryTypeLabel}
              value={deliveryType}
              onChange={(e) =>
                setDeliveryType(e.target.value as DeliveryTypeOption)
              }
            >
              <option value="NORMAL">
                {t.goats.kidForm.deliveryTypes.NORMAL}
              </option>
              <option value="ASSISTED">
                {t.goats.kidForm.deliveryTypes.ASSISTED}
              </option>
              <option value="CAESAREAN">
                {t.goats.kidForm.deliveryTypes.CAESAREAN}
              </option>
            </FormSelect>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="kid-foster-mother"
              label={t.goats.kidForm.fosterMotherLabel}
              hint={t.goats.kidForm.fosterMotherHint}
              value={fosterMotherId}
              onChange={(e) => setFosterMotherId(e.target.value)}
            >
              <option value="">{t.goats.profile.family.noFosterMother}</option>
              {parentOptions.does
                .filter((doe) => doe.id !== motherId)
                .map((doe) => (
                  <option key={doe.id} value={doe.id}>
                    {doe.tagNumber}
                    {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                  </option>
                ))}
            </FormSelect>

            <FormInput
              id="kid-pen"
              label={t.goats.kidForm.penLabel}
              value={penName}
              onChange={(e) => setPenName(e.target.value)}
              placeholder={t.goats.form.penPlaceholder}
            />
          </div>

          {/* Individual Newborn Kid Cards */}
          <div className="space-y-4">
            {kids.map((kid, idx) => {
              const previewId = computeSequentialPreviewTag(baseKidTag, idx);
              return (
                <div
                  key={kid.localKey}
                  className="space-y-3 rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-[#1B4332] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {previewId}
                      </span>
                      <span className="text-sm font-bold text-[#132A1F]">
                        {t.goats.kidForm.kidCardTitle} #{idx + 1}
                      </span>
                    </div>
                    {birthType === 'OTHER' && kids.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setKids((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        {t.goats.form.photoRemove}
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <FormInput
                      id={`kid-name-${idx}`}
                      label={t.goats.kidForm.kidNameLabel}
                      value={kid.name}
                      onChange={(e) =>
                        updateKidRow(idx, { name: e.target.value })
                      }
                      placeholder={t.goats.form.namePlaceholder}
                    />

                    <FormSelect
                      id={`kid-sex-${idx}`}
                      label={t.goats.kidForm.kidSexLabel}
                      value={kid.sex}
                      onChange={(e) =>
                        updateKidRow(idx, {
                          sex: e.target.value as 'FEMALE' | 'MALE' | 'UNKNOWN',
                        })
                      }
                    >
                      <option value="FEMALE">{t.goats.sexLabels.FEMALE}</option>
                      <option value="MALE">{t.goats.sexLabels.MALE}</option>
                      <option value="UNKNOWN">
                        {t.goats.sexLabels.UNKNOWN}
                      </option>
                    </FormSelect>

                    <FormSelect
                      id={`kid-status-${idx}`}
                      label={t.goats.kidForm.kidStatusLabel}
                      value={kid.birthStatus}
                      onChange={(e) =>
                        updateKidRow(idx, {
                          birthStatus: e.target.value as
                            | 'ALIVE'
                            | 'STILLBORN'
                            | 'DIED_NEONATAL',
                        })
                      }
                    >
                      <option value="ALIVE">
                        {t.goats.kidForm.kidStatuses.ALIVE}
                      </option>
                      <option value="STILLBORN">
                        {t.goats.kidForm.kidStatuses.STILLBORN}
                      </option>
                      <option value="DIED_NEONATAL">
                        {t.goats.kidForm.kidStatuses.DIED_NEONATAL}
                      </option>
                    </FormSelect>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormInput
                      id={`kid-breed-${idx}`}
                      label={t.goats.kidForm.kidBreedLabel}
                      value={kid.breed}
                      onChange={(e) =>
                        updateKidRow(idx, { breed: e.target.value })
                      }
                      placeholder={
                        selectedMother?.breed || t.goats.form.breedPlaceholder
                      }
                    />

                    <FormInput
                      id={`kid-weight-${idx}`}
                      type="number"
                      min="0"
                      step="0.01"
                      label={t.goats.kidForm.kidWeightLabel}
                      value={kid.birthWeightKg}
                      onChange={(e) =>
                        updateKidRow(idx, { birthWeightKg: e.target.value })
                      }
                      placeholder="e.g., 2.40"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3E4C43] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={kid.colostrumGiven}
                      onChange={(e) =>
                        updateKidRow(idx, { colostrumGiven: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332] focus:ring-[#2D6A4F]"
                    />
                    <span>{t.goats.kidForm.colostrumLabel}</span>
                  </label>

                  {kid.birthStatus !== 'ALIVE' && (
                    <p className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-[11px] font-medium text-[#92400E]">
                      {t.goats.kidForm.stillbornNote}
                    </p>
                  )}

                  {kid.birthStatus === 'ALIVE' && (
                    <div className="space-y-2 rounded-lg border border-[#E2E6DC] bg-white p-3">
                      <p className="text-xs font-semibold text-[#17211B]">
                        {t.goats.kidForm.kidPhotoLabel}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-[#FAFBF9] px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#EEF7F0] cursor-pointer">
                          <ImagePlus
                            className="h-3.5 w-3.5 text-[#2D6A4F]"
                            aria-hidden="true"
                          />
                          <span>{t.goats.form.photoChoose}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => void handleKidPhotoSelect(idx, e)}
                            className="sr-only"
                          />
                        </label>

                        <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-[#FAFBF9] px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#EEF7F0] cursor-pointer">
                          <Camera
                            className="h-3.5 w-3.5 text-[#2D6A4F]"
                            aria-hidden="true"
                          />
                          <span>{t.goats.form.photoCaptureCamera}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => void handleKidPhotoSelect(idx, e)}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {kid.photoPreview && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C5E3CB] bg-[#EEF7F0] p-2.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={kid.photoPreview.dataUrl}
                              alt={`Preview for ${previewId}`}
                              className="h-14 w-14 rounded-lg border border-[#D4DBD0] object-cover"
                            />
                            <div className="text-[11px] text-[#1B4332]">
                              <p className="font-semibold">
                                {t.goats.form.photoPreviewTitle}
                              </p>
                              <p>
                                {kid.photoPreview.width}×
                                {kid.photoPreview.height} px •{' '}
                                {formatImageBytes(
                                  kid.photoPreview.compressedBytes
                                )}
                              </p>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() =>
                              updateKidRow(idx, { photoPreview: null })
                            }
                          >
                            {t.goats.form.photoRemove}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {birthType === 'OTHER' && kids.length < 6 && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() =>
                  setKids((prev) => [
                    ...prev,
                    createEmptyKidRow(prev.length, selectedMother?.breed ?? ''),
                  ])
                }
              >
                Add Kid Entry ({kids.length}/6)
              </Button>
            )}
          </div>

          <FormTextarea
            id="kid-delivery-notes"
            rows={2}
            label={t.goats.kidForm.notesLabel}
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
                ? t.goats.kidForm.submitting
                : t.goats.kidForm.submitButton}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
