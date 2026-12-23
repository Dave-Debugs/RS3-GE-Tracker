import { useMemo, useState } from "react";
import {
  usePortfolio,
  usePortfolioAnalytics,
  useAddPortfolioItem,
  useClosePortfolioItem,
  useDeletePortfolioItem,
  useFlipHistory,
  useAddFlipHistory,
  useDeleteFlipHistory,
  useUpsertGeSlot,
  useGeSlots,
  useGeAccounts,
} from "../hooks";
import { api } from "../api";
import { useActiveGeAccount } from "../lib/account";
import ItemSearchInput from "./ItemSearchInput";
import GeSlotsBoard from "./GeSlotsBoard";
import EquityChart from "./EquityChart";
import Icon from "./Icons";
import { formatGP, formatGPExact, parseGPInput, relativeTime } from "../lib/format";
import { useToast } from "../context/ToastContext";
import type { PortfolioItem } from "../types";

interface Props {
  themeName: string;
  onInspectItem?: (itemId: number, name: string) => void;
}

type LedgerSort = "closed_at" | "net_profit" | "roi_pct" | "tax_paid";

export default function PortfolioView({ themeName, onInspectItem }: Props) {
  const [activeAccount] = useActiveGeAccount();
  const { data: accounts = ["Main"] } = useGeAccounts();
  const [accountFilter, setAccountFilter] = useState<string>("__ALL__");

  const { data: stats, isLoading, error } = usePortfolio(accountFilter);
  const { data: historyData } = useFlipHistory(accountFilter);
  const { data: analytics } = usePortfolioAnalytics(accountFilter);
  const { data: geSlots = [] } = useGeSlots(activeAccount);
  const addMutation = useAddPortfolioItem();
  const closeMutation = useClosePortfolioItem();
  const deleteMutation = useDeletePortfolioItem();
  const addFlipMutation = useAddFlipHistory();
  const deleteFlipMutation = useDeleteFlipHistory();
  const upsertSlotMutation = useUpsertGeSlot();
  const { toast } = useToast();

  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");

  const [showFlipLog, setShowFlipLog] = useState(false);
  const [flipItemId, setFlipItemId] = useState("");
  const [flipQty, setFlipQty] = useState("1");
  const [flipBuy, setFlipBuy] = useState("");
  const [flipSell, setFlipSell] = useState("");
  const [flipNotes, setFlipNotes] = useState("");

  const [closingLot, setClosingLot] = useState<PortfolioItem | null>(null);
  const [closeSellPrice, setCloseSellPrice] = useState("");
  const [closeQty, setCloseQty] = useState("");
  const [closeNotes, setCloseNotes] = useState("");

  const [ledgerSort, setLedgerSort] = useState<LedgerSort>("closed_at");
  const [ledgerAsc, setLedgerAsc] = useState(false);

  const sortedFlips = useMemo(() => {
    const list = [...(historyData?.flips || [])];
    list.sort((a, b) => {
      const av = Number(a[ledgerSort] ?? 0);
      const bv = Number(b[ledgerSort] ?? 0);
      return ledgerAsc ? av - bv : bv - av;
    });
    return list;
  }, [historyData?.flips, ledgerSort, ledgerAsc]);

  if (isLoading) return <div className="card"><p className="muted">Loading portfolio…</p></div>;
  if (error) return <div className="card"><p className="error-text">Error loading portfolio: {error.message}</p></div>;
  if (!stats) return null;

  const handleSortLedger = (col: LedgerSort) => {
    if (ledgerSort === col) setLedgerAsc(!ledgerAsc);
    else {
      setLedgerSort(col);
      setLedgerAsc(false);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedId = parseInt(itemId, 10);
    const parsedQty = parseGPInput(qty);
    const parsedPrice = parseGPInput(price);
    if (isNaN(parsedId)) return toast.error("Select an item from the search dropdown.");
    if (!parsedQty || parsedQty <= 0) return toast.error("Enter a quantity greater than 0.");
    if (parsedPrice === null || parsedPrice < 0) return toast.error("Enter a valid buy price.");

    addMutation.mutate(
      {
        item_id: parsedId,
        quantity: parsedQty,
        buy_price_per_item: parsedPrice,
        account_name: accountFilter === "__ALL__" ? activeAccount : accountFilter,
      },
      {
        onSuccess: () => {
          toast.success("Added position to portfolio");
          setItemId("");
          setQty("");
          setPrice("");
        },
        onError: (err) => toast.error(`Failed to add position: ${err.message}`),
      }
    );
  };

  const handleLogFlip = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedId = parseInt(flipItemId, 10);
    const parsedQty = parseGPInput(flipQty);
    const bPx = parseGPInput(flipBuy);
    const sPx = parseGPInput(flipSell);
    if (isNaN(parsedId)) return toast.error("Select an item from the search dropdown.");
    if (!parsedQty || parsedQty <= 0) return toast.error("Enter a valid quantity.");
    if (bPx === null || bPx < 0 || sPx === null || sPx < 0) {
      return toast.error("Enter valid buy and sell prices.");
    }

    addFlipMutation.mutate(
      {
        item_id: parsedId,
        quantity: parsedQty,
        buy_price: bPx,
        sell_price: sPx,
        notes: flipNotes.trim() || undefined,
        account_name: accountFilter === "__ALL__" ? activeAccount : accountFilter,
      },
      {
        onSuccess: () => {
          toast.success("Logged completed flip");
          setFlipItemId("");
          setFlipQty("1");
          setFlipBuy("");
          setFlipSell("");
          setFlipNotes("");
          setShowFlipLog(false);
        },
        onError: (err) => toast.error(`Failed to log flip: ${err.message}`),
      }
    );
  };

  const openCloseModal = (item: PortfolioItem) => {
    setClosingLot(item);
    setCloseSellPrice(String(item.current_price || item.buy_price_per_item));
    setCloseQty(String(item.quantity));
    setCloseNotes("");
  };

  const handleConfirmClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingLot) return;
    const sPx = parseGPInput(closeSellPrice);
    const sQty = parseGPInput(closeQty);
    if (sPx === null || sPx < 0) return toast.error("Enter a valid sell price.");
    if (!sQty || sQty <= 0 || sQty > closingLot.quantity) {
      return toast.error(`Quantity must be between 1 and ${closingLot.quantity.toLocaleString()}.`);
    }

    closeMutation.mutate(
      {
        port_id: closingLot.id,
        sell_price_per_item: sPx,
        quantity_sold: sQty,
        notes: closeNotes.trim() || undefined,
      },
      {
        onSuccess: (res) => {
          toast.success(
            `Sold ${sQty.toLocaleString()}x ${closingLot.name} (${res.net_profit >= 0 ? "+" : ""}${formatGP(res.net_profit)} net)`
          );
          setClosingLot(null);
        },
        onError: (err) => toast.error(`Failed to close position: ${err.message}`),
      }
    );
  };

  const handleSendHoldingToSellSlot = (item: PortfolioItem) => {
    const emptySlot = geSlots.find((s) => s.empty);
    const targetSlot = emptySlot ? emptySlot.slot_index : 1;
    upsertSlotMutation.mutate(
      {
        slot_index: targetSlot,
        item_id: item.item_id,
        offer_type: "sell",
        target_price: item.current_price || item.break_even_price || item.buy_price_per_item,
        quantity: item.quantity,
        buy_cost_ref: item.buy_price_per_item,
        reset_timer: false,
        account_name: item.account_name || activeAccount,
      },
      {
        onSuccess: () =>
          toast.success(`Listed ${item.name} in [${item.account_name || activeAccount}] Slot #${targetSlot}`),
        onError: (err) => toast.error(`Failed to list in GE Slot: ${err.message}`),
      }
    );
  };

  const netLiquidation = stats.net_liquidation_value ?? stats.current_value;
  const netUnrealized = stats.net_unrealized_profit ?? stats.unrealized_profit;
  const totalTax = stats.total_tax ?? 0;
  const netProfitPct =
    stats.total_cost > 0 ? ((netUnrealized / stats.total_cost) * 100).toFixed(2) : "0.00";

  const previewCloseSell = parseGPInput(closeSellPrice) ?? 0;
  const previewCloseQty = Math.min(closingLot?.quantity ?? 1, Math.max(1, parseGPInput(closeQty) ?? 1));
  const previewCloseTaxPerItem =
    previewCloseSell >= 50 ? Math.min(Math.floor(previewCloseSell * 0.02), 50_000_000) : 0;
  const previewCloseNetProfit = closingLot
    ? (previewCloseSell - previewCloseTaxPerItem - closingLot.buy_price_per_item) * previewCloseQty
    : 0;

  return (
    <div className="portfolio-stack">
      <GeSlotsBoard onInspectItem={onInspectItem} />

      <EquityChart analytics={analytics} themeName={themeName} onInspectItem={onInspectItem} />

      <div className="card">
        <div className="portfolio-hero">
          <div>
            <div className="hero-label">Net Liquidation Value (After 2% Tax)</div>
            <div className="hero-value">{netLiquidation.toLocaleString()} gp</div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
              Gross: {stats.current_value.toLocaleString()} gp · Est. Tax: -{formatGP(totalTax)} gp
            </div>
          </div>

          <div>
            <div className="hero-label">Unrealized Net P/L</div>
            <div className={`hero-profit ${netUnrealized > 0 ? "up" : netUnrealized < 0 ? "down" : "neutral"}`}>
              {netUnrealized > 0 ? "+" : ""}{netUnrealized.toLocaleString()} gp ({netProfitPct}%)
            </div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
              Cost Basis: {stats.total_cost.toLocaleString()} gp
            </div>
          </div>

          <div>
            <div className="hero-label">Realized Lifetime Profit</div>
            <div
              className={`hero-profit ${
                (historyData?.total_realized_profit ?? 0) > 0
                  ? "up"
                  : (historyData?.total_realized_profit ?? 0) < 0
                  ? "down"
                  : "neutral"
              }`}
            >
              {(historyData?.total_realized_profit ?? 0) > 0 ? "+" : ""}
              {(historyData?.total_realized_profit ?? 0).toLocaleString()} gp
            </div>
            <div className="muted" style={{ fontSize: "12px", marginTop: "4px" }}>
              {historyData?.trades_count ?? 0} flips · Win rate:{" "}
              <strong>{historyData?.win_rate_pct ?? 0}%</strong>
            </div>
          </div>
        </div>

        <div className="card-head">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <h2>Open Holdings</h2>
            {accounts.length > 1 && (
              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                style={{ padding: "3px 8px", fontSize: "12px" }}
              >
                <option value="__ALL__">All Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc} value={acc}>{acc}</option>
                ))}
              </select>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span className="muted" style={{ fontSize: "12px" }}>
              Supports shorthand: <code>250k</code>, <code>12.5m</code>, <code>1.2b</code>
            </span>
            <a
              href={api.portfolioExportUrl("holdings", accountFilter)}
              download
              className="btn btn-ghost btn-sm"
              style={{ textDecoration: "none" }}
            >
              <Icon name="download" size={12} /> Export CSV
            </a>
          </div>
        </div>

        <form className="add-inline-form" onSubmit={handleAdd}>
          <label>
            Item
            <ItemSearchInput
              value={itemId}
              onChange={setItemId}
              onSelect={(item) => {
                if (item.sell_price && !price) setPrice(String(item.sell_price));
                else if (item.current_price && !price) setPrice(String(item.current_price));
                if (item.buy_limit && !qty) setQty(String(item.buy_limit));
              }}
              placeholder="Search item…"
            />
          </label>
          <label>
            Quantity
            <input type="text" value={qty} onChange={(e) => setQty(e.target.value)} required placeholder="e.g. 10k" />
          </label>
          <label>
            Avg. Buy Price
            <input type="text" value={price} onChange={(e) => setPrice(e.target.value)} required placeholder="e.g. 2.5m" />
          </label>
          <button type="submit" className="btn btn-primary" style={{ height: "36px" }}>
            <Icon name="plus" size={14} /> Add Position
          </button>
        </form>

        {closingLot && (
          <form onSubmit={handleConfirmClose} className="close-lot-box">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong>
                Sell / Close: {closingLot.name} (Bought {formatGPExact(closingLot.buy_price_per_item)} · Break-even {formatGPExact(closingLot.break_even_price)})
              </strong>
              <button type="button" className="icon-btn" onClick={() => setClosingLot(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="close-lot-grid">
              <label>
                <span>Quantity Sold (Max {closingLot.quantity.toLocaleString()})</span>
                <input type="text" value={closeQty} onChange={(e) => setCloseQty(e.target.value)} required />
              </label>
              <label>
                <span>Sell Price / Item</span>
                <input type="text" value={closeSellPrice} onChange={(e) => setCloseSellPrice(e.target.value)} required />
              </label>
              <label>
                <span>Notes (Optional)</span>
                <input type="text" placeholder="e.g. Overnight flip" value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary" style={{ height: "36px" }}>
                Confirm ({previewCloseNetProfit >= 0 ? "+" : ""}{formatGP(previewCloseNetProfit)})
              </button>
            </div>
          </form>
        )}

        <div>
          <div className="portfolio-row muted" style={{ fontSize: "11px", fontWeight: 700 }}>
            <div />
            <div>Asset &amp; Break-Even</div>
            <div style={{ textAlign: "right" }}>Net Value</div>
            <div style={{ textAlign: "right" }}>Live vs Avg Buy</div>
            <div style={{ textAlign: "right" }}>Net P/L</div>
            <div style={{ textAlign: "right" }}>Actions</div>
          </div>
          {stats.items.map((item) => {
            const current = item.current_price || item.buy_price_per_item;
            const netProfit =
              item.lot_net_profit ??
              (current - (item.tax_per_item ?? 0) - item.buy_price_per_item) * item.quantity;
            const netVal = item.lot_net_value ?? current * item.quantity;
            const costBasis = item.buy_price_per_item * item.quantity;
            const roiPct = costBasis > 0 ? ((netProfit / costBasis) * 100).toFixed(2) : "0.00";
            return (
              <div key={item.id} className="portfolio-row">
                {item.icon_url || item.icon ? (
                  <img src={item.icon_url || item.icon || ""} alt="" className="item-icon sm" />
                ) : (
                  <span className="item-icon sm placeholder" />
                )}
                <div
                  className="tracked-name"
                  style={{ cursor: onInspectItem ? "pointer" : "default" }}
                  onClick={() => onInspectItem?.(item.item_id, item.name)}
                >
                  <span className="name">
                    {item.name}
                    {accounts.length > 1 && item.account_name && (
                      <span className="badge members" style={{ marginLeft: "6px" }}>
                        {item.account_name}
                      </span>
                    )}
                  </span>
                  <span className="sub">Break-even: {formatGP(item.break_even_price)} gp</span>
                </div>
                <div className="tracked-price">
                  <div className="main-val">{formatGP(netVal)}</div>
                  <div className="sub">{item.quantity.toLocaleString()} units</div>
                </div>
                <div className="tracked-price">
                  <div className="main-val">{formatGP(current)}</div>
                  <div className="sub">Bought {formatGP(item.buy_price_per_item)}</div>
                </div>
                <div
                  className="tracked-price"
                  style={{ color: netProfit > 0 ? "var(--up)" : netProfit < 0 ? "var(--down)" : "inherit" }}
                >
                  <div className="main-val" style={{ color: "inherit" }}>
                    {netProfit > 0 ? "+" : ""}{formatGP(netProfit)}
                  </div>
                  <div className="sub">{netProfit > 0 ? "+" : ""}{roiPct}% net</div>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn-mini btn-track-pill" onClick={() => openCloseModal(item)}>
                    Sell / Close
                  </button>
                  <button type="button" className="btn-mini" onClick={() => handleSendHoldingToSellSlot(item)}>
                    Slot
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      deleteMutation.mutate(item.id, {
                        onSuccess: () => toast.success(`Removed ${item.name}`),
                      })
                    }
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              </div>
            );
          })}
          {stats.items.length === 0 && (
            <div className="empty-hint muted" style={{ textAlign: "center", padding: "24px" }}>
              No open positions. Add an item above or complete a Buy Offer from the 8-Slot GE Board.
            </div>
          )}
        </div>

        <div style={{ marginTop: "24px", borderTop: "1px solid var(--card-border)", paddingTop: "16px" }}>
          <div className="card-head">
            <div>
              <h2>Realized Flip Ledger</h2>
              <span className="muted" style={{ fontSize: "12px" }}>
                Completed trades net of 2% GE tax
                {historyData && historyData.trades_count > 0
                  ? ` · Total Tax Paid: -${formatGP(historyData.total_tax_paid)} gp`
                  : ""}
              </span>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <a
                href={api.portfolioExportUrl("flips", accountFilter)}
                download
                className="btn btn-ghost btn-sm"
                style={{ textDecoration: "none" }}
              >
                <Icon name="download" size={12} /> Export CSV
              </a>
              <button
                type="button"
                className="btn btn-track btn-sm"
                onClick={() => setShowFlipLog((v) => !v)}
              >
                <Icon name={showFlipLog ? "close" : "plus"} size={13} />
                {showFlipLog ? "Cancel" : "Log Completed Flip"}
              </button>
            </div>
          </div>

          {showFlipLog && (
            <form className="add-inline-form flip-log" onSubmit={handleLogFlip}>
              <label>
                Item
                <ItemSearchInput
                  value={flipItemId}
                  onChange={setFlipItemId}
                  onSelect={(it) => {
                    if (it.sell_price && !flipBuy) setFlipBuy(String(it.sell_price));
                    if (it.buy_price && !flipSell) setFlipSell(String(it.buy_price));
                  }}
                  placeholder="Search item…"
                />
              </label>
              <label>
                Qty
                <input type="text" value={flipQty} onChange={(e) => setFlipQty(e.target.value)} required />
              </label>
              <label>
                Buy / ea
                <input type="text" value={flipBuy} onChange={(e) => setFlipBuy(e.target.value)} required placeholder="e.g. 1.2m" />
              </label>
              <label>
                Sell / ea
                <input type="text" value={flipSell} onChange={(e) => setFlipSell(e.target.value)} required placeholder="e.g. 1.3m" />
              </label>
              <label>
                Notes
                <input type="text" value={flipNotes} onChange={(e) => setFlipNotes(e.target.value)} placeholder="Optional" />
              </label>
              <button type="submit" className="btn btn-primary" style={{ height: "36px" }}>
                Save Flip
              </button>
            </form>
          )}

          {sortedFlips.length > 0 ? (
            <div className="table-scroll">
              <table className="table scanner-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Buy Price</th>
                    <th className="num">Sell Price</th>
                    <th className="num sortable" onClick={() => handleSortLedger("tax_paid")}>
                      2% Tax{ledgerSort === "tax_paid" ? (ledgerAsc ? " ▲" : " ▼") : ""}
                    </th>
                    <th className="num sortable" onClick={() => handleSortLedger("net_profit")}>
                      Net Profit{ledgerSort === "net_profit" ? (ledgerAsc ? " ▲" : " ▼") : ""}
                    </th>
                    <th className="num sortable" onClick={() => handleSortLedger("roi_pct")}>
                      ROI %{ledgerSort === "roi_pct" ? (ledgerAsc ? " ▲" : " ▼") : ""}
                    </th>
                    <th className="num sortable" onClick={() => handleSortLedger("closed_at")}>
                      Closed{ledgerSort === "closed_at" ? (ledgerAsc ? " ▲" : " ▼") : ""}
                    </th>
                    <th className="num"></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedFlips.map((f) => {
                    const isPos = f.net_profit >= 0;
                    return (
                      <tr key={f.id} onClick={() => onInspectItem?.(f.item_id, f.name || `Item ${f.item_id}`)}>
                        <td>
                          <div className="scanner-item-wrap">
                            {f.icon_url ? (
                              <img src={f.icon_url} alt="" className="item-icon sm" />
                            ) : (
                              <span className="item-icon sm placeholder" />
                            )}
                            <div>
                              <span className="item-name">
                                {f.name || `Item ${f.item_id}`}
                                {accounts.length > 1 && f.account_name && (
                                  <span className="badge members" style={{ marginLeft: "6px" }}>
                                    {f.account_name}
                                  </span>
                                )}
                              </span>
                              {f.notes && <div className="muted" style={{ fontSize: "11px" }}>{f.notes}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="num">{f.quantity.toLocaleString()}</td>
                        <td className="num">{formatGP(f.buy_price)}</td>
                        <td className="num">{formatGP(f.sell_price)}</td>
                        <td className="num muted">-{formatGP(f.tax_paid)}</td>
                        <td className={`num ${isPos ? "up" : "down"}`} style={{ fontWeight: 700 }}>
                          {isPos ? "+" : ""}{formatGP(f.net_profit)}
                        </td>
                        <td className={`num ${isPos ? "up" : "down"}`}>
                          {isPos ? "+" : ""}{f.roi_pct.toFixed(2)}%
                        </td>
                        <td className="num muted">{relativeTime(f.closed_at)}</td>
                        <td className="num" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="icon-btn danger"
                            onClick={() => deleteFlipMutation.mutate(f.id)}
                          >
                            <Icon name="trash" size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-hint muted" style={{ textAlign: "center", padding: "20px" }}>
              No realized flips recorded yet. Use <strong>Log Completed Flip</strong> or close an open holding.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
