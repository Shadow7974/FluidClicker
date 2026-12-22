import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

interface InfoTipProps {
  text: string;
  label?: string;
}

/**
 * Reusable `?` info popover supporting hover, click toggle, outside-click,
 * and Escape dismissal, with viewport-safe horizontal alignment so it never
 * clips inside the compact 440 px window.
 */
export function InfoTip({ text, label = "More information" }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const [align, setAlign] = useState<"left" | "center" | "right">("center");
  const [placeAbove, setPlaceAbove] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const id = useId();

  const updatePlacement = () => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (rect.left < 120) {
      setAlign("left");
    } else if (vw - rect.right < 120) {
      setAlign("right");
    } else {
      setAlign("center");
    }
    setPlaceAbove(vh - rect.bottom < 120 && rect.top > 120);
  };

  useEffect(() => {
    if (!open) return;
    updatePlacement();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const alignClass =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";
  const verticalClass = placeAbove ? "bottom-full mb-1.5" : "top-full mt-1.5";

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex items-center align-middle"
      onMouseEnter={() => {
        updatePlacement();
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          e.stopPropagation();
          updatePlacement();
          setOpen((v) => !v);
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/40 dark:text-slate-500 dark:hover:text-sky-400"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-auto absolute z-50 w-56 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] leading-relaxed font-normal text-slate-700 shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:shadow-black/40 ${alignClass} ${verticalClass}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
