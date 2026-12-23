import Icon from "./Icons";
import type { StatusInfo, WorkspaceTab } from "../types";
import type { StreamStatus } from "../lib/useEventStream";
import { relativeTime } from "../lib/format";

interface Props {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  trackedCount: number;
  portfolioActiveCount: number;
  status: StatusInfo | null;
  streamStatus: StreamStatus;
  unreadAlertsCount: number;
  activeAlertsCount: number;
  onOpenPalette: () => void;
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
  onCollectNow: () => void;
}

const TABS: { id: WorkspaceTab; label: string; icon: "chart" | "scanner" | "radar" | "briefcase" | "flask" }[] = [
  { id: "dashboard", label: "Dashboard", icon: "chart" },
  { id: "scanner", label: "Scanner", icon: "scanner" },
  { id: "radar", label: "Movers", icon: "radar" },
  { id: "portfolio", label: "Portfolio & Slots", icon: "briefcase" },
  { id: "recipes", label: "Crafting", icon: "flask" },
];

export default function Header({
  activeTab,
  onSelectTab,
  trackedCount,
  portfolioActiveCount,
  status,
  streamStatus,
  unreadAlertsCount,
  activeAlertsCount,
  onOpenPalette,
  onOpenAlerts,
  onOpenSettings,
  onCollectNow,
}: Props) {
  const apiOnline = status?.api_online ?? false;
  const pillCls =
    streamStatus === "live" && apiOnline
      ? "stream-live"
      : streamStatus === "connecting"
      ? "stream-connecting"
      : "stream-offline";
  const pillLabel =
    streamStatus === "live" && apiOnline
      ? "LIVE"
      : apiOnline
      ? "POLLING"
      : "OFFLINE";

  return (
    <header className="command-bar">
      <div className="command-left">
        <div
          className="brand-mark"
          onClick={() => onSelectTab("dashboard")}
          title="RS3 Grand Exchange Tracker"
        >
          <img src="/icon.png" alt="" className="brand-logo" width={28} height={28} />
          <span className="brand-title">RS3 GE Tracker</span>
          <span className="brand-ver">2.1</span>
        </div>

        <nav className="topbar-tabs" aria-label="Workspace navigation">
          {TABS.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              className={`topbar-tab ${activeTab === t.id ? "active" : ""}`}
              onClick={() => onSelectTab(t.id)}
              title={`${t.label} (Shortcut: ${idx + 1})`}
            >
              <Icon name={t.icon} size={14} />
              <span>{t.label}</span>
              {t.id === "dashboard" && (
                <span className="topbar-tab-badge">{trackedCount}</span>
              )}
              {t.id === "portfolio" && portfolioActiveCount > 0 && (
                <span className="topbar-tab-badge">{portfolioActiveCount}</span>
              )}
            </button>
          ))}
        </nav>
      </div>

      <div className="command-right">
        <button
          type="button"
          className="omni-trigger"
          onClick={onOpenPalette}
          title="Search items, switch views, or run quick actions (Ctrl+K or /)"
        >
          <Icon name="search" size={14} />
          <span className="omni-trigger-text">Search items or actions…</span>
          <kbd className="kbd-hint">Ctrl K</kbd>
        </button>

        <span
          className={`stream-pill ${pillCls}`}
          title={`SSE stream: ${streamStatus} · API: ${apiOnline ? "online" : "offline"}`}
        >
          <span className="dot" />
          {pillLabel}
        </span>

        <span className="sync-meta" title="Last successful collection">
          {relativeTime(status?.last_update)}
        </span>

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={onCollectNow}
          title="Sync prices now"
          aria-label="Sync prices now"
        >
          <Icon name="refresh" size={14} />
        </button>

        <button
          type="button"
          className={`topbar-icon-btn ${unreadAlertsCount > 0 ? "has-unread" : ""}`}
          onClick={onOpenAlerts}
          title={`Alerts & Activity (${activeAlertsCount} active, ${unreadAlertsCount} unread)`}
          aria-label="Open alerts and activity"
        >
          <Icon name="bell" size={14} />
          {(unreadAlertsCount > 0 || activeAlertsCount > 0) && (
            <span className="unread-dot-badge">
              {unreadAlertsCount > 0 ? unreadAlertsCount : activeAlertsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={onOpenSettings}
          title="Settings & Backup"
          aria-label="Open settings"
        >
          <Icon name="settings" size={14} />
        </button>
      </div>
    </header>
  );
}
