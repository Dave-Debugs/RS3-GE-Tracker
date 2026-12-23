import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { formatGP } from "../lib/format";
import Icon from "./Icons";
import type { SearchResult, WorkspaceTab } from "../types";

interface Props {
  open: boolean;
  trackedIds: Set<number>;
  onClose: () => void;
  onInspectItem: (item: { item_id: number; name: string }) => void;
  onTrackItem: (item: { item_id: number; name: string }) => void;
  onSendToSlot: (item: SearchResult) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onCollectNow: () => void;
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
  onSwitchTheme: (theme: string) => void;
}

interface ActionEntry {
  kind: "action";
  id: string;
  title: string;
  subtitle: string;
  icon: "chart" | "scanner" | "radar" | "briefcase" | "flask" | "refresh" | "bell" | "settings" | "sliders";
  run: () => void;
}

interface ItemEntry {
  kind: "item";
  item: SearchResult;
}

type PaletteEntry = ActionEntry | ItemEntry;

export default function CommandPalette({
  open,
  trackedIds,
  onClose,
  onInspectItem,
  onTrackItem,
  onSendToSlot,
  onNavigateTab,
  onCollectNow,
  onOpenAlerts,
  onOpenSettings,
  onSwitchTheme,
}: Props) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions = useMemo<ActionEntry[]>(
    () => [
      { kind: "action", id: "nav-dashboard", title: "Go to Dashboard", subtitle: "Charts, stats & watchlist (1)", icon: "chart", run: () => onNavigateTab("dashboard") },
      { kind: "action", id: "nav-scanner", title: "Go to Scanner", subtitle: "Flips, decanting, machines, shops & crafting (2)", icon: "scanner", run: () => onNavigateTab("scanner") },
      { kind: "action", id: "nav-radar", title: "Go to Movers", subtitle: "Gainers, dips, volume & active spreads (3)", icon: "radar", run: () => onNavigateTab("radar") },
      { kind: "action", id: "nav-portfolio", title: "Go to Portfolio & Slots", subtitle: "Holdings, equity curve & flip ledger (4)", icon: "briefcase", run: () => onNavigateTab("portfolio") },
      { kind: "action", id: "nav-recipes", title: "Go to Crafting", subtitle: "Custom recipes & Patient/Instant margins (5)", icon: "flask", run: () => onNavigateTab("recipes") },
      { kind: "action", id: "sync-now", title: "Sync Prices Now", subtitle: "Trigger an immediate Wiki API collection cycle", icon: "refresh", run: onCollectNow },
      { kind: "action", id: "open-alerts", title: "Open Alerts & Activity Feed", subtitle: "Create alert rules or inspect fired events", icon: "bell", run: onOpenAlerts },
      { kind: "action", id: "open-settings", title: "Open Settings & Backup", subtitle: "Discord webhook, updates, JSON backup/restore", icon: "settings", run: onOpenSettings },
      { kind: "action", id: "theme-dark", title: "Theme: Grand Exchange Gold", subtitle: "Switch dark gold terminal theme", icon: "sliders", run: () => onSwitchTheme("dark") },
      { kind: "action", id: "theme-nox", title: "Theme: Noxious Abyss", subtitle: "Switch dark emerald green theme", icon: "sliders", run: () => onSwitchTheme("nox") },
      { kind: "action", id: "theme-prif", title: "Theme: Prifddinas Crystal", subtitle: "Switch dark crystal blue theme", icon: "sliders", run: () => onSwitchTheme("prif") },
      { kind: "action", id: "theme-arch", title: "Theme: Kharid-et Zarosian", subtitle: "Switch dark violet theme", icon: "sliders", run: () => onSwitchTheme("arch") },
      { kind: "action", id: "theme-light", title: "Theme: Varrock Ledger (Light)", subtitle: "Switch light high-contrast theme", icon: "sliders", run: () => onSwitchTheme("light") },
    ],
    [onNavigateTab, onCollectNow, onOpenAlerts, onOpenSettings, onSwitchTheme]
  );

  useEffect(() => {
    if (open) {
      setQuery("");
      setItems([]);
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setItems([]);
      setLoading(false);
      setActiveIdx(0);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .search(q, 14)
        .then((res) => {
          setItems(res.results);
          setActiveIdx(0);
        })
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [query, open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const matchedActions = q
      ? actions.filter(
          (a) =>
            a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q)
        )
      : actions;
    const itemEntries: ItemEntry[] = items.map((item) => ({ kind: "item", item }));
    return q ? [...itemEntries, ...matchedActions] : matchedActions;
  }, [query, actions, items]);

  if (!open) return null;

  const executeEntry = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    if (entry.kind === "action") {
      entry.run();
      onClose();
    } else {
      onInspectItem({ item_id: entry.item.item_id, name: entry.item.name });
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (entries.length ? (i + 1) % entries.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeEntry(entries[activeIdx]);
    }
  };

  return (
    <div
      className="cmdk-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="cmdk-modal" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="cmdk-input-row">
          <Icon name="search" size={16} className="muted" />
          <input
            ref={inputRef}
            id="global-search-input"
            type="text"
            className="cmdk-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search any RS3 item (name or ID) or type a command…"
          />
          {loading && <span className="muted">Searching…</span>}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="cmdk-list">
          {entries.length === 0 && !loading && (
            <div className="empty-hint muted" style={{ textAlign: "center", padding: "24px" }}>
              No items or commands matched "{query}".
            </div>
          )}

          {query.trim() && items.length > 0 && (
            <div className="cmdk-section-label">Items</div>
          )}
          {entries.map((entry, idx) => {
            const isActionStart =
              entry.kind === "action" &&
              (idx === 0 || entries[idx - 1].kind !== "action");
            if (entry.kind === "item") {
              const it = entry.item;
              const isTracked = trackedIds.has(it.item_id);
              const margin =
                it.buy_price && it.sell_price
                  ? it.buy_price -
                    it.sell_price -
                    (it.buy_price >= 50 ? Math.min(Math.floor(it.buy_price * 0.02), 50_000_000) : 0)
                  : null;
              return (
                <div
                  key={`item-${it.item_id}`}
                  className={`cmdk-item ${idx === activeIdx ? "active" : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => executeEntry(entry)}
                >
                  {it.icon_url ? (
                    <img src={it.icon_url} alt="" className="item-icon sm" />
                  ) : (
                    <span className="item-icon sm placeholder" />
                  )}
                  <div className="cmdk-item-meta">
                    <span className="cmdk-item-title">{it.name}</span>
                    <span className="cmdk-item-sub">
                      ID {it.item_id}
                      {it.buy_limit ? ` · Limit ${it.buy_limit.toLocaleString()}/4h` : ""}
                      {it.buy_price ? ` · Buy ${formatGP(it.buy_price)}` : ""}
                      {it.sell_price ? ` · Sell ${formatGP(it.sell_price)}` : ""}
                      {margin !== null ? ` · Net ${margin >= 0 ? "+" : ""}${formatGP(margin)}` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSendToSlot(it);
                      onClose();
                    }}
                  >
                    To Slot
                  </button>
                  <button
                    type="button"
                    className={`btn-mini ${isTracked ? "tracked-pill" : "btn-track-pill"}`}
                    disabled={isTracked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onTrackItem({ item_id: it.item_id, name: it.name });
                    }}
                  >
                    {isTracked ? "Tracked" : "+ Track"}
                  </button>
                </div>
              );
            }

            return (
              <div key={entry.id}>
                {isActionStart && (
                  <div className="cmdk-section-label">Quick Actions</div>
                )}
                <div
                  className={`cmdk-item ${idx === activeIdx ? "active" : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => executeEntry(entry)}
                >
                  <Icon name={entry.icon} size={15} className="muted" />
                  <div className="cmdk-item-meta">
                    <span className="cmdk-item-title">{entry.title}</span>
                    <span className="cmdk-item-sub">{entry.subtitle}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="cmdk-footer">
          <span>↑↓ Navigate · Enter Select · Esc Close</span>
          <span>Shortcuts: 1–5 switch views · / or Ctrl+K search</span>
        </div>
      </div>
    </div>
  );
}
