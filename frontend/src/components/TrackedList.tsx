import { useState, useMemo, useEffect } from "react";
import type { TrackedItem } from "../types";
import {
  changeClass,
  formatGP,
  formatGPExact,
  formatPct,
  formatVolume,
  relativeTime,
} from "../lib/format";
import { readStorage, writeStorage } from "../lib/storage";
import AlertModal from "./AlertModal";
import GroupModal from "./GroupModal";
import ItemTooltip from "./ItemTooltip";
import Sparkline from "./Sparkline";
import DealBadge from "./DealBadge";
import Icon from "./Icons";

interface Props {
  items: TrackedItem[];
  allGroups?: string[];
  activeCategory?: string;
  selectedIds: Set<number>;
  focusedId: number | null;
  showTooltips?: boolean;
  onToggleChart: (id: number) => void;
  onFocus: (id: number) => void;
  onFavorite: (id: number, fav: boolean) => void;
  onRemove: (id: number) => void;
  onSetGroup: (id: number, group: string) => void;
  onSendToSlot?: (item: TrackedItem) => void;
  onTrack?: (item: { item_id: number; name?: string }) => void;
}

type SortField =
  | "name"
  | "deal_score"
  | "buy_price"
  | "sell_price"
  | "net_profit"
  | "limit_profit_4h"
  | "volume_24h"
  | "change_24h"
  | "change_7d"
  | "trend";

const TREND_ICON: Record<string, string> = {
  "Strongly Rising": "▲▲",
  Rising: "▲",
  Neutral: "◆",
  Falling: "▼",
  "Strongly Falling": "▼▼",
};

const STARTER_ITEMS = [
  { item_id: 4151, name: "Abyssal whip" },
  { item_id: 2, name: "Cannonball" },
  { item_id: 451, name: "Runite ore" },
  { item_id: 29556, name: "Elder logs" },
  { item_id: 536, name: "Dragon bones" },
  { item_id: 6685, name: "Saradomin brew (4)" },
  { item_id: 207, name: "Grimy ranarr weed" },
  { item_id: 11694, name: "Armadyl godsword" },
];

export default function TrackedList({
  items,
  allGroups = ["Default"],
  activeCategory = "__ALL__",
  selectedIds,
  focusedId,
  showTooltips = true,
  onToggleChart,
  onFocus,
  onFavorite,
  onRemove,
  onSetGroup,
  onSendToSlot,
  onTrack,
}: Props) {
  const [filter, setFilter] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "cards">(() =>
    readStorage<"grid" | "cards">("watchlistView", "grid")
  );
  const [sortField, setSortField] = useState<SortField>("deal_score");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const [alertTarget, setAlertTarget] = useState<TrackedItem | null>(null);
  const [groupTarget, setGroupTarget] = useState<{ id: number; name: string } | null>(null);

  useEffect(() => {
    writeStorage("watchlistView", viewMode);
  }, [viewMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAlertTarget(null);
        setGroupTarget(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === "name");
    }
  };

  const sortedAndFiltered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : [...items];

    list.sort((a, b) => {
      let valA: unknown = a[sortField];
      let valB: unknown = b[sortField];

      if (valA == null) valA = sortField === "name" ? "" : -Infinity;
      if (valB == null) valB = sortField === "name" ? "" : -Infinity;

      if (typeof valA === "string" && typeof valB === "string") {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
    });

    return list;
  }, [items, filter, sortField, sortAsc]);

  const grouped = useMemo(() => {
    const map = new Map<string, TrackedItem[]>();
    for (const item of sortedAndFiltered) {
      const gName = item.group_name || "Default";
      if (!map.has(gName)) map.set(gName, []);
      map.get(gName)!.push(item);
    }
    const sortedGroups = Array.from(map.keys()).sort((a, b) => {
      if (a === "Default") return -1;
      if (b === "Default") return 1;
      return a.localeCompare(b);
    });
    return sortedGroups.map((name) => ({ name, items: map.get(name)! }));
  }, [sortedAndFiltered]);

  const sortArrow = (field: SortField) =>
    sortField === field ? (sortAsc ? " ▲" : " ▼") : "";

  const categoryTitle =
    activeCategory === "__ALL__" ? "All Groups" : activeCategory;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 style={{ display: "inline-flex", alignItems: "center" }}>
            Watchlist <span className="count-badge">{items.length}</span>
          </h2>
          <span className="muted" style={{ fontSize: "12px", marginLeft: "10px" }}>
            {categoryTitle}
          </span>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {items.length > 2 && (
            <input
              className="mini-filter"
              placeholder="Filter watchlist…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
          <div className="seg">
            <button
              type="button"
              className={`seg-btn ${viewMode === "grid" ? "active" : ""}`}
              onClick={() => setViewMode("grid")}
            >
              Table
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === "cards" ? "active" : ""}`}
              onClick={() => setViewMode("cards")}
            >
              Rows
            </button>
          </div>
        </div>
      </div>

      {!items.length && (
        <div className="empty-hint" style={{ textAlign: "center", padding: "28px 16px" }}>
          <p style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 6px" }}>
            {activeCategory !== "__ALL__"
              ? `No items in group "${activeCategory}" yet`
              : "Your watchlist is empty"}
          </p>
          <p className="muted" style={{ margin: "0 0 14px", fontSize: "12.5px" }}>
            Press <kbd className="kbd-hint">Ctrl K</kbd> to search any item or add a starter item:
          </p>
          <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap" }}>
            {STARTER_ITEMS.map((item) => (
              <button
                key={item.item_id}
                type="button"
                className="btn btn-track btn-sm"
                onClick={() => onTrack?.({ item_id: item.item_id, name: item.name })}
              >
                <Icon name="plus" size={12} /> {item.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        {grouped.map((group) => {
          const totalVol = group.items.reduce((acc, i) => acc + (i.volume_24h || 0), 0);
          const avgChange =
            group.items.reduce((acc, i) => acc + (i.change_24h || 0), 0) /
            (group.items.length || 1);

          return (
            <div key={group.name} className="tracked-group">
              {activeCategory === "__ALL__" && grouped.length > 1 && (
                <div className="group-header">
                  <h3>{group.name}</h3>
                  <span className="group-stats muted">
                    Vol {formatVolume(totalVol)} · 24H{" "}
                    <span className={changeClass(avgChange)}>{formatPct(avgChange)}</span>
                  </span>
                </div>
              )}

              {viewMode === "grid" ? (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: "30px" }}></th>
                        <th className="sortable" onClick={() => handleSort("name")}>
                          Item{sortArrow("name")}
                        </th>
                        <th className="center">24h</th>
                        <th className="sortable center" onClick={() => handleSort("deal_score")}>
                          Tier{sortArrow("deal_score")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("buy_price")}>
                          Insta-Buy{sortArrow("buy_price")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("sell_price")}>
                          Insta-Sell{sortArrow("sell_price")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("net_profit")}>
                          Net / ea{sortArrow("net_profit")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("limit_profit_4h")}>
                          4h Profit{sortArrow("limit_profit_4h")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("volume_24h")}>
                          Vol / Fill{sortArrow("volume_24h")}
                        </th>
                        <th className="sortable num" onClick={() => handleSort("change_24h")}>
                          24h%{sortArrow("change_24h")}
                        </th>
                        <th className="sortable center" onClick={() => handleSort("trend")}>
                          Trend{sortArrow("trend")}
                        </th>
                        <th className="num">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.items.map((item) => {
                        const trendCls = item.trend.includes("Rising")
                          ? "up"
                          : item.trend.includes("Falling")
                          ? "down"
                          : "neutral";
                        return (
                          <tr
                            key={item.item_id}
                            className={focusedId === item.item_id ? "row-focused" : ""}
                            onClick={() => onFocus(item.item_id)}
                          >
                            <td>
                              <input
                                type="checkbox"
                                className="row-check"
                                title="Plot on chart"
                                checked={selectedIds.has(item.item_id)}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => onToggleChart(item.item_id)}
                              />
                            </td>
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
                              >
                                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                                  {item.icon_url ? (
                                    <img src={item.icon_url} alt="" className="item-icon sm" loading="lazy" />
                                  ) : (
                                    <span className="item-icon sm placeholder" />
                                  )}
                                  <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{item.name}</span>
                                </span>
                              </ItemTooltip>
                            </td>
                            <td className="center">
                              <Sparkline data={item.sparkline} width={64} height={20} />
                            </td>
                            <td className="center">
                              <DealBadge score={item.deal_score} tier={item.deal_tier} />
                            </td>
                            <td className="num" title={formatGPExact(item.buy_price)}>
                              {item.buy_price ? formatGP(item.buy_price) : "—"}
                            </td>
                            <td className="num" title={formatGPExact(item.sell_price)}>
                              {item.sell_price ? formatGP(item.sell_price) : "—"}
                            </td>
                            <td
                              className={`num ${
                                item.net_profit && item.net_profit > 0
                                  ? "up"
                                  : item.net_profit && item.net_profit < 0
                                  ? "down"
                                  : ""
                              }`}
                              style={{ fontWeight: 700 }}
                            >
                              {item.net_profit != null
                                ? `${item.net_profit > 0 ? "+" : ""}${formatGP(item.net_profit)}`
                                : "—"}
                            </td>
                            <td
                              className={`num ${
                                item.limit_profit_4h && item.limit_profit_4h > 0
                                  ? "profit-highlight"
                                  : item.limit_profit_4h && item.limit_profit_4h < 0
                                  ? "down"
                                  : "muted"
                              }`}
                              title={item.buy_limit ? `4h Limit: ${item.buy_limit.toLocaleString()}` : "Unknown limit"}
                            >
                              {item.limit_profit_4h
                                ? `${item.limit_profit_4h > 0 ? "+" : ""}${formatGP(item.limit_profit_4h)}`
                                : "—"}
                            </td>
                            <td className="num">
                              <div>{formatVolume(item.volume_24h)}</div>
                              {item.est_fill_hours != null && (
                                <div className="muted" style={{ fontSize: "10px" }}>
                                  ~{item.est_fill_hours}h
                                </div>
                              )}
                            </td>
                            <td className="num">
                              <span className={changeClass(item.change_24h)}>
                                {formatPct(item.change_24h)}
                              </span>
                            </td>
                            <td className="center">
                              <span className={`trend-tag ${trendCls}`}>
                                {TREND_ICON[item.trend] ?? "◆"} {item.trend}
                              </span>
                            </td>
                            <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                              <div className="row-actions">
                                {onSendToSlot && (
                                  <button
                                    type="button"
                                    className="btn-mini"
                                    title="Send buy offer to an open GE Slot"
                                    onClick={() => onSendToSlot(item)}
                                  >
                                    Slot
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Set price alert"
                                  onClick={() => setAlertTarget(item)}
                                >
                                  <Icon name="bell" size={14} />
                                </button>
                                <select
                                  className="group-select"
                                  title="Move to group"
                                  value={item.group_name || "Default"}
                                  onChange={(e) => {
                                    if (e.target.value === "__NEW__") {
                                      setGroupTarget({ id: item.item_id, name: item.name });
                                    } else {
                                      onSetGroup(item.item_id, e.target.value);
                                    }
                                  }}
                                >
                                  {allGroups.map((g) => (
                                    <option key={g} value={g}>{g}</option>
                                  ))}
                                  <option value="__NEW__">+ New…</option>
                                </select>
                                <button
                                  type="button"
                                  className={`icon-btn ${item.favorite ? "fav" : ""}`}
                                  title={item.favorite ? "Unfavorite" : "Favorite"}
                                  onClick={() => onFavorite(item.item_id, !item.favorite)}
                                >
                                  <Icon name="star" size={14} filled={item.favorite} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  title="Remove from watchlist"
                                  onClick={() => onRemove(item.item_id)}
                                >
                                  <Icon name="close" size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="tracked-rows">
                  {group.items.map((item) => {
                    const trendCls = item.trend.includes("Rising")
                      ? "up"
                      : item.trend.includes("Falling")
                      ? "down"
                      : "neutral";
                    return (
                      <div
                        key={item.item_id}
                        className={`tracked-row ${focusedId === item.item_id ? "focused" : ""} ${
                          selectedIds.has(item.item_id) ? "" : "dimmed"
                        }`}
                        onClick={() => onFocus(item.item_id)}
                      >
                        <input
                          type="checkbox"
                          className="row-check"
                          checked={selectedIds.has(item.item_id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => onToggleChart(item.item_id)}
                        />
                        {item.icon_url ? (
                          <img src={item.icon_url} alt="" className="item-icon sm" loading="lazy" />
                        ) : (
                          <span className="item-icon sm placeholder" />
                        )}
                        <div className="tracked-name">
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
                          >
                            <span className="name">{item.name}</span>
                          </ItemTooltip>
                          <span className="sub">
                            {item.backfilled ? relativeTime(item.last_updated) : "backfilling…"}
                            {" · vol "}
                            {formatVolume(item.volume_24h)}
                            {item.buy_limit ? ` · lim ${item.buy_limit.toLocaleString()}` : ""}
                          </span>
                        </div>
                        <Sparkline data={item.sparkline} width={66} height={22} />
                        <div className="tracked-price" title={formatGPExact(item.current_price)}>
                          <div className="main-val">{formatGP(item.current_price)}</div>
                          <div className="sub">
                            B {item.buy_price ? formatGP(item.buy_price) : "—"} · S{" "}
                            {item.sell_price ? formatGP(item.sell_price) : "—"}
                          </div>
                        </div>
                        <div className="tracked-price">
                          <div
                            className="main-val"
                            style={{
                              color:
                                item.net_profit && item.net_profit > 0
                                  ? "var(--up)"
                                  : item.net_profit && item.net_profit < 0
                                  ? "var(--down)"
                                  : "inherit",
                            }}
                          >
                            {item.net_profit != null
                              ? `${item.net_profit > 0 ? "+" : ""}${formatGP(item.net_profit)}`
                              : "—"}
                          </div>
                          <div className="sub">
                            {item.limit_profit_4h && item.limit_profit_4h > 0
                              ? `+${formatGP(item.limit_profit_4h)} / 4h`
                              : "net margin"}
                          </div>
                        </div>
                        <div className="tracked-changes">
                          <span className={changeClass(item.change_24h)}>{formatPct(item.change_24h)}</span>
                          <span className={changeClass(item.change_7d)}>{formatPct(item.change_7d)}</span>
                        </div>
                        <span className={`trend-tag ${trendCls}`}>
                          {TREND_ICON[item.trend] ?? "◆"} {item.trend}
                        </span>
                        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                          <DealBadge score={item.deal_score} tier={item.deal_tier} />
                          <button
                            type="button"
                            className="icon-btn"
                            title="Set price alert"
                            onClick={() => setAlertTarget(item)}
                          >
                            <Icon name="bell" size={14} />
                          </button>
                          <button
                            type="button"
                            className={`icon-btn ${item.favorite ? "fav" : ""}`}
                            onClick={() => onFavorite(item.item_id, !item.favorite)}
                          >
                            <Icon name="star" size={14} filled={item.favorite} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => onRemove(item.item_id)}
                          >
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <AlertModal target={alertTarget} onClose={() => setAlertTarget(null)} />
      <GroupModal
        open={groupTarget !== null}
        itemId={groupTarget?.id ?? null}
        itemName={groupTarget?.name ?? ""}
        onClose={() => setGroupTarget(null)}
        onSave={(id, group) => {
          if (id) onSetGroup(id, group);
        }}
      />
    </section>
  );
}
