import { Pencil, X } from "lucide-react";
import { useEffect, useState } from "react";

export function EditMessageDialog({
  open,
  initialValue,
  isSubmitting = false,
  onClose,
  onSave,
}: {
  open: boolean;
  initialValue: string;
  isSubmitting?: boolean;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
    }
  }, [initialValue, open]);

  if (!open) return null;

  const trimmed = value.trim();

  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-[rgba(6,10,18,0.36)] px-6 backdrop-blur-[10px]" onClick={onClose}>
      <div
        className="w-full max-w-[520px] overflow-hidden rounded-[28px] border border-[rgba(255,255,255,0.12)] bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(255,255,255,0.03)),rgba(17,25,38,0.76)] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.34)] backdrop-blur-[34px] saturate-[160%]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[rgba(143,176,255,0.14)] text-[#8fb0ff]">
              <Pencil size={18} />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[var(--text-strong)]">Edit message</h3>
              <p className="pt-2 text-sm leading-6 text-[var(--text-muted)]">Update the text and save the edited version for everyone in the chat.</p>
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

        <div className="mt-6">
          <textarea
            value={value}
            onChange={(event) => setValue(event.target.value)}
            rows={5}
            disabled={isSubmitting}
            className="w-full rounded-[22px] border border-[var(--panel-border)] bg-[rgba(255,255,255,0.04)] px-4 py-4 text-sm leading-6 text-[var(--text-strong)] outline-none transition placeholder:text-[var(--text-soft)] focus:border-[rgba(143,176,255,0.36)] disabled:opacity-60"
            placeholder="Edit message"
          />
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
            onClick={() => onSave(trimmed)}
            disabled={isSubmitting || !trimmed || trimmed === initialValue.trim()}
            className="rounded-full bg-[#8fb0ff] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7ea2f8] disabled:opacity-70"
          >
            {isSubmitting ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
