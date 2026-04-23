import type { IndependenceScore } from "@/lib/score";

const BAND_COLOR: Record<IndependenceScore["band"], string> = {
  excellent: "#4ADE80",
  good: "#4ADE80",
  moderate: "#FBBF24",
  concerning: "#FF4D4D",
  unrated: "#636370",
};

type Props = {
  score: IndependenceScore;
  size?: "sm" | "md";
};

export default function ScoreDisplay({ score, size = "md" }: Props) {
  const px = size === "sm" ? 80 : 104;
  const strokeW = size === "sm" ? 5 : 6;
  const r = (px - strokeW) / 2;
  const c = 2 * Math.PI * r;
  const progress = score.band === "unrated" ? 0 : score.score;
  const color = BAND_COLOR[score.band];

  return (
    <div className="flex items-center gap-3">
      <div className="relative shrink-0" style={{ width: px, height: px }}>
        <svg width={px} height={px} className="-rotate-90">
          <circle
            cx={px / 2}
            cy={px / 2}
            r={r}
            fill="none"
            stroke="#26262B"
            strokeWidth={strokeW}
          />
          <circle
            cx={px / 2}
            cy={px / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeW}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - progress / 100)}
            strokeLinecap="round"
            style={{
              transition:
                "stroke-dashoffset 1s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          {score.band === "unrated" ? (
            <span className="text-fgDim text-2xl font-mono">—</span>
          ) : (
            <span
              className="font-mono font-bold tabular leading-none"
              style={{
                color,
                fontSize: size === "sm" ? "1.5rem" : "1.875rem",
              }}
            >
              {score.score}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col min-w-0">
        <div className="eyebrow mb-0.5">Independence</div>
        <div
          className="text-sm font-semibold leading-tight"
          style={{ color }}
        >
          {score.bandLabel}
        </div>
        <div className="text-[11px] text-fgDim mt-0.5 tabular">
          {score.band === "unrated" ? "No rating" : `${score.score} / 100`}
        </div>
      </div>
    </div>
  );
}
