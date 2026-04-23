"use client";

import { useEffect, useState } from "react";

const PHASES = [
  "Locating NPI",
  "Querying CMS Open Payments",
  "Matching manufacturers",
  "Ranking against peers",
  "Calculating score",
];

export default function Loading() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setPhase((p) => Math.min(p + 1, PHASES.length - 1));
    }, 500);
    return () => clearInterval(interval);
  }, []);

  const pct = ((phase + 1) / PHASES.length) * 100;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Minimal top bar */}
      <div className="px-3 py-2.5" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="w-9 h-9 flex items-center justify-center rounded-lg">
          <div className="w-1.5 h-1.5 bg-alert rounded-full animate-pulse-soft" />
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center px-5 pb-24">
        <div className="max-w-md w-full mx-auto">
          <div className="eyebrow text-alert mb-3">Analyzing</div>
          <div className="text-2xl font-semibold tracking-tight mb-10">
            Pulling the paper trail…
          </div>

          {/* Progress bar */}
          <div className="h-[2px] bg-line rounded-full overflow-hidden">
            <div
              className="h-full bg-alert rounded-full transition-all duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Phase list */}
          <ul className="mt-6 space-y-2">
            {PHASES.map((p, i) => (
              <li
                key={p}
                className={`
                  flex items-center gap-2.5
                  font-mono text-[12px] tabular
                  transition-opacity duration-300
                  ${i <= phase ? "opacity-100" : "opacity-30"}
                `}
              >
                <span
                  className={`
                    inline-block w-1.5 h-1.5 rounded-full shrink-0
                    ${
                      i < phase
                        ? "bg-fg"
                        : i === phase
                        ? "bg-alert animate-pulse-soft"
                        : "bg-line"
                    }
                  `}
                />
                <span className={i <= phase ? "text-fg" : "text-fgMuted"}>
                  {p}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
