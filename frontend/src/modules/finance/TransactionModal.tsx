import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  FileText,
  Paperclip,
  Receipt,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../../config/env';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  ExpenseCategoryValue,
  FinanceTransactionItem,
  FinancialClassificationValue,
  IncomeCategoryValue,
  PaymentMethodValue,
  TransactionTypeValue,
} from '../../types/finance';
import type { GoatSummary } from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { FormInput, FormSelect, FormTextarea } from '../../components/ui/FormField';

const INCOME_CATEGORIES: IncomeCategoryValue[] = [
  'GOAT_SALE',
  'KID_SALE',
  'MILK_SALE',
  'MANURE_SALE',
  'OTHER',
];

const EXPENSE_CATEGORIES: ExpenseCategoryValue[] = [
  'GOAT_PURCHASE',
  'FEED',
  'MEDICINE',
  'VACCINE',
  'VETERINARY',
  'DEWORMER',
  'CONSTRUCTION',
  'INFRASTRUCTURE',
  'EQUIPMENT',
  'LABOR',
  'TRANSPORT',
  'OTHER',
];

const INVESTMENT_CATS = new Set<string>([
  'GOAT_PURCHASE',
  'CONSTRUCTION',
  'INFRASTRUCTURE',
  'EQUIPMENT',
]);

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const ALLOWED_RECEIPT_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected receipt file'));
    reader.readAsDataURL(file);
  });
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `fin-${crypto.randomUUID()}`;
  }
  return `fin-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ------------------------------------------------------------------ */
/* Record Transaction Modal                                            */
/* ------------------------------------------------------------------ */

interface RecordTransactionModalProps {
  open: boolean;
  goats: GoatSummary[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export function RecordTransactionModal({
  open,
  goats,
  onClose,
  onSuccess,
}: RecordTransactionModalProps) {
  const { t } = useI18n();
  const [txType, setTxType] = useState<TransactionTypeValue>('EXPENSE');
  const [category, setCategory] = useState<string>('FEED');
  const [classification, setClassification] =
    useState<FinancialClassificationValue>('CASH_EXPENSE');
  const [transactionDate, setTransactionDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [amountEtb, setAmountEtb] = useState('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodValue>('CASH');
  const [counterparty, setCounterparty] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [goatId, setGoatId] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey()
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTxType('EXPENSE');
    setCategory('FEED');
    setClassification('CASH_EXPENSE');
    setTransactionDate(new Date().toISOString().slice(0, 10));
    setAmountEtb('');
    setPaymentMethod('CASH');
    setCounterparty('');
    setReferenceNumber('');
    setGoatId('');
    setDescription('');
    setNotes('');
    setReceiptDataUrl(null);
    setReceiptFileName(null);
    setIdempotencyKey(generateIdempotencyKey());
    setFormError(null);
  }, [open]);

  if (!open) return null;

  const handleTypeSwitch = (nextType: TransactionTypeValue) => {
    setTxType(nextType);
    if (nextType === 'INCOME') {
      setCategory('GOAT_SALE');
      setClassification('OPERATING_INCOME');
    } else {
      setCategory('FEED');
      setClassification('CASH_EXPENSE');
    }
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    if (txType === 'INCOME') {
      setClassification('OPERATING_INCOME');
    } else {
      setClassification(
        INVESTMENT_CATS.has(nextCategory) ? 'INVESTMENT' : 'CASH_EXPENSE'
      );
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    if (!ALLOWED_RECEIPT_TYPES.has(file.type)) {
      setFormError('Receipt must be a JPEG, PNG, WebP image, or PDF document.');
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setFormError('Receipt file size must be 5 MB or less.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setReceiptDataUrl(dataUrl);
      setReceiptFileName(file.name);
    } catch {
      setFormError('Unable to read the selected receipt file.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amountEtb);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount greater than zero in ETB.');
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/finance/transactions', {
        method: 'POST',
        body: {
          transactionDate,
          type: txType,
          category,
          classification,
          amountEtb: parsedAmount,
          currency: 'ETB',
          paymentMethod,
          referenceNumber: referenceNumber.trim() || null,
          counterparty: counterparty.trim() || null,
          goatId: goatId || null,
          description: description.trim(),
          notes: notes.trim() || null,
          idempotencyKey,
          receiptDataUrl,
          receiptFileName,
        },
      });
      await onSuccess();
      onClose();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'Failed to record transaction.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectableGoats =
    category === 'GOAT_SALE' || category === 'KID_SALE'
      ? goats.filter((g) => g.status !== 'SOLD' && g.status !== 'DECEASED')
      : goats;

  const categoriesForType =
    txType === 'INCOME' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
            <Receipt className="h-5 w-5 text-[#2D6A4F]" />
            <span>{t.finance.recordButton}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          {/* Income vs Expense Toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F6F7F4] p-1">
            <button
              type="button"
              onClick={() => handleTypeSwitch('INCOME')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors ${
                txType === 'INCOME'
                  ? 'bg-[#1B4332] text-white shadow-sm'
                  : 'text-[#54625A] hover:text-[#132A1F]'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
              <span>INCOME (ETB)</span>
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('EXPENSE')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors ${
                txType === 'EXPENSE'
                  ? 'bg-[#B45309] text-white shadow-sm'
                  : 'text-[#54625A] hover:text-[#132A1F]'
              }`}
            >
              <TrendingDown className="h-4 w-4" />
              <span>EXPENSE / INVESTMENT (ETB)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="fin-date"
              type="date"
              required
              label="Transaction Date *"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
            />
            <FormSelect
              id="fin-category"
              label="Category *"
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value)}
            >
              {categoriesForType.map((cat) => (
                <option key={cat} value={cat}>
                  {t.finance.categories[cat]}
                </option>
              ))}
            </FormSelect>
          </div>

          {txType === 'EXPENSE' && (
            <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3 text-xs space-y-2">
              <p className="font-semibold text-[#132A1F]">
                Accounting Classification *
              </p>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={classification === 'CASH_EXPENSE'}
                    onChange={() => setClassification('CASH_EXPENSE')}
                  />
                  <span>{t.finance.classifications.CASH_EXPENSE}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={classification === 'INVESTMENT'}
                    onChange={() => setClassification('INVESTMENT')}
                  />
                  <span>{t.finance.classifications.INVESTMENT}</span>
                </label>
              </div>
              <p className="text-[11px] text-[#54625A]">
                Operating cash expenses reduce Operating P&amp;L; capital investments
                (goat purchases, construction, equipment) are tracked separately
                from operating costs.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="fin-amount"
              type="number"
              step="0.01"
              min="0.01"
              required
              label="Amount (ETB) *"
              value={amountEtb}
              onChange={(e) => setAmountEtb(e.target.value)}
              placeholder="e.g., 14500.00"
            />
            <FormSelect
              id="fin-method"
              label="Payment Method *"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethodValue)
              }
            >
              {(
                Object.keys(t.finance.paymentMethods) as PaymentMethodValue[]
              ).map((pm) => (
                <option key={pm} value={pm}>
                  {t.finance.paymentMethods[pm]}
                </option>
              ))}
            </FormSelect>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormSelect
              id="fin-goat"
              label="Linked Goat / Kid (Optional)"
              value={goatId}
              onChange={(e) => setGoatId(e.target.value)}
            >
              <option value="">Farm-wide / No specific animal</option>
              {selectableGoats.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.tagNumber}
                  {g.name ? ` — ${g.name}` : ''} ({g.status})
                </option>
              ))}
            </FormSelect>
            <FormInput
              id="fin-counterparty"
              label={
                txType === 'INCOME'
                  ? 'Buyer / Customer (Optional)'
                  : 'Vendor / Payee (Optional)'
              }
              value={counterparty}
              onChange={(e) => setCounterparty(e.target.value)}
              placeholder="e.g., Agaro Livestock Market / Jimma Vet Pharmacy"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              id="fin-desc"
              required
              label="Description *"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Sale of 2 Boer cross kids or Monthly hay stock"
            />
            <FormInput
              id="fin-ref"
              label="Receipt / Bank Reference # (Optional)"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g., CBE-99812 / INV-2026-14"
            />
          </div>

          {/* Receipt Attachment */}
          <div className="rounded-xl border border-dashed border-[#C5D1C3] bg-[#FAFBF9] p-3.5 space-y-2">
            <label
              htmlFor="fin-receipt-file"
              className="flex items-center gap-2 text-xs font-semibold text-[#132A1F] cursor-pointer"
            >
              <Paperclip className="h-4 w-4 text-[#2D6A4F]" />
              <span>Attach Receipt Photo or PDF (Optional, max 5 MB)</span>
            </label>
            <input
              id="fin-receipt-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => void handleFileChange(e)}
              className="block w-full text-xs text-[#54625A] file:mr-3 file:rounded-lg file:border file:border-[#CFD7CA] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1B4332]"
            />
            {receiptFileName && (
              <div className="flex items-center justify-between rounded-lg border border-[#DCE2D7] bg-white px-3 py-1.5 text-xs">
                <span className="truncate font-medium text-[#1B4332]">
                  Attached: {receiptFileName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptDataUrl(null);
                    setReceiptFileName(null);
                  }}
                  className="ml-2 text-[#991B1B] hover:underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <FormTextarea
            id="fin-notes"
            rows={2}
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Save Transaction
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Attach Receipt Modal                                                */
/* ------------------------------------------------------------------ */

interface AttachReceiptModalProps {
  transaction: FinanceTransactionItem | null;
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

export function AttachReceiptModal({
  transaction,
  onClose,
  onSuccess,
}: AttachReceiptModalProps) {
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setReceiptDataUrl(null);
    setReceiptFileName(null);
    setErrorMsg(null);
  }, [transaction]);

  if (!transaction) return null;

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    if (!ALLOWED_RECEIPT_TYPES.has(file.type)) {
      setErrorMsg('Receipt must be a JPEG, PNG, WebP image, or PDF document.');
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setErrorMsg('Receipt file size must be 5 MB or less.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setReceiptDataUrl(dataUrl);
      setReceiptFileName(file.name);
    } catch {
      setErrorMsg('Unable to read the selected receipt file.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!receiptDataUrl) {
      setErrorMsg('Select a receipt image or PDF to attach.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest(`/finance/transactions/${transaction.id}/receipt`, {
        method: 'POST',
        body: { receiptDataUrl, receiptFileName },
      });
      await onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Failed to attach receipt.'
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
      <div className="w-full max-w-md rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#132A1F]">
            <Paperclip className="h-4 w-4 text-[#2D6A4F]" />
            <span>Attach Receipt</span>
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
          <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3 text-xs">
            <p className="font-semibold text-[#132A1F]">
              {transaction.description}
            </p>
            <p className="mt-1 font-mono text-[#54625A]">
              {transaction.transactionDate} • {transaction.amountEtb.toFixed(2)}{' '}
              {transaction.currency}
            </p>
          </div>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => void handleFile(e)}
            className="block w-full text-xs text-[#54625A] file:mr-3 file:rounded-lg file:border file:border-[#CFD7CA] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1B4332]"
          />

          {receiptFileName && (
            <p className="text-xs font-medium text-[#1B4332]">
              Ready to upload: {receiptFileName}
            </p>
          )}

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
              Upload Receipt
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Receipt Preview Modal                                               */
/* ------------------------------------------------------------------ */

export function ReceiptPreviewModal({
  transaction,
  onClose,
}: {
  transaction: FinanceTransactionItem | null;
  onClose: () => void;
}) {
  if (!transaction || !transaction.receiptUrl) return null;
  const resolved = resolveMediaUrl(transaction.receiptUrl);
  const isPdf =
    transaction.receiptMimeType === 'application/pdf' ||
    transaction.receiptUrl.toLowerCase().endsWith('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#132A1F]">
              <FileText className="h-4 w-4 text-[#2D6A4F]" />
              <span>{transaction.receiptFileName || 'Attached Receipt'}</span>
            </h2>
            <p className="text-xs text-[#54625A]">
              {transaction.description} • {transaction.amountEtb.toFixed(2)}{' '}
              {transaction.currency}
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

        <div className="p-5 space-y-4">
          {resolved && isPdf ? (
            <iframe
              src={resolved}
              title={transaction.receiptFileName || 'Receipt PDF'}
              className="h-[65vh] w-full rounded-xl border border-[#DCE2D7]"
            />
          ) : resolved ? (
            <img
              src={resolved}
              alt={transaction.receiptFileName || 'Transaction receipt'}
              className="mx-auto max-h-[68vh] rounded-xl border border-[#DCE2D7] object-contain"
            />
          ) : null}

          {resolved && (
            <div className="flex justify-end">
              <a
                href={resolved}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFD7CA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF7F0]"
              >
                Open Receipt in New Tab
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
