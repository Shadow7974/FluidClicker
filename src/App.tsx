import { FolderKanban, MousePointerClick, Settings } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { AccessibilityBanner } from "./components/AccessibilityBanner";
import { BottomBar } from "./components/BottomBar";
import { ClickerTab } from "./components/ClickerTab";
import { PickerOverlay } from "./components/PickerOverlay";
import { ProfileBar } from "./components/ProfileBar";
import { ProfilesTab } from "./components/ProfilesTab";
import { SettingsTab } from "./components/SettingsTab";
import { TopBar } from "./components/TopBar";
import {
  configsEqual,
  type AppSettings,
  type AppStore,
  type ClickerConfig,
  type EngineStatusPayload,
  type PermissionStatus,
} from "./types";

type TabId = "clicker" | "profiles" | "settings";

const DEFAULT_STATUS: EngineStatusPayload = {
  state: "idle",
  clicks: 0,
  elapsed_ms: 0,
  actual_cps: 0,
  notice: null,
  last_stop_reason: null,
};

const DEFAULT_PERMS: PermissionStatus = {
  platform: "unknown",
  accessibility_granted: true,
  requires_accessibility: false,
  notes: null,
};

function isPickerMode(): boolean {
  return new URLSearchParams(window.location.search).get("mode") === "picker";
}

function MainApp() {
  const [store, setStore] = useState<AppStore | null>(null);
  const [status, setStatus] = useState<EngineStatusPayload>(DEFAULT_STATUS);
  const [permissions, setPermissions] =
    useState<PermissionStatus>(DEFAULT_PERMS);
  const [hotkeyError, setHotkeyError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("clicker");
  const [toast, setToast] = useState<{
    message: string;
    tone: "info" | "error";
  } | null>(null);

  const draftTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: "info" | "error" = "info") => {
      setToast({ message, tone });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
    },
    [],
  );

  // Initial bootstrap
  useEffect(() => {
    let active = true;
    void api
      .getBootstrapState()
      .then((boot) => {
        if (!active) return;
        setStore(boot.store);
        setStatus(boot.status);
        setPermissions(boot.permissions);
        setHotkeyError(boot.hotkey_error);
      })
      .catch((err) => {
        if (!active) return;
        showToast(`Failed to load configuration: ${String(err)}`, "error");
      });

    return () => {
      active = false;
    };
  }, [showToast]);

  // Apply theme (System / Dark / Light)
  useEffect(() => {
    const theme = store?.settings.theme ?? "system";
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    if (theme === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [store?.settings.theme]);

  // Event listeners + focus permission re-check
  useEffect(() => {
    let unlistenStatus: (() => void) | undefined;
    let unlistenPicker: (() => void) | undefined;

    void api.onEngineStatus((payload) => setStatus(payload)).then((fn) => {
      unlistenStatus = fn;
    });

    void api
      .onPickerResult((pt) => {
        setStore((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            draft_config: {
              ...prev.draft_config,
              target: { mode: "fixed", x: pt.x, y: pt.y },
            },
          };
        });
        showToast(`Target locked to X: ${pt.x}, Y: ${pt.y}`);
      })
      .then((fn) => {
        unlistenPicker = fn;
      });

    const onFocus = () => {
      void api
        .checkPermissions()
        .then(setPermissions)
        .catch(() => {});
    };
    window.addEventListener("focus", onFocus);

    return () => {
      unlistenStatus?.();
      unlistenPicker?.();
      window.removeEventListener("focus", onFocus);
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [showToast]);

  const activeProfile = useMemo(() => {
    if (!store?.last_active_profile_id) return null;
    return (
      store.profiles.find((p) => p.id === store.last_active_profile_id) ?? null
    );
  }, [store]);

  const isDirty = useMemo(() => {
    if (!store || !activeProfile) return false;
    return !configsEqual(store.draft_config, activeProfile.config);
  }, [store, activeProfile]);

  const handleDraftChange = useCallback(
    (nextConfig: ClickerConfig) => {
      setStore((prev) =>
        prev ? { ...prev, draft_config: nextConfig } : prev,
      );
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
      draftTimerRef.current = window.setTimeout(() => {
        void api.updateDraftConfig(nextConfig).catch((err) => {
          showToast(String(err), "error");
        });
      }, 220);
    },
    [showToast],
  );

  const handleUpdateSettings = useCallback(
    (nextSettings: AppSettings) => {
      setStore((prev) => (prev ? { ...prev, settings: nextSettings } : prev));
      void api
        .updateSettings(nextSettings)
        .then(setStore)
        .catch((err) => showToast(String(err), "error"));
    },
    [showToast],
  );

  const handleSetHotkey = useCallback(
    async (shortcut: string) => {
      try {
        const updated = await api.setHotkey(shortcut);
        setStore(updated);
        setHotkeyError(null);
        showToast("Global hotkey updated.");
      } catch (err) {
        setHotkeyError(String(err));
        showToast(String(err), "error");
      }
    },
    [showToast],
  );

  const handlePauseHotkey = useCallback(async () => {
    await api.pauseHotkey().catch(() => {});
  }, []);

  const handleResumeHotkey = useCallback(async () => {
    try {
      await api.resumeHotkey();
      setHotkeyError(null);
    } catch (err) {
      setHotkeyError(String(err));
    }
  }, []);

  const handleStart = async () => {
    if (!store) return;
    try {
      // Flush pending draft changes immediately so worker always uses latest values.
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
        await api.updateDraftConfig(store.draft_config);
      }
      await api.startClicking();
    } catch (err) {
      showToast(String(err), "error");
    }
  };

  const handleStop = () => {
    void api.stopClicking();
  };

  const handleSelectProfile = (id: string) => {
    if (!id) return;
    void api
      .selectProfile(id)
      .then((next) => {
        setStore(next);
        setActiveTab("clicker");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleSaveProfile = () => {
    if (!store?.last_active_profile_id) return;
    void api
      .saveActiveProfile(store.last_active_profile_id, store.draft_config)
      .then((next) => {
        setStore(next);
        showToast("Profile saved.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleCreateProfile = (name: string) => {
    if (!store) return;
    void api
      .createProfile(name, store.draft_config)
      .then((next) => {
        setStore(next);
        showToast(`Created profile "${name}".`);
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleRenameProfile = (id: string, newName: string) => {
    void api
      .renameProfile(id, newName)
      .then((next) => {
        setStore(next);
        showToast("Profile renamed.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleDuplicateProfile = (id: string) => {
    void api
      .duplicateProfile(id)
      .then((next) => {
        setStore(next);
        showToast("Profile duplicated.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleDeleteProfile = (id: string) => {
    void api
      .deleteProfile(id)
      .then((next) => {
        setStore(next);
        showToast("Profile deleted.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleExport = (profileId: string | null) => {
    void api
      .exportProfilesDialog(profileId)
      .then((saved) => {
        if (saved) showToast("Profiles exported to JSON.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleImport = () => {
    void api
      .importProfilesDialog()
      .then((res) => {
        if (!res) return;
        setStore(res.store);
        const renamedNote =
          res.report.renamed.length > 0
            ? ` (${res.report.renamed.length} renamed)`
            : "";
        showToast(
          `Imported ${res.report.imported_count} profile(s)${renamedNote}.`,
        );
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleRestorePresets = () => {
    void api
      .restoreDefaultPresets()
      .then((next) => {
        setStore(next);
        showToast("Default presets restored.");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handlePickLocation = () => {
    void api
      .openCoordinatePicker()
      .catch((err) => showToast(String(err), "error"));
  };

  const handleCaptureCursorNow = () => {
    void api
      .captureCursorPosition()
      .then((next) => {
        setStore(next);
        showToast(
          `Captured X: ${next.draft_config.target.x}, Y: ${next.draft_config.target.y}`,
        );
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleRecheckPermissions = () => {
    void api
      .checkPermissions()
      .then((perms) => {
        setPermissions(perms);
        if (perms.accessibility_granted) {
          showToast("Accessibility permission granted.");
        }
      })
      .catch((err) => showToast(String(err), "error"));
  };

  if (!store) {
    return (
      <main className="flex h-full items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center">
          <div className="mx-auto mb-2 h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-sky-600 dark:border-slate-700" />
          <p className="text-xs text-slate-500">Loading FluidClicker…</p>
        </div>
      </main>
    );
  }

  return (
    <div className="flex h-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        engineState={status.state}
        alwaysOnTop={store.settings.always_on_top}
        onToggleAlwaysOnTop={() =>
          handleUpdateSettings({
            ...store.settings,
            always_on_top: !store.settings.always_on_top,
          })
        }
        onOpenSettings={() =>
          setActiveTab((prev) => (prev === "settings" ? "clicker" : "settings"))
        }
        isSettingsActive={activeTab === "settings"}
      />

      <AccessibilityBanner
        permissions={permissions}
        onOpenSettings={() =>
          void api
            .openAccessibilitySettings()
            .catch((err) => showToast(String(err), "error"))
        }
        onRecheck={handleRecheckPermissions}
      />

      <ProfileBar
        profiles={store.profiles}
        activeProfileId={store.last_active_profile_id}
        isDirty={isDirty}
        onSelect={handleSelectProfile}
        onSave={handleSaveProfile}
        onCreate={handleCreateProfile}
        onDuplicate={() =>
          store.last_active_profile_id &&
          handleDuplicateProfile(store.last_active_profile_id)
        }
        onDelete={() =>
          store.last_active_profile_id &&
          handleDeleteProfile(store.last_active_profile_id)
        }
      />

      {/* Primary navigation tabs */}
      <nav
        aria-label="Sections"
        className="flex shrink-0 border-b border-slate-200/80 bg-white px-3 dark:border-slate-800 dark:bg-slate-900/70"
      >
        {(
          [
            ["clicker", "Clicker", MousePointerClick],
            ["profiles", "Profiles", FolderKanban],
            ["settings", "Settings", Settings],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`relative flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? "text-sky-600 dark:text-sky-400"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {active && (
                <span className="absolute right-2 bottom-0 left-2 h-0.5 rounded-full bg-sky-600 dark:bg-sky-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Scrollable tab body */}
      <main className="fc-scroll min-h-0 flex-1 overflow-y-auto px-3 pt-3">
        {toast && (
          <div
            role="status"
            className={`mb-2.5 rounded-lg border px-3 py-1.5 text-[11px] font-medium ${
              toast.tone === "error"
                ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                : "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {activeTab === "clicker" && (
          <ClickerTab
            config={store.draft_config}
            settings={store.settings}
            onChange={handleDraftChange}
            onPickLocation={handlePickLocation}
            onCaptureCursorNow={handleCaptureCursorNow}
          />
        )}

        {activeTab === "profiles" && (
          <ProfilesTab
            profiles={store.profiles}
            activeProfileId={store.last_active_profile_id}
            onSelect={handleSelectProfile}
            onCreate={handleCreateProfile}
            onRename={handleRenameProfile}
            onDuplicate={handleDuplicateProfile}
            onDelete={handleDeleteProfile}
            onExportOne={(id) => handleExport(id)}
            onExportAll={() => handleExport(null)}
            onImport={handleImport}
          />
        )}

        {activeTab === "settings" && (
          <SettingsTab
            settings={store.settings}
            permissions={permissions}
            hotkeyError={hotkeyError}
            onUpdateSettings={handleUpdateSettings}
            onSetHotkey={handleSetHotkey}
            onPauseHotkey={handlePauseHotkey}
            onResumeHotkey={handleResumeHotkey}
            onOpenAccessibilitySettings={() =>
              void api
                .openAccessibilitySettings()
                .catch((err) => showToast(String(err), "error"))
            }
            onRecheckPermissions={handleRecheckPermissions}
            onRestorePresets={handleRestorePresets}
          />
        )}
      </main>

      <BottomBar
        status={status}
        hotkey={store.settings.hotkey}
        platform={permissions.platform}
        onStart={() => void handleStart()}
        onStop={handleStop}
      />
    </div>
  );
}

export default function App() {
  if (isPickerMode()) {
    return <PickerOverlay />;
  }
  return <MainApp />;
}
