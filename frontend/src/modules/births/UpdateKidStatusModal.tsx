import { useEffect, useState, type FormEvent } from 'react';
import { HeartHandshake, X } from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { isOfflineNetworkError } from '../../lib/offlineSyncEngine';
import type {
  BirthKidItem,
  GoatParentRef,
  KidHealthConditionValue,
  KidNursingStatusValue,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { FormInput, FormSelect } from '../../components/ui/FormField';

interface UpdateKidStatusModalProps {
  open: boolean;
  kid: BirthKidItem | null;
  does: GoatParentRef[];
  onClose: () => void;
  onSaved: () => void;
}

export function UpdateKidStatusModal({
  open,
  kid,
  does,
  onClose,
  onSaved,
}: UpdateKidStatusModalProps) {
  const { t } = useI18n();
  const { isOnline, queueMutation } = useNetwork();

  const [healthCondition, setHealthCondition] =
    useState<KidHealthConditionValue>('HEALTHY');
  const [requiresMonitoring, setRequiresMonitoring] = useState(false);
  const [monitoringNotes, setMonitoringNotes] = useState('');
  const [nursingStatus, setNursingStatus] =
    useState<KidNursingStatusValue>('NURSING_MOTHER');
  const [fosterMotherId, setFosterMotherId] = useState('');
  const [colostrumGiven, setColostrumGiven] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !kid) return;
    setErrorMsg(null);
    setHealthCondition(kid.healthCondition as KidHealthConditionValue);
    setRequiresMonitoring(kid.requiresMonitoring);
    setMonitoringNotes(kid.monitoringNotes ?? '');
    setNursingStatus(kid.nursingStatus as KidNursingStatusValue);
    setFosterMotherId(kid.fosterMotherId ?? '');
    setColostrumGiven(kid.colostrumGiven);
  }, [open, kid]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open || !kid) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const bodyPayload = {
      healthCondition,
      requiresMonitoring,
      monitoringNotes: monitoringNotes.trim() || null,
      nursingStatus,
      fosterMotherId: fosterMotherId || null,
      colostrumGiven,
    };

    try {
      if (!isOnline) {
        await queueMutation({
          module: 'births',
          operation: 'BIRTH_KID_UPDATE',
          action: 'UPDATE',
          targetEntityId: kid.id,
          payloadSummary: `Update Kid ${kid.kidTagNumber} status (${healthCondition})`,
          payload: bodyPayload,
        });
        onSaved();
        return;
      }

      await apiRequest(`/births/kids/${kid.id}`, {
        method: 'PATCH',
        body: bodyPayload,
      });
      onSaved();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueMutation({
          module: 'births',
          operation: 'BIRTH_KID_UPDATE',
          action: 'UPDATE',
          targetEntityId: kid.id,
          payloadSummary: `Update Kid ${kid.kidTagNumber} status (${healthCondition})`,
          payload: bodyPayload,
        });
        onSaved();
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to update newborn kid record.'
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
      aria-labelledby="update-kid-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <div>
            <h2
              id="update-kid-modal-title"
              className="flex items-center gap-2 text-base font-bold text-[#132A1F]"
            >
              <HeartHandshake className="h-5 w-5 text-[#2D6A4F]" />
              <span>
                {kid.kidTagNumber} — {t.births.updateKidModal.title}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              {t.births.updateKidModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7] text-[#3E4C43] hover:bg-[#F6F7F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-3.5 py-2.5 text-xs text-[#1B4332]">
            <span className="font-semibold">
              {t.births.updateKidModal.bioMotherNotice}:{' '}
            </span>
            <span className="font-mono font-bold">
              {kid.biologicalMotherTagNumber}
            </span>
            {kid.biologicalMotherName ? ` (${kid.biologicalMotherName})` : ''}
          </div>

          <FormSelect
            id="uk-health"
            label={t.births.form.kidHealthLabel}
            value={healthCondition}
            onChange={(e) =>
              setHealthCondition(e.target.value as KidHealthConditionValue)
            }
          >
            <option value="HEALTHY">
              {t.births.form.kidHealthOptions.HEALTHY}
            </option>
            <option value="WEAK">{t.births.form.kidHealthOptions.WEAK}</option>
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
            id="uk-nursing"
            label={t.births.form.kidNursingLabel}
            value={nursingStatus}
            onChange={(e) =>
              setNursingStatus(e.target.value as KidNursingStatusValue)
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
            id="uk-foster"
            label={t.births.form.kidFosterLabel}
            value={fosterMotherId}
            onChange={(e) => {
              setFosterMotherId(e.target.value);
              if (e.target.value && nursingStatus === 'NURSING_MOTHER') {
                setNursingStatus('FOSTER_MOTHER');
              }
            }}
          >
            <option value="">{t.goats.profile.family.noFosterMother}</option>
            {does
              .filter((d) => d.id !== kid.biologicalMotherId)
              .map((doe) => (
                <option key={doe.id} value={doe.id}>
                  {doe.tagNumber}
                  {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                </option>
              ))}
          </FormSelect>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-[#3E4C43] cursor-pointer">
              <input
                type="checkbox"
                checked={colostrumGiven}
                onChange={(e) => setColostrumGiven(e.target.checked)}
                className="h-4 w-4 rounded border-[#CFD7CA] text-[#1B4332]"
              />
              <span>{t.goats.kidForm.colostrumLabel}</span>
            </label>

            <label className="inline-flex items-center gap-2 font-medium text-[#92400E] cursor-pointer">
              <input
                type="checkbox"
                checked={requiresMonitoring}
                onChange={(e) => setRequiresMonitoring(e.target.checked)}
                className="h-4 w-4 rounded border-[#D97706] text-[#D97706]"
              />
              <span>{t.births.form.kidMonitoringLabel}</span>
            </label>
          </div>

          <FormInput
            id="uk-mon-notes"
            label={t.births.form.kidMonitoringNotesPlaceholder}
            value={monitoringNotes}
            onChange={(e) => setMonitoringNotes(e.target.value)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              {t.goats.form.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {t.births.updateKidModal.saveButton}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
