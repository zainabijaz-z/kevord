import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  Copy,
  IdCard,
  ImagePlus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {PassportRequestRecord} from '../types';

function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString()}`;
}

function isSafeQrSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/* 1. Owner Accept Request Modal (enters Raast Number + optional QR image upload) */
interface OwnerAcceptPassportModalProps {
  request: PassportRequestRecord | null;
  defaultRaastNumber?: string;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (
    requestId: string,
    payload: {raastNumber: string; raastQrUrl?: string}
  ) => Promise<void> | void;
}

export const OwnerAcceptPassportModal: React.FC<OwnerAcceptPassportModalProps> = ({
  request,
  defaultRaastNumber = '',
  submitting = false,
  onClose,
  onSubmit,
}) => {
  const [raastNumber, setRaastNumber] = useState(defaultRaastNumber);
  const [qrPreview, setQrPreview] = useState<string>('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!request) return;
    setRaastNumber(request.raastNumber || defaultRaastNumber || '');
    setQrPreview('');
    setError('');
  }, [request, defaultRaastNumber]);

  useEffect(() => {
    if (!request) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, submitting, onClose]);

  if (!request) return null;

  const isGolden = request.passportType === 'employer';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Upload a PNG, JPG, or WebP QR code image.');
      return;
    }
    if (file.size > 1_500_000) {
      setError('QR image must be 1.5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:image/')) {
        setQrPreview(result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = raastNumber.trim();
    if (!cleaned || cleaned.length < 7) {
      setError('Enter your valid Raast ID, mobile number, or IBAN.');
      return;
    }
    setError('');
    try {
      await onSubmit(request.id, {
        raastNumber: cleaned,
        raastQrUrl: qrPreview || undefined,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send Raast details.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Accept E-Passport request"
        className="w-full max-w-md overflow-hidden rounded-[18px] border border-[#E7E6EB] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E7E6EB] px-5 py-3.5">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#1F2937]">
              Accept &amp; Send Raast Details
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              Sending to <strong className="text-[#1F2937]">{request.requesterName}</strong> for{' '}
              {isGolden ? 'Golden E-Passport' : 'Silver E-Passport'} (
              <span className="font-semibold text-[#4C1D95] tabular-nums">
                {formatPkr(request.amountPkr)}
              </span>
              )
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 p-5">
          <div>
            <label
              htmlFor="owner-raast-number"
              className="mb-1.5 block text-[12px] font-semibold text-[#4C1D95]"
            >
              Your Raast number / ID / IBAN
            </label>
            <input
              id="owner-raast-number"
              type="text"
              required
              value={raastNumber}
              onChange={(e) => {
                setRaastNumber(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. 03001234567 or PK36..."
              className="h-[40px] w-full rounded-[10px] border border-[#DDD6FE] bg-[#F8F7FC] px-3.5 text-[13.5px] font-medium text-[#1F2937] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#4C1D95]">
                Raast QR Code (optional)
              </span>
              <span className="text-[11px] text-[#6B7280]">
                Optional — leave blank to send number only
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />

            {qrPreview ? (
              <div className="flex items-center gap-3 rounded-[12px] border border-[#DDD6FE] bg-[#F8F7FC] p-3">
                <img
                  src={qrPreview}
                  alt="Uploaded Raast QR preview"
                  className="h-20 w-20 rounded-[8px] border border-[#E7E6EB] bg-white object-contain"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[12px] font-semibold text-[#1F2937]">
                    QR image attached
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-[8px] border border-[#DDD6FE] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#EDE9FE] cursor-pointer"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrPreview('')}
                      className="rounded-[8px] px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#C4B5FD] bg-[#F8F7FC] px-4 py-2.5 text-[12.5px] font-semibold text-[#4C1D95] transition-colors hover:bg-[#EDE9FE] cursor-pointer"
              >
                <ImagePlus size={15} />
                <span>Upload your Raast QR image</span>
              </button>
            )}
          </div>

          {error && (
            <p className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-medium text-[#DC2626]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-[38px] rounded-[10px] border border-[#E7E6EB] bg-white px-4 text-[13px] font-semibold text-[#4B5563] hover:bg-[#F3F4F6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
            >
              <Send size={14} />
              <span>{submitting ? 'Sending...' : 'Accept & Send Details'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* 2. Requester Raast Payment Popup (compact, NO scroll bar, QR shown ONLY if Owner attached one) */
interface PassportPaymentModalProps {
  request: PassportRequestRecord | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmitPayment: (
    requestId: string,
    payload: {payerAccountName: string; payerAccountNumber: string}
  ) => Promise<void> | void;
}

export const PassportPaymentModal: React.FC<PassportPaymentModalProps> = ({
  request,
  submitting = false,
  onClose,
  onSubmitPayment,
}) => {
  const [payerAccountName, setPayerAccountName] = useState('');
  const [payerAccountNumber, setPayerAccountNumber] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!request) return;
    setPayerAccountName(request.payerAccountName || '');
    setPayerAccountNumber(request.payerAccountNumber || '');
    setCopied(false);
    setError('');
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [request, submitting, onClose]);

  if (!request) return null;

  const isGolden = request.passportType === 'employer';
  const canSubmitProof = request.status === 'pending';
  const safeQrUrl = isSafeQrSrc(request.raastQrUrl) ? request.raastQrUrl : '';

  const handleCopyRaast = async () => {
    if (!request.raastNumber) return;
    try {
      await navigator.clipboard.writeText(request.raastNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = payerAccountName.trim();
    const cleanNumber = payerAccountNumber.trim();
    if (!cleanName || cleanName.length < 2) {
      setError('Enter the name of the account you sent payment from.');
      return;
    }
    if (!cleanNumber || cleanNumber.length < 7) {
      setError('Enter the account or mobile number you sent payment from.');
      return;
    }
    setError('');
    try {
      await onSubmitPayment(request.id, {
        payerAccountName: cleanName,
        payerAccountNumber: cleanNumber,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit payment details.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/35 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Raast payment details"
        className="w-full max-w-md rounded-[18px] border border-[#E7E6EB] bg-white"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E7E6EB] px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-[7px] border ${
                  isGolden
                    ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]'
                    : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                <IdCard size={13} />
              </span>
              <h2 className="font-display text-[16px] font-semibold text-[#1F2937]">
                {isGolden ? 'Golden E-Passport' : 'Silver E-Passport'} Payment
              </h2>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#6B7280]">
              Send <strong className="text-[#4C1D95] tabular-nums">{formatPkr(request.amountPkr)}</strong> via Raast to{' '}
              <strong className="text-[#1F2937]">
                {request.acceptedByOwnerName || 'Kevord Owner'}
              </strong>
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Compact Body (no scroll bar) */}
        <div className="space-y-3 p-4">
          {/* Raast Number + Optional QR (only rendered if Owner uploaded one) */}
          <div
            className={`rounded-[12px] border p-3 text-center ${
              isGolden
                ? 'border-[#FCD34D] bg-[#FFFBEB]'
                : 'border-[#CBD5E1] bg-[#F8FAFC]'
            }`}
          >
            {safeQrUrl && (
              <div className="mx-auto mb-2.5 inline-flex rounded-[10px] border border-[#E7E6EB] bg-white p-1.5">
                <img
                  src={safeQrUrl}
                  alt="Raast payment QR code"
                  className="h-[136px] w-[136px] object-contain"
                />
              </div>
            )}

            <p className="text-[10.5px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
              Raast Number / ID
            </p>
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="rounded-[8px] border border-[#E7E6EB] bg-white px-3 py-1 font-mono text-[13.5px] font-semibold text-[#1F2937]">
                {request.raastNumber || 'Waiting for Owner'}
              </span>
              {request.raastNumber && (
                <button
                  type="button"
                  onClick={() => void handleCopyRaast()}
                  className="inline-flex h-[30px] items-center gap-1 rounded-[8px] border border-[#E7E6EB] bg-white px-2.5 text-[11.5px] font-semibold text-[#4C1D95] hover:bg-[#EDE9FE] cursor-pointer"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>

            <p className="mt-1.5 text-[11px] text-[#6B7280]">
              Amount:{' '}
              <strong className="font-semibold text-[#1F2937] tabular-nums">
                {formatPkr(request.amountPkr)}
              </strong>
            </p>
          </div>

          {canSubmitProof ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
              <div>
                <label
                  htmlFor="payer-account-name"
                  className="mb-1 block text-[11.5px] font-semibold text-[#374151]"
                >
                  Sender account name
                </label>
                <input
                  id="payer-account-name"
                  type="text"
                  required
                  value={payerAccountName}
                  onChange={(e) => {
                    setPayerAccountName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Account holder name used to send payment"
                  className="h-[36px] w-full rounded-[9px] border border-[#DDD6FE] bg-white px-3 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="payer-account-number"
                  className="mb-1 block text-[11.5px] font-semibold text-[#374151]"
                >
                  Sender account / mobile number
                </label>
                <input
                  id="payer-account-number"
                  type="text"
                  required
                  value={payerAccountNumber}
                  onChange={(e) => {
                    setPayerAccountNumber(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="e.g. 03001234567"
                  className="h-[36px] w-full rounded-[9px] border border-[#DDD6FE] bg-white px-3 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-[11.5px] font-medium text-[#DC2626]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`flex h-[38px] w-full items-center justify-center gap-2 rounded-[9px] px-4 text-[12.5px] font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                  isGolden
                    ? 'bg-[#D97706] hover:bg-[#B45309]'
                    : 'bg-[#475569] hover:bg-[#334155]'
                }`}
              >
                <ShieldCheck size={14} />
                <span>
                  {submitting ? 'Submitting...' : "I've Sent Payment"}
                </span>
              </button>
            </form>
          ) : request.status === 'payment_submitted' ? (
            <div className="rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-[12px] text-[#1E3A8A]">
              <p className="font-semibold">Payment submitted — awaiting Owner confirmation</p>
              <p className="mt-0.5">
                From: <strong>{request.payerAccountName}</strong> ({request.payerAccountNumber})
              </p>
            </div>
          ) : request.status === 'confirmed' ? (
            <div className="rounded-[10px] border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-[12px] text-[#166534]">
              <p className="font-semibold">Confirmed &amp; E-Passport Issued</p>
              {request.issuedPassportId && (
                <p className="mt-0.5 font-mono font-semibold">
                  ID: {request.issuedPassportId}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-[10px] border border-[#E7E6EB] bg-[#F8F7FC] p-3 text-[12px] text-[#4B5563]">
              Waiting for an Owner to accept your request and send Raast details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
