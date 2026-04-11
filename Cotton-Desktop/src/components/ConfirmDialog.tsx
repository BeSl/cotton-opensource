import { AlertTriangle, X } from "lucide-react";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  isSubmitting = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "danger" | "neutral";
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;

  const confirmClassName =
    tone === "danger"
      ? "bg-[#e86a76] text-white hover:bg-[#db5b68]"
      : "bg-[#8fb0ff] text-white hover:bg-[#7ea2f8]";

  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-[rgba(6,10,18,0.36)] px-6 backdrop-blur-[10px]" onClick={onClose}>
      <div
        className="w-full max-w-[420px] overflow-hidden rounded-[28px] border border-[rgba(255,255,255,0.12)] bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(255,255,255,0.03)),rgba(17,25,38,0.76)] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.34)] backdrop-blur-[34px] saturate-[160%]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[rgba(232,106,118,0.14)] text-[#f28a94]">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[var(--text-strong)]">{title}</h3>
              <p className="pt-2 text-sm leading-6 text-[var(--text-muted)]">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="grid h-9 w-9 place-items-center rounded-full text-[var(--text-soft)] transition hover:bg-[rgba(255,255,255,0.08)] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-full border border-[var(--panel-border)] px-5 py-2.5 text-sm font-medium text-[var(--text-strong)] transition hover:bg-[rgba(255,255,255,0.06)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className={`rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:opacity-70 ${confirmClassName}`}
          >
            {isSubmitting ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
