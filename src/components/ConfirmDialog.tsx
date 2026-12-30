import React, {useEffect} from 'react';
import {AlertTriangle, X} from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="kevord-confirm-title"
        aria-describedby="kevord-confirm-message"
        className="w-full max-w-[420px] rounded-[18px] border border-[#E7E6EB] bg-white p-6"
        style={{boxShadow: 'var(--shadow-passport)'}}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${
                destructive
                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                  : 'bg-[#EDE9FE] text-[#6D28D9]'
              }`}
            >
              <AlertTriangle size={19} />
            </span>
            <div>
              <h2
                id="kevord-confirm-title"
                className="font-display text-[17px] font-semibold text-[#1F2937]"
              >
                {title}
              </h2>
              <p
                id="kevord-confirm-message"
                className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]"
              >
                {message}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[#6B7280] hover:bg-[#F6F5FA] hover:text-[#1F2937] disabled:opacity-50 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-[38px] rounded-[10px] border border-[#E7E6EB] bg-white px-4 text-[13px] font-semibold text-[#374151] hover:bg-[#F6F5FA] disabled:opacity-50 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-[38px] rounded-[10px] px-5 text-[13px] font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
              destructive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#6D28D9] hover:bg-[#5B21B6]'
            }`}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
