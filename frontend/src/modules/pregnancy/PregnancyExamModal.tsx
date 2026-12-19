import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Stethoscope, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  BreedingRecordItem,
  GoatParentRef,
  PregnancyCheckMethodValue,
  PregnancyExaminationItem,
  PregnancyStatusValue,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';

interface PregnancyExamModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  gestationDays: number;
  does: GoatParentRef[];
  breedings: BreedingRecordItem[];
  initialExam?: PregnancyExaminationItem | null;
  defaultGoatId?: string;
  defaultBreedingId?: string;
  defaultStatus?: PregnancyStatusValue;
  canAdjustDueDate: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function addDaysToIso(dateIso: string, days: number): string {
  if (!dateIso) return '';
  const d = new Date(`${dateIso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PregnancyExamModal({
  open,
  mode,
  gestationDays,
  does,
  breedings,
  initialExam,
  defaultGoatId,
  defaultBreedingId,
  defaultStatus,
  canAdjustDueDate,
  onClose,
  onSaved,
}: PregnancyExamModalProps) {
  const { t } = useI18n();

  const [goatId, setGoatId] = useState('');
  const [breedingRecordId, setBreedingRecordId] = useState('');
  const [checkDate, setCheckDate] = useState('');
  const [confirmationMethod, setConfirmationMethod] =
    useState<PregnancyCheckMethodValue>('ULTRASOUND');
  const [status, setStatus] = useState<PregnancyStatusValue>('CONFIRMED');
  const [estimatedFetusCount, setEstimatedFetusCount] = useState('');
  const [expectedKiddingDate, setExpectedKiddingDate] = useState('');
  const [baselineDueDate, setBaselineDueDate] = useState('');
  const [isVetExam, setIsVetExam] = useState(false);
  const [examinerName, setExaminerName] = useState('');
  const [complicationsObserved, setComplicationsObserved] = useState(false);
  const [complicationNotes, setComplicationNotes] = useState('');
  const [dueDateAdjustedReason, setDueDateAdjustedReason] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const todayIso = new Date().toISOString().slice(0, 10);

    if (mode === 'edit' && initialExam) {
      setGoatId(initialExam.goatId);
      setBreedingRecordId(initialExam.breedingRecordId ?? '');
      setCheckDate(initialExam.checkDate);
      setConfirmationMethod(
        initialExam.confirmationMethod as PregnancyCheckMethodValue
      );
      setStatus(initialExam.status as PregnancyStatusValue);
      setEstimatedFetusCount(
        initialExam.estimatedFetusCount !== null
          ? String(initialExam.estimatedFetusCount)
          : ''
      );
      const due =
        initialExam.expectedKiddingDate ??
        initialExam.defaultEstimatedDeliveryDate ??
        '';
      setExpectedKiddingDate(due);
      setBaselineDueDate(due);
      setIsVetExam(initialExam.isVetExam);
      setExaminerName(initialExam.examinerName ?? '');
      setComplicationsObserved(initialExam.complicationsObserved);
      setComplicationNotes(initialExam.complicationNotes ?? '');
      setDueDateAdjustedReason(initialExam.dueDateAdjustedReason ?? '');
      setNotes(initialExam.notes ?? '');
    } else {
      const targetBreeding = defaultBreedingId
        ? breedings.find((b) => b.id === defaultBreedingId)
        : undefined;
      const initGoatId = targetBreeding?.doe.id ?? defaultGoatId ?? '';
      const calcDue = targetBreeding
        ? targetBreeding.expectedDueDate ??
          addDaysToIso(targetBreeding.breedingDate, gestationDays)
        : '';

      setGoatId(initGoatId);
      setBreedingRecordId(targetBreeding?.id ?? defaultBreedingId ?? '');
      setCheckDate(todayIso);
      setConfirmationMethod(
        defaultStatus === 'MISCARRIED' ? 'OBSERVATION' : 'ULTRASOUND'
      );
      setStatus(defaultStatus ?? 'CONFIRMED');
      setEstimatedFetusCount('');
      setExpectedKiddingDate(calcDue);
      setBaselineDueDate(calcDue);
      setIsVetExam(false);
      setExaminerName('');
      setComplicationsObserved(defaultStatus === 'MISCARRIED');
      setComplicationNotes('');
      setDueDateAdjustedReason('');
      setNotes('');
    }
  }, [
    open,
    mode,
    initialExam,
    defaultGoatId,
    defaultBreedingId,
    defaultStatus,
    breedings,
    gestationDays,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const goatBreedings = breedings.filter(
    (b) => !goatId || b.doe.id === goatId
  );

  const handleBreedingSelect = (nextBreedingId: string) => {
    setBreedingRecordId(nextBreedingId);
    const matched = breedings.find((b) => b.id === nextBreedingId);
    if (matched) {
      if (!goatId) setGoatId(matched.doe.id);
      const calcDue =
        matched.expectedDueDate ??
        addDaysToIso(matched.breedingDate, gestationDays);
      setExpectedKiddingDate(calcDue);
      setBaselineDueDate(calcDue);
    } else if (mode === 'create') {
      setExpectedKiddingDate('');
      setBaselineDueDate('');
    }
  };

  const isDueDateOverridden = Boolean(
    expectedKiddingDate &&
      baselineDueDate &&
      expectedKiddingDate !== baselineDueDate
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!goatId) {
      setErrorMsg(t.pregnancy.form.goatLabel);
      return;
    }

    if (isDueDateOverridden && dueDateAdjustedReason.trim().length < 3) {
      setErrorMsg(t.pregnancy.form.dueDateOverrideWarning);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(mode === 'create'
          ? { goatId, breedingRecordId: breedingRecordId || null }
          : {}),
        checkDate,
        confirmationMethod,
        status,
        estimatedFetusCount:
          estimatedFetusCount === '' ? null : Number(estimatedFetusCount),
        expectedKiddingDate: expectedKiddingDate || null,
        isVetExam,
        examinerName: examinerName.trim() || null,
        complicationsObserved,
        complicationNotes: complicationsObserved
          ? complicationNotes.trim() || null
          : null,
        dueDateAdjustedReason: isDueDateOverridden
          ? dueDateAdjustedReason.trim() || null
          : dueDateAdjustedReason.trim() || null,
        notes: notes.trim() || null,
      };

      if (mode === 'create') {
        await apiRequest('/pregnancy', { method: 'POST', body: payload });
      } else if (initialExam) {
        await apiRequest(`/pregnancy/${initialExam.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }

      onSaved();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to save pregnancy examination record.'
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
      aria-labelledby="pregnancy-exam-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#ECEFE8] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2
              id="pregnancy-exam-modal-title"
              className="flex items-center gap-2 text-lg font-bold text-[#132A1F]"
            >
              <Stethoscope
                className="h-5 w-5 text-[#2D6A4F]"
                aria-hidden="true"
              />
              <span>
                {mode === 'create'
                  ? t.pregnancy.form.createTitle
                  : t.pregnancy.form.editTitle}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              {t.pregnancy.form.subtitle}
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
          className="space-y-4 p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="preg-goat"
              label={t.pregnancy.form.goatLabel}
              required
              disabled={mode === 'edit'}
              value={goatId}
              onChange={(e) => {
                setGoatId(e.target.value);
                setBreedingRecordId('');
              }}
            >
              <option value="">{t.pregnancy.form.goatPlaceholder}</option>
              {does.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.tagNumber}
                  {d.name ? ` — ${d.name}` : ''} ({d.breed})
                </option>
              ))}
            </FormSelect>

            <FormSelect
              id="preg-breeding"
              label={t.pregnancy.form.breedingLabel}
              disabled={mode === 'edit'}
              value={breedingRecordId}
              onChange={(e) => handleBreedingSelect(e.target.value)}
            >
              <option value="">{t.pregnancy.form.noBreedingOption}</option>
              {goatBreedings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.breedingDate} • {b.doe.tagNumber} ×{' '}
                  {b.sire?.tagNumber ?? b.sireExternalInfo ?? 'External'} (
                  {b.outcome})
                </option>
              ))}
            </FormSelect>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormInput
              id="preg-check-date"
              type="date"
              required
              label={t.pregnancy.form.checkDateLabel}
              value={checkDate}
              onChange={(e) => setCheckDate(e.target.value)}
            />

            <FormSelect
              id="preg-method"
              label={t.pregnancy.form.methodLabel}
              value={confirmationMethod}
              onChange={(e) =>
                setConfirmationMethod(
                  e.target.value as PregnancyCheckMethodValue
                )
              }
            >
              <option value="ULTRASOUND">
                {t.pregnancy.form.methods.ULTRASOUND}
              </option>
              <option value="PALPATION">
                {t.pregnancy.form.methods.PALPATION}
              </option>
              <option value="BLOOD_TEST">
                {t.pregnancy.form.methods.BLOOD_TEST}
              </option>
              <option value="OBSERVATION">
                {t.pregnancy.form.methods.OBSERVATION}
              </option>
              <option value="UNKNOWN">{t.pregnancy.form.methods.UNKNOWN}</option>
            </FormSelect>

            <FormSelect
              id="preg-status"
              label={t.pregnancy.form.statusLabel}
              required
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as PregnancyStatusValue)
              }
            >
              <option value="CONFIRMED">
                {t.pregnancy.form.statuses.CONFIRMED}
              </option>
              <option value="SUSPECTED">
                {t.pregnancy.form.statuses.SUSPECTED}
              </option>
              <option value="NOT_PREGNANT">
                {t.pregnancy.form.statuses.NOT_PREGNANT}
              </option>
              <option value="MISCARRIED">
                {t.pregnancy.form.statuses.MISCARRIED}
              </option>
              {mode === 'edit' && (
                <option value="COMPLETED">
                  {t.pregnancy.form.statuses.COMPLETED}
                </option>
              )}
            </FormSelect>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="preg-fetus-count"
              type="number"
              min="0"
              max="8"
              label={t.pregnancy.form.fetusCountLabel}
              value={estimatedFetusCount}
              onChange={(e) => setEstimatedFetusCount(e.target.value)}
              placeholder="e.g., 2"
            />

            <FormInput
              id="preg-due-date"
              type="date"
              disabled={!canAdjustDueDate}
              label={t.pregnancy.form.dueDateLabel}
              value={expectedKiddingDate}
              onChange={(e) => setExpectedKiddingDate(e.target.value)}
            />
          </div>

          {isDueDateOverridden && (
            <div className="space-y-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs">
              <p className="flex items-start gap-2 font-semibold text-[#92400E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t.pregnancy.form.dueDateOverrideWarning}</span>
              </p>
              <FormInput
                id="preg-due-reason"
                required
                label={t.pregnancy.form.dueDateReasonLabel}
                value={dueDateAdjustedReason}
                onChange={(e) => setDueDateAdjustedReason(e.target.value)}
                placeholder={t.pregnancy.form.dueDateReasonPlaceholder}
              />
            </div>
          )}

          {/* Veterinary Exam & Complication Recording */}
          <div className="space-y-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#132A1F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVetExam}
                  onChange={(e) => setIsVetExam(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332] focus:ring-[#2D6A4F]"
                />
                <span>{t.pregnancy.form.isVetExamLabel}</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#991B1B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={complicationsObserved}
                  onChange={(e) => setComplicationsObserved(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DC2626] text-[#DC2626] focus:ring-[#DC2626]"
                />
                <span>{t.pregnancy.form.complicationToggle}</span>
              </label>
            </div>

            {isVetExam && (
              <FormInput
                id="preg-examiner"
                label={t.pregnancy.form.examinerLabel}
                value={examinerName}
                onChange={(e) => setExaminerName(e.target.value)}
                placeholder={t.pregnancy.form.examinerPlaceholder}
              />
            )}

            {(complicationsObserved || status === 'MISCARRIED') && (
              <FormTextarea
                id="preg-complications"
                rows={2}
                label={t.pregnancy.form.complicationNotesLabel}
                value={complicationNotes}
                onChange={(e) => setComplicationNotes(e.target.value)}
                placeholder={t.pregnancy.form.complicationPlaceholder}
              />
            )}
          </div>

          <FormTextarea
            id="preg-notes"
            rows={2}
            label={t.pregnancy.form.notesLabel}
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
                ? t.pregnancy.form.saving
                : t.pregnancy.form.saveButton}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
