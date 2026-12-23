import type { DealTier } from "../types";

interface Props {
  score?: number;
  tier?: DealTier;
}

export default function DealBadge({ score, tier }: Props) {
  if (score == null || !tier) {
    return <span className="muted">—</span>;
  }
  const cls =
    tier === "S"
      ? "tier-s"
      : tier === "A"
      ? "tier-a"
      : tier === "B"
      ? "tier-b"
      : "tier-c";
  return (
    <span
      className={`deal-badge ${cls}`}
      title={`Flip Confidence Score: ${score}/100 (liquidity, 4h profit scale, tax-adjusted ROI, and quote freshness)`}
    >
      <span className="deal-tier">{tier}</span>
      <span className="deal-score">{score}</span>
    </span>
  );
}
