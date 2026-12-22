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
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-lg border border-zinc-200 bg-white p-4 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          id="hs-modal-title"
          className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
        >
          Unlock high speed?
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
          Allows delays down to 1 ms (~1000 CPS), which can make the system
          sluggish.
        </p>

        <div className="mt-3.5 flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Unlock
          </button>
        </div>
      </div>
    </div>
  );
}
