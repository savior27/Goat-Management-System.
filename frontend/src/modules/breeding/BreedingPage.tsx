import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  BreedingRecordItem,
  BreedingSafetyResult,
  ParentOptionsResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';
import { GoatAvatar } from '../goats/GoatAvatar';

function addDaysIso(dateIso: string, days: number): string {
  if (!dateIso) return '—';
  const d = new Date(`${dateIso}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return '—';
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type BreedingMethodValue =
  | 'NATURAL'
  | 'ARTIFICIAL_INSEMINATION'
  | 'SYNCHRONIZED';

function getRiskBadgeClasses(riskLevel: string | null | undefined): string {
  switch (riskLevel) {
    case 'CRITICAL':
      return 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]';
    case 'HIGH':
      return 'border-[#FED7AA] bg-[#FFEDD5] text-[#9A3412]';
    case 'MODERATE':
      return 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]';
    default:
      return 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332]';
  }
}

export function BreedingPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('breeding:write');

  const [parentOptions, setParentOptions] = useState<ParentOptionsResponse>({
    does: [],
    bucks: [],
  });
  const [records, setRecords] = useState<BreedingRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [doeId, setDoeId] = useState('');
  const [sireId, setSireId] = useState('');
  const [sireExternalInfo, setSireExternalInfo] = useState('');
  const [breedingMethod, setBreedingMethod] =
    useState<BreedingMethodValue>('NATURAL');
  const [breedingDate, setBreedingDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [heatObservedAt, setHeatObservedAt] = useState('');
  const [notes, setNotes] = useState('');

  const [safetyChecking, setSafetyChecking] = useState(false);
  const [safetyResult, setSafetyResult] =
    useState<BreedingSafetyResult | null>(null);
  const [acknowledgeRisk, setAcknowledgeRisk] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [parentsRes, breedingRes] = await Promise.all([
        apiRequest<ParentOptionsResponse>('/goats/parent-options'),
        apiRequest<{ records: BreedingRecordItem[] }>('/breeding'),
      ]);
      setParentOptions(parentsRes);
      setRecords(breedingRes.records);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load breeding records and herd lineage.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Automatic real-time pedigree screening whenever doe & registered sire are selected
  useEffect(() => {
    setSafetyResult(null);
    setAcknowledgeRisk(false);
    setOverrideReason('');

    if (!doeId || !sireId) return;

    let cancelled = false;
    setSafetyChecking(true);
    void apiRequest<BreedingSafetyResult>('/breeding/safety-check', {
      method: 'POST',
      body: { doeId, sireId },
    })
      .then((res) => {
        if (!cancelled) {
          setSafetyResult(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof ApiError
              ? err.message
              : 'Unable to evaluate pedigree inbreeding safety.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSafetyChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [doeId, sireId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!doeId) {
      setErrorMsg(t.breeding.doeLabel);
      return;
    }

    if (safetyResult && !safetyResult.safe) {
      if (!acknowledgeRisk || overrideReason.trim().length < 5) {
        setErrorMsg(t.breeding.overrideReasonLabel);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        record: BreedingRecordItem;
        safety: BreedingSafetyResult | null;
      }>('/breeding', {
        method: 'POST',
        body: {
          doeId,
          sireId: sireId || null,
          sireExternalInfo: !sireId ? sireExternalInfo.trim() || null : null,
          breedingMethod,
          breedingDate,
          heatObservedAt: heatObservedAt || null,
          notes: notes.trim() || null,
          acknowledgeInbreedingRisk: Boolean(
            safetyResult && !safetyResult.safe && acknowledgeRisk
          ),
          riskOverrideReason:
            safetyResult && !safetyResult.safe
              ? overrideReason.trim() || null
              : null,
        },
      });

      setRecords((prev) => [res.record, ...prev]);
      setDoeId('');
      setSireId('');
      setSireExternalInfo('');
      setHeatObservedAt('');
      setNotes('');
      setSafetyResult(null);
      setAcknowledgeRisk(false);
      setOverrideReason('');
      setSuccessMsg(
        `Saved mating record for ${res.record.doe.tagNumber}. Expected kidding date: ${res.record.expectedDueDate ?? '—'}.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.details) {
        setSafetyResult(err.details as BreedingSafetyResult);
      }
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to save breeding record.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.breeding.pageTitle}
        subtitle={t.breeding.pageSubtitle}
        actions={
          <Link
            to="/pregnancy"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-3.5 text-xs font-semibold text-[#1B4332] hover:bg-[#DCECE0]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{t.breeding.openPregnancyMonitor}</span>
          </Link>
        }
      />

      {canWrite && (
        <Card>
          <CardHeader
            title={t.breeding.formTitle}
            subtitle={t.breeding.formSubtitle}
          />

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormSelect
                id="breeding-doe"
                label={t.breeding.doeLabel}
                required
                value={doeId}
                onChange={(e) => setDoeId(e.target.value)}
              >
                <option value="">{t.breeding.doePlaceholder}</option>
                {parentOptions.does.map((doe) => (
                  <option key={doe.id} value={doe.id}>
                    {doe.tagNumber}
                    {doe.name ? ` — ${doe.name}` : ''} ({doe.breed})
                  </option>
                ))}
              </FormSelect>

              <FormSelect
                id="breeding-sire"
                label={t.breeding.sireLabel}
                value={sireId}
                onChange={(e) => setSireId(e.target.value)}
              >
                <option value="">{t.breeding.sirePlaceholder}</option>
                {parentOptions.bucks.map((buck) => (
                  <option key={buck.id} value={buck.id}>
                    {buck.tagNumber}
                    {buck.name ? ` — ${buck.name}` : ''} ({buck.breed})
                  </option>
                ))}
              </FormSelect>
            </div>

            {!sireId && (
              <FormInput
                id="breeding-external-sire"
                label={t.breeding.externalSireLabel}
                value={sireExternalInfo}
                onChange={(e) => setSireExternalInfo(e.target.value)}
                placeholder={t.breeding.externalSirePlaceholder}
              />
            )}

            {/* Live Pedigree Inbreeding Safety Panel */}
            {safetyChecking && (
              <div className="flex items-center gap-2 rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] px-4 py-3 text-xs font-medium text-[#3E4C43]">
                <ShieldCheck className="h-4 w-4 animate-pulse text-[#2D6A4F]" />
                <span>{t.breeding.checkingSafety}</span>
              </div>
            )}

            {safetyResult && safetyResult.safe && (
              <div
                role="status"
                className="flex items-start gap-3 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 text-xs text-[#1B4332]"
              >
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2D6A4F]" />
                <div>
                  <p className="font-bold">{t.breeding.safetyPassTitle}</p>
                  <p className="mt-0.5 text-[#2D6A4F]">
                    {t.breeding.safetyPassDesc}
                  </p>
                </div>
              </div>
            )}

            {safetyResult && !safetyResult.safe && (
              <div
                role="alert"
                className="space-y-4 rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] p-4 text-xs text-[#7F1D1D]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
                    <div>
                      <p className="text-sm font-bold text-[#991B1B]">
                        {t.breeding.safetyWarnTitle}:{' '}
                        {t.breeding.riskLevels[safetyResult.riskLevel]}
                      </p>
                      <p className="mt-0.5 text-[#7F1D1D]">
                        {t.breeding.inbreedingCoeffLabel}:{' '}
                        <strong className="font-mono">
                          {safetyResult.inbreedingCoefficientPct}%
                        </strong>{' '}
                        • {t.breeding.relationshipLabel}:{' '}
                        <strong className="font-mono">
                          {safetyResult.relationshipCoefficientPct}%
                        </strong>
                      </p>
                    </div>
                  </div>
                </div>

                <ul className="space-y-2">
                  {safetyResult.warnings.map((w, idx) => (
                    <li
                      key={`${w.code}-${idx}`}
                      className="rounded-lg border border-[#FECACA] bg-white px-3 py-2"
                    >
                      <p className="flex items-center gap-1.5 font-bold text-[#991B1B]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                        <span>{w.title}</span>
                      </p>
                      <p className="mt-0.5 text-[#7F1D1D]">{w.message}</p>
                    </li>
                  ))}
                </ul>

                {safetyResult.sharedAncestors.length > 0 && (
                  <p className="text-[11px] font-medium text-[#991B1B]">
                    {t.breeding.sharedAncestorsTitle}:{' '}
                    {safetyResult.sharedAncestors
                      .map(
                        (a) =>
                          `${a.tagNumber}${a.name ? ` (${a.name})` : ''}`
                      )
                      .join(', ')}
                  </p>
                )}

                <div className="space-y-3 border-t border-[#FECACA] pt-3">
                  <label className="flex items-start gap-2.5 text-xs font-semibold text-[#991B1B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledgeRisk}
                      onChange={(e) => setAcknowledgeRisk(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#DC2626] text-[#DC2626] focus:ring-[#DC2626]"
                    />
                    <span>{t.breeding.overrideCheckboxLabel}</span>
                  </label>

                  {acknowledgeRisk && (
                    <FormInput
                      id="breeding-override-reason"
                      required
                      label={t.breeding.overrideReasonLabel}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder={t.breeding.overrideReasonPlaceholder}
                    />
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormSelect
                id="breeding-method"
                label={t.breeding.methodLabel}
                value={breedingMethod}
                onChange={(e) =>
                  setBreedingMethod(e.target.value as BreedingMethodValue)
                }
              >
                <option value="NATURAL">{t.breeding.methods.NATURAL}</option>
                <option value="ARTIFICIAL_INSEMINATION">
                  {t.breeding.methods.ARTIFICIAL_INSEMINATION}
                </option>
                <option value="SYNCHRONIZED">
                  {t.breeding.methods.SYNCHRONIZED}
                </option>
              </FormSelect>

              <FormInput
                id="breeding-date"
                type="date"
                required
                label={t.breeding.dateLabel}
                value={breedingDate}
                onChange={(e) => setBreedingDate(e.target.value)}
              />

              <FormInput
                id="breeding-heat-date"
                type="date"
                label={t.breeding.heatDateLabel}
                value={heatObservedAt}
                onChange={(e) => setHeatObservedAt(e.target.value)}
              />
            </div>

            {/* Live 150-day Gestation Preview + Explicit Non-Assumption Notice */}
            <div className="rounded-xl border border-[#C5E3CB] bg-[#FAFBF9] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold text-[#132A1F]">
                  <CalendarClock className="h-4 w-4 text-[#2D6A4F]" />
                  <span>{t.breeding.gestationPreviewTitle}</span>
                </p>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <span className="text-[#54625A]">
                    {t.breeding.gestationExamHint}:{' '}
                    <strong className="font-mono text-[#132A1F]">
                      {addDaysIso(breedingDate, 35)}
                    </strong>
                  </span>
                  <span className="text-[#54625A]">
                    {t.breeding.gestationDueHint}:{' '}
                    <strong className="font-mono text-[#1B4332]">
                      {addDaysIso(breedingDate, 150)}
                    </strong>
                  </span>
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-[#54625A]">
                {t.breeding.noAutoPregnantNotice}
              </p>
            </div>

            <FormTextarea
              id="breeding-notes"
              rows={2}
              label={t.breeding.notesLabel}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.breeding.notesPlaceholder}
            />

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-3.5 py-2.5 text-xs font-medium text-[#1B4332]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                type="submit"
                variant={
                  safetyResult && !safetyResult.safe ? 'danger' : 'primary'
                }
                loading={submitting}
                disabled={
                  Boolean(
                    safetyResult &&
                      !safetyResult.safe &&
                      (!acknowledgeRisk || overrideReason.trim().length < 5)
                  )
                }
              >
                {submitting ? t.breeding.submitting : t.breeding.submitButton}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Recorded Mating History */}
      <Card>
        <CardHeader title={t.breeding.recordsTitle} />
        {loading ? (
          <div className="h-32 animate-pulse rounded-xl bg-[#F6F7F4]" />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<HeartHandshake className="h-6 w-6" />}
            title={t.breeding.recordsEmpty}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                <tr>
                  <th className="px-4 py-3">{t.breeding.columns.date}</th>
                  <th className="px-4 py-3">{t.breeding.columns.doe}</th>
                  <th className="px-4 py-3">{t.breeding.columns.sire}</th>
                  <th className="px-4 py-3">{t.breeding.columns.method}</th>
                  <th className="px-4 py-3">
                    {t.breeding.columns.expectedDue}
                  </th>
                  <th className="px-4 py-3">{t.breeding.columns.safety}</th>
                  <th className="px-4 py-3">{t.breeding.columns.outcome}</th>
                  {canWrite && (
                    <th className="px-4 py-3">{t.breeding.columns.actions}</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE8]">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-4 py-3 font-medium">
                      <p>{rec.breedingDate}</p>
                      {rec.heatObservedAt && (
                        <p className="text-[11px] text-[#64746A]">
                          Heat: {rec.heatObservedAt}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <GoatAvatar
                          photoUrl={rec.doe.primaryPhotoUrl}
                          name={rec.doe.name}
                          tagNumber={rec.doe.tagNumber}
                          size="sm"
                        />
                        <div>
                          <Link
                            to={`/goats/${rec.doe.id}`}
                            className="font-mono font-bold text-[#1B4332] hover:underline"
                          >
                            {rec.doe.tagNumber}
                          </Link>
                          {rec.doe.name ? (
                            <p className="text-[#54625A]">{rec.doe.name}</p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {rec.sire ? (
                        <>
                          <Link
                            to={`/goats/${rec.sire.id}`}
                            className="font-mono font-bold text-[#1B4332] hover:underline"
                          >
                            {rec.sire.tagNumber}
                          </Link>
                          {rec.sire.name ? (
                            <span className="ml-1.5 text-[#54625A]">
                              ({rec.sire.name})
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[#54625A]">
                          {rec.sireExternalInfo ?? 'External / Unknown'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">{rec.breedingMethod}</td>
                    <td className="px-4 py-3">{rec.expectedDueDate ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getRiskBadgeClasses(rec.inbreedingRiskLevel)}`}
                      >
                        {t.breeding.riskLevels[
                          (rec.inbreedingRiskLevel as keyof typeof t.breeding.riskLevels) ??
                            'NONE'
                        ] ?? rec.inbreedingRiskLevel ?? 'Safe'}
                      </span>
                      {rec.inbreedingWarningSummary && (
                        <p className="mt-1 max-w-xs text-[11px] text-[#991B1B]">
                          {rec.inbreedingWarningSummary}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{rec.outcome}</span>
                      {rec.latestPregnancy && (
                        <p className="text-[11px] text-[#54625A]">
                          Check: {rec.latestPregnancy.status}
                        </p>
                      )}
                      {rec.notes && (
                        <p className="mt-0.5 max-w-xs truncate text-[11px] text-[#64746A]">
                          {rec.notes}
                        </p>
                      )}
                    </td>
                    {canWrite && (
                      <td className="px-4 py-3">
                        <Link
                          to={`/pregnancy?breedingId=${encodeURIComponent(rec.id)}&doeId=${encodeURIComponent(rec.doe.id)}`}
                          className="inline-flex items-center rounded-lg border border-[#C5E3CB] bg-[#EEF7F0] px-2.5 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#DCECE0]"
                        >
                          {t.breeding.confirmPregnancyButton}
                        </Link>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
