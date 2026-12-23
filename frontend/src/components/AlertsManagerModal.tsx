import { useEffect, useState } from "react";
import {
  useAlerts,
  useAlertEvents,
  useCreateAlert,
  useUpdateAlert,
  useDeleteAlert,
  useMarkAlertEventsRead,
  useClearAlertEvents,
} from "../hooks";
import ItemSearchInput from "./ItemSearchInput";
import Icon from "./Icons";
import { formatGP, parseGPInput, relativeTime } from "../lib/format";
import { useToast } from "../context/ToastContext";
import type { AlertMetric } from "../types";

interface Props {
  open: boolean;
  onClose: () => void;
}

const METRIC_SHORT: Record<string, string> = {
  either: "Price",
  high: "Insta-Buy",
  low: "Insta-Sell",
  net_margin: "Net Margin",
  volume_24h: "24h Vol",
};

export default function AlertsManagerModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<"rules" | "feed">("rules");
  const { data: alerts = [], isLoading } = useAlerts();
  const { data: eventsData } = useAlertEvents();
  const createAlert = useCreateAlert();
  const updateAlert = useUpdateAlert();
  const deleteAlert = useDeleteAlert();
  const markRead = useMarkAlertEventsRead();
  const clearEvents = useClearAlertEvents();
  const { toast } = useToast();

  const [itemId, setItemId] = useState("");
  const [metric, setMetric] = useState<AlertMetric>("either");
  const [condition, setCondition] = useState(">=");
  const [threshold, setThreshold] = useState("");
  const [cooldown, setCooldown] = useState("0");

  useEffect(() => {
    if (open && tab === "feed" && (eventsData?.unread_count ?? 0) > 0) {
      markRead.mutate();
    }
  }, [open, tab]);

  if (!open) return null;

  const events = eventsData?.events || [];
  const unreadCount = eventsData?.unread_count ?? 0;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedId = parseInt(itemId, 10);
    const parsedVal = parseGPInput(threshold);
    if (isNaN(parsedId)) return toast.error("Select an item first.");
    if (parsedVal === null || parsedVal < 0) return toast.error("Enter a valid threshold (e.g. 150k or 2.5m).");

    createAlert.mutate(
      {
        item_id: parsedId,
        condition,
        threshold_price: parsedVal,
        metric,
        cooldown_minutes: parseInt(cooldown, 10) || 0,
      },
      {
        onSuccess: () => {
          toast.success("Alert rule created");
          setItemId("");
          setThreshold("");
        },
        onError: (err) => toast.error(`Failed to create alert: ${err.message}`),
      }
    );
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        <div className="card-head">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <Icon name="bell" size={17} />
            <h2>Alerts &amp; Activity</h2>
            <div className="seg">
              <button
                type="button"
                className={`seg-btn ${tab === "rules" ? "active" : ""}`}
                onClick={() => setTab("rules")}
              >
                Rules ({alerts.length})
              </button>
              <button
                type="button"
                className={`seg-btn ${tab === "feed" ? "active" : ""}`}
                onClick={() => setTab("feed")}
              >
                Activity ({events.length}{unreadCount > 0 ? ` · ${unreadCount} new` : ""})
              </button>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <Icon name="close" size={15} />
          </button>
        </div>

        {tab === "rules" && (
          <>
            <form className="alert-create-grid" onSubmit={handleCreate}>
              <label>
                Item
                <ItemSearchInput
                  value={itemId}
                  onChange={setItemId}
                  onSelect={(it) => {
                    if (!threshold && (it.buy_price || it.current_price)) {
                      setThreshold(String(it.buy_price || it.current_price));
                    }
                  }}
                  placeholder="Search item…"
                />
              </label>
              <label>
                Metric
                <select value={metric} onChange={(e) => setMetric(e.target.value as AlertMetric)} style={{ height: "36px" }}>
                  <option value="either">Any Price</option>
                  <option value="high">Insta-Buy</option>
                  <option value="low">Insta-Sell</option>
                  <option value="net_margin">Net Margin</option>
                  <option value="volume_24h">24h Vol</option>
                </select>
              </label>
              <label>
                Cond
                <select value={condition} onChange={(e) => setCondition(e.target.value)} style={{ height: "36px" }}>
                  <option value=">=">&gt;=</option>
                  <option value="<=">&lt;=</option>
                  <option value=">">&gt;</option>
                  <option value="<">&lt;</option>
                </select>
              </label>
              <label>
                Value
                <input
                  type="text"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  placeholder="e.g. 2.5m"
                  style={{ height: "36px" }}
                />
              </label>
              <label>
                Repeat
                <select value={cooldown} onChange={(e) => setCooldown(e.target.value)} style={{ height: "36px" }}>
                  <option value="0">Once</option>
                  <option value="15">15m</option>
                  <option value="60">1h</option>
                  <option value="240">4h</option>
                </select>
              </label>
              <button type="submit" className="btn btn-primary" style={{ height: "36px" }}>
                Add
              </button>
            </form>

            {isLoading ? (
              <p className="muted">Loading alerts…</p>
            ) : alerts.length === 0 ? (
              <div className="empty-hint muted" style={{ textAlign: "center", padding: "24px" }}>
                No alert rules configured yet. Use the form above or click the bell icon on any item.
              </div>
            ) : (
              <div className="alerts-list">
                {alerts.map((a) => {
                  const itemName = a.name || `Item ${a.item_id}`;
                  const isTriggered = !a.active && a.last_triggered;
                  const metricTag = METRIC_SHORT[a.metric || "either"] || "Price";
                  return (
                    <div key={a.id} className="alert-item-card">
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                        {a.icon_url ? (
                          <img src={a.icon_url} alt="" className="item-icon sm" />
                        ) : (
                          <span className="item-icon sm placeholder" />
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: "13px" }}>{itemName}</div>
                          <div className="muted" style={{ fontSize: "11px" }}>
                            {a.current_price ? `Live ${formatGP(a.current_price)}` : `ID ${a.item_id}`}
                            {a.latest_net_margin != null ? ` · Margin +${formatGP(a.latest_net_margin)}` : ""}
                            {a.cooldown_minutes && a.cooldown_minutes > 0 ? ` · Every ${a.cooldown_minutes}m` : " · One-shot"}
                            {a.last_triggered ? ` · Last ${relativeTime(a.last_triggered)}` : ""}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <div className="tabular-nums" style={{ fontWeight: 700, color: "var(--accent)" }}>
                          {metricTag} {a.condition} {formatGP(a.threshold_price)}
                        </div>
                        <span className={`pill ${a.active ? "pill-online" : isTriggered ? "pill-accent" : "pill-dim"}`}>
                          {a.active ? "Active" : isTriggered ? "Triggered" : "Paused"}
                        </span>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => updateAlert.mutate({ id: a.id, active: !a.active })}
                        >
                          {a.active ? "Pause" : "Resume"}
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() =>
                            deleteAlert.mutate(a.id, {
                              onSuccess: () => toast.success(`Removed alert for ${itemName}`),
                            })
                          }
                        >
                          <Icon name="trash" size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === "feed" && (
          <>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginBottom: "8px" }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={unreadCount === 0}
                onClick={() => markRead.mutate()}
              >
                Mark all read
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={events.length === 0}
                onClick={() => clearEvents.mutate()}
              >
                Clear history
              </button>
            </div>
            {events.length === 0 ? (
              <div className="empty-hint muted" style={{ textAlign: "center", padding: "28px" }}>
                No triggered alerts or 4h GE slot resets logged yet.
              </div>
            ) : (
              <div className="alerts-list">
                {events.map((ev) => (
                  <div key={ev.id} className="alert-item-card">
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                      {ev.icon_url ? (
                        <img src={ev.icon_url} alt="" className="item-icon sm" />
                      ) : (
                        <span className="pill pill-accent">
                          <Icon name={ev.event_type === "slot_reset" ? "clock" : "bell"} size={12} />
                        </span>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: "13px" }}>{ev.title}</div>
                        <div className="muted" style={{ fontSize: "11.5px" }}>{ev.message}</div>
                      </div>
                    </div>
                    <span className="muted" style={{ fontSize: "11px", whiteSpace: "nowrap" }}>
                      {relativeTime(ev.triggered_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
