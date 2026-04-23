/**
 * casefoster.ai badge
 * --------------------------------
 * Fixed bottom-right pill that appears on every page.
 * This component is identical across all casefoster.ai subdomain apps —
 * copy this file verbatim into each new app to maintain brand consistency.
 *
 * Tap behavior: opens the current app's subpath on casefoster.ai in a new tab.
 * If the app hasn't got a matching subpath yet, falls back to the gallery.
 */

"use client";

type Props = {
  /** The app's slug on casefoster.ai — e.g. "opendoc" → casefoster.ai/opendoc */
  slug?: string;
};

export default function CasefosterBadge({ slug }: Props) {
  const href = slug
    ? `https://casefoster.ai/${slug}`
    : "https://casefoster.ai";

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label="Open on casefoster.ai"
      className="
        fixed z-50 bottom-4 right-4
        flex items-center gap-1.5
        pl-3 pr-2.5 py-1.5
        bg-white/[0.06] hover:bg-white/[0.10]
        border border-white/[0.08] hover:border-white/[0.15]
        backdrop-blur-md
        rounded-full
        text-[11px] font-medium tracking-wide
        text-white/70 hover:text-white
        transition-all duration-200
        shadow-lg shadow-black/20
      "
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <span className="inline-block w-1.5 h-1.5 bg-[#FF4D4D] rounded-full" />
      casefoster.ai
      <svg
        width="9"
        height="9"
        viewBox="0 0 10 10"
        fill="none"
        aria-hidden="true"
        className="opacity-60"
      >
        <path
          d="M2.5 7.5L7.5 2.5M7.5 2.5H3.5M7.5 2.5V6.5"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}
