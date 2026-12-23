import { useEffect, useMemo, useState } from "react";
import {
  useFlipScanner,
  useAlchScanner,
  useRecipeScanner,
  useDecantScanner,
  useShopRunsScanner,
  useMachineScanner,
  useTrackItem,
  useCreateRecipe,
  useGeSlots,
  useUpsertGeSlot,
} from "../hooks";
import { formatDurationSeconds, formatGP, formatGPExact, formatPct, parseGPInput } from "../lib/format";
import { useActiveGeAccount } from "../lib/account";
import { readStorage, writeStorage } from "../lib/storage";
import ItemTooltip from "./ItemTooltip";
import DealBadge from "./DealBadge";
import CopyGpButton from "./CopyGpButton";
import Icon from "./Icons";
import { useToast } from "../context/ToastContext";
import type {
  FlipScannerItem,
  AlchScannerItem,
  ArbitrageRecipeItem,
  DecantScannerItem,
  InventionMachineItem,
  MachineKey,
  ShopRunItem,
} from "../types";

interface Props {
  trackedIds: Set<number>;
  onInspectItem: (itemId: number, name: string) => void;
  showTooltips?: boolean;
}

type ScannerTab = "flips" | "decant" | "machines" | "shops" | "recipes";
type MachineViewMode = "manual_alch" | MachineKey;

const BUDGET_PRESETS: { label: string; value: number | null }[] = [
  { label: "Any Budget", value: null },
  { label: "≤ 100K gp", value: 100_000 },
  { label: "≤ 1M gp", value: 1_000_000 },
  { label: "≤ 10M gp", value: 10_000_000 },
  { label: "≤ 100M gp", value: 100_000_000 },
  { label: "≤ 500M gp", value: 500_000_000 },
];

const SHOP_CATEGORIES = [
  "all",
  "Rune Shops",
  "Slayer & Combat",
  "Herblore & Crafting",
  "Food & Farming",
];

function utcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function secondsToNextUtcReset(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  return Math.max(0, Math.floor((next - now.getTime()) / 1000));
}

export default function ScannerView({ trackedIds, onInspectItem, showTooltips = true }: Props) {
  const { addToast } = useToast();
  const [activeAccount] = useActiveGeAccount();

  const [subTab, setSubTab] = useState<ScannerTab>("flips");
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [minVolume, setMinVolume] = useState<number>(50);
  const [membersFilter, setMembersFilter] = useState<boolean | null>(null);
  const [sortBy, setSortBy] = useState<string>("deal_score");
  const [searchFilter, setSearchFilter] = useState<string>("");

  const [execMode, setExecMode] = useState<"patient" | "instant">("patient");
  const [decantTarget, setDecantTarget] = useState<"all" | "vial4" | "flask6">("all");
  const [machineMode, setMachineMode] = useState<MachineViewMode>("plank");
  const [shopCategory, setShopCategory] = useState<string>("all");
  const [shopExecMode, setShopExecMode] = useState<"instant" | "patient">("instant");

  const [todayKey, setTodayKey] = useState<string>(utcDayKey);
  const [resetSecs, setResetSecs] = useState<number>(secondsToNextUtcReset);
  const [completedShops, setCompletedShops] = useState<string[]>(() => {
    const saved = readStorage<{ day: string; ids: string[] }>("shopRunsDone", { day: "", ids: [] });
    return saved.day === utcDayKey() ? saved.ids : [];
  });

  const [calcItemId, setCalcItemId] = useState<number | null>(null);
  const [calcLimit, setCalcLimit] = useState<number | null>(null);
  const [calcName, setCalcName] = useState<string>("Custom Flip");
  const [calcBuyRaw, setCalcBuyRaw] = useState<string>("1,000,000");
  const [calcSellRaw, setCalcSellRaw] = useState<string>("1,060,000");
  const [calcQtyRaw, setCalcQtyRaw] = useState<string>("10");
  const [bankrollRaw, setBankrollRaw] = useState<string>("");

  useEffect(() => {
    if (subTab !== "shops") return;
    const id = window.setInterval(() => {
      const k = utcDayKey();
      if (k !== todayKey) {
        setTodayKey(k);
        setCompletedShops([]);
        writeStorage("shopRunsDone", { day: k, ids: [] });
      }
      setResetSecs(secondsToNextUtcReset());
    }, 1000);
    return () => clearInterval(id);
  }, [subTab, todayKey]);

  const toggleShopDone = (shopId: string) => {
    setCompletedShops((prev) => {
      const next = prev.includes(shopId) ? prev.filter((x) => x !== shopId) : [...prev, shopId];
      writeStorage("shopRunsDone", { day: todayKey, ids: next });
      return next;
    });
  };

  const resetShopsDone = () => {
    setCompletedShops([]);
    writeStorage("shopRunsDone", { day: todayKey, ids: [] });
  };

  const { data: geSlots = [] } = useGeSlots(activeAccount);
  const upsertSlotMut = useUpsertGeSlot();
  const createRecipeMut = useCreateRecipe();
  const trackMut = useTrackItem();

  const flipQuery = useFlipScanner({
    minPrice: 100,
    maxPrice,
    minVolume,
    members: membersFilter,
    sortBy,
    enabled: subTab === "flips",
  });

  const decantQuery = useDecantScanner({
    executionMode: execMode,
    targetType: decantTarget,
    minVolume,
    sortBy,
    enabled: subTab === "decant",
  });

  const alchQuery = useAlchScanner({
    minVolume,
    members: membersFilter,
    sortBy,
    mode: "manual",
    enabled: subTab === "machines" && machineMode === "manual_alch",
  });

  const machineQuery = useMachineScanner({
    machine: machineMode === "manual_alch" ? "alcher" : machineMode,
    executionMode: execMode,
    minVolume,
    sortBy,
    enabled: subTab === "machines" && machineMode !== "manual_alch",
  });

  const shopsQuery = useShopRunsScanner({
    executionMode: shopExecMode,
    category: shopCategory,
    enabled: subTab === "shops",
  });

  const recipeQuery = useRecipeScanner({
    executionMode: execMode,
    minVolume,
    sortBy,
    enabled: subTab === "recipes",
  });

  const handleTrack = (itemId: number, name: string) => {
    trackMut.mutate(itemId, {
      onSuccess: () => addToast(`Added ${name} to watchlist`, "success"),
      onError: () => addToast(`Could not track ${name}`, "error"),
    });
  };

  const handleSendToGeSlot = (itemId: number, name: string, buyOffer: number, limit: number | null) => {
    const emptySlot = geSlots.find((s) => s.empty);
    const targetSlot = emptySlot ? emptySlot.slot_index : 1;
    upsertSlotMut.mutate(
      {
        slot_index: targetSlot,
        item_id: itemId,
        offer_type: "buy",
        target_price: Math.max(1, Math.round(buyOffer)),
        quantity: limit && limit > 0 ? limit : 1,
        reset_timer: true,
        account_name: activeAccount,
      },
      {
        onSuccess: () => addToast(`Assigned ${name} to [${activeAccount}] Slot #${targetSlot}`, "success"),
        onError: () => addToast(`Failed to assign ${name} to GE Slot`, "error"),
      }
    );
  };

  const handleSaveArbitrageRecipe = (item: ArbitrageRecipeItem) => {
    createRecipeMut.mutate(
      {
        name: item.name,
        output_item_id: item.output_item_id,
        output_qty: 1,
        ingredients: item.ingredients.map((i) => ({ item_id: i.item_id, qty: i.qty })),
      },
      {
        onSuccess: () => addToast(`Saved "${item.name}" to Crafting`, "success"),
        onError: () => addToast(`Could not save "${item.name}"`, "error"),
      }
    );
  };

  const loadIntoCalc = (
    itemId: number,
    name: string,
    buyOffer: number,
    sellTarget: number,
    limit: number | null
  ) => {
    setCalcItemId(itemId);
    setCalcLimit(limit);
    setCalcName(name);
    setCalcBuyRaw(String(Math.round(buyOffer)));
    setCalcSellRaw(String(Math.round(sellTarget)));
    const bankroll = parseGPInput(bankrollRaw);
    if (bankroll && bankroll > 0 && buyOffer > 0) {
      const affordable = Math.max(1, Math.floor(bankroll / buyOffer));
      setCalcQtyRaw(String(limit && limit > 0 ? Math.min(affordable, limit) : affordable));
    } else {
      setCalcQtyRaw(String(limit && limit > 0 ? limit : 1));
    }
    addToast(`Loaded ${name} into calculator`, "info");
  };

  const calcMetrics = useMemo(() => {
    const buy = Math.max(0, parseGPInput(calcBuyRaw) || 0);
    const sell = Math.max(0, parseGPInput(calcSellRaw) || 0);
    const bankroll = Math.max(0, parseGPInput(bankrollRaw) || 0);
    const qty = Math.max(1, parseGPInput(calcQtyRaw) || 1);
    const taxPerItem = sell >= 50 ? Math.min(Math.floor(sell * 0.02), 50_000_000) : 0;
    const netPerItem = sell - taxPerItem - buy;
    const breakEvenSell = buy >= 50 ? Math.ceil(buy / 0.98) : buy;
    const roiPct = buy > 0 ? (netPerItem / buy) * 100 : 0;
    const totalCapital = buy * qty;
    const totalNet = netPerItem * qty;
    const totalTax = taxPerItem * qty;
    const bankrollPct = bankroll > 0 ? Math.min(999, (totalCapital / bankroll) * 100) : null;
    const maxAffordable = bankroll > 0 && buy > 0 ? Math.floor(bankroll / buy) : null;
    return {
      buy,
      sell,
      qty,
      taxPerItem,
      netPerItem,
      breakEvenSell,
      roiPct,
      totalCapital,
      totalNet,
      totalTax,
      bankrollPct,
      maxAffordable,
    };
  }, [calcBuyRaw, calcSellRaw, calcQtyRaw, bankrollRaw]);

  const q = searchFilter.trim().toLowerCase();

  const filteredFlips = useMemo(() => {
    const list = flipQuery.data || [];
    return q ? list.filter((i) => i.name.toLowerCase().includes(q)) : list;
  }, [flipQuery.data, q]);

  const filteredDecants = useMemo(() => {
    const list = decantQuery.data || [];
    return q
      ? list.filter(
          (i) => i.source_name.toLowerCase().includes(q) || i.target_name.toLowerCase().includes(q)
        )
      : list;
  }, [decantQuery.data, q]);

  const filteredAlchs = useMemo(() => {
    const list = alchQuery.data?.items || [];
    return q ? list.filter((i) => i.name.toLowerCase().includes(q)) : list;
  }, [alchQuery.data, q]);

  const filteredMachines = useMemo(() => {
    const list = machineQuery.data?.items || [];
    return q
      ? list.filter(
          (i) => i.name.toLowerCase().includes(q) || i.input_name.toLowerCase().includes(q)
        )
      : list;
  }, [machineQuery.data, q]);

  const filteredShops = useMemo(() => {
    const list = shopsQuery.data?.items || [];
    return q
      ? list.filter(
          (i) => i.name.toLowerCase().includes(q) || i.shops.toLowerCase().includes(q)
        )
      : list;
  }, [shopsQuery.data, q]);

  const filteredRecipes = useMemo(() => {
    const list = recipeQuery.data || [];
    return q
      ? list.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.ingredients.some((ing) => ing.name.toLowerCase().includes(q))
        )
      : list;
  }, [recipeQuery.data, q]);

  const shopDoneSet = useMemo(() => new Set(completedShops), [completedShops]);
  const shopRemainingProfit = useMemo(() => {
    return (shopsQuery.data?.items || []).reduce((acc, it) => {
      if (it.daily_net_profit > 0 && !shopDoneSet.has(it.id)) return acc + it.daily_net_profit;
      return acc;
    }, 0);
  }, [shopsQuery.data, shopDoneSet]);

  const sortHeader = (label: string, key: string, cls = "num") => (
    <th className={`${cls} sortable`} onClick={() => setSortBy(key)}>
      {label}
      {sortBy === key ? " ▼" : ""}
    </th>
  );

  const divChargePrice = machineQuery.data?.divine_charge_price ?? alchQuery.data?.divine_charge_price ?? 85000;
  const natPrice = alchQuery.data?.nature_rune_price ?? 350;

  return (
    <div className="scanner-layout">
      <div className="scanner-main">
        <section className="card">
          <div className="scanner-header">
            <div className="scanner-mode-tabs">
              <button
                type="button"
                className={`scanner-mode-btn ${subTab === "flips" ? "active" : ""}`}
                onClick={() => setSubTab("flips")}
              >
                <span className="scanner-mode-title" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="coins" size={14} /> Flip Finder
                </span>
                <span className="scanner-mode-sub">2% Tax · 4h Limits · Tiers</span>
              </button>
              <button
                type="button"
                className={`scanner-mode-btn ${subTab === "decant" ? "active" : ""}`}
                onClick={() => setSubTab("decant")}
              >
                <span className="scanner-mode-title" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="flask" size={14} /> Potion Decanting
                </span>
                <span className="scanner-mode-sub">(1)–(3) → (4) &amp; (6) Flasks</span>
              </button>
              <button
                type="button"
                className={`scanner-mode-btn ${subTab === "machines" ? "active" : ""}`}
                onClick={() => setSubTab("machines")}
              >
                <span className="scanner-mode-title" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="cog" size={14} /> Invention &amp; Alch
                </span>
                <span className="scanner-mode-sub">Alcher · Plank · Tanner · DX</span>
              </button>
              <button
                type="button"
                className={`scanner-mode-btn ${subTab === "shops" ? "active" : ""}`}
                onClick={() => setSubTab("shops")}
              >
                <span className="scanner-mode-title" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="shop" size={14} /> Daily Shop Runs
                </span>
                <span className="scanner-mode-sub">00:00 UTC Reset Route</span>
              </button>
              <button
                type="button"
                className={`scanner-mode-btn ${subTab === "recipes" ? "active" : ""}`}
                onClick={() => setSubTab("recipes")}
              >
                <span className="scanner-mode-title" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="anvil" size={14} /> Crafting Arbitrage
                </span>
                <span className="scanner-mode-sub">Potions &amp; Combinations</span>
              </button>
            </div>

            <div className="scanner-filters">
              <input
                type="text"
                className="scanner-search-input"
                placeholder={subTab === "shops" ? "Filter item or NPC shop…" : "Filter item or ingredient…"}
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />

              {subTab === "flips" && (
                <div className="filter-group">
                  <label>Max Offer</label>
                  <select
                    value={maxPrice ?? ""}
                    onChange={(e) => setMaxPrice(e.target.value ? Number(e.target.value) : null)}
                  >
                    {BUDGET_PRESETS.map((b) => (
                      <option key={b.label} value={b.value ?? ""}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {subTab === "decant" && (
                <div className="filter-group">
                  <label>Target</label>
                  <select
                    value={decantTarget}
                    onChange={(e) => setDecantTarget(e.target.value as "all" | "vial4" | "flask6")}
                  >
                    <option value="all">All Targets</option>
                    <option value="vial4">To (4) Vials</option>
                    <option value="flask6">To (6) Flasks</option>
                  </select>
                </div>
              )}

              {subTab === "machines" && (
                <div className="filter-group">
                  <label>Machine / Cast</label>
                  <select
                    value={machineMode}
                    onChange={(e) => setMachineMode(e.target.value as MachineViewMode)}
                  >
                    <option value="plank">Plank Maker Mk. II (600/day)</option>
                    <option value="tanner">Hide Tanner Mk. II (4,800/day)</option>
                    <option value="potion">Potion Producer DX (1,440/day)</option>
                    <option value="alcher">Auto-Alcher Mk. II (600/day)</option>
                    <option value="manual_alch">Manual High Alch (Nature Rune)</option>
                  </select>
                </div>
              )}

              {(subTab === "decant" ||
                subTab === "recipes" ||
                (subTab === "machines" && machineMode !== "manual_alch" && machineMode !== "alcher")) && (
                <div className="filter-group">
                  <label>Execution</label>
                  <select
                    value={execMode}
                    onChange={(e) => setExecMode(e.target.value as "patient" | "instant")}
                  >
                    <option value="patient">Patient (Slow Buy/Sell)</option>
                    <option value="instant">Instant (Insta Buy/Sell)</option>
                  </select>
                </div>
              )}

              {subTab === "shops" && (
                <>
                  <div className="filter-group">
                    <label>Category</label>
                    <select value={shopCategory} onChange={(e) => setShopCategory(e.target.value)}>
                      {SHOP_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === "all" ? "All Categories" : cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="filter-group">
                    <label>GE Sell Mode</label>
                    <select
                      value={shopExecMode}
                      onChange={(e) => setShopExecMode(e.target.value as "instant" | "patient")}
                    >
                      <option value="instant">Instant Sell</option>
                      <option value="patient">Patient Sell</option>
                    </select>
                  </div>
                </>
              )}

              {subTab !== "shops" && (
                <div className="filter-group">
                  <label>Min 24h Vol</label>
                  <select
                    value={minVolume}
                    onChange={(e) => setMinVolume(Number(e.target.value))}
                  >
                    <option value={0}>Any Volume</option>
                    <option value={50}>50+ / day</option>
                    <option value={500}>500+ / day</option>
                    <option value={5000}>5,000+ / day</option>
                    <option value={25000}>25,000+ / day</option>
                  </select>
                </div>
              )}

              {(subTab === "flips" || (subTab === "machines" && machineMode === "manual_alch")) && (
                <div className="filter-group">
                  <label>Access</label>
                  <select
                    value={membersFilter === null ? "all" : membersFilter ? "members" : "f2p"}
                    onChange={(e) => {
                      const v = e.target.value;
                      setMembersFilter(v === "all" ? null : v === "members");
                    }}
                  >
                    <option value="all">All Items</option>
                    <option value="members">Members Only</option>
                    <option value="f2p">Free-to-Play</option>
                  </select>
                </div>
              )}

              {subTab !== "shops" && (
                <div className="filter-group">
                  <label>Rank By</label>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                    <option value="deal_score">Confidence Tier</option>
                    <option value="limit_profit">Period Max Profit</option>
                    <option value="net_profit">Profit per Item</option>
                    <option value="roi">ROI %</option>
                    <option value="volume">24h Volume</option>
                    <option value="liquidity">Liquidity &amp; Fill Speed</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {subTab === "flips" && (
            <div className="table-scroll">
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    {sortHeader("Tier", "deal_score", "center")}
                    <th className="num">Buy Offer</th>
                    <th className="num">Sell Target</th>
                    <th className="num">2% Tax</th>
                    {sortHeader("Net / Item", "net_profit")}
                    {sortHeader("ROI %", "roi")}
                    {sortHeader("Vol / Fill", "liquidity")}
                    <th className="num">4h Limit</th>
                    {sortHeader("4h Max Profit", "limit_profit")}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {flipQuery.isLoading ? (
                    <tr><td colSpan={11} className="empty-cell">Loading flips...</td></tr>
                  ) : filteredFlips.length === 0 ? (
                    <tr><td colSpan={11} className="empty-cell">No flips match the current filters.</td></tr>
                  ) : (
                    filteredFlips.map((item: FlipScannerItem) => {
                      const isTracked = trackedIds.has(item.item_id);
                      return (
                        <tr key={item.item_id} onClick={() => onInspectItem(item.item_id, item.name)}>
                          <td>
                            <ItemTooltip
                              enabled={showTooltips}
                              itemId={item.item_id}
                              name={item.name}
                              iconUrl={item.icon_url}
                              description={item.description}
                              members={item.members}
                              buyLimit={item.buy_limit}
                              highAlch={item.highalch}
                              buyPrice={item.buy_price}
                              sellPrice={item.sell_price}
                              wikiUrl={item.wiki_url}
                            >
                              <div className="scanner-item-wrap">
                                {item.icon_url ? (
                                  <img src={item.icon_url} alt="" className="item-icon sm" loading="lazy" />
                                ) : (
                                  <span className="item-icon sm placeholder" />
                                )}
                                <span className="item-name">{item.name}</span>
                                {item.members && <span className="badge members">M</span>}
                              </div>
                            </ItemTooltip>
                          </td>
                          <td className="center">
                            <DealBadge score={item.deal_score} tier={item.deal_tier} />
                          </td>
                          <td className="num" title={formatGPExact(item.sell_price)}>
                            <span className="price-with-copy">
                              {formatGP(item.sell_price)}
                              <CopyGpButton value={item.sell_price} label="Buy offer" />
                            </span>
                          </td>
                          <td className="num" title={formatGPExact(item.buy_price)}>
                            <span className="price-with-copy">
                              {formatGP(item.buy_price)}
                              <CopyGpButton value={item.buy_price} label="Sell target" />
                            </span>
                          </td>
                          <td className="num muted">-{formatGP(item.tax)}</td>
                          <td className="num up">+{formatGP(item.net_profit)}</td>
                          <td className="num up">{formatPct(item.roi_pct)}</td>
                          <td className="num">
                            <div>{formatGP(item.volume_24h)}</div>
                            {item.liquidity_rating && (
                              <div
                                style={{
                                  fontSize: "10px",
                                  color:
                                    item.liquidity_rating === "High"
                                      ? "var(--up)"
                                      : item.liquidity_rating === "Medium"
                                      ? "var(--warn)"
                                      : "var(--fg-dim)",
                                }}
                              >
                                {item.liquidity_rating}
                                {item.est_fill_hours != null ? ` · ~${item.est_fill_hours}h` : ""}
                              </div>
                            )}
                          </td>
                          <td className="num">{item.buy_limit ? item.buy_limit.toLocaleString() : "—"}</td>
                          <td className="num profit-highlight">+{formatGP(item.limit_profit_4h)}</td>
                          <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() =>
                                loadIntoCalc(item.item_id, item.name, item.sell_price, item.buy_price, item.buy_limit)
                              }
                            >
                              Size
                            </button>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() =>
                                handleSendToGeSlot(item.item_id, item.name, item.sell_price, item.buy_limit)
                              }
                            >
                              Slot
                            </button>
                            <button
                              type="button"
                              className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                              disabled={isTracked}
                              onClick={() => handleTrack(item.item_id, item.name)}
                            >
                              {isTracked ? "Tracked" : "+ Track"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "decant" && (
            <div className="table-scroll">
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Decant Route</th>
                    {sortHeader("Tier", "deal_score", "center")}
                    <th className="num">Input Cost</th>
                    <th className="num">Output Price</th>
                    <th className="num">2% Tax</th>
                    {sortHeader("Net / Out", "net_profit")}
                    {sortHeader("ROI %", "roi")}
                    {sortHeader("24h Vol", "volume")}
                    <th className="num">4h Max Out</th>
                    {sortHeader("4h Profit", "limit_profit")}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {decantQuery.isLoading ? (
                    <tr><td colSpan={11} className="empty-cell">Loading decant prices...</td></tr>
                  ) : filteredDecants.length === 0 ? (
                    <tr><td colSpan={11} className="empty-cell">No profitable decanting routes match these filters.</td></tr>
                  ) : (
                    filteredDecants.map((d: DecantScannerItem) => {
                      const isTracked = trackedIds.has(d.target_item_id);
                      return (
                        <tr
                          key={`${d.source_item_id}-${d.target_item_id}`}
                          onClick={() => onInspectItem(d.target_item_id, d.target_name)}
                        >
                          <td>
                            <div className="scanner-item-wrap">
                              {d.target_icon_url ? (
                                <img src={d.target_icon_url} alt="" className="item-icon sm" loading="lazy" />
                              ) : (
                                <span className="item-icon sm placeholder" />
                              )}
                              <div>
                                <div className="item-name">
                                  {d.target_name}
                                  <span className="badge members" style={{ marginLeft: "6px" }}>
                                    {d.target_type === "flask6" ? "Flask 6" : "Vial 4"}
                                  </span>
                                </div>
                                <div className="muted" style={{ fontSize: "11px" }}>
                                  {d.inputs_per_output}x {d.source_name} ({formatGP(d.source_unit_cost)})
                                  {d.flask_cost > 0 ? ` + Flask (${formatGP(d.flask_cost)})` : " (Free decant)"}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="center"><DealBadge score={d.deal_score} tier={d.deal_tier} /></td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(d.input_cost)}
                              <CopyGpButton value={d.source_unit_cost} label={`Buy ${d.source_name}`} />
                            </span>
                          </td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(d.output_price)}
                              <CopyGpButton value={d.output_price} label={`Sell ${d.target_name}`} />
                            </span>
                          </td>
                          <td className="num muted">-{formatGP(d.tax)}</td>
                          <td className="num up">+{formatGP(d.net_profit)}</td>
                          <td className="num up">{formatPct(d.roi_pct)}</td>
                          <td className="num">{formatGP(d.volume_24h)}</td>
                          <td className="num">{d.max_outputs_4h.toLocaleString()}</td>
                          <td className="num profit-highlight">+{formatGP(d.limit_profit_4h)}</td>
                          <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() =>
                                loadIntoCalc(
                                  d.source_item_id,
                                  `${d.source_name} → ${d.target_name}`,
                                  d.input_cost,
                                  d.output_price,
                                  d.max_outputs_4h
                                )
                              }
                            >
                              Size
                            </button>
                            <button
                              type="button"
                              className="btn-mini"
                              title={`Queue ${d.source_name} buy offer`}
                              onClick={() =>
                                handleSendToGeSlot(
                                  d.source_item_id,
                                  d.source_name,
                                  d.source_unit_cost,
                                  d.source_buy_limit
                                )
                              }
                            >
                              Slot
                            </button>
                            <button
                              type="button"
                              className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                              disabled={isTracked}
                              onClick={() => handleTrack(d.target_item_id, d.target_name)}
                            >
                              {isTracked ? "Tracked" : "+ Track"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "machines" && machineMode === "manual_alch" && (
            <div className="table-scroll">
              <div className="shop-summary-bar">
                <span className="muted">
                  Manual High Level Alchemy · Nature rune: <strong>{natPrice.toLocaleString()} gp</strong>
                </span>
              </div>
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    {sortHeader("Tier", "deal_score", "center")}
                    <th className="num">Buy Cost</th>
                    <th className="num">Nature Rune</th>
                    <th className="num">High Alch</th>
                    {sortHeader("Profit / Alch", "net_profit")}
                    {sortHeader("ROI %", "roi")}
                    {sortHeader("24h Vol", "volume")}
                    <th className="num">4h Limit</th>
                    {sortHeader("4h Alch Profit", "limit_profit")}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {alchQuery.isLoading ? (
                    <tr><td colSpan={11} className="empty-cell">Loading alch prices...</td></tr>
                  ) : filteredAlchs.length === 0 ? (
                    <tr><td colSpan={11} className="empty-cell">No alchemy items match the current filters.</td></tr>
                  ) : (
                    filteredAlchs.map((item: AlchScannerItem) => {
                      const isTracked = trackedIds.has(item.item_id);
                      const isPos = item.net_profit >= 0;
                      return (
                        <tr key={item.item_id} onClick={() => onInspectItem(item.item_id, item.name)}>
                          <td>
                            <div className="scanner-item-wrap">
                              {item.icon_url ? (
                                <img src={item.icon_url} alt="" className="item-icon sm" loading="lazy" />
                              ) : (
                                <span className="item-icon sm placeholder" />
                              )}
                              <span className="item-name">{item.name}</span>
                              {item.members && <span className="badge members">M</span>}
                            </div>
                          </td>
                          <td className="center"><DealBadge score={item.deal_score} tier={item.deal_tier} /></td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(item.sell_price)}
                              <CopyGpButton value={item.sell_price} label="Buy cost" />
                            </span>
                          </td>
                          <td className="num muted">{item.nature_rune_price.toLocaleString()} gp</td>
                          <td className="num">{formatGP(item.highalch)}</td>
                          <td className={`num ${isPos ? "up" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(item.net_profit)}
                          </td>
                          <td className={`num ${isPos ? "up" : "down"}`}>{formatPct(item.roi_pct)}</td>
                          <td className="num">{formatGP(item.volume_24h)}</td>
                          <td className="num">{item.buy_limit ? item.buy_limit.toLocaleString() : "—"}</td>
                          <td className={`num ${isPos ? "profit-highlight" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(item.limit_profit_4h)}
                          </td>
                          <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() => handleSendToGeSlot(item.item_id, item.name, item.sell_price, item.buy_limit)}
                            >
                              Slot
                            </button>
                            <button
                              type="button"
                              className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                              disabled={isTracked}
                              onClick={() => handleTrack(item.item_id, item.name)}
                            >
                              {isTracked ? "Tracked" : "+ Track"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "machines" && machineMode !== "manual_alch" && (
            <div className="table-scroll">
              <div className="shop-summary-bar">
                <span>
                  <strong>{machineQuery.data?.machine_name || "Invention Machine"}</strong>
                  {" · "}
                  {machineQuery.data?.units_per_hour ?? 0}/hr ({(machineQuery.data?.units_per_day ?? 0).toLocaleString()}/day)
                  {" · "}
                  {machineQuery.data?.charges_per_day ?? 0} charges/day
                </span>
                <span className="muted">
                  Divine Charge: <strong>{divChargePrice.toLocaleString()} gp</strong>
                  {" · "}
                  Energy/unit: <strong>{(machineQuery.data?.charge_cost_per_unit ?? 0).toLocaleString()} gp</strong>
                </span>
              </div>
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Output &amp; Input</th>
                    {sortHeader("Tier", "deal_score", "center")}
                    <th className="num">Input Cost</th>
                    <th className="num">Charge / Mats</th>
                    <th className="num">Output Price</th>
                    {sortHeader("Net / Unit", "net_profit")}
                    {sortHeader("ROI %", "roi")}
                    {sortHeader("24h Vol", "volume")}
                    <th className="num">GP / hr</th>
                    {sortHeader("24h Profit", "limit_profit")}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {machineQuery.isLoading ? (
                    <tr><td colSpan={11} className="empty-cell">Loading machine profits...</td></tr>
                  ) : filteredMachines.length === 0 ? (
                    <tr><td colSpan={11} className="empty-cell">No machine conversions match these filters.</td></tr>
                  ) : (
                    filteredMachines.map((m: InventionMachineItem) => {
                      const isTracked = trackedIds.has(m.item_id);
                      const isPos = m.net_profit >= 0;
                      return (
                        <tr key={`${m.input_item_id}-${m.item_id}`} onClick={() => onInspectItem(m.item_id, m.name)}>
                          <td>
                            <div className="scanner-item-wrap">
                              {m.icon_url ? (
                                <img src={m.icon_url} alt="" className="item-icon sm" loading="lazy" />
                              ) : (
                                <span className="item-icon sm placeholder" />
                              )}
                              <div>
                                <div className="item-name">{m.name}</div>
                                <div className="muted" style={{ fontSize: "11px" }}>{m.input_label}</div>
                              </div>
                            </div>
                          </td>
                          <td className="center"><DealBadge score={m.deal_score} tier={m.deal_tier} /></td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(m.input_cost)}
                              <CopyGpButton value={m.input_cost} label={`Buy ${m.input_name}`} />
                            </span>
                          </td>
                          <td className="num muted">{m.extra_cost.toLocaleString()} gp</td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(m.output_price)}
                              <CopyGpButton value={m.output_price} label={`Sell ${m.name}`} />
                            </span>
                          </td>
                          <td className={`num ${isPos ? "up" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(m.net_profit)}
                          </td>
                          <td className={`num ${isPos ? "up" : "down"}`}>{formatPct(m.roi_pct)}</td>
                          <td className="num">{formatGP(m.volume_24h)}</td>
                          <td className={`num ${isPos ? "up" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(m.hourly_profit)}
                          </td>
                          <td className={`num ${isPos ? "profit-highlight" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(m.daily_profit_24h)}
                          </td>
                          <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-mini"
                              title={`Queue ${m.input_name} buy offer`}
                              onClick={() =>
                                handleSendToGeSlot(m.input_item_id, m.input_name, m.input_cost, m.buy_limit)
                              }
                            >
                              Slot
                            </button>
                            <button
                              type="button"
                              className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                              disabled={isTracked}
                              onClick={() => handleTrack(m.item_id, m.name)}
                            >
                              {isTracked ? "Tracked" : "+ Track"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "shops" && (
            <div className="table-scroll">
              <div className="shop-summary-bar">
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
                  <span className="pill pill-online">
                    Remaining Today: +{formatGP(shopRemainingProfit)} gp
                  </span>
                  <span className="pill pill-accent">
                    Total Daily Route: +{formatGP(shopsQuery.data?.total_daily_profit ?? 0)} gp
                  </span>
                  <span className="muted">
                    Cost: {formatGP(shopsQuery.data?.total_daily_cost ?? 0)} gp
                  </span>
                </div>
                <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <span className="muted tabular-nums" style={{ fontSize: "12px" }}>
                    Reset in <strong>{formatDurationSeconds(resetSecs)}</strong> (00:00 UTC)
                  </span>
                  {completedShops.length > 0 && (
                    <button type="button" className="btn-mini" onClick={resetShopsDone}>
                      Reset Checks
                    </button>
                  )}
                </div>
              </div>
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th style={{ width: "42px" }} className="center">Done</th>
                    <th>Item &amp; NPC Shops</th>
                    <th>Category</th>
                    <th className="num">NPC Price</th>
                    <th className="num">GE Sell</th>
                    <th className="num">Daily Qty</th>
                    <th className="num">Net / ea</th>
                    <th className="num">Daily Profit</th>
                    <th className="num">ROI %</th>
                    <th className="num">Est. GP/hr</th>
                  </tr>
                </thead>
                <tbody>
                  {shopsQuery.isLoading ? (
                    <tr><td colSpan={10} className="empty-cell">Loading shop runs...</td></tr>
                  ) : filteredShops.length === 0 ? (
                    <tr><td colSpan={10} className="empty-cell">No NPC shop items match these filters.</td></tr>
                  ) : (
                    filteredShops.map((s: ShopRunItem) => {
                      const done = shopDoneSet.has(s.id);
                      const isPos = s.daily_net_profit >= 0;
                      return (
                        <tr
                          key={s.id}
                          className={done ? "shop-row-done" : ""}
                          onClick={() => onInspectItem(s.item_id, s.name)}
                        >
                          <td className="center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="row-check"
                              checked={done}
                              onChange={() => toggleShopDone(s.id)}
                              title="Mark shop run completed today"
                            />
                          </td>
                          <td>
                            <div className="scanner-item-wrap">
                              {s.icon_url ? (
                                <img src={s.icon_url} alt="" className="item-icon sm" loading="lazy" />
                              ) : (
                                <span className="item-icon sm placeholder" />
                              )}
                              <div>
                                <div className="item-name">{s.name}</div>
                                <div className="muted" style={{ fontSize: "11px" }}>{s.shops}</div>
                              </div>
                            </div>
                          </td>
                          <td><span className="pill pill-dim">{s.category}</span></td>
                          <td className="num muted">{s.shop_price.toLocaleString()} gp</td>
                          <td className="num">
                            <span className="price-with-copy">
                              {s.ge_price.toLocaleString()}
                              <CopyGpButton value={s.ge_price} label={`GE sell ${s.name}`} />
                            </span>
                          </td>
                          <td className="num">{s.daily_qty.toLocaleString()}</td>
                          <td className={`num ${isPos ? "up" : "down"}`}>
                            {isPos ? "+" : ""}{s.net_unit_profit.toLocaleString()}
                          </td>
                          <td className={`num ${isPos ? "profit-highlight" : "down"}`}>
                            {isPos ? "+" : ""}{formatGP(s.daily_net_profit)}
                          </td>
                          <td className={`num ${isPos ? "up" : "down"}`}>{formatPct(s.roi_pct)}</td>
                          <td className="num muted">{formatGP(s.gp_per_hour_est)}/hr</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {subTab === "recipes" && (
            <div className="table-scroll">
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Output &amp; Ingredients</th>
                    {sortHeader("Tier", "deal_score", "center")}
                    <th className="num">Input Cost</th>
                    <th className="num">Output Price</th>
                    <th className="num">2% Tax</th>
                    {sortHeader("Net / Craft", "net_profit")}
                    {sortHeader("ROI %", "roi")}
                    {sortHeader("24h Vol", "volume")}
                    <th className="num">4h Crafts</th>
                    {sortHeader("4h Max Profit", "limit_profit")}
                    <th className="num">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {recipeQuery.isLoading ? (
                    <tr><td colSpan={11} className="empty-cell">Loading recipes...</td></tr>
                  ) : filteredRecipes.length === 0 ? (
                    <tr><td colSpan={11} className="empty-cell">No profitable recipes match the current filters.</td></tr>
                  ) : (
                    filteredRecipes.map((r: ArbitrageRecipeItem) => {
                      const isTracked = trackedIds.has(r.output_item_id);
                      return (
                        <tr key={r.output_item_id} onClick={() => onInspectItem(r.output_item_id, r.name)}>
                          <td>
                            <div className="scanner-item-wrap">
                              {r.icon_url ? (
                                <img src={r.icon_url} alt="" className="item-icon sm" loading="lazy" />
                              ) : (
                                <span className="item-icon sm placeholder" />
                              )}
                              <div>
                                <span className="item-name">{r.name}</span>
                                <div className="muted" style={{ fontSize: "11px" }}>
                                  {r.ingredients
                                    .map((ing) => `${ing.qty}x ${ing.name} (${formatGP(ing.unit_cost)})`)
                                    .join(" + ")}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="center"><DealBadge score={r.deal_score} tier={r.deal_tier} /></td>
                          <td className="num">{formatGP(r.total_cost)}</td>
                          <td className="num">
                            <span className="price-with-copy">
                              {formatGP(r.output_price)}
                              <CopyGpButton value={r.output_price} label={`Sell ${r.name}`} />
                            </span>
                          </td>
                          <td className="num muted">-{formatGP(r.tax)}</td>
                          <td className="num up">+{formatGP(r.net_profit)}</td>
                          <td className="num up">{formatPct(r.roi_pct)}</td>
                          <td className="num">
                            <div>{formatGP(r.volume_24h)}</div>
                            {r.est_fill_hours != null && (
                              <div className="muted" style={{ fontSize: "10px" }}>~{r.est_fill_hours}h</div>
                            )}
                          </td>
                          <td className="num">{r.max_crafts_4h.toLocaleString()}</td>
                          <td className="num profit-highlight">+{formatGP(r.limit_profit_4h)}</td>
                          <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="btn-mini"
                              onClick={() =>
                                loadIntoCalc(r.output_item_id, r.name, r.total_cost, r.output_price, r.max_crafts_4h)
                              }
                            >
                              Size
                            </button>
                            <button
                              type="button"
                              className="btn-mini btn-track-pill"
                              onClick={() => handleSaveArbitrageRecipe(r)}
                            >
                              + Recipe
                            </button>
                            <button
                              type="button"
                              className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                              disabled={isTracked}
                              onClick={() => handleTrack(r.output_item_id, r.name)}
                            >
                              {isTracked ? "Tracked" : "+ Track"}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside>
        <section className="card calc-panel">
          <div className="card-head">
            <h2 style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Icon name="calculator" size={15} /> Flip Calculator
            </h2>
            <span className="pill pill-accent">2% Tax</span>
          </div>
          <p className="calc-subtitle">
            Deducts the 2% GE seller tax (50M cap/item). Supports shorthand like <code>250k</code>,{" "}
            <code>12.5m</code>, or <code>1.2b</code>.
          </p>

          <div className="calc-item-tag">{calcName}</div>

          <div className="calc-form">
            <label className="calc-field">
              <span>Available Bankroll (optional)</span>
              <input
                type="text"
                value={bankrollRaw}
                onChange={(e) => setBankrollRaw(e.target.value)}
                placeholder="e.g. 250m"
              />
            </label>
            <label className="calc-field">
              <span>Buy Offer Price</span>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                <input
                  type="text"
                  style={{ flex: 1 }}
                  value={calcBuyRaw}
                  onChange={(e) => setCalcBuyRaw(e.target.value)}
                  placeholder="e.g. 1.5m"
                />
                <CopyGpButton value={calcMetrics.buy} label="Buy offer" />
              </div>
            </label>
            <label className="calc-field">
              <span>Sell Target Price</span>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                <input
                  type="text"
                  style={{ flex: 1 }}
                  value={calcSellRaw}
                  onChange={(e) => setCalcSellRaw(e.target.value)}
                  placeholder="e.g. 1.6m"
                />
                <CopyGpButton value={calcMetrics.sell} label="Sell target" />
              </div>
            </label>
            <label className="calc-field">
              <span>
                Quantity {calcLimit ? `(Limit: ${calcLimit.toLocaleString()})` : ""}
              </span>
              <input
                type="text"
                value={calcQtyRaw}
                onChange={(e) => setCalcQtyRaw(e.target.value)}
                placeholder="e.g. 100 or 10k"
              />
            </label>
          </div>

          <div className="calc-results">
            <div className="calc-row">
              <span>Break-Even Sell</span>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                {calcMetrics.breakEvenSell.toLocaleString()} gp
                <CopyGpButton value={calcMetrics.breakEvenSell} label="Break-even sell" />
              </strong>
            </div>
            <div className="calc-row">
              <span>2% Tax / Item</span>
              <strong className="down">-{calcMetrics.taxPerItem.toLocaleString()} gp</strong>
            </div>
            <div className="calc-row">
              <span>Net Profit / Item</span>
              <strong className={calcMetrics.netPerItem >= 0 ? "up" : "down"}>
                {calcMetrics.netPerItem >= 0 ? "+" : ""}
                {calcMetrics.netPerItem.toLocaleString()} gp ({formatPct(calcMetrics.roiPct)})
              </strong>
            </div>
            {calcMetrics.maxAffordable != null && (
              <div className="calc-row">
                <span>Max Affordable</span>
                <strong>{calcMetrics.maxAffordable.toLocaleString()}x</strong>
              </div>
            )}
            <div className="calc-divider" />
            <div className="calc-row">
              <span>Capital Deployed</span>
              <strong>
                {formatGP(calcMetrics.totalCapital)} gp
                {calcMetrics.bankrollPct != null ? ` (${calcMetrics.bankrollPct.toFixed(0)}%)` : ""}
              </strong>
            </div>
            <div className="calc-row">
              <span>Total Tax Paid</span>
              <strong className="muted">-{formatGP(calcMetrics.totalTax)} gp</strong>
            </div>
            <div className="calc-row total">
              <span>Total Flip Profit</span>
              <strong className={calcMetrics.totalNet >= 0 ? "up" : "down"}>
                {calcMetrics.totalNet >= 0 ? "+" : ""}
                {formatGP(calcMetrics.totalNet)} gp
              </strong>
            </div>
          </div>

          {calcItemId && calcMetrics.buy > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", marginTop: "10px" }}
              onClick={() =>
                handleSendToGeSlot(calcItemId, calcName, calcMetrics.buy, calcMetrics.qty)
              }
            >
              <Icon name="layers" size={14} /> Send Buy Offer to {activeAccount}
            </button>
          )}
        </section>
      </aside>
    </div>
  );
}
