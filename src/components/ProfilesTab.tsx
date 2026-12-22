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
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </button>
        <button
          type="button"
          onClick={onImport}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Upload className="h-3 w-3" />
          Import
        </button>
        <button
          type="button"
          onClick={onExportAll}
          disabled={profiles.length === 0}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <Download className="h-3 w-3" />
          Export all
        </button>
      </div>

      {showNew && (
        <div className="flex items-center gap-1.5">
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
            placeholder="Profile name…"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="button"
            onClick={submitNew}
            disabled={!newName.trim()}
            className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search…"
          className="w-full rounded-md border border-zinc-200 bg-white py-1 pr-2.5 pl-8 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-800 dark:bg-zinc-900"
        />
      </div>

      <div className="space-y-1.5">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No matching profiles.
          </p>
        ) : (
          filtered.map((profile) => {
            const active = profile.id === activeProfileId;
            const editing = editingId === profile.id;

            return (
              <div
                key={profile.id}
                className={`rounded-lg border px-2.5 py-2 transition-colors ${
                  active
                    ? "border-blue-500/45 bg-blue-500/5 dark:border-blue-400/35 dark:bg-blue-500/10"
                    : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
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
                      className="min-w-0 flex-1 rounded border border-blue-500 bg-white px-2 py-0.5 text-xs outline-none dark:bg-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={submitRename}
                      aria-label="Confirm rename"
                      className="inline-flex h-6 w-6 items-center justify-center rounded bg-blue-600 text-white hover:bg-blue-700"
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
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {profile.name}
                        </span>
                        {active && (
                          <span className="shrink-0 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                        {summarizeProfileConfig(profile.config)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {!active && (
                        <button
                          type="button"
                          onClick={() => onSelect(profile.id)}
                          className="mr-1 rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:border-blue-400 hover:text-blue-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-blue-400 dark:hover:text-blue-300"
                        >
                          Load
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(profile.id);
                          setEditingName(profile.name);
                        }}
                        title="Rename"
                        aria-label={`Rename ${profile.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicate(profile.id)}
                        title="Duplicate"
                        aria-label={`Duplicate ${profile.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportOne(profile.id)}
                        title="Export"
                        aria-label={`Export ${profile.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(profile.id)}
                        title="Delete"
                        aria-label={`Delete ${profile.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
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
