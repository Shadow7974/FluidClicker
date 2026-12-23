import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { AccessibilityBanner } from "./components/AccessibilityBanner";
import { BottomBar } from "./components/BottomBar";
import { ClickerTab } from "./components/ClickerTab";
import { PickerOverlay } from "./components/PickerOverlay";
import { ProfilesTab } from "./components/ProfilesTab";
import { SettingsTab } from "./components/SettingsTab";
import { TopBar, type TabId } from "./components/TopBar";
import {
  configsEqual,
  type AppSettings,
  type AppStore,
  type ClickerConfig,
  type EngineStatusPayload,
  type PermissionStatus,
} from "./types";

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
  const [appVersion, setAppVersion] = useState("");
  const [rustWindowVisible, setRustWindowVisible] = useState(true);
  const [docHidden, setDocHidden] = useState(() => document.hidden);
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
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
    },
    [],
  );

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
        setAppVersion(boot.app_version);
        setRustWindowVisible(boot.window_visible);
      })
      .catch((err) => {
        if (!active) return;
        showToast(String(err), "error");
      });

    return () => {
      active = false;
    };
  }, [showToast]);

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

  useEffect(() => {
    let unlistenStatus: (() => void) | undefined;
    let unlistenPicker: (() => void) | undefined;
    let unlistenVisibility: (() => void) | undefined;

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
        showToast(`Target: ${pt.x}, ${pt.y}`);
      })
      .then((fn) => {
        unlistenPicker = fn;
      });

    void api
      .onWindowVisibility((payload) => setRustWindowVisible(payload.visible))
      .then((fn) => {
        unlistenVisibility = fn;
      });

    const onVisibilityChange = () => {
      setDocHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onFocus = () => {
      setDocHidden(document.hidden);
      void api
        .checkPermissions()
        .then(setPermissions)
        .catch(() => {});
    };
    window.addEventListener("focus", onFocus);

    return () => {
      unlistenStatus?.();
      unlistenPicker?.();
      unlistenVisibility?.();
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
        showToast("Hotkey updated");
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
        showToast("Saved");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleCreateProfile = (name: string) => {
    if (!store) return;
    void api
      .createProfile(name, store.draft_config)
      .then((next) => {
        setStore(next);
        showToast(`Created "${name}"`);
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleRenameProfile = (id: string, newName: string) => {
    void api
      .renameProfile(id, newName)
      .then((next) => {
        setStore(next);
        showToast("Renamed");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleDuplicateProfile = (id: string) => {
    void api
      .duplicateProfile(id)
      .then((next) => {
        setStore(next);
        showToast("Duplicated");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleDeleteProfile = (id: string) => {
    void api
      .deleteProfile(id)
      .then((next) => {
        setStore(next);
        showToast("Deleted");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleExport = (profileId: string | null) => {
    void api
      .exportProfilesDialog(profileId)
      .then((saved) => {
        if (saved) showToast("Exported");
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleImport = () => {
    void api
      .importProfilesDialog()
      .then((res) => {
        if (!res) return;
        setStore(res.store);
        const suffix =
          res.report.renamed.length > 0
            ? ` (${res.report.renamed.length} renamed)`
            : "";
        showToast(`Imported ${res.report.imported_count}${suffix}`);
      })
      .catch((err) => showToast(String(err), "error"));
  };

  const handleRestorePresets = () => {
    void api
      .restoreDefaultPresets()
      .then((next) => {
        setStore(next);
        showToast("Presets restored");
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
          `Target: ${next.draft_config.target.x}, ${next.draft_config.target.y}`,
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
          showToast("Accessibility granted");
        }
      })
      .catch((err) => showToast(String(err), "error"));
  };

  if (!store) {
    return (
      <main className="flex h-full items-center justify-center bg-zinc-100 dark:bg-zinc-950">
        <p className="text-xs text-zinc-500">Loading…</p>
      </main>
    );
  }

  const animationsPaused = !rustWindowVisible || docHidden;

  return (
    <div
      className={`flex h-full flex-col bg-zinc-100 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 ${
        animationsPaused ? "fc-paused" : ""
      }`}
    >
      <TopBar
        engineState={status.state}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        alwaysOnTop={store.settings.always_on_top}
        onToggleAlwaysOnTop={() =>
          handleUpdateSettings({
            ...store.settings,
            always_on_top: !store.settings.always_on_top,
          })
        }
        fluidEffectEnabled={store.settings.fluid_effect_enabled}
        animationsPaused={animationsPaused}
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

      <main className="fc-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2.5">
        {toast && (
          <div
            role="status"
            className={`mb-2 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
              toast.tone === "error"
                ? "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300"
                : "border-zinc-300 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            }`}
          >
            {toast.message}
          </div>
        )}

        {activeTab === "clicker" && (
          <ClickerTab
            config={store.draft_config}
            settings={store.settings}
            profiles={store.profiles}
            activeProfileId={store.last_active_profile_id}
            isDirty={isDirty}
            onSelectProfile={handleSelectProfile}
            onSaveProfile={handleSaveProfile}
            onCreateProfile={handleCreateProfile}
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
            appVersion={appVersion}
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
            onOpenProjectLink={(target) =>
              void api
                .openProjectLink(target)
                .catch((err) => showToast(String(err), "error"))
            }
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
