/**
 * Independence Score
 * --------------------------------
 * A 0–100 score where HIGHER = MORE INDEPENDENT from pharma money.
 * Inverted intentionally so high scores feel "good" (like a credit score).
 *
 * Components (v1, without Part D prescribing data):
 *   50% — Payment volume percentile vs peers in same specialty + state
 *   25% — Payment nature weighting (consulting/speaking penalized > meals/food)
 *   15% — Concentration (one big sponsor is worse than diversified sources)
 *   10% — Disciplinary flags (reserved for v2 when we add OIG exclusion list)
 *
 * Philosophy:
 *   - Doctors with ZERO payments get score 100 ("Fully Independent") with high confidence
 *   - Doctors with NO data (NPI exists but no CMS record) get "Unrated" — NEVER score 100
 *   - Score is only as credible as its components — we ALWAYS show raw numbers too
 */

import type { DoctorSummary } from "./aggregate";
import peerStats from "@/data/peer-stats.json";

export interface IndependenceScore {
  score: number; // 0-100, null if unrated
  band: "excellent" | "good" | "moderate" | "concerning" | "unrated";
  bandLabel: string;
  components: {
    volumePercentile: number; // 0-100, their percentile among peers (lower = takes less money = better)
    naturePenalty: number; // 0-100, weighted based on what kinds of payments
    concentrationPenalty: number; // 0-100, based on how concentrated payments are
  };
  peerContext: {
    specialty: string;
    state: string;
    peerMedianTotal: number;
    peerP75Total: number;
    peerP90Total: number;
    percentileRank: number | null; // their rank among peers (0-100)
  };
}

// Payment nature weights — higher = more concerning influence relationship
// Based on the literature: speaker fees and consulting have the strongest
// prescribing-behavior correlation; meals/food and in-kind are less influential.
const NATURE_WEIGHTS: Record<string, number> = {
  "Compensation for services other than consulting, including serving as faculty or as a speaker at a venue other than a continuing education program": 1.0,
  "Compensation for services other than consulting": 1.0,
  "Consulting Fee": 0.9,
  "Compensation for serving as faculty or as a speaker for a medical education program": 0.85,
  "Honoraria": 0.8,
  "Royalty or License": 0.6,
  "Travel and Lodging": 0.5,
  "Gift": 0.5,
  "Entertainment": 0.5,
  "Grant": 0.3,
  "Education": 0.3,
  "Charitable Contribution": 0.2,
  "Food and Beverage": 0.15,
  "Current or prospective ownership or investment interest": 1.0,
};

function weightForNature(nature: string): number {
  return NATURE_WEIGHTS[nature] ?? 0.5;
}

/**
 * Peer stats JSON shape — pre-computed by scripts/build-peer-stats.py
 * Keyed by "specialty|state" with nationwide fallback at "ALL|ALL"
 */
interface PeerStatsEntry {
  specialty: string;
  state: string;
  count: number; // how many doctors in this bucket
  medianTotal: number;
  p75Total: number;
  p90Total: number;
  // For percentile ranking we store the full distribution as quantile breakpoints
  percentiles: number[]; // array of 101 values representing $ at each percentile 0-100
}

type PeerStats = Record<string, PeerStatsEntry>;

function lookupPeerStats(specialty: string, state: string): PeerStatsEntry {
  const stats = peerStats as unknown as PeerStats;
  const keyed = `${specialty}|${state}`;
  if (stats[keyed]) return stats[keyed];
  const byState = `ALL|${state}`;
  if (stats[byState]) return stats[byState];
  const bySpec = `${specialty}|ALL`;
  if (stats[bySpec]) return stats[bySpec];
  return stats["ALL|ALL"];
}

/**
 * Given an amount in dollars and a distribution of peer amounts at each percentile,
 * find which percentile the amount falls at (0-100).
 * Higher amount = higher percentile (i.e., more extreme compared to peers).
 */
function findPercentile(amount: number, percentiles: number[]): number {
  if (!percentiles || percentiles.length === 0) return 50;
  // percentiles[i] is the $ amount at the i-th percentile (i from 0 to 100)
  for (let i = 0; i < percentiles.length; i++) {
    if (amount <= percentiles[i]) return i;
  }
  return 100;
}

export function calculateScore(summary: DoctorSummary): IndependenceScore {
  // ZERO payments = fully independent
  if (summary.paymentCount === 0 || summary.totalPayments === 0) {
    const peer = lookupPeerStats(summary.specialtyShort, summary.state);
    return {
      score: 100,
      band: "excellent",
      bandLabel: "Fully Independent",
      components: { volumePercentile: 0, naturePenalty: 0, concentrationPenalty: 0 },
      peerContext: {
        specialty: summary.specialtyShort,
        state: summary.state,
        peerMedianTotal: peer?.medianTotal ?? 0,
        peerP75Total: peer?.p75Total ?? 0,
        peerP90Total: peer?.p90Total ?? 0,
        percentileRank: 0,
      },
    };
  }

  const peer = lookupPeerStats(summary.specialtyShort, summary.state);

  // 1. Volume component: where they fall in peer distribution
  //    Percentile is 0-100 where higher = takes more money.
  //    We flip it: higher $ => lower independence.
  const percentile = findPercentile(summary.totalPayments, peer?.percentiles ?? []);
  const volumeComponent = 100 - percentile; // 100 = takes less than everyone, 0 = takes more than everyone

  // 2. Nature component: weight each dollar by how influence-heavy its category is
  const weightedSpend = summary.byNature.reduce(
    (sum, n) => sum + n.total * weightForNature(n.nature),
    0
  );
  const weightRatio = summary.totalPayments > 0 ? weightedSpend / summary.totalPayments : 0;
  // weightRatio is 0-1, where 1 = all payments are high-influence (speaker/consulting)
  const natureComponent = 100 - weightRatio * 100;

  // 3. Concentration: Herfindahl-style. 1 company = max concentration (bad)
  const shares = summary.byCompany.map((c) => c.total / summary.totalPayments);
  const hhi = shares.reduce((s, p) => s + p * p, 0); // 0-1, 1 = single company
  // Invert: high concentration = low score
  const concentrationComponent = (1 - hhi) * 100;

  // Weighted combination
  const rawScore =
    volumeComponent * 0.5 +
    natureComponent * 0.25 +
    concentrationComponent * 0.15 +
    100 * 0.1; // 10% reserved for OIG/disciplinary — full credit in v1

  const score = Math.round(Math.max(0, Math.min(100, rawScore)));

  // Band labels
  let band: IndependenceScore["band"];
  let bandLabel: string;
  if (score >= 85) {
    band = "excellent";
    bandLabel = "Highly Independent";
  } else if (score >= 70) {
    band = "good";
    bandLabel = "Mostly Independent";
  } else if (score >= 50) {
    band = "moderate";
    bandLabel = "Notable Industry Ties";
  } else {
    band = "concerning";
    bandLabel = "Heavy Industry Ties";
  }

  return {
    score,
    band,
    bandLabel,
    components: {
      volumePercentile: percentile,
      naturePenalty: Math.round(100 - natureComponent),
      concentrationPenalty: Math.round(100 - concentrationComponent),
    },
    peerContext: {
      specialty: summary.specialtyShort,
      state: summary.state,
      peerMedianTotal: peer?.medianTotal ?? 0,
      peerP75Total: peer?.p75Total ?? 0,
      peerP90Total: peer?.p90Total ?? 0,
      percentileRank: percentile,
    },
  };
}

/**
 * Unrated score — used when we have an NPI but no CMS data lookup was possible.
 */
export const UNRATED_SCORE: IndependenceScore = {
  score: 0,
  band: "unrated",
  bandLabel: "Unrated",
  components: { volumePercentile: 0, naturePenalty: 0, concentrationPenalty: 0 },
  peerContext: {
    specialty: "",
    state: "",
    peerMedianTotal: 0,
    peerP75Total: 0,
    peerP90Total: 0,
    percentileRank: null,
  },
};
