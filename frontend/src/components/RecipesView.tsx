import { useState, useEffect } from "react";
import { api } from "../api";
import {
  useRecipes,
  useCreateRecipe,
  useDeleteRecipe,
  useSettings,
  useGeSlots,
  useUpsertGeSlot,
} from "../hooks";
import type { Recipe, RecipeIngredient } from "../types";
import ItemSearchInput from "./ItemSearchInput";
import ItemTooltip from "./ItemTooltip";
import Icon from "./Icons";
import { useActiveGeAccount } from "../lib/account";
import { formatGP } from "../lib/format";
import { useToast } from "../context/ToastContext";

interface Props {
  onInspectItem?: (itemId: number, name: string) => void;
}

export default function RecipesView({ onInspectItem }: Props) {
  const { data: recipes, isLoading } = useRecipes();
  const { data: settings } = useSettings();
  const [activeAccount] = useActiveGeAccount();
  const { data: geSlots = [] } = useGeSlots(activeAccount);
  const createMutation = useCreateRecipe();
  const deleteMutation = useDeleteRecipe();
  const upsertSlot = useUpsertGeSlot();
  const { toast } = useToast();

  const tooltipsEnabled = (settings?.show_item_tooltips ?? "true") !== "false";

  const [execMode, setExecMode] = useState<"patient" | "instant">("patient");
  const [name, setName] = useState("");
  const [outId, setOutId] = useState("");
  const [outQty, setOutQty] = useState("1");
  const [ings, setIngs] = useState<{ id: string; qty: string }[]>([{ id: "", qty: "1" }]);

  useEffect(() => {
    const parsed = parseInt(outId, 10);
    if (!parsed || isNaN(parsed)) return;
    let active = true;
    api
      .recipeTemplate(parsed)
      .then((res) => {
        if (!active || !res.found || !res.ingredients.length) return;
        setIngs(res.ingredients.map((i) => ({ id: String(i.item_id), qty: String(i.qty || 1) })));
        toast.info("Loaded recipe ingredients");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [outId]);

  if (isLoading) return <div className="card"><p className="muted">Loading recipes…</p></div>;
  if (!recipes) return null;

  const handleAddRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Enter a recipe name.");
    const parsedOutId = parseInt(outId, 10);
    if (isNaN(parsedOutId)) return toast.error("Select an output item from the dropdown.");

    const parsedIngs = ings
      .filter((i) => i.id && i.qty)
      .map((i) => ({ item_id: parseInt(i.id, 10), qty: parseInt(i.qty, 10) }));
    if (parsedIngs.length === 0) return toast.error("Add at least one ingredient.");
    if (parsedIngs.some((i) => isNaN(i.item_id) || isNaN(i.qty) || i.qty <= 0)) {
      return toast.error("Ensure all ingredient quantities are positive integers.");
    }

    createMutation.mutate(
      {
        name: name.trim(),
        output_item_id: parsedOutId,
        output_qty: parseInt(outQty, 10) || 1,
        ingredients: parsedIngs,
      },
      {
        onSuccess: () => {
          toast.success(`Saved recipe "${name.trim()}"`);
          setName("");
          setOutId("");
          setOutQty("1");
          setIngs([{ id: "", qty: "1" }]);
        },
        onError: (err) => toast.error(`Failed to save recipe: ${err.message}`),
      }
    );
  };

  const handleQueueIngredients = (recipe: Recipe) => {
    const emptySlots = geSlots.filter((s) => s.empty);
    if (emptySlots.length === 0) {
      toast.error("No empty GE slots available.");
      return;
    }
    const isPatient = execMode === "patient";
    const batch = recipe.max_crafts_4h && recipe.max_crafts_4h > 0 ? recipe.max_crafts_4h : 100;
    const toQueue = recipe.ingredients.slice(0, emptySlots.length);
    toQueue.forEach((ing, idx) => {
      const slot = emptySlots[idx];
      const unitPrice = isPatient
        ? ing.input_sell_price || ing.input_buy_price || 1
        : ing.input_buy_price || ing.input_sell_price || 1;
      upsertSlot.mutate({
        slot_index: slot.slot_index,
        item_id: ing.item_id,
        offer_type: "buy",
        target_price: unitPrice,
        quantity: ing.qty * batch,
        reset_timer: true,
        account_name: activeAccount,
      });
    });
    toast.success(`Queued ${toQueue.length} ingredient offer(s) for ${recipe.name} into ${activeAccount} slots`);
  };

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Crafting Calculator</h2>
          <span className="muted" style={{ fontSize: "12px" }}>
            Tax-adjusted margins for potions, smithing, decanting, and combinations
          </span>
        </div>
        <div className="seg">
          <button
            type="button"
            className={`seg-btn ${execMode === "patient" ? "active" : ""}`}
            onClick={() => setExecMode("patient")}
          >
            Patient (Slow Buy / Sell)
          </button>
          <button
            type="button"
            className={`seg-btn ${execMode === "instant" ? "active" : ""}`}
            onClick={() => setExecMode("instant")}
          >
            Instant (Insta-Buy / Sell)
          </button>
        </div>
      </div>

      <form className="recipe-create-form" onSubmit={handleAddRecipe}>
        <div>
          <label className="field-label">Recipe Name</label>
          <input
            type="text"
            className="recipe-input"
            placeholder="e.g. Overload (4)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Output Item</label>
          <ItemSearchInput
            value={outId}
            onChange={setOutId}
            placeholder="Search finished item…"
            onSelect={(item) => {
              if (!name) setName(item.name);
            }}
          />
        </div>

        <div>
          <label className="field-label">Qty</label>
          <input
            type="number"
            className="recipe-input qty-input"
            value={outQty}
            min="1"
            onChange={(e) => setOutQty(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <label className="field-label">Ingredients</label>
          {ings.map((ing, idx) => (
            <div key={idx} style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <ItemSearchInput
                value={ing.id}
                onChange={(id) => {
                  const next = [...ings];
                  next[idx].id = id;
                  setIngs(next);
                }}
                placeholder="Search ingredient…"
                style={{ flex: 1 }}
              />
              <input
                type="number"
                className="recipe-input qty-input"
                value={ing.qty}
                min="1"
                onChange={(e) => {
                  const next = [...ings];
                  next[idx].qty = e.target.value;
                  setIngs(next);
                }}
              />
              <button
                type="button"
                className="icon-btn danger"
                onClick={() => setIngs(ings.filter((_, i) => i !== idx))}
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setIngs([...ings, { id: "", qty: "1" }])}
            style={{ alignSelf: "flex-start" }}
          >
            <Icon name="plus" size={12} /> Add Ingredient
          </button>
        </div>

        <button type="submit" className="btn btn-primary" style={{ height: "36px", alignSelf: "end" }}>
          Save Recipe
        </button>
      </form>

      <div className="recipe-grid">
        {recipes.map((r) => {
          const isPatient = execMode === "patient";
          const activeCost = isPatient ? (r.patient_cost ?? r.cost) : r.cost;
          const activeTax = isPatient ? (r.patient_tax ?? r.tax ?? 0) : (r.tax ?? 0);
          const activeProfit = isPatient ? (r.patient_profit ?? r.profit) : r.profit;
          const activeOutPrice = isPatient
            ? r.output_buy_price || r.output_sell_price || 0
            : r.output_sell_price || r.output_buy_price || 0;
          const limitProfit = isPatient ? r.limit_profit_patient_4h : r.limit_profit_instant_4h;
          const roi = activeCost > 0 ? ((activeProfit / activeCost) * 100).toFixed(1) : "0.0";

          return (
            <div key={r.id} className="recipe-card">
              <div className="recipe-header">
                <div
                  className="recipe-title"
                  style={{ cursor: onInspectItem ? "pointer" : "default" }}
                  onClick={() => onInspectItem?.(r.output_item_id, r.output_name)}
                >
                  {r.output_icon && <img src={r.output_icon} alt="" className="item-icon sm" />}
                  <ItemTooltip
                    itemId={r.output_item_id}
                    name={r.output_name}
                    iconUrl={r.output_icon}
                    description={r.output_description}
                    members={r.output_members}
                    buyLimit={r.output_buy_limit}
                    highAlch={r.output_highalch}
                    buyPrice={r.output_buy_price}
                    sellPrice={r.output_sell_price}
                    wikiUrl={r.wiki_url}
                    enabled={tooltipsEnabled}
                  >
                    <span className="tooltip-target-text">{r.name}</span>
                  </ItemTooltip>
                </div>
                <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                  <button
                    type="button"
                    className="btn-mini"
                    title="Assign empty GE slots for these ingredients"
                    onClick={() => handleQueueIngredients(r)}
                  >
                    <Icon name="layers" size={12} /> Queue
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() =>
                      deleteMutation.mutate(r.id, {
                        onSuccess: () => toast.info(`Deleted "${r.name}"`),
                      })
                    }
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>

              <div className="recipe-flow">
                <div className="recipe-ing-list">
                  {r.ingredients.map((ing: RecipeIngredient, i: number) => {
                    const unitCost = isPatient
                      ? ing.input_sell_price || ing.input_buy_price || 0
                      : ing.input_buy_price || ing.input_sell_price || 0;
                    return (
                      <div key={i} className="recipe-ing">
                        <ItemTooltip
                          itemId={ing.item_id}
                          name={ing.name}
                          iconUrl={ing.icon_url}
                          description={ing.description}
                          members={ing.members}
                          buyLimit={ing.buy_limit}
                          highAlch={ing.highalch}
                          buyPrice={ing.input_buy_price}
                          sellPrice={ing.input_sell_price}
                          wikiUrl={ing.wiki_url}
                          enabled={tooltipsEnabled}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            {ing.icon_url && <img src={ing.icon_url} alt="" className="item-icon sm" />}
                            <span className="muted" style={{ fontWeight: 600 }}>{ing.qty}x</span>
                            <span className="tooltip-target-text">{ing.name}</span>
                          </div>
                        </ItemTooltip>
                        <span className="muted tabular-nums">{formatGP(unitCost)}</span>
                      </div>
                    );
                  })}
                  <div className="recipe-ing" style={{ borderTop: "1px solid var(--card-border)", paddingTop: "6px", fontWeight: 600 }}>
                    <span>Input Cost</span>
                    <span className="tabular-nums down">-{formatGP(activeCost)}</span>
                  </div>
                  <div className="recipe-ing" style={{ fontSize: "11px" }}>
                    <span className="muted">2% GE Tax</span>
                    <span className="muted tabular-nums">-{formatGP(activeTax)}</span>
                  </div>
                </div>
                <div className="recipe-arrow">→</div>
                <div className="recipe-out">
                  <span className="muted" style={{ fontSize: "11px" }}>Produces {r.output_qty}x</span>
                  <span style={{ fontWeight: 700, fontSize: "13px" }}>{r.output_name}</span>
                  <span className="tabular-nums up" style={{ fontSize: "12.5px", fontWeight: 700 }}>
                    +{formatGP(activeOutPrice)} ea
                  </span>
                </div>
              </div>

              <div className={`recipe-profit-badge ${activeProfit > 0 ? "up" : activeProfit < 0 ? "down" : "neutral"}`}>
                <span>
                  Net: {activeProfit > 0 ? "+" : ""}{formatGP(activeProfit)} ({roi}%)
                </span>
                {limitProfit != null && (
                  <span style={{ fontSize: "11.5px", opacity: 0.9 }}>
                    4h ({r.max_crafts_4h}x): {limitProfit > 0 ? "+" : ""}{formatGP(limitProfit)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {recipes.length === 0 && (
          <div className="empty-hint muted" style={{ gridColumn: "1 / -1", textAlign: "center", padding: "28px" }}>
            No saved recipes yet. Create one above or click <strong>+ Recipe</strong> in the Scanner.
          </div>
        )}
      </div>
    </div>
  );
}
