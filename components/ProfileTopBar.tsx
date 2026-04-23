"use client";

import Link from "next/link";
import DoctorSearchInput from "./DoctorSearchInput";
import { useState } from "react";

export default function ProfileTopBar() {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <div
      className="
        sticky top-0 z-30
        bg-bg/90 backdrop-blur-md
        border-b border-line
      "
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="px-3 py-2.5 flex items-center gap-2">
        <Link
          href="/"
          aria-label="Back to search"
          className="
            w-9 h-9 flex items-center justify-center
            rounded-lg
            text-fgMuted hover:text-fg hover:bg-surface
            active:bg-surface2
            transition-colors
            shrink-0
          "
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path
              d="M11 4L6 9L11 14"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>

        <div className="flex-1 min-w-0">
          {searchOpen ? (
            <DoctorSearchInput variant="compact" autoFocus />
          ) : (
            <button
              onClick={() => setSearchOpen(true)}
              className="
                w-full text-left
                bg-surface border border-line
                rounded-xl
                px-3 py-2
                text-sm text-fgMuted
                hover:bg-surface2 hover:text-fg
                transition-colors
                flex items-center gap-2
              "
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M9.5 9.5L12 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              Search another doctor
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
