import { useState } from "react";
import { useMovers, useTrackItem, useGeSlots, useUpsertGeSlot } from "../hooks";
import { changeClass, formatGP, formatPct, formatVolume } from "../lib/format";
import { useActiveGeAccount } from "../lib/account";
import { useToast } from "../context/ToastContext";
import DealBadge from "./DealBadge";
import Icon from "./Icons";

interface Props {
  trackedIds: Set<number>;
  onInspectItem: (itemId: number, name: string) => void;
}

export default function MarketRadarView({ trackedIds, onInspectItem }: Props) {
  const [period, setPeriod] = useState<"24h" | "7d">("24h");
  const { data, isLoading, error } = useMovers(period, 15);
  const trackMut = useTrackItem();
  const [activeAccount] = useActiveGeAccount();
  const { data: geSlots = [] } = useGeSlots(activeAccount);
  const upsertSlot = useUpsertGeSlot();
  const { toast } = useToast();

  const handleTrack = (itemId: number, name: string) => {
    trackMut.mutate(itemId, {
      onSuccess: () => toast.success(`Tracking ${name}`),
      onError: (e) => toast.error(`Could not track: ${e.message}`),
    });
  };

  const handleSlot = (itemId: number, name: string, price: number, limit?: number | null) => {
    const empty = geSlots.find((s) => s.empty);
    const slotIndex = empty ? empty.slot_index : 1;
    upsertSlot.mutate(
      {
        slot_index: slotIndex,
        item_id: itemId,
        offer_type: "buy",
        target_price: price,
        quantity: limit && limit > 0 ? limit : 1,
        reset_timer: true,
        account_name: activeAccount,
      },
      {
        onSuccess: () => toast.success(`Sent ${name} to [${activeAccount}] Slot #${slotIndex}`),
        onError: (e) => toast.error(`Failed to assign slot: ${e.message}`),
      }
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="card">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2>Market Movers &amp; Spreads</h2>
            <span className="muted" style={{ fontSize: "12px" }}>
              24h and 7d price changes, daily GP volume, and active flip spreads
            </span>
          </div>
          <div className="seg">
            {(["24h", "7d"] as const).map((p) => (
              <button
                key={p}
                type="button"
                className={`seg-btn ${period === p ? "active" : ""}`}
                onClick={() => setPeriod(p)}
              >
                {p.toUpperCase()} Window
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="banner">Market radar unavailable: {error.message}</div>}
      {isLoading && <div className="card muted">Loading movers...</div>}

      {data && (
        <div className="radar-grid">
          <section className="card radar-card">
            <div className="card-head">
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Icon name="arrowUp" size={14} className="up" /> Top {period.toUpperCase()} Gainers
              </h2>
              <span className="pill pill-online">Momentum</span>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Price</th>
                    <th className="num">Change</th>
                    <th className="num">24h Vol</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.gainers.map((m) => {
                    const tracked = trackedIds.has(m.item_id);
                    return (
                      <tr key={m.item_id} onClick={() => onInspectItem(m.item_id, m.name)}>
                        <td>
                          <div className="scanner-item-wrap">
                            {m.icon_url ? <img src={m.icon_url} alt="" className="item-icon sm" /> : <span className="item-icon sm placeholder" />}
                            <span className="item-name">{m.name}</span>
                          </div>
                        </td>
                        <td className="num">{formatGP(m.current_price)}</td>
                        <td className={`num ${changeClass(m.change_pct)}`} style={{ fontWeight: 700 }}>{formatPct(m.change_pct)}</td>
                        <td className="num muted">{formatVolume(m.volume_24h)}</td>
                        <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`btn-mini ${tracked ? "tracked-pill" : "btn-track-pill"}`}
                            disabled={tracked}
                            onClick={() => handleTrack(m.item_id, m.name)}
                          >
                            {tracked ? "Tracked" : "+ Track"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!data.gainers.length && <tr><td colSpan={5} className="empty-cell">No gainers recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card radar-card">
            <div className="card-head">
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Icon name="arrowDown" size={14} className="down" /> Biggest {period.toUpperCase()} Pullbacks
              </h2>
              <span className="pill pill-offline">Dips</span>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Price</th>
                    <th className="num">Change</th>
                    <th className="num">24h Vol</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.losers.map((m) => {
                    const tracked = trackedIds.has(m.item_id);
                    return (
                      <tr key={m.item_id} onClick={() => onInspectItem(m.item_id, m.name)}>
                        <td>
                          <div className="scanner-item-wrap">
                            {m.icon_url ? <img src={m.icon_url} alt="" className="item-icon sm" /> : <span className="item-icon sm placeholder" />}
                            <span className="item-name">{m.name}</span>
                          </div>
                        </td>
                        <td className="num">{formatGP(m.current_price)}</td>
                        <td className={`num ${changeClass(m.change_pct)}`} style={{ fontWeight: 700 }}>{formatPct(m.change_pct)}</td>
                        <td className="num muted">{formatVolume(m.volume_24h)}</td>
                        <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className={`btn-mini ${tracked ? "tracked-pill" : "btn-track-pill"}`}
                            disabled={tracked}
                            onClick={() => handleTrack(m.item_id, m.name)}
                          >
                            {tracked ? "Tracked" : "+ Track"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!data.losers.length && <tr><td colSpan={5} className="empty-cell">No losers recorded yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card radar-card">
            <div className="card-head">
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Icon name="coins" size={14} /> Top GP Turnover (24h)
              </h2>
              <span className="pill pill-accent">Liquidity</span>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Price</th>
                    <th className="num">Units</th>
                    <th className="num">GP Turnover</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.most_valuable || data.highest_volume).map((m) => (
                    <tr key={m.item_id} onClick={() => onInspectItem(m.item_id, m.name)}>
                      <td>
                        <div className="scanner-item-wrap">
                          {m.icon_url ? <img src={m.icon_url} alt="" className="item-icon sm" /> : <span className="item-icon sm placeholder" />}
                          <span className="item-name">{m.name}</span>
                        </div>
                      </td>
                      <td className="num">{formatGP(m.current_price)}</td>
                      <td className="num muted">{formatVolume(m.volume_24h)}</td>
                      <td className="num profit-highlight">{formatGP(m.gp_turnover_24h)}</td>
                    </tr>
                  ))}
                  {!(data.most_valuable?.length || data.highest_volume.length) && (
                    <tr><td colSpan={4} className="empty-cell">Not enough hourly data yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card radar-card">
            <div className="card-head">
              <h2 style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Icon name="bolt" size={14} /> Active Flip Spreads
              </h2>
              <span className="pill pill-warn">2% Tax Adj</span>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="center">Tier</th>
                    <th className="num">Net / ea</th>
                    <th className="num">4h Profit</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.flash_spreads || []).map((f) => (
                    <tr key={f.item_id} onClick={() => onInspectItem(f.item_id, f.name)}>
                      <td>
                        <div className="scanner-item-wrap">
                          {f.icon_url ? <img src={f.icon_url} alt="" className="item-icon sm" /> : <span className="item-icon sm placeholder" />}
                          <span className="item-name">{f.name}</span>
                        </div>
                      </td>
                      <td className="center"><DealBadge score={f.deal_score} tier={f.deal_tier} /></td>
                      <td className="num up">+{formatGP(f.net_profit)}</td>
                      <td className="num profit-highlight">+{formatGP(f.limit_profit_4h)}</td>
                      <td className="num actions-cell" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn-mini"
                          onClick={() => handleSlot(f.item_id, f.name, f.sell_price, f.buy_limit)}
                        >
                          Slot
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!(data.flash_spreads?.length) && (
                    <tr><td colSpan={5} className="empty-cell">No liquid spreads available yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
