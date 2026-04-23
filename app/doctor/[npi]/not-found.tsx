import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[100dvh] flex flex-col justify-center px-5 pb-24">
      <div className="max-w-md w-full mx-auto">
        <div className="eyebrow text-alert mb-3">Not found</div>
        <div className="text-2xl font-semibold tracking-tight mb-2">
          No record for that doctor.
        </div>
        <p className="text-sm text-fgMuted leading-relaxed">
          The NPI isn't in the registry or the CMS payments database.
        </p>
        <Link
          href="/"
          className="
            inline-flex items-center gap-1.5 mt-6
            text-sm font-medium text-fg
            bg-surface border border-line hover:bg-surface2
            rounded-lg px-3 py-2
            transition-colors
          "
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path
              d="M8.5 3L4.5 7L8.5 11"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back to search
        </Link>
      </div>
    </div>
  );
}
