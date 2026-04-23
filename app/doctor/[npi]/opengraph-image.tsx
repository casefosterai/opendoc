import { ImageResponse } from "next/og";
import { getPaymentsForNPI, getDoctorByNPI } from "@/lib/cms";
import { summarizeDoctor, shortSpecialty } from "@/lib/aggregate";
import { calculateScore, UNRATED_SCORE } from "@/lib/score";
import { toTitleCase, formatDollars } from "@/lib/format";

export const runtime = "edge";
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
  let summary;
  let score;
  try {
    const [payments, profile] = await Promise.all([
      getPaymentsForNPI(params.npi).catch(() => []),
      getDoctorByNPI(params.npi).catch(() => null),
    ]);
    if (payments.length === 0 && !profile) throw new Error("not found");
    summary = summarizeDoctor(
      payments,
      profile
        ? {
            npi: profile.npi,
            firstName: profile.firstName,
            lastName: profile.lastName,
            specialty: profile.specialty,
            city: profile.city,
            state: profile.state,
          }
        : undefined
    );
    score =
      payments.length === 0 && !profile ? UNRATED_SCORE : calculateScore(summary);
  } catch {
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
        {/* Top — doctor identity */}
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
          <div
            style={{
              fontSize: 34,
              fontWeight: 600,
              letterSpacing: -1,
              display: "flex",
            }}
          >
            {name}
          </div>
          <div
            style={{
              fontSize: 22,
              color: "#9A9AA3",
              marginTop: 4,
              display: "flex",
            }}
          >
            {shortSpecialty(summary.specialty)}
            {summary.state && ` · ${summary.state}`}
          </div>
        </div>

        {/* Center — the huge dollar amount */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            marginTop: 16,
            marginBottom: 16,
          }}
        >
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
            {hasPayments
              ? formatDollars(summary.totalPayments, { compact: false })
              : "$0"}
          </div>
        </div>

        {/* Bottom — score, source */}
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
                position: "relative",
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

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 15,
              color: "#9A9AA3",
            }}
          >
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
