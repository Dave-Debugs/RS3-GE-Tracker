import { useEffect, useState } from "react";
import {
  useGeAccounts,
  useAddGeAccount,
  useDeleteGeAccount,
  useGeSlots,
  useUpsertGeSlot,
  useCompleteGeSlot,
  useClearGeSlot,
} from "../hooks";
import ItemSearchInput from "./ItemSearchInput";
import CopyGpButton from "./CopyGpButton";
import Icon from "./Icons";
import { useActiveGeAccount } from "../lib/account";
import { formatGP, formatDurationSeconds, parseGPInput } from "../lib/format";
import { useToast } from "../context/ToastContext";
import type { GeSlot } from "../types";

interface Props {
  onInspectItem?: (itemId: number, name: string) => void;
}

const FOUR_HOURS = 4 * 3600;

export default function GeSlotsBoard({ onInspectItem }: Props) {
  const [activeAccount, setActiveAccount] = useActiveGeAccount();
  const { data: accounts = ["Main"] } = useGeAccounts();
  const addAccMut = useAddGeAccount();
  const delAccMut = useDeleteGeAccount();

  const { data: slots = [], isLoading } = useGeSlots(activeAccount);
  const upsertMut = useUpsertGeSlot();
  const completeMut = useCompleteGeSlot();
  const clearMut = useClearGeSlot();
  const { toast } = useToast();

  const [addingAccount, setAddingAccount] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");

  const [nowTick, setNowTick] = useState<number>(() => Math.floor(Date.now() / 1000));
  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [itemId, setItemId] = useState<string>("");
  const [offerType, setOfferType] = useState<"buy" | "sell">("buy");
  const [targetPrice, setTargetPrice] = useState<string>("");
  const [buyCostRef, setBuyCostRef] = useState<string>("");
  const [qty, setQty] = useState<string>("1");

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowTick(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (accounts.length > 0 && !accounts.includes(activeAccount)) {
      setActiveAccount(accounts[0]);
    }
  }, [accounts, activeAccount, setActiveAccount]);

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAccountName.trim();
    if (!name) return;
    addAccMut.mutate(name, {
      onSuccess: () => {
        setActiveAccount(name);
        setNewAccountName("");
        setAddingAccount(false);
        toast.success(`Added account profile "${name}"`);
      },
      onError: (err) => toast.error(`Could not add account: ${err.message}`),
    });
  };

  const handleDeleteAccount = (name: string) => {
    if (name === "Main") return;
    delAccMut.mutate(name, {
      onSuccess: () => {
        if (activeAccount === name) setActiveAccount("Main");
        toast.info(`Removed account profile "${name}"`);
      },
      onError: (err) => toast.error(`Could not remove account: ${err.message}`),
    });
  };

  const openSlotEditor = (slot: GeSlot) => {
    setEditingSlot(slot.slot_index);
    if (!slot.empty && slot.item_id) {
      setItemId(String(slot.item_id));
      setOfferType(slot.offer_type || "buy");
      setTargetPrice(String(slot.target_price || ""));
      setBuyCostRef(slot.buy_cost_ref ? String(slot.buy_cost_ref) : "");
      setQty(String(slot.quantity || 1));
    } else {
      setItemId("");
      setOfferType("buy");
      setTargetPrice("");
      setBuyCostRef("");
      setQty("1");
    }
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    const parsedId = parseInt(itemId, 10);
    const parsedPrice = parseGPInput(targetPrice);
    const parsedQty = parseGPInput(qty);
    const parsedRef = parseGPInput(buyCostRef);

    if (isNaN(parsedId) || parsedId <= 0) {
      toast.error("Please select an item from the search dropdown.");
      return;
    }
    if (!parsedPrice || parsedPrice <= 0) {
      toast.error("Please enter a valid offer price (e.g. 2.5m or 500k).");
      return;
    }
    if (!parsedQty || parsedQty <= 0) {
      toast.error("Please enter a valid quantity.");
      return;
    }

    upsertMut.mutate(
      {
        slot_index: editingSlot,
        item_id: parsedId,
        offer_type: offerType,
        target_price: parsedPrice,
        quantity: parsedQty,
        buy_cost_ref: offerType === "sell" ? parsedRef : null,
        reset_timer: true,
        account_name: activeAccount,
      },
      {
        onSuccess: () => {
          toast.success(`Assigned [${activeAccount}] GE Slot #${editingSlot}`);
          setEditingSlot(null);
        },
        onError: (err) => toast.error(`Failed to update slot: ${err.message}`),
      }
    );
  };

  const handleComplete = (slot: GeSlot, action: "portfolio" | "flip") => {
    completeMut.mutate(
      { slot_index: slot.slot_index, action, account_name: activeAccount },
      {
        onSuccess: () => {
          toast.success(
            action === "portfolio"
              ? `Moved ${slot.name} to ${activeAccount} holdings`
              : `Logged ${slot.name} to ${activeAccount} Flip Ledger`
          );
        },
        onError: (err) => toast.error(`Could not complete slot: ${err.message}`),
      }
    );
  };

  const handleResetTimer = (slot: GeSlot) => {
    if (!slot.item_id || !slot.target_price || !slot.quantity) return;
    upsertMut.mutate(
      {
        slot_index: slot.slot_index,
        item_id: slot.item_id,
        offer_type: slot.offer_type || "buy",
        target_price: slot.target_price,
        quantity: slot.quantity,
        buy_cost_ref: slot.buy_cost_ref,
        reset_timer: true,
        account_name: activeAccount,
      },
      {
        onSuccess: () =>
          toast.info(`Reset 4h limit timer for [${activeAccount}] Slot #${slot.slot_index}`),
      }
    );
  };

  if (isLoading) {
    return (
      <section className="card">
        <p className="muted">Loading 8-Slot GE Board…</p>
      </section>
    );
  }

  const activeSlotsCount = slots.filter((s) => !s.empty).length;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2 style={{ display: "inline-flex", alignItems: "center" }}>
            8-Slot Grand Exchange Board
            <span className="count-badge">{activeSlotsCount} / 8</span>
          </h2>
          <div className="muted" style={{ fontSize: "12px", marginTop: "2px" }}>
            Multi-account GE offers, outbid alerts, and 4-hour buy limit timers
          </div>
        </div>

        <div className="account-switcher">
          <Icon name="users" size={13} className="muted" />
          <div className="account-pills">
            {accounts.map((acc) => (
              <button
                key={acc}
                type="button"
                className={`account-pill ${activeAccount === acc ? "active" : ""}`}
                onClick={() => {
                  setActiveAccount(acc);
                  setEditingSlot(null);
                }}
              >
                <span>{acc}</span>
                {acc !== "Main" && (
                  <span
                    className="cat-delete-btn"
                    title={`Delete account "${acc}"`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteAccount(acc);
                    }}
                  >
                    <Icon name="close" size={10} />
                  </span>
                )}
              </button>
            ))}
          </div>
          {addingAccount ? (
            <form onSubmit={handleAddAccount} className="account-add-form">
              <input
                type="text"
                placeholder="Alt name…"
                maxLength={24}
                autoFocus
                value={newAccountName}
                onChange={(e) => setNewAccountName(e.target.value)}
                style={{ width: "106px", padding: "3px 7px", fontSize: "12px" }}
              />
              <button type="submit" className="btn-mini btn-track-pill">
                Add
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => {
                  setAddingAccount(false);
                  setNewAccountName("");
                }}
              >
                <Icon name="close" size={12} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="btn-mini"
              onClick={() => setAddingAccount(true)}
            >
              <Icon name="plus" size={11} /> Add Alt
            </button>
          )}
        </div>
      </div>

      {editingSlot !== null && (
        <form
          onSubmit={handleSaveSlot}
          className={`slot-editor-grid ${offerType === "sell" ? "with-cost" : ""}`}
        >
          <label>
            <span>{activeAccount} #{editingSlot}</span>
            <select
              value={offerType}
              onChange={(e) => setOfferType(e.target.value as "buy" | "sell")}
              style={{ height: "36px" }}
            >
              <option value="buy">Buy Offer</option>
              <option value="sell">Sell Offer</option>
            </select>
          </label>

          <label>
            <span>Item</span>
            <ItemSearchInput
              value={itemId}
              onChange={setItemId}
              onSelect={(it) => {
                if (offerType === "buy" && it.sell_price) setTargetPrice(String(it.sell_price));
                else if (offerType === "sell" && it.buy_price) {
                  setTargetPrice(String(it.buy_price));
                  if (!buyCostRef && it.sell_price) setBuyCostRef(String(it.sell_price));
                } else if (it.current_price) setTargetPrice(String(it.current_price));
                if (it.buy_limit) setQty(String(it.buy_limit));
              }}
              placeholder="Search item for GE Slot…"
            />
          </label>

          <label>
            <span>Offer Price (10k / 2.5m)</span>
            <input
              type="text"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="e.g. 1.5m"
              required
              style={{ height: "36px" }}
            />
          </label>

          {offerType === "sell" && (
            <label>
              <span>Avg Buy Cost (for P&amp;L)</span>
              <input
                type="text"
                value={buyCostRef}
                onChange={(e) => setBuyCostRef(e.target.value)}
                placeholder="e.g. 1.4m"
                style={{ height: "36px" }}
              />
            </label>
          )}

          <label>
            <span>Quantity / 4h Limit</span>
            <input
              type="text"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="e.g. 1000"
              required
              style={{ height: "36px" }}
            />
          </label>

          <div style={{ display: "flex", gap: "6px" }}>
            <button type="submit" className="btn btn-primary" style={{ height: "36px" }}>
              Save
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ height: "36px" }}
              onClick={() => setEditingSlot(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="slots-grid">
        {slots.map((slot) => {
          if (slot.empty) {
            return (
              <div
                key={`${activeAccount}-${slot.slot_index}`}
                className="slot-card empty"
                onClick={() => openSlotEditor(slot)}
              >
                <span className="muted" style={{ fontSize: "11px", fontWeight: 700 }}>
                  {activeAccount} · Slot #{slot.slot_index}
                </span>
                <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--accent)", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Icon name="plus" size={13} /> Assign Offer
                </span>
              </div>
            );
          }

          const resetAt = slot.limit_reset_at || 0;
          const remaining = Math.max(0, resetAt - nowTick);
          const pctElapsed = Math.min(100, Math.max(0, ((FOUR_HOURS - remaining) / FOUR_HOURS) * 100));
          const isBuy = slot.offer_type === "buy";
          const marketComp = isBuy ? slot.market_sell : slot.market_buy;
          const undercut =
            isBuy && marketComp && slot.target_price
              ? marketComp > slot.target_price
              : !isBuy && marketComp && slot.target_price
              ? marketComp < slot.target_price
              : false;

          return (
            <div key={`${activeAccount}-${slot.slot_index}`} className="slot-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className={`pill ${isBuy ? "pill-online" : "pill-accent"}`}>
                  #{slot.slot_index} · {isBuy ? "BUY" : "SELL"}
                </span>
                <div style={{ display: "flex", gap: "2px" }}>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Edit Slot"
                    onClick={() => openSlotEditor(slot)}
                  >
                    <Icon name="edit" size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Clear Slot"
                    onClick={() =>
                      clearMut.mutate({ slot_index: slot.slot_index, account_name: activeAccount })
                    }
                  >
                    <Icon name="close" size={13} />
                  </button>
                </div>
              </div>

              <div
                style={{ display: "flex", alignItems: "center", gap: "8px", cursor: onInspectItem ? "pointer" : "default" }}
                onClick={() => slot.item_id && slot.name && onInspectItem?.(slot.item_id, slot.name)}
              >
                {slot.icon_url ? (
                  <img src={slot.icon_url} alt="" className="item-icon sm" />
                ) : (
                  <span className="item-icon sm placeholder" />
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: "13px",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                    title={slot.name}
                  >
                    {slot.name}
                  </div>
                  <div className="muted tabular-nums" style={{ fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <span>{slot.quantity?.toLocaleString()}x @ {formatGP(slot.target_price)} gp</span>
                    <CopyGpButton value={slot.target_price} label="Offer price" />
                  </div>
                </div>
              </div>

              <div className="slot-timer-box">
                <div className="slot-timer-row">
                  <span className="muted" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="clock" size={11} /> 4h Reset
                  </span>
                  <strong
                    className="tabular-nums"
                    style={{ color: remaining === 0 ? "var(--up)" : "var(--accent)" }}
                  >
                    {formatDurationSeconds(remaining)}
                  </strong>
                </div>
                <div className="slot-progress-track">
                  <div
                    className="slot-progress-fill"
                    style={{
                      width: `${pctElapsed}%`,
                      background: remaining === 0 ? "var(--up)" : "var(--accent)",
                    }}
                  />
                </div>
              </div>

              {marketComp != null && (
                <div style={{ fontSize: "11px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="muted">Live {isBuy ? "Insta-Sell" : "Insta-Buy"}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <span className={undercut ? "down" : "up"} style={{ fontWeight: 600 }}>
                      {formatGP(marketComp)} {undercut ? "(Outbid)" : "(Competitive)"}
                    </span>
                    <CopyGpButton value={marketComp} label="Live price" />
                  </span>
                </div>
              )}

              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn-mini btn-track-pill"
                  style={{ flex: 1, justifyContent: "center" }}
                  onClick={() => handleComplete(slot, isBuy ? "portfolio" : "flip")}
                >
                  <Icon name="check" size={12} />
                  {isBuy ? "Bought → Portfolio" : "Sold → Ledger"}
                </button>
                <button
                  type="button"
                  className="btn-mini"
                  onClick={() => handleResetTimer(slot)}
                  title="Restart 4-hour buy limit timer"
                >
                  <Icon name="refresh" size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
