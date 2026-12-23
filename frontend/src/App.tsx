import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import {
  useStatus,
  useSettings,
  useTracked,
  usePrices,
  useStats,
  useTrend,
  useTrackItem,
  useUntrackItem,
  useFavoriteItem,
  useSetGroup,
  useDeleteGroup,
  useCollectNow,
  useAlerts,
  useAlertEvents,
  usePortfolio,
  useGeSlots,
  useUpsertGeSlot,
} from "./hooks";
import { useEventStream } from "./lib/useEventStream";
import { useActiveGeAccount } from "./lib/account";
import { readStorage, writeStorage } from "./lib/storage";
import { formatDurationSeconds, formatGP, formatPct } from "./lib/format";
import Header from "./components/Header";
import CommandPalette from "./components/CommandPalette";
import SettingsPanel from "./components/SettingsPanel";
import AlertsManagerModal from "./components/AlertsManagerModal";
import AlertModal from "./components/AlertModal";
import type { ItemAlertTarget } from "./components/AlertModal";
import GroupModal from "./components/GroupModal";
import StatsPanel from "./components/StatsPanel";
import TopMovers from "./components/TopMovers";
import TrackedList from "./components/TrackedList";
import ToastContainer from "./components/ToastContainer";
import Icon from "./components/Icons";
import { ToastProvider, useToast } from "./context/ToastContext";
import type {
  ChartMode,
  ChartRange,
  ChartStyle,
  SearchResult,
  SubChartMode,
  TrackedItem,
  WorkspaceTab,
} from "./types";

const PriceChart = lazy(() => import("./components/PriceChart"));
const ScannerView = lazy(() => import("./components/ScannerView"));
const MarketRadarView = lazy(() => import("./components/MarketRadarView"));
const PortfolioView = lazy(() => import("./components/PortfolioView"));
const RecipesView = lazy(() => import("./components/RecipesView"));

const RANGES: ChartRange[] = ["1h", "6h", "24h", "7d", "14d", "30d", "90d", "6m", "1y"];
const MA_OPTIONS = ["1h", "6h", "24h", "7d"];
const TAB_ORDER: WorkspaceTab[] = ["dashboard", "scanner", "radar", "portfolio", "recipes"];

function AppInner() {
  const qc = useQueryClient();
  const { data: status, error: statusError } = useStatus();
  const { data: settings } = useSettings();
  const { data: trackedData = [] } = useTracked();
  const { data: alertsData = [] } = useAlerts();
  const { data: alertEventsData } = useAlertEvents();
  const [activeAccount] = useActiveGeAccount();
  const { data: portfolioData } = usePortfolio();
  const { data: geSlotsData = [] } = useGeSlots(activeAccount);
  const upsertSlot = useUpsertGeSlot();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() =>
    readStorage<WorkspaceTab>("activeTab", "dashboard")
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(() =>
    readStorage<string>("selectedCategory", "__ALL__")
  );
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    readStorage<string[]>("customCategories", [])
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [focusedId, setFocusedId] = useState<number | null>(null);
  const [viewedUntracked, setViewedUntracked] = useState<{ item_id: number; name: string } | null>(null);

  const [range, setRange] = useState<ChartRange>("24h");
  const [mode, setMode] = useState<ChartMode>("price");
  const [chartStyle, setChartStyle] = useState<ChartStyle>(() =>
    readStorage<ChartStyle>("chartStyle", "line")
  );
  const [subMode, setSubMode] = useState<SubChartMode>(() =>
    readStorage<SubChartMode>("chartSubMode", "volume")
  );
  const [maKeys, setMaKeys] = useState<string[]>(() =>
    readStorage<string[]>("maKeys", [])
  );
  const [showHighLow, setShowHighLow] = useState<boolean>(() =>
    readStorage<boolean>("showHighLow", false)
  );
  const [showBollinger, setShowBollinger] = useState<boolean>(() =>
    readStorage<boolean>("showBollinger", false)
  );

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [quickAlertTarget, setQuickAlertTarget] = useState<ItemAlertTarget | null>(null);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [nowTick, setNowTick] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => writeStorage("activeTab", activeTab), [activeTab]);
  useEffect(() => writeStorage("selectedCategory", selectedCategory), [selectedCategory]);
  useEffect(() => writeStorage("customCategories", customCategories), [customCategories]);
  useEffect(() => writeStorage("chartStyle", chartStyle), [chartStyle]);
  useEffect(() => writeStorage("chartSubMode", subMode), [subMode]);
  useEffect(() => writeStorage("maKeys", maKeys), [maKeys]);
  useEffect(() => writeStorage("showHighLow", showHighLow), [showHighLow]);
  useEffect(() => writeStorage("showBollinger", showBollinger), [showBollinger]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  const handleAlertStream = useCallback(
    (title: string, message: string, kind: "alert" | "slot") => {
      toast[kind === "slot" ? "success" : "info"](`${title}: ${message}`);
    },
    [toast]
  );

  const streamStatus = useEventStream({
    soundEnabled: settings?.sound_alerts === "true",
    onAlertEvent: handleAlertStream,
  });

  const themeName = settings?.theme ?? readStorage<string>("theme", "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = themeName;
    writeStorage("theme", themeName);
  }, [themeName]);

  useEffect(() => {
    if (settings && RANGES.includes(settings.default_chart_range as ChartRange)) {
      setRange(settings.default_chart_range as ChartRange);
    }
  }, [settings?.default_chart_range]);

  const allCategories = useMemo(() => {
    const fromData = Array.from(new Set(trackedData.map((t) => t.group_name || "Default")));
    return Array.from(new Set(["Default", ...fromData, ...customCategories])).sort((a, b) => {
      if (a === "Default") return -1;
      if (b === "Default") return 1;
      return a.localeCompare(b);
    });
  }, [trackedData, customCategories]);

  const activeCategoryItems = useMemo(() => {
    if (selectedCategory === "__ALL__") return trackedData;
    return trackedData.filter((t) => (t.group_name || "Default") === selectedCategory);
  }, [trackedData, selectedCategory]);

  useEffect(() => {
    if (!activeCategoryItems.length) {
      if (viewedUntracked) setFocusedId(viewedUntracked.item_id);
      return;
    }
    setSelectedIds((prev) => {
      const ids = new Set(activeCategoryItems.map((t) => t.item_id));
      const kept = new Set([...prev].filter((id) => ids.has(id)));
      if (kept.size > 0) return kept;
      const initial = new Set<number>();
      for (const item of activeCategoryItems.slice(0, 1)) {
        initial.add(item.item_id);
      }
      return initial;
    });
    setFocusedId((f) => {
      if (viewedUntracked && viewedUntracked.item_id === f) return f;
      if (f && activeCategoryItems.some((t) => t.item_id === f)) return f;
      return activeCategoryItems[0]?.item_id ?? null;
    });
  }, [activeCategoryItems, viewedUntracked]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === "/" && !typing) {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const idx = parseInt(e.key, 10);
        if (idx >= 1 && idx <= TAB_ORDER.length) {
          setActiveTab(TAB_ORDER[idx - 1]);
          return;
        }
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setSettingsOpen(false);
        setAlertsOpen(false);
        setQuickAlertTarget(null);
        setCreateCategoryOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const chartIds = useMemo(() => {
    if (viewedUntracked && focusedId === viewedUntracked.item_id) {
      return [viewedUntracked.item_id];
    }
    return activeCategoryItems.filter((t) => selectedIds.has(t.item_id)).map((t) => t.item_id);
  }, [activeCategoryItems, selectedIds, focusedId, viewedUntracked]);

  const { data: series = [], error: seriesError } = usePrices(chartIds, range, maKeys);
  const { data: stats = null } = useStats(focusedId);
  const { data: trend = null } = useTrend(focusedId);

  const trackMutation = useTrackItem();
  const untrackMutation = useUntrackItem();
  const favoriteMutation = useFavoriteItem();
  const setGroupMutation = useSetGroup();
  const deleteGroupMutation = useDeleteGroup();
  const collectMutation = useCollectNow();

  const trackedIdSet = useMemo(
    () => new Set(trackedData.map((t) => t.item_id)),
    [trackedData]
  );

  const handleTrack = (item: { item_id: number; name?: string }) => {
    trackMutation.mutate(item.item_id, {
      onSuccess: () => {
        const targetGroup = selectedCategory !== "__ALL__" ? selectedCategory : "Default";
        if (targetGroup !== "Default") {
          setGroupMutation.mutate({ id: item.item_id, group: targetGroup });
        }
        setSelectedIds(new Set([item.item_id]));
        setFocusedId(item.item_id);
        if (viewedUntracked?.item_id === item.item_id) setViewedUntracked(null);
        toast.success(`Tracking ${item.name || `Item ${item.item_id}`}`);
      },
      onError: (err) => toast.error(`Could not track item: ${err.message}`),
    });
  };

  const handleRemove = (id: number) => {
    const item = trackedData.find((t) => t.item_id === id);
    untrackMutation.mutate(id, {
      onSuccess: () => {
        setSelectedIds((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
        if (focusedId === id) {
          const remaining = activeCategoryItems.filter((t) => t.item_id !== id);
          setFocusedId(remaining[0]?.item_id ?? null);
        }
        toast.info(`Removed ${item?.name || `Item ${id}`}`);
      },
      onError: (err) => toast.error(`Could not untrack: ${err.message}`),
    });
  };

  const handleSendToSlot = (itemId: number, name: string, price: number, limit?: number | null) => {
    const emptySlot = geSlotsData.find((s) => s.empty);
    const slotIndex = emptySlot ? emptySlot.slot_index : 1;
    upsertSlot.mutate(
      {
        slot_index: slotIndex,
        item_id: itemId,
        offer_type: "buy",
        target_price: Math.max(1, Math.round(price)),
        quantity: limit && limit > 0 ? limit : 1,
        reset_timer: true,
        account_name: activeAccount,
      },
      {
        onSuccess: () => toast.success(`Assigned ${name} to [${activeAccount}] Slot #${slotIndex}`),
        onError: (err) => toast.error(`Failed to assign slot: ${err.message}`),
      }
    );
  };

  const handleInspectItem = (itemId: number, name: string) => {
    if (!trackedIdSet.has(itemId)) {
      setViewedUntracked({ item_id: itemId, name });
    } else {
      setViewedUntracked(null);
      setSelectedIds(new Set([itemId]));
    }
    setFocusedId(itemId);
    setActiveTab("dashboard");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSwitchTheme = async (theme: string) => {
    document.documentElement.dataset.theme = theme;
    writeStorage("theme", theme);
    try {
      await api.updateSettings({ theme });
      qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success(`Theme switched to ${theme}`);
    } catch (err: unknown) {
      toast.error(`Failed to save theme: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDeleteCategory = (categoryName: string) => {
    if (categoryName === "Default" || categoryName === "__ALL__") return;
    deleteGroupMutation.mutate(categoryName, {
      onSuccess: () => {
        setCustomCategories((prev) => prev.filter((c) => c !== categoryName));
        if (selectedCategory === categoryName) setSelectedCategory("__ALL__");
        toast.info(`Deleted group "${categoryName}". Items moved to Default.`);
      },
    });
  };

  const focusedTracked = trackedData.find((t) => t.item_id === focusedId) || null;
  const focusedName =
    (focusedId === viewedUntracked?.item_id ? viewedUntracked.name : null) ||
    focusedTracked?.name ||
    null;

  const single = chartIds.length === 1;
  const showTooltips = settings?.show_item_tooltips !== "false";
  const activeAlertsCount = alertsData.filter((a) => a.active).length;
  const unreadAlertsCount = alertEventsData?.unread_count ?? 0;
  const activeGeSlotsCount = geSlotsData.filter((s) => !s.empty).length;
  const portfolioActiveCount = (portfolioData?.items.length || 0) + activeGeSlotsCount;

  const kpiStats = useMemo(() => {
    let bestFlip: TrackedItem | null = activeCategoryItems[0] || null;
    let total4hPotential = 0;
    let profitableCount = 0;

    for (const item of activeCategoryItems) {
      const lp =
        item.limit_profit_4h ??
        (item.net_profit && item.buy_limit ? item.net_profit * item.buy_limit : 0);
      if ((item.net_profit ?? 0) > 0) profitableCount += 1;
      if (lp > 0) total4hPotential += lp;
      const curBest =
        bestFlip?.limit_profit_4h ??
        (bestFlip?.net_profit && bestFlip?.buy_limit ? bestFlip.net_profit * bestFlip.buy_limit : -Infinity);
      if (lp > curBest) bestFlip = item;
    }

    let nextResetSec: number | null = null;
    let slotsCapital = 0;
    for (const s of geSlotsData) {
      if (s.empty) continue;
      slotsCapital += (s.target_price || 0) * (s.quantity || 0);
      if (s.limit_reset_at) {
        const rem = Math.max(0, s.limit_reset_at - nowTick);
        if (nextResetSec === null || rem < nextResetSec) nextResetSec = rem;
      }
    }

    return { bestFlip, total4hPotential, profitableCount, nextResetSec, slotsCapital };
  }, [activeCategoryItems, geSlotsData, nowTick]);

  const netPortfolioVal = portfolioData?.net_liquidation_value ?? portfolioData?.current_value ?? 0;
  const netPortfolioPL = portfolioData?.net_unrealized_profit ?? portfolioData?.unrealized_profit ?? 0;
  const realizedPL = portfolioData?.realized_profit ?? 0;

  let banner: string | null = null;
  if (statusError) banner = "Backend unreachable. Ensure the FastAPI server is running on port 8000.";
  else if (status && !status.api_online) banner = "Wiki API temporarily unavailable. Displaying cached local data.";
  else if (seriesError) banner = `Failed to load chart data: ${seriesError.message}`;

  const lazyFallback = (
    <div className="card chart-loading-fallback" style={{ minHeight: "220px" }}>
      Loading...
    </div>
  );

  return (
    <div className="app-shell">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        trackedCount={trackedData.length}
        portfolioActiveCount={portfolioActiveCount}
        status={status || null}
        streamStatus={streamStatus}
        unreadAlertsCount={unreadAlertsCount}
        activeAlertsCount={activeAlertsCount}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenAlerts={() => setAlertsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onCollectNow={() =>
          collectMutation.mutate(undefined, {
            onSuccess: () => toast.info("Triggered price sync cycle"),
            onError: (err) => toast.error(`Sync failed: ${err.message}`),
          })
        }
      />

      <main className="app-body">
        {banner && <div className="banner">{banner}</div>}

        <section className="telemetry-strip" aria-label="Key market metrics">
          <div
            className="kpi-card clickable"
            onClick={() =>
              kpiStats.bestFlip
                ? handleInspectItem(kpiStats.bestFlip.item_id, kpiStats.bestFlip.name)
                : setActiveTab("scanner")
            }
          >
            <span className="kpi-label">Best Watchlist Flip (4h)</span>
            <div className="kpi-value up">
              {kpiStats.bestFlip && (kpiStats.bestFlip.limit_profit_4h || kpiStats.bestFlip.net_profit)
                ? `+${formatGP(kpiStats.bestFlip.limit_profit_4h || kpiStats.bestFlip.net_profit)} gp`
                : "Open Scanner"}
            </div>
            <span className="kpi-sub">
              {kpiStats.bestFlip ? kpiStats.bestFlip.name : "Find liquid spreads"}
            </span>
          </div>

          <div className="kpi-card clickable" onClick={() => setActiveTab("scanner")}>
            <span className="kpi-label">Group 4h Capacity</span>
            <div className="kpi-value gold">
              {kpiStats.total4hPotential > 0 ? `+${formatGP(kpiStats.total4hPotential)} gp` : "—"}
            </div>
            <span className="kpi-sub">
              {kpiStats.profitableCount} profitable items (2% tax adj)
            </span>
          </div>

          <div className="kpi-card clickable" onClick={() => setActiveTab("portfolio")}>
            <span className="kpi-label">8 GE Slots Capital</span>
            <div className="kpi-value">
              {kpiStats.slotsCapital > 0 ? `${formatGP(kpiStats.slotsCapital)} gp` : `${activeGeSlotsCount} / 8`}
            </div>
            <span className={`kpi-sub ${kpiStats.nextResetSec === 0 ? "up" : ""}`}>
              {activeGeSlotsCount > 0 && kpiStats.nextResetSec !== null
                ? `${activeGeSlotsCount}/8 active · next ${formatDurationSeconds(kpiStats.nextResetSec)}`
                : "All 8 slots idle"}
            </span>
          </div>

          <div className="kpi-card clickable" onClick={() => setActiveTab("portfolio")}>
            <span className="kpi-label">Net Portfolio Value</span>
            <div className="kpi-value">{formatGP(netPortfolioVal)} gp</div>
            <span className={`kpi-sub ${netPortfolioPL > 0 ? "up" : netPortfolioPL < 0 ? "down" : ""}`}>
              Unrealized {netPortfolioPL >= 0 ? "+" : ""}{formatGP(netPortfolioPL)} gp
            </span>
          </div>

          <div className="kpi-card clickable" onClick={() => setActiveTab("portfolio")}>
            <span className="kpi-label">Realized Profit</span>
            <div className={`kpi-value ${realizedPL > 0 ? "up" : realizedPL < 0 ? "down" : ""}`}>
              {realizedPL >= 0 ? "+" : ""}{formatGP(realizedPL)} gp
            </div>
            <span className="kpi-sub">
              {portfolioData?.realized_count ?? 0} closed flips
              {kpiStats.bestFlip?.change_24h != null
                ? ` · Top ${formatPct(kpiStats.bestFlip.change_24h)}`
                : ""}
            </span>
          </div>
        </section>

        {activeTab === "dashboard" && (
          <>
            <div className="category-bar">
              <div className="category-tabs">
                <button
                  type="button"
                  className={`category-tab ${selectedCategory === "__ALL__" ? "active" : ""}`}
                  onClick={() => setSelectedCategory("__ALL__")}
                >
                  All Items <span className="cat-count">{trackedData.length}</span>
                </button>
                {allCategories.map((cat) => {
                  const count = trackedData.filter((t) => (t.group_name || "Default") === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`category-tab ${selectedCategory === cat ? "active" : ""}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat} <span className="cat-count">{count}</span>
                      {cat !== "Default" && (
                        <span
                          className="cat-delete-btn"
                          title={`Delete group "${cat}"`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCategory(cat);
                          }}
                        >
                          <Icon name="close" size={11} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn btn-ghost category-add-btn"
                onClick={() => setCreateCategoryOpen(true)}
              >
                <Icon name="plus" size={12} /> New Group
              </button>
            </div>

            <div className="main-grid">
              <div className="main-col">
                <section className="card chart-card">
                  {viewedUntracked && (
                    <div className="chart-preview-banner">
                      <span>
                        Previewing <strong>{viewedUntracked.name}</strong> (not on watchlist)
                      </span>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleTrack(viewedUntracked)}
                        >
                          <Icon name="plus" size={12} /> Track
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setViewedUntracked(null);
                            setFocusedId(activeCategoryItems[0]?.item_id ?? null);
                          }}
                        >
                          Exit
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="chart-controls">
                    <div className="seg">
                      {RANGES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={`seg-btn ${range === r ? "active" : ""}`}
                          onClick={() => setRange(r)}
                        >
                          {r.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    <div className="seg">
                      <button
                        type="button"
                        className={`seg-btn ${mode === "price" ? "active" : ""}`}
                        onClick={() => setMode("price")}
                      >
                        Price
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${mode === "percent" ? "active" : ""}`}
                        onClick={() => setMode("percent")}
                      >
                        % Change
                      </button>
                    </div>

                    <div className="seg" title="Chart style (single item, price mode)">
                      <button
                        type="button"
                        className={`seg-btn ${chartStyle === "line" ? "active" : ""}`}
                        onClick={() => setChartStyle("line")}
                        style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                      >
                        <Icon name="chart" size={12} /> Line
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${chartStyle === "candles" ? "active" : ""}`}
                        disabled={!single || mode !== "price"}
                        onClick={() => setChartStyle("candles")}
                        style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
                      >
                        <Icon name="candles" size={12} /> Spread Bars
                      </button>
                    </div>

                    <div className="seg" title="Synchronized indicator sub-pane (single item)">
                      {(
                        [
                          ["none", "No Pane"],
                          ["volume", "Vol"],
                          ["rsi", "RSI 14"],
                          ["spread", "Spread"],
                        ] as [SubChartMode, string][]
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          className={`seg-btn ${subMode === m ? "active" : ""}`}
                          disabled={!single && m !== "none"}
                          onClick={() => setSubMode(m)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="chart-toggles">
                      <label className={single && mode === "price" ? "" : "disabled"}>
                        <input
                          type="checkbox"
                          checked={showHighLow}
                          disabled={!single || mode !== "price"}
                          onChange={(e) => setShowHighLow(e.target.checked)}
                        />
                        Buy/Sell
                      </label>
                      <label className={single && mode === "price" ? "" : "disabled"}>
                        <input
                          type="checkbox"
                          checked={showBollinger}
                          disabled={!single || mode !== "price"}
                          onChange={(e) => setShowBollinger(e.target.checked)}
                        />
                        ±2σ &amp; VWAP
                      </label>
                      {MA_OPTIONS.map((k) => (
                        <label key={k} className={single ? "" : "disabled"}>
                          <input
                            type="checkbox"
                            checked={maKeys.includes(k)}
                            disabled={!single}
                            onChange={(e) =>
                              setMaKeys((keys) =>
                                e.target.checked ? [...keys, k] : keys.filter((x) => x !== k)
                              )
                            }
                          />
                          MA {k}
                        </label>
                      ))}
                    </div>

                    {focusedId && (
                      <span className="export-links">
                        <a href={api.exportUrl(focusedId, "csv", range)} download>
                          <Icon name="download" size={12} /> CSV
                        </a>
                        <a href={api.exportUrl(focusedId, "json", range)} download>
                          <Icon name="download" size={12} /> JSON
                        </a>
                      </span>
                    )}
                  </div>

                  <Suspense
                    fallback={
                      <div className="chart-canvas chart-loading-fallback">
                        Loading chart...
                      </div>
                    }
                  >
                    <PriceChart
                      series={series}
                      mode={mode}
                      chartStyle={chartStyle}
                      subMode={single ? subMode : "none"}
                      showHighLow={showHighLow && single}
                      showBollinger={showBollinger && single}
                      maKeys={single ? maKeys : []}
                      themeName={themeName}
                      alerts={alertsData}
                      portfolioItems={portfolioData?.items || []}
                      onToggleItem={(id) =>
                        setSelectedIds((s) => {
                          const n = new Set(s);
                          n.delete(id);
                          return n;
                        })
                      }
                      onFocusItem={(id) => {
                        setViewedUntracked(null);
                        setFocusedId(id);
                      }}
                    />
                  </Suspense>
                </section>

                <TrackedList
                  items={activeCategoryItems}
                  allGroups={allCategories}
                  activeCategory={selectedCategory}
                  selectedIds={selectedIds}
                  focusedId={focusedId}
                  showTooltips={showTooltips}
                  onToggleChart={(id) =>
                    setSelectedIds((s) => {
                      const n = new Set(s);
                      n.has(id) ? n.delete(id) : n.add(id);
                      return n;
                    })
                  }
                  onFocus={(id) => {
                    setViewedUntracked(null);
                    setFocusedId(id);
                  }}
                  onFavorite={(id, fav) => favoriteMutation.mutate({ id, fav })}
                  onRemove={handleRemove}
                  onSetGroup={(id, group) =>
                    setGroupMutation.mutate(
                      { id, group },
                      {
                        onSuccess: () => {
                          if (!customCategories.includes(group)) {
                            setCustomCategories((prev) => [...prev, group]);
                          }
                        },
                      }
                    )
                  }
                  onSendToSlot={(item) =>
                    handleSendToSlot(
                      item.item_id,
                      item.name,
                      item.sell_price || item.current_price || 1,
                      item.buy_limit
                    )
                  }
                  onTrack={handleTrack}
                />
              </div>

              <div className="side-col">
                <StatsPanel
                  name={focusedName}
                  itemId={focusedId}
                  isTracked={focusedId ? trackedIdSet.has(focusedId) : false}
                  stats={stats}
                  trend={trend}
                  onTrack={handleTrack}
                  onSendToSlot={(id, n, price) =>
                    handleSendToSlot(
                      id,
                      n,
                      focusedTracked?.sell_price || price,
                      focusedTracked?.buy_limit
                    )
                  }
                  onOpenAlert={(id, n) =>
                    setQuickAlertTarget({
                      item_id: id,
                      name: n,
                      icon_url: focusedTracked?.icon_url,
                      current_price: stats?.current_price,
                      buy_price: focusedTracked?.buy_price,
                      sell_price: focusedTracked?.sell_price,
                    })
                  }
                />
                <TopMovers onSelect={handleInspectItem} />
              </div>
            </div>
          </>
        )}

        {activeTab === "scanner" && (
          <Suspense fallback={lazyFallback}>
            <ScannerView
              trackedIds={trackedIdSet}
              showTooltips={showTooltips}
              onInspectItem={handleInspectItem}
            />
          </Suspense>
        )}

        {activeTab === "radar" && (
          <Suspense fallback={lazyFallback}>
            <MarketRadarView trackedIds={trackedIdSet} onInspectItem={handleInspectItem} />
          </Suspense>
        )}

        {activeTab === "portfolio" && (
          <Suspense fallback={lazyFallback}>
            <PortfolioView themeName={themeName} onInspectItem={handleInspectItem} />
          </Suspense>
        )}

        {activeTab === "recipes" && (
          <Suspense fallback={lazyFallback}>
            <RecipesView onInspectItem={handleInspectItem} />
          </Suspense>
        )}
      </main>

      <footer className="footer">
        Price data © RuneScape Wiki real-time prices · Created by{" "}
        <a href="https://github.com/dave-debugs" target="_blank" rel="noopener noreferrer">
          dave-debugs
        </a>{" "}
        · Not affiliated with Jagex
      </footer>

      <CommandPalette
        open={paletteOpen}
        trackedIds={trackedIdSet}
        onClose={() => setPaletteOpen(false)}
        onInspectItem={(it) => handleInspectItem(it.item_id, it.name)}
        onTrackItem={handleTrack}
        onSendToSlot={(it: SearchResult) =>
          handleSendToSlot(it.item_id, it.name, it.sell_price || it.current_price || 1, it.buy_limit)
        }
        onNavigateTab={setActiveTab}
        onCollectNow={() =>
          collectMutation.mutate(undefined, {
            onSuccess: () => toast.info("Triggered price sync cycle"),
          })
        }
        onOpenAlerts={() => setAlertsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSwitchTheme={handleSwitchTheme}
      />

      <SettingsPanel
        open={settingsOpen}
        status={status || null}
        onClose={() => setSettingsOpen(false)}
        onSaved={() => {
          qc.invalidateQueries({ queryKey: ["settings"] });
          toast.success("Settings saved");
        }}
      />

      <AlertsManagerModal open={alertsOpen} onClose={() => setAlertsOpen(false)} />
      <AlertModal target={quickAlertTarget} onClose={() => setQuickAlertTarget(null)} />

      <GroupModal
        open={createCategoryOpen}
        onClose={() => setCreateCategoryOpen(false)}
        onSave={(_, categoryName) => {
          const clean = categoryName.trim();
          if (clean) {
            if (!customCategories.includes(clean)) {
              setCustomCategories((prev) => [...prev, clean]);
            }
            setSelectedCategory(clean);
          }
        }}
      />

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}
