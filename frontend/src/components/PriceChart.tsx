import { useEffect, useMemo, useRef } from "react";
import echarts from "../lib/echarts";
import type { ChartInstance, ChartOption } from "../lib/echarts";
import type { Alert, ChartMode, ChartStyle, PortfolioItem, PriceSeries, SubChartMode } from "../types";
import { formatDateTime, formatGP, formatGPExact, formatPct } from "../lib/format";
import Icon from "./Icons";

const PALETTE = [
  "#e8b64c", "#5ec8e5", "#e56a77", "#42be84", "#b88cff",
  "#d19a66", "#61afef", "#56b6d4", "#f2777a", "#98c379",
];

interface Props {
  series: PriceSeries[];
  mode: ChartMode;
  chartStyle?: ChartStyle;
  subMode: SubChartMode;
  showHighLow: boolean;
  showBollinger?: boolean;
  maKeys: string[];
  themeName: string;
  alerts?: Alert[];
  portfolioItems?: PortfolioItem[];
  onToggleItem?: (itemId: number) => void;
  onFocusItem?: (itemId: number) => void;
}

function readThemePalette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    fg: v("--fg", "#e5e9f2"),
    fgDim: v("--fg-dim", "#929cb2"),
    grid: v("--card-border", "#232c3d"),
    card: v("--card", "#151b26"),
    bgSoft: v("--bg-soft", "#111620"),
    accent: v("--accent", "#e8b64c"),
    up: v("--up", "#42be84"),
    down: v("--down", "#e56a77"),
    info: v("--info", "#56b6d4"),
    warn: v("--warn", "#e5b869"),
  };
}

export default function PriceChart({
  series,
  mode,
  chartStyle = "line",
  subMode,
  showHighLow,
  showBollinger = false,
  maKeys,
  themeName,
  alerts = [],
  portfolioItems = [],
  onToggleItem,
  onFocusItem,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ChartInstance | null>(null);

  const hasData = series.length > 0 && series.some((s) => s.points && s.points.length > 0);
  const activeSub = series.length === 1 && subMode !== "none" ? subMode : "none";

  const option = useMemo(() => {
    return buildOption(
      series,
      mode,
      chartStyle,
      activeSub,
      showHighLow,
      showBollinger,
      maKeys,
      themeName,
      alerts,
      portfolioItems
    );
  }, [series, mode, chartStyle, activeSub, showHighLow, showBollinger, maKeys, themeName, alerts, portfolioItems]);

  useEffect(() => {
    if (!ref.current) return;
    if (!chartRef.current) {
      chartRef.current = echarts.init(ref.current);
    }

    if (hasData) {
      chartRef.current.setOption(option, { notMerge: true });
      chartRef.current.resize();
    } else {
      chartRef.current.clear();
    }

    const ro = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    ro.observe(ref.current);

    const t = window.setTimeout(() => {
      chartRef.current?.resize();
    }, 40);

    return () => {
      window.clearTimeout(t);
      ro.disconnect();
    };
  }, [option, hasData]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return (
    <div className="chart-wrapper">
      {hasData && series.length > 1 && (
        <div className="chart-legend-chips">
          {series.map((s, i) => {
            const color = i === 0 ? readThemePalette().accent : PALETTE[i % PALETTE.length];
            return (
              <span
                key={s.item_id}
                className="chart-chip"
                onClick={() => onFocusItem && onFocusItem(s.item_id)}
                title={`Focus ${s.name}`}
              >
                <span className="chip-dot" style={{ background: color }} />
                <span>{s.name}</span>
                {onToggleItem && (
                  <button
                    type="button"
                    className="chip-remove"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleItem(s.item_id);
                    }}
                    title="Hide from chart"
                  >
                    <Icon name="close" size={11} />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {!hasData && (
        <div className="chart-empty">
          <div>
            <p className="chart-empty-title">No price data loaded yet</p>
            <p className="chart-empty-sub">
              Select tracked items below or press <kbd className="kbd-hint">Ctrl K</kbd> to inspect any item.
            </p>
          </div>
        </div>
      )}

      <div
        ref={ref}
        className={`chart-canvas ${activeSub !== "none" ? "tall" : ""}`}
        style={{ opacity: hasData ? 1 : 0.14 }}
      />
    </div>
  );
}

function buildOption(
  seriesData: PriceSeries[],
  mode: ChartMode,
  chartStyle: ChartStyle,
  subMode: SubChartMode,
  showHighLow: boolean,
  showBollinger: boolean,
  maKeys: string[],
  _themeName: string,
  alerts: Alert[],
  portfolioItems: PortfolioItem[]
): ChartOption {
  const c = readThemePalette();
  const single = seriesData.length === 1;
  const hasSub = single && subMode !== "none";

  const baselines = new Map<number, number>();
  for (const s of seriesData) {
    const first = s.points?.find((p) => p.average_price != null && p.average_price > 0);
    if (first?.average_price) baselines.set(s.item_id, first.average_price);
  }

  const val = (itemId: number, price: number | null): number | null => {
    if (price == null || isNaN(price)) return null;
    if (mode === "percent") {
      const base = baselines.get(itemId);
      return base ? +(((price - base) / base) * 100).toFixed(3) : 0;
    }
    return price;
  };

  const out: NonNullable<ChartOption["series"]> = [];
  seriesData.forEach((s, i) => {
    if (!s.points || !s.points.length) return;
    const color = i === 0 ? c.accent : PALETTE[i % PALETTE.length];

    const markLines: Array<Record<string, unknown>> = [];
    if (single && mode === "price") {
      if (showBollinger && s.vwap && s.vwap > 0) {
        markLines.push({
          yAxis: s.vwap,
          name: `VWAP (${formatGP(s.vwap)})`,
          lineStyle: { color: "#b88cff", type: "dashed", width: 1.3 },
          label: {
            formatter: `VWAP ${formatGP(s.vwap)}`,
            color: "#b88cff",
            fontSize: 10,
            position: "insideStartBottom",
          },
        });
      }

      const lots = portfolioItems.filter((p) => p.item_id === s.item_id);
      if (lots.length > 0) {
        const totalQty = lots.reduce((acc, p) => acc + p.quantity, 0);
        const totalCost = lots.reduce((acc, p) => acc + p.quantity * p.buy_price_per_item, 0);
        const avgBuy = totalQty > 0 ? Math.round(totalCost / totalQty) : 0;
        if (avgBuy > 0) {
          const breakEven = avgBuy >= 50 ? Math.ceil(avgBuy / 0.98) : avgBuy;
          markLines.push({
            yAxis: avgBuy,
            name: "Avg Buy",
            lineStyle: { color: c.info, type: "dashed", width: 1.4 },
            label: {
              formatter: `Avg Buy ${formatGP(avgBuy)}`,
              color: c.info,
              fontSize: 10,
              position: "insideEndTop",
            },
          });
          markLines.push({
            yAxis: breakEven,
            name: "Break-Even (2% tax)",
            lineStyle: { color: c.warn, type: "dotted", width: 1.4 },
            label: {
              formatter: `Break-Even ${formatGP(breakEven)}`,
              color: c.warn,
              fontSize: 10,
              position: "insideEndBottom",
            },
          });
        }
      }

      const itemAlerts = alerts.filter(
        (a) =>
          a.item_id === s.item_id &&
          a.active &&
          (!a.metric || a.metric === "either" || a.metric === "high" || a.metric === "low")
      );
      for (const al of itemAlerts) {
        markLines.push({
          yAxis: al.threshold_price,
          name: `Alert ${al.condition} ${formatGP(al.threshold_price)}`,
          lineStyle: { color: c.down, type: "dashed", width: 1.2 },
          label: {
            formatter: `Alert ${al.condition} ${formatGP(al.threshold_price)}`,
            color: c.down,
            fontSize: 10,
            position: "insideStartTop",
          },
        });
      }
    }

    const useCandles = single && mode === "price" && chartStyle === "candles";
    if (useCandles) {
      let prevMid = s.points[0]?.average_price ?? 0;
      const candleData = s.points
        .filter((p) => p && p.timestamp && (p.high_price != null || p.low_price != null))
        .map((p) => {
          const hi = p.high_price ?? p.average_price ?? p.low_price ?? 0;
          const lo = p.low_price ?? p.average_price ?? p.high_price ?? 0;
          const top = Math.max(hi, lo);
          const bot = Math.min(hi, lo);
          const mid = p.average_price ?? (top + bot) / 2;
          const rising = mid >= prevMid;
          prevMid = mid;
          return [p.timestamp * 1000, rising ? bot : top, rising ? top : bot, bot, top];
        });

      out.push({
        name: "Bid-Ask Spread",
        type: "candlestick",
        xAxisIndex: 0,
        yAxisIndex: 0,
        barMaxWidth: 10,
        itemStyle: {
          color: c.up,
          color0: c.down,
          borderColor: c.up,
          borderColor0: c.down,
        },
        data: candleData,
      });

      out.push({
        name: `${s.name} (Mid)`,
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        lineStyle: { width: 1.3, color, opacity: 0.78 },
        itemStyle: { color },
        markLine: markLines.length
          ? ({ symbol: ["none", "none"], silent: true, data: markLines } as never)
          : undefined,
        data: s.points
          .filter((p) => p && p.timestamp)
          .map((p) => [p.timestamp * 1000, val(s.item_id, p.average_price)]),
      });
    } else {
      out.push({
        name: s.name,
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        smooth: 0.14,
        sampling: "lttb",
        lineStyle: { width: 2, color },
        itemStyle: { color },
        emphasis: { focus: "series" },
        areaStyle: single && mode === "price" ? { opacity: 0.11, color } : undefined,
        markLine: markLines.length
          ? ({ symbol: ["none", "none"], silent: true, data: markLines } as never)
          : undefined,
        data: s.points
          .filter((p) => p && p.timestamp)
          .map((p) => [p.timestamp * 1000, val(s.item_id, p.average_price)]),
      });
    }

    if (single && showHighLow && mode === "price" && !useCandles) {
      out.push({
        name: "Instant buy (high)",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        lineStyle: { width: 1, type: "dashed", color: c.up },
        itemStyle: { color: c.up },
        data: s.points.map((p) => [p.timestamp * 1000, p.high_price]),
      });
      out.push({
        name: "Instant sell (low)",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        lineStyle: { width: 1, type: "dashed", color: c.down },
        itemStyle: { color: c.down },
        data: s.points.map((p) => [p.timestamp * 1000, p.low_price]),
      });
    }

    if (single && showBollinger && mode === "price" && s.bollinger_bands?.length) {
      out.push({
        name: "Bollinger Upper (+2σ)",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        lineStyle: { width: 1.1, type: "dotted", color: c.info, opacity: 0.9 },
        itemStyle: { color: c.info },
        data: s.bollinger_bands.map((b) => [b.timestamp * 1000, b.upper]),
      });
      out.push({
        name: "Bollinger Lower (-2σ)",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        showSymbol: false,
        connectNulls: true,
        lineStyle: { width: 1.1, type: "dotted", color: c.info, opacity: 0.9 },
        itemStyle: { color: c.info },
        data: s.bollinger_bands.map((b) => [b.timestamp * 1000, b.lower]),
      });
    }

    if (single) {
      maKeys.forEach((key, j) => {
        const ma = s.moving_averages?.[key];
        if (!ma?.length) return;
        const maColor = ["#b88cff", c.info, c.warn, c.up][j % 4];
        out.push({
          name: `MA ${key}`,
          type: "line",
          xAxisIndex: 0,
          yAxisIndex: 0,
          showSymbol: false,
          lineStyle: { width: 1.4, color: maColor, opacity: 0.9 },
          itemStyle: { color: maColor },
          data: ma.map((p) => [p.timestamp * 1000, mode === "percent" ? val(s.item_id, p.value) : p.value]),
        });
      });
    }
  });

  if (hasSub && seriesData[0]) {
    const s0 = seriesData[0];
    if (subMode === "volume") {
      let prev = s0.points[0]?.average_price ?? 0;
      out.push({
        name: "Volume",
        type: "bar",
        xAxisIndex: 1,
        yAxisIndex: 1,
        barMaxWidth: 8,
        data: s0.points.map((p) => {
          const cur = p.average_price ?? prev;
          const up = cur >= prev;
          prev = cur;
          return {
            value: [p.timestamp * 1000, p.volume || 0],
            itemStyle: { color: up ? c.up : c.down, opacity: 0.68 },
          };
        }),
      });
    } else if (subMode === "rsi" && s0.rsi_14) {
      out.push({
        name: "RSI (14)",
        type: "line",
        xAxisIndex: 1,
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { width: 1.6, color: c.accent },
        itemStyle: { color: c.accent },
        markLine: {
          symbol: ["none", "none"],
          silent: true,
          data: [
            { yAxis: 70, lineStyle: { color: c.down, type: "dashed", width: 1 }, label: { formatter: "70", color: c.down, fontSize: 10 } },
            { yAxis: 30, lineStyle: { color: c.up, type: "dashed", width: 1 }, label: { formatter: "30", color: c.up, fontSize: 10 } },
          ],
        },
        markArea: {
          silent: true,
          itemStyle: { color: c.fgDim, opacity: 0.06 },
          data: [[{ yAxis: 30 }, { yAxis: 70 }]],
        },
        data: s0.rsi_14.map((pt) => [pt.timestamp * 1000, pt.value]),
      });
    } else if (subMode === "spread" && s0.net_spread) {
      out.push({
        name: "Net Spread (2% Tax)",
        type: "bar",
        xAxisIndex: 1,
        yAxisIndex: 1,
        barMaxWidth: 8,
        data: s0.net_spread.map((pt) => ({
          value: [pt.timestamp * 1000, pt.net],
          itemStyle: { color: pt.net >= 0 ? c.up : c.down, opacity: 0.72 },
        })),
      });
    }
  }

  const isSubDay = seriesData.some((s) => {
    if (!s.points || s.points.length < 2) return false;
    return s.points[s.points.length - 1].timestamp - s.points[0].timestamp <= 36 * 3600;
  });

  const formatXAxis = (value: number) => {
    const d = new Date(value);
    if (isSubDay) {
      return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });
    }
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const grids: NonNullable<ChartOption["grid"]> = hasSub
    ? [
        { left: 78, right: 20, top: 24, height: "54%" },
        { left: 78, right: 20, top: "68%", height: "19%" },
      ]
    : [{ left: 78, right: 20, top: 24, bottom: 52 }];

  const xAxes: NonNullable<ChartOption["xAxis"]> = hasSub
    ? [
        {
          type: "time",
          gridIndex: 0,
          axisLine: { lineStyle: { color: c.grid } },
          axisLabel: { show: false },
          splitLine: { show: false },
        },
        {
          type: "time",
          gridIndex: 1,
          axisLine: { lineStyle: { color: c.grid } },
          axisLabel: { color: c.fgDim, hideOverlap: true, formatter: formatXAxis },
          splitLine: { show: false },
        },
      ]
    : [
        {
          type: "time",
          gridIndex: 0,
          axisLine: { lineStyle: { color: c.grid } },
          axisLabel: { color: c.fgDim, hideOverlap: true, formatter: formatXAxis },
          splitLine: { show: false },
        },
      ];

  const yAxes: NonNullable<ChartOption["yAxis"]> = [
    {
      type: "value",
      gridIndex: 0,
      scale: true,
      axisLabel: {
        color: c.fgDim,
        formatter: (v: number) => (mode === "percent" ? `${v > 0 ? "+" : ""}${v}%` : formatGP(v)),
      },
      splitLine: { lineStyle: { color: c.grid } },
    },
  ];

  if (hasSub) {
    yAxes.push({
      type: "value",
      gridIndex: 1,
      min: subMode === "rsi" ? 0 : undefined,
      max: subMode === "rsi" ? 100 : undefined,
      splitNumber: 2,
      name: subMode === "volume" ? "Vol" : subMode === "rsi" ? "RSI" : "Net Margin",
      nameTextStyle: { color: c.fgDim, fontSize: 10, padding: [0, 0, 0, 6] },
      axisLabel: {
        color: c.fgDim,
        fontSize: 10,
        formatter: (v: number) => (subMode === "rsi" ? String(Math.round(v)) : formatGP(v)),
      },
      splitLine: { lineStyle: { color: c.grid, opacity: 0.6 } },
    });
  }

  return {
    backgroundColor: "transparent",
    animation: false,
    textStyle: { color: c.fg },
    legend: { show: false },
    grid: grids,
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      trigger: "axis",
      backgroundColor: c.card,
      borderColor: c.grid,
      textStyle: { color: c.fg, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        if (!list.length) return "";
        const first = list[0] as { value: [number, number] };
        let html = `<b>${formatDateTime(first.value[0] / 1000)}</b><br/>`;
        for (const item of list) {
          const p = item as { value: number[]; seriesName: string; marker: string; seriesType?: string };
          if (p.seriesName === "Bid-Ask Spread" && Array.isArray(p.value) && p.value.length >= 5) {
            const lo = Number(p.value[3]);
            const hi = Number(p.value[4]);
            const spread = hi - lo;
            html += `${p.marker} Instant Buy: <b>${formatGPExact(hi)}</b><br/>`;
            html += `${p.marker} Instant Sell: <b>${formatGPExact(lo)}</b><br/>`;
            html += `<span style="opacity:0.8">Gross Spread: <b>${formatGPExact(spread)}</b></span><br/>`;
            continue;
          }
          if (p.value[1] == null) continue;
          const v = p.value[1];
          const text =
            p.seriesName === "Volume"
              ? `${Math.round(v).toLocaleString()} traded`
              : p.seriesName === "RSI (14)"
              ? v.toFixed(1)
              : p.seriesName.startsWith("Net Spread")
              ? `${v >= 0 ? "+" : ""}${formatGPExact(v)}`
              : mode === "percent" && !p.seriesName.startsWith("Instant") && !p.seriesName.startsWith("Bollinger")
              ? formatPct(v)
              : formatGPExact(v);
          html += `${p.marker} ${p.seriesName}: <b>${text}</b><br/>`;
        }
        return html;
      },
    },
    xAxis: xAxes,
    yAxis: yAxes,
    dataZoom: [
      { type: "inside", xAxisIndex: hasSub ? [0, 1] : [0], filterMode: "none" },
      {
        type: "slider",
        xAxisIndex: hasSub ? [0, 1] : [0],
        height: 18,
        bottom: 6,
        left: 78,
        right: 20,
        showDetail: false,
        borderColor: c.grid,
        backgroundColor: c.bgSoft,
        fillerColor: "rgba(128, 128, 128, 0.16)",
        handleStyle: { color: c.accent },
        textStyle: { color: c.fgDim },
      },
    ],
    series: out,
  };
}
