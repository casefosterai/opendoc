"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { NpiRecord } from "@/lib/cms";
import { toTitleCase } from "@/lib/format";

const STATES = [
  "", "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID",
  "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO",
  "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA",
  "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC",
];

type Props = {
  /** Visual variant — "hero" for the landing page, "compact" for the profile page top bar */
  variant?: "hero" | "compact";
  autoFocus?: boolean;
};

export default function DoctorSearchInput({
  variant = "hero",
  autoFocus = false,
}: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [results, setResults] = useState<NpiRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [navigatingNpi, setNavigatingNpi] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const params = new URLSearchParams({ q });
        if (state) params.set("state", state);
        const res = await fetch(`/api/search-doctors?${params}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        setResults(data.results ?? []);
      } catch {
        // abort is expected
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [query, state]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const navigate = (npi: string) => {
    // Show instant visual feedback on the clicked row BEFORE navigation starts.
    // Cold-cache doctor fetches can take 10-20s, so without this the UI feels
    // frozen. This makes the click feel responsive.
    setNavigatingNpi(npi);
    // Use startTransition-adjacent pattern: defer the navigation by one tick
    // so React commits the visual state before blocking on router.push.
    requestAnimationFrame(() => {
      router.push(`/doctor/${npi}`);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = results[selectedIndex] ?? results[0];
      if (target) navigate(target.npi);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const inputSize =
    variant === "hero"
      ? "px-5 py-5 text-xl md:text-2xl"
      : "px-4 py-3 text-base";

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            type="search"
            autoComplete="off"
            spellCheck="false"
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setSelectedIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Doctor's last name"
            inputMode="search"
            enterKeyHint="search"
            className={`
              w-full bg-surface border border-line
              rounded-2xl
              ${inputSize}
              placeholder:text-fgDim
              focus:outline-none focus:border-lineStrong focus:bg-surface2
              transition-colors
              caret-alert
            `}
          />
          {loading && (
            <div className="absolute right-4 top-1/2 -translate-y-1/2">
              <div className="w-4 h-4 border-2 border-fgDim border-t-alert rounded-full animate-spin" />
            </div>
          )}
        </div>
        <select
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label="Filter by state"
          className={`
            bg-surface border border-line
            rounded-2xl
            ${variant === "hero" ? "px-4 py-5 text-lg" : "px-3 py-3 text-sm"}
            font-mono tabular text-fg
            focus:outline-none focus:border-lineStrong
            min-w-[4.5rem] text-center
          `}
        >
          {STATES.map((s) => (
            <option key={s} value={s} className="bg-surface">
              {s || "—"}
            </option>
          ))}
        </select>
      </div>

      {open && query.length >= 2 && (
        <div
          className="
            absolute left-0 right-0 mt-2
            bg-surface border border-line rounded-2xl
            shadow-2xl shadow-black/40
            z-20 max-h-[60vh] overflow-y-auto
            animate-slide-up
          "
        >
          {results.length === 0 && !loading && (
            <div className="px-5 py-6 text-fgMuted text-sm">
              No matches. Try a last name only, or add a state.
            </div>
          )}
          {results.map((r, i) => {
            const isNavigating = navigatingNpi === r.npi;
            const isDimmed = navigatingNpi !== null && !isNavigating;
            return (
              <button
                key={r.npi}
                onMouseEnter={() => setSelectedIndex(i)}
                onClick={() => navigate(r.npi)}
                disabled={navigatingNpi !== null}
                className={`
                  w-full text-left px-4 py-3.5
                  border-b border-line last:border-0
                  transition-all duration-150
                  ${isNavigating ? "bg-surface2 ring-1 ring-inset ring-alert/60" : ""}
                  ${!isNavigating && i === selectedIndex ? "bg-surface2" : ""}
                  ${!isNavigating && i !== selectedIndex ? "active:bg-surface2" : ""}
                  ${isDimmed ? "opacity-30" : ""}
                  disabled:cursor-default
                `}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-base font-medium text-fg leading-tight">
                      {toTitleCase(r.firstName)} {toTitleCase(r.lastName)}
                      {r.credential && (
                        <span className="text-fgMuted font-normal text-sm ml-1.5">
                          {r.credential}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-fgMuted mt-0.5 flex gap-2 flex-wrap tabular">
                      {r.specialty && <span className="truncate max-w-[16rem]">{r.specialty}</span>}
                      {(r.city || r.state) && (
                        <>
                          <span className="text-fgDim">·</span>
                          <span>
                            {toTitleCase(r.city)}
                            {r.city && r.state ? ", " : ""}
                            {r.state}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {isNavigating && (
                    <div className="flex items-center gap-2 text-alert text-xs font-medium shrink-0">
                      <div className="w-3 h-3 border-2 border-alert/30 border-t-alert rounded-full animate-spin" />
                      <span>Loading</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
