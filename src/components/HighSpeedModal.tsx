import { AlertTriangle } from "lucide-react";

interface HighSpeedModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function HighSpeedModal({
  open,
  onCancel,
  onConfirm,
}: HighSpeedModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hs-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-amber-500/35 bg-white p-4 shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3
              id="hs-modal-title"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Unlock High Speed Mode?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Lowering the minimum delay down to{" "}
              <strong className="font-semibold">1 ms (~1000 CPS)</strong> can
              saturate the Windows or macOS input queue, freeze games, and make
              your cursor feel sluggish.
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Keep your Corner Fail-Safe enabled and press your global stop
              hotkey if the system slows down.
            </p>
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            I Understand, Unlock
          </button>
        </div>
      </div>
    </div>
  );
}
