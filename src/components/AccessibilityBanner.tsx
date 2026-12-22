import { ExternalLink, RefreshCw, ShieldAlert } from "lucide-react";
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
    <div className="mx-3 mt-2.5 shrink-0 rounded-lg border border-amber-500/40 bg-amber-50 px-3 py-2.5 dark:border-amber-500/30 dark:bg-amber-950/35">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              Accessibility Permission Required
            </p>
            <InfoTip text="Required by macOS to send synthetic clicks and read global hotkeys. Screen Recording is NOT required." />
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-amber-800/90 dark:text-amber-300/90">
            Enable FluidClicker in System Settings → Privacy &amp; Security →
            Accessibility. Screen Recording is not required.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs transition-colors hover:bg-amber-700"
            >
              Open Accessibility Settings
              <ExternalLink className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onRecheck}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-white/80 px-2 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-white dark:bg-slate-900/60 dark:text-amber-200 dark:hover:bg-slate-900"
            >
              <RefreshCw className="h-3 w-3" />
              Re-check
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
