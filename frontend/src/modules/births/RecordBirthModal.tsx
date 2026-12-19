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
import {
  computeNextProvisionalTag,
  isOfflineNetworkError,
} from '../../lib/offlineSyncEngine';
import type {
  BirthRecordItem,
  KidHealthConditionValue,
  KidNursingStatusValue,
  MotherConditionValue,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';

interface RecordBirthModalProps {
  open: boolean;
  defaultMotherId?: string;
  onClose: () => void;
  onSaved: (birth: BirthRecordItem) => void;
}

type BirthTypeOption =
  | 'SINGLE'
  | 'TWINS'
  | 'TRIPLETS'
  | 'QUADRUPLETS'
  | 'OTHER';
type DeliveryTypeOption = 'NORMAL' | 'ASSISTED' | 'CAESAREAN';

interface BirthKidDraft {
  localKey: string;
  name: string;
  sex: 'FEMALE' | 'MALE' | 'UNKNOWN';
  breed: string;
  birthWeightKg: string;
  birthStatus: 'ALIVE' | 'STILLBORN' | 'DIED_NEONATAL';
  healthCondition: KidHealthConditionValue;
  requiresMonitoring: boolean;
  monitoringNotes: string;
  nursingStatus: KidNursingStatusValue;
  fosterMotherId: string;
  colostrumGiven: boolean;
  notes: string;
  photoPreview: PreparedPhotoPreview | null;
}

function createEmptyKidDraft(index: number, defaultBreed = ''): BirthKidDraft {
  return {
    localKey: `birth-kid-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    sex: 'FEMALE',
    breed: defaultBreed,
    birthWeightKg: '',
    birthStatus: 'ALIVE',
    healthCondition: 'HEALTHY',
    requiresMonitoring: false,
    monitoringNotes: '',
    nursingStatus: 'NURSING_MOTHER',
    fosterMotherId: '',
    colostrumGiven: true,
    notes: '',
    photoPreview: null,
  };
}

function computeSequentialTag(baseTag: string, offset: number): string {
  const match = /^([A-Za-z-]+?)(\d+)$/.exec(baseTag.trim());
  if (!match) return `${baseTag}-${offset + 1}`;
  const num = Number.parseInt(match[2], 10) + offset;
  return `${match[1]}${String(num).padStart(match[2].length, '0')}`;
}

export function RecordBirthModal({
  open,
  defaultMotherId,
  onClose,
  onSaved,
}: RecordBirthModalProps) {
  const { t } = useI18n();
  const { isOnline, queueMutation } = useNetwork();

  const [baseKidTag, setBaseKidTag] = useState('KID-0001');
  const [parentOptions, setParentOptions] = useState<ParentOptionsResponse>({
    does: [],
    bucks: [],
  });

  const [motherId, setMotherId] = useState('');
  const [fatherId, setFatherId] = useState('');
  const [kiddingDate, setKiddingDate] = useState('');
  const [kiddingTime, setKiddingTime] = useState('');
  const [birthType, setBirthType] = useState<BirthTypeOption>('SINGLE');
  const [deliveryType, setDeliveryType] = useState<DeliveryTypeOption>('NORMAL');
  const [assistanceProvided, setAssistanceProvided] = useState('');
  const [vetInvolved, setVetInvolved] = useState(false);
  const [vetName, setVetName] = useState('');
  const [motherCondition, setMotherCondition] =
    useState<MotherConditionValue>('GOOD');
  const [motherInsufficientMilk, setMotherInsufficientMilk] = useState(false);
  const [motherPostDeliveryCheckDone, setMotherPostDeliveryCheckDone] =
    useState(false);
  const [postDeliveryNotes, setPostDeliveryNotes] = useState('');
  const [complications, setComplications] = useState('');
  const [penName, setPenName] = useState('');
  const [notes, setNotes] = useState('');
  const [kids, setKids] = useState<BirthKidDraft[]>([createEmptyKidDraft(0)]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    const todayIso = new Date().toISOString().slice(0, 10);
    setErrorMsg(null);
    setMotherId(defaultMotherId ?? '');
    setFatherId('');
    setKiddingDate(todayIso);
    setKiddingTime('');
    setBirthType('SINGLE');
    setDeliveryType('NORMAL');
    setAssistanceProvided('');
    setVetInvolved(false);
    setVetName('');
    setMotherCondition('GOOD');
    setMotherInsufficientMilk(false);
    setMotherPostDeliveryCheckDone(false);
    setPostDeliveryNotes('');
    setComplications('');
    setPenName('');
    setNotes('');
    setKids([createEmptyKidDraft(0)]);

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
          const doe = cached.does.find((d) => d.id === defaultMotherId);
          if (doe) setKids([createEmptyKidDraft(0, doe.breed)]);
        }
      }
    });
    if (isOnline) {
      void apiRequest<ParentOptionsResponse>('/goats/parent-options')
        .then((res) => {
          setParentOptions(res);
          void offlineDb.saveParentOptionsSnapshot(res);
          if (defaultMotherId) {
            const doe = res.does.find((d) => d.id === defaultMotherId);
            if (doe) setKids([createEmptyKidDraft(0, doe.breed)]);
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

  const handleBirthTypeChange = (nextType: BirthTypeOption) => {
    setBirthType(nextType);
    const countMap: Record<BirthTypeOption, number | null> = {
      SINGLE: 1,
      TWINS: 2,
      TRIPLETS: 3,
      QUADRUPLETS: 4,
      OTHER: null,
    };
    const desired = countMap[nextType];
    if (!desired) return;

    const breed = selectedMother?.breed ?? '';
    setKids((prev) => {
      if (prev.length === desired) return prev;
      if (prev.length > desired) return prev.slice(0, desired);
      const next = [...prev];
      while (next.length < desired) {
        next.push(createEmptyKidDraft(next.length, breed));
      }
      return next;
    });
  };

  const updateKid = (idx: number, patch: Partial<BirthKidDraft>) => {
    setKids((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleKidPhoto = async (
    idx: number,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const preview = await prepareGoatPhotoPreview(file);
      updateKid(idx, { photoPreview: preview });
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
      setErrorMsg(t.births.form.motherLabel);
      return;
    }

    setSubmitting(true);
    const bodyPayload = {
      motherId,
      fatherId: fatherId || null,
      kiddingDate,
      kiddingTime: kiddingTime || null,
      birthType,
      deliveryType,
      assistanceProvided: assistanceProvided.trim() || null,
      vetInvolved,
      vetName: vetInvolved ? vetName.trim() || null : null,
      motherCondition,
      motherPostDeliveryCheckDone,
      motherInsufficientMilk,
      postDeliveryNotes: postDeliveryNotes.trim() || null,
      complications: complications.trim() || null,
      penName: penName.trim() || null,
      notes: notes.trim() || null,
      kids: kids.map((k) => ({
        name: k.name.trim() || null,
        sex: k.sex,
        breed: k.breed.trim() || selectedMother?.breed || 'Local Breed',
        birthWeightKg: k.birthWeightKg === '' ? null : Number(k.birthWeightKg),
        birthStatus: k.birthStatus,
        healthCondition:
          k.birthStatus === 'STILLBORN' ? 'CRITICAL' : k.healthCondition,
        requiresMonitoring: k.requiresMonitoring,
        monitoringNotes: k.monitoringNotes.trim() || null,
        nursingStatus:
          k.birthStatus === 'STILLBORN'
            ? 'NOT_APPLICABLE'
            : k.fosterMotherId && k.nursingStatus === 'NURSING_MOTHER'
              ? 'FOSTER_MOTHER'
              : k.nursingStatus,
        fosterMotherId: k.fosterMotherId || null,
        colostrumGiven: k.colostrumGiven,
        photoDataUrl: k.photoPreview?.dataUrl ?? null,
        notes: k.notes.trim() || null,
      })),
    };

    const queueBirthOffline = async (): Promise<BirthRecordItem> => {
      const queued = await queueMutation({
        module: 'births',
        operation: 'BIRTH_CREATE',
        action: 'CREATE',
        payloadSummary: `Record Birth (${kids.length} kid${kids.length > 1 ? 's' : ''}) — Doe ${selectedMother?.tagNumber ?? motherId}`,
        payload: bodyPayload,
      });

      const liveCount = bodyPayload.kids.filter(
        (k) => k.birthStatus !== 'STILLBORN'
      ).length;
      return {
        id: queued.clientEventId,
        motherId,
        motherTagNumber: selectedMother?.tagNumber ?? 'MOTHER',
        motherName: selectedMother?.name ?? null,
        motherBreed: selectedMother?.breed ?? 'Unknown',
        motherPhotoUrl: selectedMother?.primaryPhotoUrl ?? null,
        motherStatus: selectedMother?.status ?? 'ACTIVE',
        fatherId: bodyPayload.fatherId,
        fatherTagNumber: null,
        fatherName: null,
        kiddingDate,
        kiddingTime: bodyPayload.kiddingTime,
        birthType,
        deliveryType,
        assistanceProvided: bodyPayload.assistanceProvided,
        vetInvolved,
        vetName: bodyPayload.vetName,
        motherCondition,
        motherPostDeliveryCheckDone,
        motherInsufficientMilk,
        postDeliveryNotes: bodyPayload.postDeliveryNotes,
        totalKidsBorn: bodyPayload.kids.length,
        liveKidsCount: liveCount,
        stillbornCount: bodyPayload.kids.length - liveCount,
        complications: bodyPayload.complications,
        notes: bodyPayload.notes,
        attendedByName: 'Pending Sync (Offline)',
        kids: bodyPayload.kids.map((k, idx) => ({
          id: createTempEntityId('offline-kid'),
          birthRecordId: queued.clientEventId,
          kidTagNumber: computeNextProvisionalTag(baseKidTag, idx),
          kidGoatId: null,
          name: k.name,
          photoUrl: k.photoDataUrl,
          sex: k.sex,
          birthWeightKg: k.birthWeightKg,
          birthStatus: k.birthStatus,
          healthCondition: k.healthCondition,
          requiresMonitoring: k.requiresMonitoring,
          monitoringNotes: k.monitoringNotes,
          nursingStatus: k.nursingStatus,
          biologicalMotherId: motherId,
          biologicalMotherTagNumber: selectedMother?.tagNumber ?? 'MOTHER',
          biologicalMotherName: selectedMother?.name ?? null,
          fatherId: bodyPayload.fatherId,
          fatherTagNumber: null,
          fosterMotherId: k.fosterMotherId,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          colostrumGiven: k.colostrumGiven,
          kiddingDate,
          notes: k.notes,
        })),
      };
    };

    try {
      if (!isOnline) {
        const offlineBirth = await queueBirthOffline();
        onSaved(offlineBirth);
        return;
      }

      const res = await apiRequest<{ birth: BirthRecordItem }>('/births', {
        method: 'POST',
        body: bodyPayload,
      });
      onSaved(res.birth);
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        const offlineBirth = await queueBirthOffline();
        onSaved(offlineBirth);
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to record birth and newborn records.'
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
      aria-labelledby="record-birth-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#ECEFE8] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="record-birth-modal-title"
              className="flex items-center gap-2 text-lg font-bold text-[#132A1F]"
            >
              <Baby className="h-5 w-5 text-[#2D6A4F]" aria-hidden="true" />
              <span>{t.births.form.title}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              {t.births.form.subtitle}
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
          {/* Auto Kid ID Preview */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-4 py-3 text-xs">
            <div>
              <p className="font-medium text-[#2D6A4F]">
                {t.goats.kidForm.autoKidIdLabel}
              </p>
              <p className="text-base font-bold text-[#132A1F]">
                {baseKidTag}
                {kids.length > 1
                  ? ` → ${computeSequentialTag(baseKidTag, kids.length - 1)}`
                  : ''}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#C5E3CB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1B4332]">
              <Lock className="h-3.5 w-3.5" />
              {kids.length} kid record(s)
            </span>
          </div>

          {/* Mother, Father, Date, Time */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="birth-mother"
              label={t.births.form.motherLabel}
              required
              value={motherId}
              onChange={(e) => {
                setMotherId(e.target.value);
                const doe = parentOptions.does.find(
                  (d) => d.id === e.target.value
                );
                if (doe) {
                  setKids((prev) =>
                    prev.map((row) => ({
                      ...row,
                      breed: row.breed.trim() ? row.breed : doe.breed,
                    }))
                  );
                }
              }}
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
              id="birth-father"
              label={t.births.form.fatherLabel}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <FormInput
              id="birth-date"
              type="date"
              required
              label={t.births.form.birthDateLabel}
              value={kiddingDate}
              onChange={(e) => setKiddingDate(e.target.value)}
            />
            <FormInput
              id="birth-time"
              type="time"
              label={t.births.form.birthTimeLabel}
              value={kiddingTime}
              onChange={(e) => setKiddingTime(e.target.value)}
            />
            <FormSelect
              id="birth-type"
              label={t.births.form.birthTypeLabel}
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
              id="birth-delivery-type"
              label={t.births.form.deliveryTypeLabel}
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

          {/* Veterinary Involvement & Mother's Condition After Delivery */}
          <div className="space-y-4 rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormSelect
                id="birth-mother-condition"
                label={t.births.form.motherConditionLabel}
                value={motherCondition}
                onChange={(e) =>
                  setMotherCondition(e.target.value as MotherConditionValue)
                }
              >
                <option value="GOOD">
                  {t.births.form.motherConditions.GOOD}
                </option>
                <option value="TIRED_RECOVERING">
                  {t.births.form.motherConditions.TIRED_RECOVERING}
                </option>
                <option value="NEEDS_MONITORING">
                  {t.births.form.motherConditions.NEEDS_MONITORING}
                </option>
                <option value="CRITICAL">
                  {t.births.form.motherConditions.CRITICAL}
                </option>
                <option value="DECEASED">
                  {t.births.form.motherConditions.DECEASED}
                </option>
              </FormSelect>

              <FormInput
                id="birth-assistance"
                label={t.births.form.assistanceLabel}
                value={assistanceProvided}
                onChange={(e) => setAssistanceProvided(e.target.value)}
                placeholder={t.births.form.assistancePlaceholder}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <label className="flex items-center gap-2 font-semibold text-[#132A1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={vetInvolved}
                  onChange={(e) => setVetInvolved(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
                />
                <span>{t.births.form.vetInvolvedLabel}</span>
              </label>

              <label className="flex items-center gap-2 font-semibold text-[#991B1B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={motherInsufficientMilk}
                  onChange={(e) => setMotherInsufficientMilk(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DC2626] text-[#DC2626]"
                />
                <span>{t.births.form.insufficientMilkLabel}</span>
              </label>

              <label className="flex items-center gap-2 font-semibold text-[#1B4332] cursor-pointer">
                <input
                  type="checkbox"
                  checked={motherPostDeliveryCheckDone}
                  onChange={(e) =>
                    setMotherPostDeliveryCheckDone(e.target.checked)
                  }
                  className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
                />
                <span>{t.births.form.postCheckDoneLabel}</span>
              </label>
            </div>

            {vetInvolved && (
              <FormInput
                id="birth-vet-name"
                label={t.births.form.vetNameLabel}
                value={vetName}
                onChange={(e) => setVetName(e.target.value)}
                placeholder="e.g., Dr. Dawit"
              />
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                id="birth-complications"
                label={t.births.form.complicationsLabel}
                value={complications}
                onChange={(e) => setComplications(e.target.value)}
                placeholder={t.births.form.complicationsPlaceholder}
              />
              <FormInput
                id="birth-post-notes"
                label={t.births.form.postDeliveryNotesLabel}
                value={postDeliveryNotes}
                onChange={(e) => setPostDeliveryNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Individual Newborn Kid Cards */}
          <div className="space-y-4">
            {kids.map((kid, idx) => {
              const previewId = computeSequentialTag(baseKidTag, idx);
              return (
                <div
                  key={kid.localKey}
                  className="space-y-3 rounded-xl border border-[#DCE2D7] bg-white p-4 shadow-xs"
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

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                    <FormInput
                      id={`bk-name-${idx}`}
                      label={t.goats.kidForm.kidNameLabel}
                      value={kid.name}
                      onChange={(e) =>
                        updateKid(idx, { name: e.target.value })
                      }
                    />
                    <FormSelect
                      id={`bk-sex-${idx}`}
                      label={t.goats.kidForm.kidSexLabel}
                      value={kid.sex}
                      onChange={(e) =>
                        updateKid(idx, {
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
                    <FormInput
                      id={`bk-weight-${idx}`}
                      type="number"
                      min="0"
                      step="0.01"
                      label={t.goats.kidForm.kidWeightLabel}
                      value={kid.birthWeightKg}
                      onChange={(e) =>
                        updateKid(idx, { birthWeightKg: e.target.value })
                      }
                      placeholder="e.g., 2.40"
                    />
                    <FormSelect
                      id={`bk-outcome-${idx}`}
                      label={t.goats.kidForm.kidStatusLabel}
                      value={kid.birthStatus}
                      onChange={(e) =>
                        updateKid(idx, {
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

                  {kid.birthStatus !== 'STILLBORN' && (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <FormSelect
                          id={`bk-health-${idx}`}
                          label={t.births.form.kidHealthLabel}
                          value={kid.healthCondition}
                          onChange={(e) => {
                            const val = e.target
                              .value as KidHealthConditionValue;
                            updateKid(idx, {
                              healthCondition: val,
                              requiresMonitoring:
                                val !== 'HEALTHY' ? true : kid.requiresMonitoring,
                            });
                          }}
                        >
                          <option value="HEALTHY">
                            {t.births.form.kidHealthOptions.HEALTHY}
                          </option>
                          <option value="WEAK">
                            {t.births.form.kidHealthOptions.WEAK}
                          </option>
                          <option value="HYPOTHERMIC">
                            {t.births.form.kidHealthOptions.HYPOTHERMIC}
                          </option>
                          <option value="INJURED">
                            {t.births.form.kidHealthOptions.INJURED}
                          </option>
                          <option value="NEEDS_VET_CARE">
                            {t.births.form.kidHealthOptions.NEEDS_VET_CARE}
                          </option>
                          <option value="CRITICAL">
                            {t.births.form.kidHealthOptions.CRITICAL}
                          </option>
                        </FormSelect>

                        <FormSelect
                          id={`bk-nursing-${idx}`}
                          label={t.births.form.kidNursingLabel}
                          value={kid.nursingStatus}
                          onChange={(e) =>
                            updateKid(idx, {
                              nursingStatus: e.target
                                .value as KidNursingStatusValue,
                            })
                          }
                        >
                          <option value="NURSING_MOTHER">
                            {t.births.form.kidNursingOptions.NURSING_MOTHER}
                          </option>
                          <option value="FOSTER_MOTHER">
                            {t.births.form.kidNursingOptions.FOSTER_MOTHER}
                          </option>
                          <option value="BOTTLE_FED">
                            {t.births.form.kidNursingOptions.BOTTLE_FED}
                          </option>
                          <option value="MIXED_FEEDING">
                            {t.births.form.kidNursingOptions.MIXED_FEEDING}
                          </option>
                          <option value="UNABLE_TO_NURSE">
                            {t.births.form.kidNursingOptions.UNABLE_TO_NURSE}
                          </option>
                        </FormSelect>

                        <FormSelect
                          id={`bk-foster-${idx}`}
                          label={t.births.form.kidFosterLabel}
                          value={kid.fosterMotherId}
                          onChange={(e) =>
                            updateKid(idx, {
                              fosterMotherId: e.target.value,
                              nursingStatus: e.target.value
                                ? 'FOSTER_MOTHER'
                                : 'NURSING_MOTHER',
                            })
                          }
                        >
                          <option value="">
                            {t.goats.profile.family.noFosterMother}
                          </option>
                          {parentOptions.does
                            .filter((d) => d.id !== motherId)
                            .map((doe) => (
                              <option key={doe.id} value={doe.id}>
                                {doe.tagNumber}
                                {doe.name ? ` — ${doe.name}` : ''}
                              </option>
                            ))}
                        </FormSelect>
                      </div>

                      <div className="flex flex-wrap items-center gap-5 text-xs">
                        <label className="inline-flex items-center gap-2 font-medium text-[#3E4C43] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={kid.colostrumGiven}
                            onChange={(e) =>
                              updateKid(idx, {
                                colostrumGiven: e.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
                          />
                          <span>{t.goats.kidForm.colostrumLabel}</span>
                        </label>

                        <label className="inline-flex items-center gap-2 font-medium text-[#92400E] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={kid.requiresMonitoring}
                            onChange={(e) =>
                              updateKid(idx, {
                                requiresMonitoring: e.target.checked,
                              })
                            }
                            className="h-4 w-4 rounded border-[#D97706] text-[#D97706]"
                          />
                          <span>{t.births.form.kidMonitoringLabel}</span>
                        </label>
                      </div>

                      {kid.requiresMonitoring && (
                        <FormInput
                          id={`bk-mon-notes-${idx}`}
                          label={t.births.form.kidMonitoringLabel}
                          value={kid.monitoringNotes}
                          onChange={(e) =>
                            updateKid(idx, { monitoringNotes: e.target.value })
                          }
                          placeholder={
                            t.births.form.kidMonitoringNotesPlaceholder
                          }
                        />
                      )}

                      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E2E6DC] bg-[#FAFBF9] p-3">
                        <label className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#EEF7F0] cursor-pointer">
                          <ImagePlus className="h-3.5 w-3.5 text-[#2D6A4F]" />
                          <span>{t.goats.form.photoChoose}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => void handleKidPhoto(idx, e)}
                            className="sr-only"
                          />
                        </label>
                        <label className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 text-xs font-semibold text-[#132A1F] hover:bg-[#EEF7F0] cursor-pointer">
                          <Camera className="h-3.5 w-3.5 text-[#2D6A4F]" />
                          <span>{t.goats.form.photoCaptureCamera}</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => void handleKidPhoto(idx, e)}
                            className="sr-only"
                          />
                        </label>
                        {kid.photoPreview && (
                          <div className="flex items-center gap-2.5 text-[11px] text-[#1B4332]">
                            <img
                              src={kid.photoPreview.dataUrl}
                              alt={`Preview ${previewId}`}
                              className="h-12 w-12 rounded-lg border border-[#C5E3CB] object-cover"
                            />
                            <span>
                              {kid.photoPreview.width}×{kid.photoPreview.height} •{' '}
                              {formatImageBytes(
                                kid.photoPreview.compressedBytes
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {birthType === 'OTHER' && kids.length < 8 && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() =>
                  setKids((prev) => [
                    ...prev,
                    createEmptyKidDraft(
                      prev.length,
                      selectedMother?.breed ?? ''
                    ),
                  ])
                }
              >
                Add Kid Entry ({kids.length}/8)
              </Button>
            )}
          </div>

          <FormTextarea
            id="birth-general-notes"
            rows={2}
            label={t.goats.kidForm.notesLabel}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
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
                ? t.births.form.savingBirth
                : t.births.form.saveBirthButton}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
