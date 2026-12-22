import { ExternalLink, RefreshCw } from "lucide-react";
import type { PermissionStatus } from "../types";
import { InfoTip } from "./InfoTip";

interface AccessibilityBannerProps {
  permissions: PermissionStatus;
  onOpenSettings: () => void;
  onRecheck: () => void;
}

export function AccessibilityBanner({
  permissions,
  onOpenSettings,
  onRecheck,
}: AccessibilityBannerProps) {
  if (!permissions.requires_accessibility || permissions.accessibility_granted) {
    return null;
  }

  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-50 px-3 py-1.5 dark:bg-amber-950/35">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-[11px] font-medium text-amber-900 dark:text-amber-200">
          Accessibility permission required
        </span>
        <InfoTip text="Required by macOS for synthetic input and global hotkeys." />
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-amber-700"
        >
          Open Settings
          <ExternalLink className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={onRecheck}
          aria-label="Re-check"
          title="Re-check"
          className="inline-flex h-6 w-6 items-center justify-center rounded border border-amber-500/40 bg-white/80 text-amber-900 hover:bg-white dark:bg-zinc-900/70 dark:text-amber-200 dark:hover:bg-zinc-900"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
