import { useEffect, useState, type FormEvent } from 'react';
import {
  ShieldAlert,
  Stethoscope,
  Syringe,
  X,
} from 'lucide-react';
import { useNetwork } from '../../context/NetworkContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { isOfflineNetworkError } from '../../lib/offlineSyncEngine';
import type {
  GoatSummary,
  HealthExamItem,
  VetProtocolCategory,
  VetProtocolItem,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';

/* ------------------------------------------------------------------ */
/* 1. Veterinarian Protocol / Vaccination / Deworming Schedule Modal   */
/* ------------------------------------------------------------------ */

export function VetProtocolModal({
  open,
  defaultVetName,
  onClose,
  onSaved,
}: {
  open: boolean;
  defaultVetName?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<VetProtocolCategory>('VACCINATION');
  const [diseaseTarget, setDiseaseTarget] = useState('');
  const [medicationName, setMedicationName] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [approvedDosageSpec, setApprovedDosageSpec] = useState('');
  const [defaultRoute, setDefaultRoute] = useState('SUBCUTANEOUS');
  const [standardDurationDays, setStandardDurationDays] = useState('');
  const [defaultWithdrawalDays, setDefaultWithdrawalDays] = useState('');
  const [scheduleIntervalDays, setScheduleIntervalDays] = useState('180');
  const [approvedByVetName, setApprovedByVetName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setName('');
    setCategory('VACCINATION');
    setDiseaseTarget('');
    setMedicationName('');
    setActiveIngredient('');
    setApprovedDosageSpec('');
    setDefaultRoute('SUBCUTANEOUS');
    setStandardDurationDays('');
    setDefaultWithdrawalDays('0');
    setScheduleIntervalDays('180');
    setApprovedByVetName(defaultVetName ?? '');
    setNotes('');
  }, [open, defaultVetName]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiRequest('/veterinary/protocols', {
        method: 'POST',
        body: {
          name,
          category,
          diseaseTarget,
          medicationName,
          activeIngredient: activeIngredient.trim() || null,
          approvedDosageSpec,
          defaultRoute,
          standardDurationDays:
            standardDurationDays === '' ? null : Number(standardDurationDays),
          defaultWithdrawalDays:
            defaultWithdrawalDays === '' ? null : Number(defaultWithdrawalDays),
          scheduleIntervalDays:
            scheduleIntervalDays === '' ? null : Number(scheduleIntervalDays),
          approvedByVetName,
          isApproved: true,
          isActive: true,
          notes: notes.trim() || null,
        },
      });
      onSaved();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to save veterinary protocol.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
              <ShieldAlert className="h-5 w-5 text-[#2D6A4F]" />
              <span>Configure Approved Veterinary Protocol / Schedule</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              Only veterinarians or administrators may configure standard protocols and booster schedules.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7] text-[#3E4C43] hover:bg-[#F6F7F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="vp-category"
              label="Protocol Category *"
              value={category}
              onChange={(e) => {
                const c = e.target.value as VetProtocolCategory;
                setCategory(c);
                if (c === 'DEWORMING') {
                  setDefaultRoute('ORAL');
                  setScheduleIntervalDays('90');
                } else if (c === 'VACCINATION') {
                  setDefaultRoute('SUBCUTANEOUS');
                  setScheduleIntervalDays('180');
                } else {
                  setDefaultRoute('INTRAMUSCULAR');
                  setScheduleIntervalDays('');
                }
              }}
            >
              <option value="VACCINATION">Vaccination Schedule</option>
              <option value="DEWORMING">Deworming Schedule</option>
              <option value="TREATMENT">Approved Treatment Protocol</option>
            </FormSelect>

            <FormInput
              id="vp-name"
              required
              label="Protocol / Schedule Title *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., PPR Annual Immunization"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="vp-disease"
              required
              label="Target Disease / Parasite *"
              value={diseaseTarget}
              onChange={(e) => setDiseaseTarget(e.target.value)}
              placeholder="e.g., PPR (Peste des Petits Ruminants)"
            />
            <FormInput
              id="vp-med"
              required
              label="Medication / Vaccine / Anthelmintic *"
              value={medicationName}
              onChange={(e) => setMedicationName(e.target.value)}
              placeholder="e.g., NVI PPR Live Attenuated"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="vp-dosage"
              required
              label="Approved Dosage Specification *"
              value={approvedDosageSpec}
              onChange={(e) => setApprovedDosageSpec(e.target.value)}
              placeholder="e.g., 1 mL SC per manufacturer & vet SOP"
            />
            <FormSelect
              id="vp-route"
              label="Default Administration Route"
              value={defaultRoute}
              onChange={(e) => setDefaultRoute(e.target.value)}
            >
              <option value="INTRAMUSCULAR">Intramuscular (IM)</option>
              <option value="SUBCUTANEOUS">Subcutaneous (SC)</option>
              <option value="ORAL">Oral</option>
              <option value="TOPICAL">Topical</option>
              <option value="INTRAVENOUS">Intravenous (IV)</option>
              <option value="INTRAUTERINE">Intrauterine</option>
              <option value="OTHER">Other</option>
            </FormSelect>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <FormInput
              id="vp-interval"
              type="number"
              min="1"
              label="Booster Interval (days)"
              value={scheduleIntervalDays}
              onChange={(e) => setScheduleIntervalDays(e.target.value)}
            />
            <FormInput
              id="vp-duration"
              type="number"
              min="1"
              label="Course Duration (days)"
              value={standardDurationDays}
              onChange={(e) => setStandardDurationDays(e.target.value)}
            />
            <FormInput
              id="vp-withdrawal"
              type="number"
              min="0"
              label="Withdrawal Period (days)"
              value={defaultWithdrawalDays}
              onChange={(e) => setDefaultWithdrawalDays(e.target.value)}
            />
            <FormInput
              id="vp-vet"
              required
              label="Approving Veterinarian *"
              value={approvedByVetName}
              onChange={(e) => setApprovedByVetName(e.target.value)}
              placeholder="Dr. Dawit Tesfaye"
            />
          </div>

          <FormTextarea
            id="vp-notes"
            rows={2}
            label="Clinical & Safety Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Approved Protocol
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Health / Follow-up Examination Modal                             */
/* ------------------------------------------------------------------ */

export function HealthExamModal({
  open,
  goats,
  parentExam,
  defaultGoatId,
  canPrescribe,
  onClose,
  onSaved,
}: {
  open: boolean;
  goats: GoatSummary[];
  parentExam?: HealthExamItem | null;
  defaultGoatId?: string;
  canPrescribe: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { isOnline, queueMutation } = useNetwork();
  const [goatId, setGoatId] = useState('');
  const [examinationType, setExaminationType] = useState('INITIAL');
  const [symptomSummary, setSymptomSummary] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [severity, setSeverity] = useState('MODERATE');
  const [temperatureC, setTemperatureC] = useState('');
  const [quarantineRequired, setQuarantineRequired] = useState(false);
  const [status, setStatus] = useState('OPEN');
  const [treatmentOutcome, setTreatmentOutcome] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [examinerName, setExaminerName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (parentExam) {
      setGoatId(parentExam.goatId);
      setExaminationType('FOLLOW_UP');
      setSymptomSummary(`Follow-up assessment for: ${parentExam.symptomSummary}`);
      setDiagnosis(parentExam.diagnosis ?? '');
      setSeverity(parentExam.severity);
      setTemperatureC('');
      setQuarantineRequired(parentExam.quarantineRequired);
      setStatus(parentExam.status === 'OPEN' ? 'UNDER_TREATMENT' : parentExam.status);
      setTreatmentOutcome(parentExam.treatmentOutcome ?? '');
      setFollowUpDate('');
      setExaminerName('');
      setNotes('');
    } else {
      setGoatId(defaultGoatId ?? '');
      setExaminationType('INITIAL');
      setSymptomSummary('');
      setDiagnosis('');
      setSeverity('MODERATE');
      setTemperatureC('');
      setQuarantineRequired(false);
      setStatus('OPEN');
      setTreatmentOutcome('');
      setFollowUpDate('');
      setExaminerName('');
      setNotes('');
    }
  }, [open, parentExam, defaultGoatId]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!goatId) {
      setErrorMsg('Please select an individual goat.');
      return;
    }

    setSubmitting(true);
    const bodyPayload = {
      goatId,
      parentHealthRecordId: parentExam?.id ?? null,
      examinationType,
      symptomSummary,
      diagnosis: canPrescribe ? diagnosis.trim() || null : null,
      severity,
      temperatureC: temperatureC === '' ? null : Number(temperatureC),
      quarantineRequired,
      status,
      treatmentOutcome: treatmentOutcome.trim() || null,
      followUpDate: followUpDate || null,
      isVetExam: canPrescribe,
      examinerName: examinerName.trim() || null,
      notes: notes.trim() || null,
    };

    const selectedGoat = goats.find((g) => g.id === goatId);
    const queueExamOffline = async () => {
      await queueMutation({
        module: 'health',
        operation: 'HEALTH_EXAM_CREATE',
        action: 'CREATE',
        payloadSummary: `Health Exam for ${selectedGoat?.tagNumber ?? goatId}: ${symptomSummary.slice(0, 48)}`,
        payload: bodyPayload,
      });
    };

    try {
      if (!isOnline) {
        await queueExamOffline();
        onSaved();
        return;
      }

      await apiRequest('/veterinary/exams', {
        method: 'POST',
        body: bodyPayload,
      });
      onSaved();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueExamOffline();
        onSaved();
        return;
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to save health examination.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
              <Stethoscope className="h-5 w-5 text-[#2D6A4F]" />
              <span>
                {parentExam
                  ? `Record Follow-up Exam (${parentExam.goatTagNumber})`
                  : 'Record Individual Goat Health Examination'}
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="he-goat"
              label="Individual Goat *"
              required
              disabled={Boolean(parentExam)}
              value={goatId}
              onChange={(e) => setGoatId(e.target.value)}
            >
              <option value="">Select individual goat...</option>
              {goats.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.tagNumber}
                  {g.name ? ` — ${g.name}` : ''} ({g.status})
                </option>
              ))}
            </FormSelect>

            <FormSelect
              id="he-type"
              label="Examination Type"
              value={examinationType}
              onChange={(e) => setExaminationType(e.target.value)}
            >
              <option value="INITIAL">Initial Clinical Exam</option>
              <option value="FOLLOW_UP">Follow-up Examination</option>
              <option value="EMERGENCY">Emergency Examination</option>
              <option value="ROUTINE">Routine Wellness Check</option>
            </FormSelect>
          </div>

          <FormInput
            id="he-symptoms"
            required
            label="Observed Symptoms *"
            value={symptomSummary}
            onChange={(e) => setSymptomSummary(e.target.value)}
            placeholder="Nasal discharge, fever, anorexia, pale conjunctiva..."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="he-diagnosis"
              label={
                canPrescribe
                  ? 'Disease Diagnosis (Veterinarian)'
                  : 'Diagnosis (Veterinarian Role Required)'
              }
              disabled={!canPrescribe}
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g., CCPP, Mastitis, Haemonchosis"
            />
            <FormInput
              id="he-temp"
              type="number"
              step="0.1"
              min="32"
              max="45"
              label="Rectal Temperature (°C)"
              value={temperatureC}
              onChange={(e) => setTemperatureC(e.target.value)}
              placeholder="Normal ~39.0"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormSelect
              id="he-severity"
              label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
            >
              <option value="LOW">Low</option>
              <option value="MODERATE">Moderate</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </FormSelect>

            <FormSelect
              id="he-status"
              label="Case Status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="OPEN">Open Case</option>
              <option value="UNDER_TREATMENT">Under Treatment</option>
              <option value="RECOVERED">Recovered</option>
              <option value="CHRONIC">Chronic</option>
              <option value="FATAL">Fatal</option>
            </FormSelect>

            <FormInput
              id="he-followup"
              type="date"
              label="Next Follow-up Date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="he-outcome"
              label="Clinical / Treatment Outcome"
              value={treatmentOutcome}
              onChange={(e) => setTreatmentOutcome(e.target.value)}
              placeholder="e.g., Improving, Appetite restored"
            />
            <FormInput
              id="he-examiner"
              label="Examiner / Veterinarian Name"
              value={examinerName}
              onChange={(e) => setExaminerName(e.target.value)}
              placeholder="e.g., Dr. Dawit"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#991B1B] cursor-pointer">
            <input
              type="checkbox"
              checked={quarantineRequired}
              onChange={(e) => setQuarantineRequired(e.target.checked)}
              className="h-4 w-4 rounded border-[#DC2626] text-[#DC2626]"
            />
            <span>Isolate goat in Quarantine Bay immediately</span>
          </label>

          <FormTextarea
            id="he-notes"
            rows={2}
            label="Veterinary & Clinical Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Examination
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Medication & Treatment Modal (Strict Protocol Guard)             */
/* ------------------------------------------------------------------ */

export function TreatmentModal({
  open,
  goats,
  exams,
  protocols,
  canPrescribe,
  defaultVetName,
  onClose,
  onSaved,
}: {
  open: boolean;
  goats: GoatSummary[];
  exams: HealthExamItem[];
  protocols: VetProtocolItem[];
  canPrescribe: boolean;
  defaultVetName?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { isOnline, queueMutation } = useNetwork();
  const treatmentProtocols = protocols.filter(
    (p) => p.category === 'TREATMENT' && p.isApproved && p.isActive
  );

  const [goatId, setGoatId] = useState('');
  const [healthRecordId, setHealthRecordId] = useState('');
  const [protocolId, setProtocolId] = useState('');
  const [medicationName, setMedicationName] = useState('');
  const [dosage, setDosage] = useState('');
  const [route, setRoute] = useState('INTRAMUSCULAR');
  const [durationDays, setDurationDays] = useState('');
  const [startDate, setStartDate] = useState('');
  const [withdrawalDays, setWithdrawalDays] = useState('');
  const [outcome, setOutcome] = useState('ONGOING');
  const [prescribedByVetName, setPrescribedByVetName] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [costEtb, setCostEtb] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const todayIso = new Date().toISOString().slice(0, 10);
    setGoatId('');
    setHealthRecordId('');
    setProtocolId(treatmentProtocols[0]?.id ?? '');
    if (treatmentProtocols[0]) {
      setMedicationName(treatmentProtocols[0].medicationName);
      setDosage(treatmentProtocols[0].approvedDosageSpec);
      setRoute(treatmentProtocols[0].defaultRoute);
      setDurationDays(
        treatmentProtocols[0].standardDurationDays !== null
          ? String(treatmentProtocols[0].standardDurationDays)
          : ''
      );
      setWithdrawalDays(
        treatmentProtocols[0].defaultWithdrawalDays !== null
          ? String(treatmentProtocols[0].defaultWithdrawalDays)
          : ''
      );
      setPrescribedByVetName(treatmentProtocols[0].approvedByVetName);
    } else {
      setMedicationName('');
      setDosage('');
      setRoute('INTRAMUSCULAR');
      setDurationDays('');
      setWithdrawalDays('');
      setPrescribedByVetName(defaultVetName ?? '');
    }
    setStartDate(todayIso);
    setOutcome('ONGOING');
    setFollowUpDate('');
    setCostEtb('');
    setNotes('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handleProtocolChange = (nextId: string) => {
    setProtocolId(nextId);
    const found = treatmentProtocols.find((p) => p.id === nextId);
    if (found) {
      setMedicationName(found.medicationName);
      setDosage(found.approvedDosageSpec);
      setRoute(found.defaultRoute);
      setDurationDays(
        found.standardDurationDays !== null
          ? String(found.standardDurationDays)
          : ''
      );
      setWithdrawalDays(
        found.defaultWithdrawalDays !== null
          ? String(found.defaultWithdrawalDays)
          : ''
      );
      setPrescribedByVetName(found.approvedByVetName);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!goatId) {
      setErrorMsg('Please select an individual goat.');
      return;
    }
    if (!protocolId && !canPrescribe) {
      setErrorMsg(
        'Select an approved veterinary protocol. Off-protocol prescriptions require a veterinarian.'
      );
      return;
    }

    setSubmitting(true);
    const bodyPayload = {
      goatId,
      healthRecordId: healthRecordId || null,
      protocolId: protocolId || null,
      medicationName,
      dosage,
      route,
      durationDays: durationDays === '' ? null : Number(durationDays),
      startDate,
      withdrawalDays: withdrawalDays === '' ? null : Number(withdrawalDays),
      outcome,
      prescribedByVetName: prescribedByVetName.trim() || null,
      followUpDate: followUpDate || null,
      costEtb: costEtb === '' ? null : Number(costEtb),
      notes: notes.trim() || null,
    };

    const selectedGoat = goats.find((g) => g.id === goatId);
    const queueTreatmentOffline = async () => {
      await queueMutation({
        module: 'health',
        operation: 'TREATMENT_CREATE',
        action: 'CREATE',
        payloadSummary: `Treatment (${medicationName}) for ${selectedGoat?.tagNumber ?? goatId}`,
        payload: bodyPayload,
      });
    };

    try {
      if (!isOnline) {
        await queueTreatmentOffline();
        onSaved();
        return;
      }

      await apiRequest('/veterinary/treatments', {
        method: 'POST',
        body: bodyPayload,
      });
      onSaved();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueTreatmentOffline();
        onSaved();
        return;
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to record treatment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#132A1F]">
              Record Protocol-Approved Treatment
            </h2>
            <p className="mt-0.5 text-xs text-[#54625A]">
              Dosages are never auto-calculated. Select a veterinarian-approved protocol or enter clinician-verified dosage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="tr-goat"
              label="Individual Goat *"
              required
              value={goatId}
              onChange={(e) => {
                setGoatId(e.target.value);
                setHealthRecordId('');
              }}
            >
              <option value="">Select individual goat...</option>
              {goats.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.tagNumber}
                  {g.name ? ` — ${g.name}` : ''}
                </option>
              ))}
            </FormSelect>

            <FormSelect
              id="tr-exam"
              label="Linked Clinical Case (Optional)"
              value={healthRecordId}
              onChange={(e) => setHealthRecordId(e.target.value)}
            >
              <option value="">Standalone / Protocol treatment</option>
              {exams
                .filter((ex) => !goatId || ex.goatId === goatId)
                .map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.recordedAt} • {ex.goatTagNumber} —{' '}
                    {ex.diagnosis || ex.symptomSummary}
                  </option>
                ))}
            </FormSelect>
          </div>

          <FormSelect
            id="tr-protocol"
            label="Approved Veterinary Protocol *"
            value={protocolId}
            onChange={(e) => handleProtocolChange(e.target.value)}
          >
            {canPrescribe && (
              <option value="">
                Direct Veterinarian Prescription (No Pre-set Protocol)
              </option>
            )}
            {treatmentProtocols.length === 0 && !canPrescribe && (
              <option value="">
                No approved treatment protocols configured by Veterinarian yet
              </option>
            )}
            {treatmentProtocols.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.medicationName} ({p.diseaseTarget})
              </option>
            ))}
          </FormSelect>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="tr-med"
              required
              label="Medication Name *"
              value={medicationName}
              onChange={(e) => setMedicationName(e.target.value)}
            />
            <FormInput
              id="tr-dosage"
              required
              label="Verified Dosage (Manual / Protocol Spec) *"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="Per vet prescription / protocol label"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormSelect
              id="tr-route"
              label="Administration Route"
              value={route}
              onChange={(e) => setRoute(e.target.value)}
            >
              <option value="INTRAMUSCULAR">Intramuscular (IM)</option>
              <option value="SUBCUTANEOUS">Subcutaneous (SC)</option>
              <option value="ORAL">Oral</option>
              <option value="TOPICAL">Topical</option>
              <option value="INTRAVENOUS">Intravenous (IV)</option>
              <option value="INTRAUTERINE">Intrauterine</option>
              <option value="OTHER">Other</option>
            </FormSelect>
            <FormInput
              id="tr-start"
              type="date"
              required
              label="Start Date *"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <FormInput
              id="tr-duration"
              type="number"
              min="1"
              label="Treatment Duration (days)"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <FormInput
              id="tr-withdrawal"
              type="number"
              min="0"
              label="Withdrawal Period (days)"
              value={withdrawalDays}
              onChange={(e) => setWithdrawalDays(e.target.value)}
            />
            <FormSelect
              id="tr-outcome"
              label="Outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            >
              <option value="ONGOING">Ongoing</option>
              <option value="RECOVERED">Recovered</option>
              <option value="PARTIAL_RESPONSE">Partial Response</option>
              <option value="NO_RESPONSE">No Response</option>
              <option value="ADVERSE_REACTION">Adverse Reaction</option>
            </FormSelect>
            <FormInput
              id="tr-followup"
              type="date"
              label="Follow-up Date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
            <FormInput
              id="tr-cost"
              type="number"
              min="0"
              step="0.01"
              label="Cost (ETB)"
              value={costEtb}
              onChange={(e) => setCostEtb(e.target.value)}
            />
          </div>

          <FormInput
            id="tr-vet"
            label="Prescribing Veterinarian *"
            value={prescribedByVetName}
            onChange={(e) => setPrescribedByVetName(e.target.value)}
            placeholder="Dr. Dawit Tesfaye"
          />

          <FormTextarea
            id="tr-notes"
            rows={2}
            label="Treatment Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Treatment Course
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Vaccination & Deworming Record Modals                            */
/* ------------------------------------------------------------------ */

export function PreventiveModal({
  open,
  kind,
  goats,
  protocols,
  canPrescribe,
  onClose,
  onSaved,
}: {
  open: boolean;
  kind: 'vaccination' | 'deworming';
  goats: GoatSummary[];
  protocols: VetProtocolItem[];
  canPrescribe: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { isOnline, queueMutation } = useNetwork();
  const category = kind === 'vaccination' ? 'VACCINATION' : 'DEWORMING';
  const relevantProtocols = protocols.filter(
    (p) => p.category === category && p.isApproved && p.isActive
  );

  const [goatId, setGoatId] = useState('');
  const [protocolId, setProtocolId] = useState('');
  const [productName, setProductName] = useState('');
  const [targetName, setTargetName] = useState('');
  const [dosage, setDosage] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [famachaScore, setFamachaScore] = useState('');
  const [administeredDate, setAdministeredDate] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [costEtb, setCostEtb] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const todayIso = new Date().toISOString().slice(0, 10);
    setGoatId('');
    const first = relevantProtocols[0];
    setProtocolId(first?.id ?? '');
    setProductName(first?.medicationName ?? '');
    setTargetName(first?.diseaseTarget ?? '');
    setDosage(first?.approvedDosageSpec ?? (kind === 'vaccination' ? '1 mL' : ''));
    setBatchNumber('');
    setFamachaScore('');
    setAdministeredDate(todayIso);
    setNextDueDate('');
    setCostEtb('');
    setNotes('');
  }, [open, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const handleProtocolChange = (nextId: string) => {
    setProtocolId(nextId);
    const p = relevantProtocols.find((x) => x.id === nextId);
    if (p) {
      setProductName(p.medicationName);
      setTargetName(p.diseaseTarget);
      setDosage(p.approvedDosageSpec);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!goatId) {
      setErrorMsg('Please select an individual goat.');
      return;
    }

    setSubmitting(true);
    const selectedGoat = goats.find((g) => g.id === goatId);
    const queuePreventiveOffline = async () => {
      if (kind === 'vaccination') {
        await queueMutation({
          module: 'health',
          operation: 'VACCINATION_CREATE',
          action: 'CREATE',
          payloadSummary: `Vaccination (${productName}) for ${selectedGoat?.tagNumber ?? goatId}`,
          payload: {
            goatId,
            protocolId: protocolId || null,
            vaccineName: productName,
            diseaseTarget: targetName,
            batchNumber: batchNumber.trim() || null,
            dosage: dosage.trim() || null,
            administeredDate,
            nextDueDate: nextDueDate || null,
            costEtb: costEtb === '' ? null : Number(costEtb),
            notes: notes.trim() || null,
          },
        });
      } else {
        await queueMutation({
          module: 'health',
          operation: 'DEWORMING_CREATE',
          action: 'CREATE',
          payloadSummary: `Deworming (${productName}) for ${selectedGoat?.tagNumber ?? goatId}`,
          payload: {
            goatId,
            protocolId: protocolId || null,
            productName,
            parasiteTarget: targetName.trim() || null,
            dosage,
            famachaScore: famachaScore === '' ? null : Number(famachaScore),
            administeredDate,
            nextDueDate: nextDueDate || null,
            costEtb: costEtb === '' ? null : Number(costEtb),
            notes: notes.trim() || null,
          },
        });
      }
    };

    try {
      if (!isOnline) {
        await queuePreventiveOffline();
        onSaved();
        return;
      }

      if (kind === 'vaccination') {
        await apiRequest('/veterinary/vaccinations', {
          method: 'POST',
          body: {
            goatId,
            protocolId: protocolId || null,
            vaccineName: productName,
            diseaseTarget: targetName,
            batchNumber: batchNumber.trim() || null,
            dosage: dosage.trim() || null,
            administeredDate,
            nextDueDate: nextDueDate || null,
            costEtb: costEtb === '' ? null : Number(costEtb),
            notes: notes.trim() || null,
          },
        });
      } else {
        await apiRequest('/veterinary/dewormings', {
          method: 'POST',
          body: {
            goatId,
            protocolId: protocolId || null,
            productName,
            parasiteTarget: targetName.trim() || null,
            dosage,
            famachaScore: famachaScore === '' ? null : Number(famachaScore),
            administeredDate,
            nextDueDate: nextDueDate || null,
            costEtb: costEtb === '' ? null : Number(costEtb),
            notes: notes.trim() || null,
          },
        });
      }
      onSaved();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queuePreventiveOffline();
        onSaved();
        return;
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to save preventive record.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
            <Syringe className="h-5 w-5 text-[#2D6A4F]" />
            <span>
              {kind === 'vaccination'
                ? 'Record Vaccination Administration'
                : 'Record Deworming Administration'}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <FormSelect
            id="pv-goat"
            label="Individual Goat *"
            required
            value={goatId}
            onChange={(e) => setGoatId(e.target.value)}
          >
            <option value="">Select individual goat...</option>
            {goats.map((g) => (
              <option key={g.id} value={g.id}>
                {g.tagNumber}
                {g.name ? ` — ${g.name}` : ''}
              </option>
            ))}
          </FormSelect>

          <FormSelect
            id="pv-protocol"
            label="Veterinarian Schedule Protocol"
            value={protocolId}
            onChange={(e) => handleProtocolChange(e.target.value)}
          >
            {canPrescribe && (
              <option value="">Manual Veterinarian Entry (No Schedule)</option>
            )}
            {relevantProtocols.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.diseaseTarget}
                {p.scheduleIntervalDays
                  ? `, every ${p.scheduleIntervalDays}d`
                  : ''}
                )
              </option>
            ))}
          </FormSelect>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="pv-prod"
              required
              label={kind === 'vaccination' ? 'Vaccine Name *' : 'Product Name *'}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            />
            <FormInput
              id="pv-target"
              required={kind === 'vaccination'}
              label={
                kind === 'vaccination'
                  ? 'Disease Target *'
                  : 'Parasite Target'
              }
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="pv-dosage"
              required={kind === 'deworming'}
              label="Dosage (Verified) *"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
            />
            {kind === 'vaccination' ? (
              <FormInput
                id="pv-batch"
                label="Batch Number"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
              />
            ) : (
              <FormSelect
                id="pv-famacha"
                label="FAMACHA Score (1–5)"
                value={famachaScore}
                onChange={(e) => setFamachaScore(e.target.value)}
              >
                <option value="">Not scored</option>
                <option value="1">1 — Optimal Pink</option>
                <option value="2">2 — Acceptable</option>
                <option value="3">3 — Borderline</option>
                <option value="4">4 — Anemic</option>
                <option value="5">5 — Severe Anemia</option>
              </FormSelect>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormInput
              id="pv-date"
              type="date"
              required
              label="Administered Date *"
              value={administeredDate}
              onChange={(e) => setAdministeredDate(e.target.value)}
            />
            <FormInput
              id="pv-next"
              type="date"
              label="Next Due Date (Auto if Protocol)"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
            />
            <FormInput
              id="pv-cost"
              type="number"
              min="0"
              step="0.01"
              label="Cost (ETB)"
              value={costEtb}
              onChange={(e) => setCostEtb(e.target.value)}
            />
          </div>

          <FormTextarea
            id="pv-notes"
            rows={2}
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Record
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
