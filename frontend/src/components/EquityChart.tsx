import { useEffect, useMemo, useRef, useState } from "react";
import echarts from "../lib/echarts";
import type { ChartInstance, ChartOption } from "../lib/echarts";
import type { PortfolioAnalyticsResponse } from "../types";
import { formatDateTime, formatGP, formatGPExact } from "../lib/format";

interface Props {
  analytics: PortfolioAnalyticsResponse | undefined;
  themeName: string;
  onInspectItem?: (itemId: number, name: string) => void;
}

function readColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    fg: v("--fg", "#e5e9f2"),
    fgDim: v("--fg-dim", "#929cb2"),
    grid: v("--card-border", "#232c3d"),
    card: v("--card", "#151b26"),
    accent: v("--accent", "#e8b64c"),
    up: v("--up", "#42be84"),
    down: v("--down", "#e56a77"),
  };
}

export default function EquityChart({ analytics, themeName, onInspectItem }: Props) {
  const [chartMode, setChartMode] = useState<"equity" | "daily">("equity");
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ChartInstance | null>(null);

  const hasFlips = !!analytics && analytics.trades_count > 0;

  const option = useMemo<ChartOption | null>(() => {
    if (!analytics || !hasFlips) return null;
    const c = readColors();
    if (chartMode === "equity") {
      return {
        backgroundColor: "transparent",
        animation: false,
        grid: { left: 68, right: 16, top: 18, bottom: 28 },
        tooltip: {
          trigger: "axis",
          backgroundColor: c.card,
          borderColor: c.grid,
          textStyle: { color: c.fg, fontSize: 12 },
          formatter: (params: unknown) => {
            const p = (Array.isArray(params) ? params[0] : params) as { dataIndex: number };
            const pt = analytics.equity_curve[p.dataIndex];
            if (!pt) return "";
            return `<b>${pt.name}</b><br/>${formatDateTime(pt.timestamp)}<br/>Trade: <b>${pt.net_profit >= 0 ? "+" : ""}${formatGPExact(pt.net_profit)}</b><br/>Cumulative: <b>${pt.cumulative_profit >= 0 ? "+" : ""}${formatGPExact(pt.cumulative_profit)}</b>`;
          },
        },
        xAxis: {
          type: "category",
          data: analytics.equity_curve.map((_, i) => `#${i + 1}`),
          axisLine: { lineStyle: { color: c.grid } },
          axisLabel: { color: c.fgDim, fontSize: 11 },
        },
        yAxis: {
          type: "value",
          axisLabel: { color: c.fgDim, formatter: (v: number) => formatGP(v) },
          splitLine: { lineStyle: { color: c.grid } },
        },
        series: [
          {
            name: "Cumulative Net Profit",
            type: "line",
            smooth: 0.2,
            showSymbol: analytics.equity_curve.length <= 20,
            lineStyle: { width: 2.2, color: c.accent },
            itemStyle: { color: c.accent },
            areaStyle: { opacity: 0.14, color: c.accent },
            data: analytics.equity_curve.map((pt) => pt.cumulative_profit),
          },
        ],
      };
    }

    return {
      backgroundColor: "transparent",
      animation: false,
      grid: { left: 68, right: 16, top: 18, bottom: 28 },
      tooltip: {
        trigger: "axis",
        backgroundColor: c.card,
        borderColor: c.grid,
        textStyle: { color: c.fg, fontSize: 12 },
        formatter: (params: unknown) => {
          const p = (Array.isArray(params) ? params[0] : params) as { dataIndex: number };
          const d = analytics.daily_pnl[p.dataIndex];
          if (!d) return "";
          const dt = new Date(d.day_ts * 1000).toLocaleDateString();
          return `<b>${dt}</b> (${d.trades} flips)<br/>Net P/L: <b>${d.net_profit >= 0 ? "+" : ""}${formatGPExact(d.net_profit)}</b><br/>Tax Paid: -${formatGPExact(d.tax_paid)}`;
        },
      },
      xAxis: {
        type: "category",
        data: analytics.daily_pnl.map((d) =>
          new Date(d.day_ts * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })
        ),
        axisLine: { lineStyle: { color: c.grid } },
        axisLabel: { color: c.fgDim, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: c.fgDim, formatter: (v: number) => formatGP(v) },
        splitLine: { lineStyle: { color: c.grid } },
      },
      series: [
        {
          name: "Daily Net P/L",
          type: "bar",
          barMaxWidth: 28,
          data: analytics.daily_pnl.map((d) => ({
            value: d.net_profit,
            itemStyle: { color: d.net_profit >= 0 ? c.up : c.down },
          })),
        },
      ],
    };
  }, [analytics, hasFlips, chartMode, themeName]);

  useEffect(() => {
    if (!ref.current || !option) return;
    if (!chartRef.current) {
      chartRef.current = echarts.init(ref.current);
    }
    chartRef.current.setOption(option, { notMerge: true });
    chartRef.current.resize();
    const ro = new ResizeObserver(() => chartRef.current?.resize());
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [option]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  if (!analytics || !hasFlips) {
    return null;
  }

  return (
    <div className="equity-grid">
      <div className="card">
        <div className="card-head">
          <h2>Realized Performance</h2>
          <div className="seg">
            <button
              type="button"
              className={`seg-btn ${chartMode === "equity" ? "active" : ""}`}
              onClick={() => setChartMode("equity")}
            >
              Equity Curve
            </button>
            <button
              type="button"
              className={`seg-btn ${chartMode === "daily" ? "active" : ""}`}
              onClick={() => setChartMode("daily")}
            >
              Daily P/L
            </button>
          </div>
        </div>

        <div className="equity-kpis">
          <div className="stat">
            <dt>Profit Factor</dt>
            <dd className={analytics.profit_factor >= 1.5 ? "up" : analytics.profit_factor < 1 ? "down" : ""}>
              {analytics.profit_factor.toFixed(2)}
            </dd>
          </div>
          <div className="stat">
            <dt>Avg / Flip</dt>
            <dd className={analytics.avg_profit_per_trade >= 0 ? "up" : "down"}>
              {analytics.avg_profit_per_trade >= 0 ? "+" : ""}
              {formatGP(analytics.avg_profit_per_trade)}
            </dd>
          </div>
          <div className="stat">
            <dt>Best Flip</dt>
            <dd className="up" title={analytics.best_trade?.name || ""}>
              {analytics.best_trade ? `+${formatGP(analytics.best_trade.net_profit)}` : "—"}
            </dd>
          </div>
          <div className="stat">
            <dt>Gross Volume</dt>
            <dd>{formatGP(analytics.total_volume_gp)}</dd>
          </div>
        </div>

        <div ref={ref} className="equity-canvas" />
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Top Flipped Items</h2>
        </div>
        <div className="movers-col">
          {analytics.top_items.map((it) => (
            <button
              key={it.item_id}
              type="button"
              className="mover-row"
              onClick={() => onInspectItem?.(it.item_id, it.name)}
              title={`${it.trades} trades · ${it.win_rate_pct}% win rate`}
            >
              {it.icon_url ? (
                <img src={it.icon_url} alt="" className="item-icon sm" />
              ) : (
                <span className="item-icon sm placeholder" />
              )}
              <span className="mover-name">{it.name}</span>
              <span className="mover-price">{it.trades}x</span>
              <span className={`mover-pct ${it.net_profit >= 0 ? "up" : "down"}`}>
                {it.net_profit >= 0 ? "+" : ""}
                {formatGP(it.net_profit)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
