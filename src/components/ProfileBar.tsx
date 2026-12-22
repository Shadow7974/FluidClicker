import { Copy, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Profile } from "../types";

interface ProfileBarProps {
  profiles: Profile[];
  activeProfileId: string | null;
  isDirty: boolean;
  onSelect: (id: string) => void;
  onSave: () => void;
  onCreate: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function ProfileBar({
  profiles,
  activeProfileId,
  isDirty,
  onSelect,
  onSave,
  onCreate,
  onDuplicate,
  onDelete,
}: ProfileBarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const handleSubmitNew = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreate(trimmed);
    setNewName("");
    setCreating(false);
  };

  if (creating) {
    return (
      <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-200/80 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
        <input
          type="text"
          autoFocus
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmitNew();
            if (e.key === "Escape") {
              setCreating(false);
              setNewName("");
            }
          }}
          placeholder="New profile name…"
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950"
        />
        <button
          type="button"
          onClick={handleSubmitNew}
          disabled={!newName.trim()}
          className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
        >
          Create
        </button>
        <button
          type="button"
          onClick={() => {
            setCreating(false);
            setNewName("");
          }}
          className="rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="relative min-w-0 flex-1">
        <select
          aria-label="Active profile"
          value={activeProfileId ?? ""}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full truncate rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {profiles.length === 0 && <option value="">No profiles</option>}
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {isDirty && (
        <span
          title="You have unsaved changes relative to the selected profile"
          className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
        >
          Unsaved
        </span>
      )}

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onSave}
          disabled={!activeProfileId || !isDirty}
          title="Save changes to active profile"
          aria-label="Save active profile"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
            isDirty && activeProfileId
              ? "bg-sky-600 text-white hover:bg-sky-700"
              : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Save className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setCreating(true)}
          title="Save current settings as a new profile"
          aria-label="New profile"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onDuplicate}
          disabled={!activeProfileId}
          title="Duplicate active profile"
          aria-label="Duplicate active profile"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onDelete}
          disabled={!activeProfileId}
          title="Delete active profile"
          aria-label="Delete active profile"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-600 disabled:opacity-40 dark:text-slate-400 dark:hover:text-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
