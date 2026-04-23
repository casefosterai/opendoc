import type { DoctorSummary } from "@/lib/aggregate";
import type { IndependenceScore } from "@/lib/score";
import { formatDollars } from "@/lib/format";

export default function ProfileDetails({
  summary,
  score,
}: {
  summary: DoctorSummary;
  score: IndependenceScore;
}) {
  if (summary.totalPayments === 0) {
    return (
      <section className="px-5 py-10">
        <div className="bg-surface border border-line rounded-2xl p-5 text-sm text-fgMuted">
          This doctor doesn't appear in the CMS Open Payments database for
          program year {summary.programYear || "the latest year"}. That
          typically means no reportable payments were received.
        </div>
      </section>
    );
  }

  const topCompanies = summary.byCompany.slice(0, 8);
  const topProducts = summary.byProduct.slice(0, 8);
  const topNature = summary.byNature;
  const total = summary.totalPayments;

  return (
    <>
      {/* Peer context strip */}
      {score.band !== "unrated" && score.peerContext.peerMedianTotal > 0 && (
        <section className="px-5 pb-6">
          <div className="bg-surface border border-line rounded-2xl p-4">
            <div className="eyebrow mb-2">Peer context</div>
            <p className="text-sm leading-relaxed text-fg">
              More than{" "}
              <span className="text-alert font-semibold tabular">
                {score.peerContext.percentileRank}%
              </span>{" "}
              of {score.peerContext.specialty}s in {score.peerContext.state}.
              Typical peer:{" "}
              <span className="tabular text-fg">
                {formatDollars(score.peerContext.peerMedianTotal, { compact: true })}
              </span>
              .
            </p>
          </div>
        </section>
      )}

      {/* Payment nature breakdown — stacked bar */}
      <section className="px-5 pb-8">
        <div className="flex items-baseline justify-between mb-3">
          <div className="eyebrow">Payment nature</div>
          <div className="text-xs text-fgDim tabular">{summary.paymentCount} total</div>
        </div>
        <div className="space-y-2.5">
          {topNature.map((n) => {
            const pct = (n.total / total) * 100;
            return (
              <div key={n.nature}>
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <div className="text-[13px] text-fg leading-tight min-w-0 truncate">
                    {n.nature}
                  </div>
                  <div className="text-[13px] font-mono tabular text-fg whitespace-nowrap">
                    {formatDollars(n.total, { compact: true })}
                  </div>
                </div>
                <div className="h-[3px] bg-line rounded-full overflow-hidden">
                  <div
                    className="h-full bg-alert rounded-full transition-all"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top companies */}
      <section className="px-5 pb-8">
        <div className="eyebrow mb-3">Top paying companies</div>
        <div className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
          {topCompanies.map((c, i) => (
            <div key={c.company} className="px-4 py-3 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[11px] text-fgDim tabular w-5 shrink-0">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[14px] font-medium text-fg leading-tight truncate">
                    {c.company}
                  </span>
                </div>
                {c.topProducts.length > 0 && (
                  <div className="text-[11px] text-fgMuted mt-1 ml-7 truncate">
                    {c.topProducts.slice(0, 3).join(" · ")}
                  </div>
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono tabular text-[14px] text-alert font-semibold">
                  {formatDollars(c.total, { compact: true })}
                </div>
                <div className="text-[11px] text-fgDim tabular">
                  {c.count} {c.count === 1 ? "pmt" : "pmts"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Top products */}
      {topProducts.length > 0 && (
        <section className="px-5 pb-8">
          <div className="eyebrow mb-1.5">Associated products</div>
          <p className="text-[11px] text-fgMuted mb-3 leading-relaxed">
            Dollar amounts mean payments <span className="text-fg">from the maker of this drug</span>, not that the doctor was paid to prescribe.
          </p>
          <div className="bg-surface border border-line rounded-2xl divide-y divide-line overflow-hidden">
            {topProducts.map((p, i) => (
              <div key={p.name} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[11px] text-fgDim tabular w-5 shrink-0">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[14px] font-medium text-fg leading-tight truncate">
                      {p.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-fgMuted mt-1 ml-7 truncate uppercase tracking-wide">
                    {p.type} · {p.company}
                  </div>
                </div>
                <div className="font-mono tabular text-[14px] text-alert font-semibold text-right shrink-0">
                  {formatDollars(p.total, { compact: true })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Source / method footer */}
      <section className="px-5 pb-16 pt-4 border-t border-line">
        <div className="eyebrow mb-2">Source</div>
        <p className="text-[12px] text-fgMuted leading-relaxed">
          CMS Open Payments · Program year {summary.programYear || "2024"} ·
          NPI {summary.npi}
        </p>
        <a
          href={`https://openpaymentsdata.cms.gov/physician/${summary.npi}`}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-block mt-2 text-[12px] text-fgMuted hover:text-fg underline underline-offset-2 decoration-fgDim"
        >
          View raw record on cms.gov →
        </a>
      </section>
    </>
  );
}
