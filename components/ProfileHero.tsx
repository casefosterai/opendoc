import type { DoctorSummary } from "@/lib/aggregate";
import type { IndependenceScore } from "@/lib/score";
import { formatDollars, toTitleCase } from "@/lib/format";
import ScoreDisplay from "./ScoreDisplay";

export default function ProfileHero({
  summary,
  score,
}: {
  summary: DoctorSummary;
  score: IndependenceScore;
}) {
  const name = `${toTitleCase(summary.firstName)} ${toTitleCase(
    summary.lastName
  )}`;

  return (
    <section className="px-5 pt-4 pb-8">
      {/* Doctor identity — small, above the number */}
      <div className="flex items-start justify-between gap-3 mb-8">
        <div className="min-w-0 flex-1">
          <div className="eyebrow mb-1">Doctor</div>
          <h1 className="text-xl font-semibold tracking-tight leading-tight truncate">
            {name}
          </h1>
          <div className="text-sm text-fgMuted mt-0.5 truncate tabular">
            {summary.specialtyShort}
            {(summary.city || summary.state) && (
              <>
                <span className="text-fgDim mx-1.5">·</span>
                <span>
                  {toTitleCase(summary.city)}
                  {summary.city && summary.state ? ", " : ""}
                  {summary.state}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* The hero — massive dollar amount */}
      <div className="animate-count-up">
        <div className="eyebrow text-alert mb-2">
          Received from pharma · {summary.programYear || "2024"}
        </div>
        <div
          className={`
            font-mono font-bold tabular text-hero
            ${
              summary.totalPayments > 0
                ? "text-alert"
                : "text-scoreGood"
            }
          `}
        >
          {summary.totalPayments > 0
            ? formatDollars(summary.totalPayments, { compact: false })
            : "$0"}
        </div>

        {summary.totalPayments > 0 ? (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fgMuted tabular">
            <span>
              <span className="text-fg font-medium">
                {summary.paymentCount}
              </span>{" "}
              payments
            </span>
            <span>
              from{" "}
              <span className="text-fg font-medium">
                {summary.uniqueCompanies}
              </span>{" "}
              {summary.uniqueCompanies === 1 ? "company" : "companies"}
            </span>
          </div>
        ) : (
          <div className="mt-3 text-sm text-fgMuted">
            No payments recorded.
          </div>
        )}
      </div>

      {/* Score — compact, secondary, below the fold on most phones */}
      <div className="mt-8 pt-6 border-t border-line">
        <ScoreDisplay score={score} size="md" />
      </div>
    </section>
  );
}
