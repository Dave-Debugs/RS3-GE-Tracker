import type { ItemStats, TrendInfo } from "../types";
import { changeClass, formatGP, formatGPExact, formatPct, formatVolume } from "../lib/format";
import Icon from "./Icons";
import CopyGpButton from "./CopyGpButton";

interface Props {
  name: string | null;
  itemId?: number | null;
  isTracked?: boolean;
  stats: ItemStats | null;
  trend: TrendInfo | null;
  onTrack?: (item: { item_id: number; name?: string }) => void;
  onOpenAlert?: (itemId: number, name: string) => void;
  onSendToSlot?: (itemId: number, name: string, price: number) => void;
}

export default function StatsPanel({
  name,
  itemId,
  isTracked = true,
  stats,
  trend,
  onTrack,
  onOpenAlert,
  onSendToSlot,
}: Props) {
  if (!name || !stats) {
    return (
      <section className="card stats-card">
        <h2>Price Statistics</h2>
        <p className="muted empty-hint">
          Select a tracked item or press <kbd className="kbd-hint">Ctrl K</kbd> to inspect any item.
        </p>
      </section>
    );
  }

  const zPrice = stats.price_zscore ?? 0;
  const zVol = stats.volume_zscore ?? 0;
  const rsi = stats.rsi_14;
  const rangePos = stats.range_position_pct;
  const wikiUrl = `https://runescape.wiki/w/${encodeURIComponent(name.replace(/ /g, "_"))}`;

  const rows: [string, string, string?][] = [
    ["Current price", formatGPExact(stats.current_price)],
    ["24H change", formatPct(stats.change_24h), changeClass(stats.change_24h)],
    ["7D change", formatPct(stats.change_7d), changeClass(stats.change_7d)],
    ["7D VWAP", formatGP(stats.vwap_7d ?? stats.average_7d)],
    ["7D average", formatGP(stats.average_7d)],
    ["7D median", formatGP(stats.median_7d)],
    ["RSI (14)", rsi != null ? rsi.toFixed(1) : "—", rsi != null ? (rsi >= 70 ? "down" : rsi <= 30 ? "up" : "") : ""],
    ["7D volatility", stats.volatility_7d != null ? `${stats.volatility_7d}%` : "—"],
    ["Price Z-score", `${zPrice > 0 ? "+" : ""}${zPrice.toFixed(2)}σ`, Math.abs(zPrice) >= 2 ? (zPrice > 0 ? "up" : "down") : ""],
    ["Volume (7D)", formatVolume(stats.total_volume)],
  ];

  const trendCls = trend?.classification.includes("Rising")
    ? "up"
    : trend?.classification.includes("Falling")
    ? "down"
    : "neutral";

  return (
    <section className="card stats-card">
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
          <h2 style={{ margin: 0 }}>{name}</h2>
          {!isTracked && (
            <span className="pill pill-accent">Preview</span>
          )}
        </div>
        {stats.anomaly_label && (
          <div style={{ marginTop: "6px" }}>
            <span
              className={`pill ${
                stats.anomaly_label.includes("Dump") || stats.anomaly_label.includes("Dip")
                  ? "pill-offline"
                  : "pill-warn"
              }`}
              title={`Price Z=${zPrice}σ, Volume Z=${zVol}σ`}
            >
              <Icon name="bolt" size={11} />
              {stats.anomaly_label}
            </span>
          </div>
        )}
      </div>

      {itemId && (
        <div className="stats-quick-actions">
          {!isTracked && onTrack && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onTrack({ item_id: itemId, name })}
            >
              <Icon name="plus" size={12} /> Track
            </button>
          )}
          {onSendToSlot && stats.current_price && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onSendToSlot(itemId, name, Math.round(stats.current_price!))}
            >
              <Icon name="layers" size={12} /> To Slot
            </button>
          )}
          {onOpenAlert && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => onOpenAlert(itemId, name)}
            >
              <Icon name="bell" size={12} /> Alert
            </button>
          )}
          <a
            href={wikiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
            style={{ textDecoration: "none" }}
          >
            Wiki <Icon name="external" size={11} />
          </a>
        </div>
      )}

      {trend && (
        <div className={`trend-banner ${trendCls}`}>
          <span className="trend-label">{trend.classification}</span>
          {trend.r_squared > 0 && (
            <span style={{ fontSize: "11px", opacity: 0.85 }}>R² = {trend.r_squared}</span>
          )}
        </div>
      )}

      {stats.low_7d != null && stats.high_7d != null && rangePos != null && (
        <div className="range-meter">
          <div className="range-meter-labels">
            <span>7D Low: {formatGP(stats.low_7d)}</span>
            <span>{rangePos.toFixed(0)}%</span>
            <span>High: {formatGP(stats.high_7d)}</span>
          </div>
          <div className="range-meter-track">
            <div className="range-meter-fill" style={{ width: `${Math.min(100, Math.max(0, rangePos))}%` }} />
            <div className="range-meter-thumb" style={{ left: `${Math.min(100, Math.max(0, rangePos))}%` }} />
          </div>
        </div>
      )}

      <dl className="stats-grid tabular-nums">
        {rows.map(([label, value, cls]) => (
          <div key={label} className="stat">
            <dt>{label}</dt>
            <dd className={cls ?? ""} style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <span>{value}</span>
              {label === "Current price" && stats.current_price != null && (
                <CopyGpButton value={stats.current_price} label="Current price" />
              )}
            </dd>
          </div>
        ))}
      </dl>

      {trend && (
        <p className="muted trend-note">
          Descriptive stats over {trend.points_used} points. Short MA {formatGP(trend.short_ma)} vs
          long MA {formatGP(trend.long_ma)}; volatility {trend.volatility_pct}%.
        </p>
      )}
    </section>
  );
}
