import DoctorSearchInput from "@/components/DoctorSearchInput";

export default function Home() {
  return (
    <div className="min-h-[100dvh] flex flex-col">
      {/* Top bar — just the logomark */}
      <header className="px-5 pt-6 pb-4">
        <div className="flex items-center gap-2">
          <div
            className="
              w-7 h-7 rounded-lg bg-alert
              flex items-center justify-center
              text-bg font-mono font-bold text-sm leading-none
            "
            aria-hidden="true"
          >
            ℞
          </div>
          <div className="text-[15px] font-semibold tracking-tight">
            OpenDoc
          </div>
        </div>
      </header>

      {/* Main — the search is the hero */}
      <main className="flex-1 flex flex-col justify-center px-5 pb-24">
        <div className="max-w-xl w-full mx-auto">
          <h1 className="text-fgMuted text-sm mb-6 tracking-tight">
            Search any U.S. doctor to see their pharma payments.
          </h1>
          <DoctorSearchInput variant="hero" />

          {/* Utility hint */}
          <div className="mt-4 text-xs text-fgDim leading-relaxed">
            Tip: search <span className="text-fgMuted">first and last name with a state</span> for best results.
          </div>
        </div>
      </main>
    </div>
  );
}
