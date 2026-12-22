import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

interface InfoTipProps {
  text: string;
  label?: string;
}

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
    setPlaceAbove(vh - rect.bottom < 100 && rect.top > 100);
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
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-zinc-400 transition-colors hover:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-blue-500/35 dark:text-zinc-500 dark:hover:text-zinc-300"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-auto absolute z-50 w-52 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-[11px] leading-snug font-normal text-zinc-700 shadow-md dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 ${alignClass} ${verticalClass}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
