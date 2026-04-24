import { ImageResponse } from "next/og";
import { getDoctorSummary } from "@/lib/db";
import { getDoctorByNPI } from "@/lib/cms";
import { shortSpecialty } from "@/lib/aggregate";
import { calculateScore } from "@/lib/score";
import type { DoctorSummary } from "@/lib/aggregate";
import { toTitleCase, formatDollars } from "@/lib/format";

// Node runtime — required because better-sqlite3 is a native module.
// (next/og's ImageResponse works on both runtimes.)
export const runtime = "nodejs";
export const alt = "OpenDoc — Doctor Report";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BAND: Record<string, string> = {
  excellent: "#4ADE80",
  good: "#4ADE80",
  moderate: "#FBBF24",
  concerning: "#FF4D4D",
  unrated: "#636370",
};

export default async function OgImage({ params }: { params: { npi: string } }) {
  let summary: DoctorSummary | null = null;
  try {
    const dbSummary = await getDoctorSummary(params.npi);
    if (dbSummary) {
      summary = dbSummary;
    } else {
      const profile = await getDoctorByNPI(params.npi).catch(() => null);
      if (profile) {
        summary = {
          npi: profile.npi,
          firstName: profile.firstName,
          lastName: profile.lastName,
          specialty: profile.specialty,
          specialtyShort: shortSpecialty(profile.specialty),
          city: profile.city,
          state: profile.state,
          programYear: "",
          totalPayments: 0,
          paymentCount: 0,
          uniqueCompanies: 0,
          largestSinglePayment: 0,
          byNature: [],
          byCompany: [],
          byProduct: [],
        };
      }
    }
  } catch {
    // fall through to fallback render
  }

  if (!summary) {
    return new ImageResponse(
      (
        <div
          style={{
            background: "#0A0A0B",
            color: "#F4F4F5",
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 72,
            fontWeight: 700,
          }}
        >
          OpenDoc
        </div>
      ),
      { ...size }
    );
  }

  const score = calculateScore(summary);
  const name = `${toTitleCase(summary.firstName)} ${toTitleCase(summary.lastName)}`;
  const hasPayments = summary.totalPayments > 0;
  const amountColor = hasPayments ? "#FF4D4D" : "#4ADE80";

  return new ImageResponse(
    (
      <div
        style={{
          background: "#0A0A0B",
          color: "#F4F4F5",
          width: "100%",
          height: "100%",
          padding: "56px 64px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 13,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: "#FF4D4D",
              fontWeight: 600,
              display: "flex",
              marginBottom: 8,
            }}
          >
            Received from pharma · {summary.programYear || "2024"}
          </div>
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: -1, display: "flex" }}>
            {name}
          </div>
          <div style={{ fontSize: 22, color: "#9A9AA3", marginTop: 4, display: "flex" }}>
            {shortSpecialty(summary.specialty)}
            {summary.state && ` · ${summary.state}`}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "baseline", marginTop: 16, marginBottom: 16 }}>
          <div
            style={{
              fontSize: 220,
              fontWeight: 700,
              letterSpacing: -10,
              lineHeight: 0.9,
              color: amountColor,
              fontFamily: "monospace",
              display: "flex",
            }}
          >
            {hasPayments ? formatDollars(summary.totalPayments, { compact: false }) : "$0"}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: 20,
            borderTop: "1px solid #26262B",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                border: "4px solid #26262B",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  fontFamily: "monospace",
                  fontSize: 26,
                  fontWeight: 700,
                  color: BAND[score.band],
                  display: "flex",
                }}
              >
                {score.band === "unrated" ? "—" : score.score}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  fontSize: 11,
                  letterSpacing: 2,
                  textTransform: "uppercase",
                  color: "#636370",
                  fontWeight: 600,
                  display: "flex",
                }}
              >
                Independence
              </div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 600,
                  color: BAND[score.band],
                  display: "flex",
                }}
              >
                {score.bandLabel}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, color: "#9A9AA3" }}>
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                background: "#FF4D4D",
                color: "#0A0A0B",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "monospace",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              ℞
            </div>
            opendoc.casefoster.ai
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
