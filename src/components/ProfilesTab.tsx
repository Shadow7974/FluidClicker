import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";
import { summarizeProfileConfig, type Profile } from "../types";

interface ProfilesTabProps {
  profiles: Profile[];
  activeProfileId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (id: string, newName: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onExportOne: (id: string) => void;
  onExportAll: () => void;
  onImport: () => void;
}

export function ProfilesTab({
  profiles,
  activeProfileId,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
  onExportOne,
  onExportAll,
  onImport,
}: ProfilesTabProps) {
  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const filtered = profiles.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      summarizeProfileConfig(p.config).toLowerCase().includes(q)
    );
  });

  const submitNew = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setNewName("");
    setShowNew(false);
  };

  const submitRename = () => {
    const trimmed = editingName.trim();
    if (!editingId || !trimmed) return;
    onRename(editingId, trimmed);
    setEditingId(null);
    setEditingName("");
  };

  return (
    <div className="space-y-3 pb-3">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
        <button
          type="button"
          onClick={onImport}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Upload className="h-3.5 w-3.5" />
          Import JSON
        </button>
        <button
          type="button"
          onClick={onExportAll}
          disabled={profiles.length === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export All
        </button>
      </div>

      {showNew && (
        <div className="flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-2.5">
          <input
            type="text"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitNew();
              if (e.key === "Escape") {
                setShowNew(false);
                setNewName("");
              }
            }}
            placeholder="Save current settings as…"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={submitNew}
            disabled={!newName.trim()}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${profiles.length} profiles…`}
          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-900"
        />
      </div>

      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No profiles match your search.
          </div>
        ) : (
          filtered.map((profile) => {
            const active = profile.id === activeProfileId;
            const editing = editingId === profile.id;

            return (
              <div
                key={profile.id}
                className={`rounded-xl border p-3 transition-colors ${
                  active
                    ? "border-sky-500/45 bg-sky-500/6 dark:border-sky-500/40 dark:bg-sky-500/10"
                    : "border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900/90"
                }`}
              >
                {editing ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") submitRename();
                        if (e.key === "Escape") {
                          setEditingId(null);
                          setEditingName("");
                        }
                      }}
                      className="min-w-0 flex-1 rounded-md border border-sky-500 bg-white px-2 py-1 text-xs font-medium outline-none dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={submitRename}
                      aria-label="Confirm rename"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-sky-600 text-white hover:bg-sky-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditingName("");
                      }}
                      aria-label="Cancel rename"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {profile.name}
                        </span>
                        {active && (
                          <span className="shrink-0 rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {summarizeProfileConfig(profile.config)}
                      </p>
                    </div>

                    {!active && (
                      <button
                        type="button"
                        onClick={() => onSelect(profile.id)}
                        className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:text-sky-300"
                      >
                        Load
                      </button>
                    )}
                  </div>
                )}

                {!editing && (
                  <div className="mt-2 flex items-center justify-end gap-1 border-t border-slate-100 pt-2 dark:border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(profile.id);
                        setEditingName(profile.name);
                      }}
                      title="Rename"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3 w-3" />
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(profile.id)}
                      title="Duplicate"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportOne(profile.id)}
                      title="Export JSON"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Download className="h-3 w-3" />
                      Export
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(profile.id)}
                      title="Delete"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-rose-500 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
