from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel

from ..db.repository import Repository
from ..deps import get_repo
from .helpers import icon_url

router = APIRouter(prefix="/api/ge-slots", tags=["ge-slots"])

class GeAccountCreateRequest(BaseModel):
    name: str

class GeSlotUpsertRequest(BaseModel):
    item_id: int
    offer_type: str = "buy"
    target_price: int
    quantity: int = 1
    filled_qty: int = 0
    buy_cost_ref: int | None = None
    reset_timer: bool = True
    notes: str | None = None
    account_name: str | None = None

class GeSlotCompleteRequest(BaseModel):
    sell_price: int | None = None
    quantity: int | None = None
    action: str = "auto"

@router.get("/accounts")
async def list_ge_accounts(repo: Repository = Depends(get_repo)) -> dict:
    accounts = await repo.get_ge_accounts()
    return {"accounts": accounts}

@router.post("/accounts", status_code=201)
async def create_ge_account(
    body: GeAccountCreateRequest,
    repo: Repository = Depends(get_repo),
) -> dict:
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "Account name cannot be empty")
    accounts = await repo.add_ge_account(name)
    return {"status": "ok", "accounts": accounts}

@router.delete("/accounts/{account_name}")
async def delete_ge_account(
    account_name: str,
    repo: Repository = Depends(get_repo),
) -> dict:
    try:
        accounts = await repo.delete_ge_account(account_name)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return {"status": "ok", "accounts": accounts}

@router.get("/summary")
async def get_ge_slots_summary(repo: Repository = Depends(get_repo)) -> dict:
    slots = await repo.get_all_active_ge_slots()
    for s in slots:
        s["icon_url"] = icon_url(s.get("icon"), s["item_id"])
    ready_count = sum(1 for s in slots if s.get("limit_remaining_seconds", 1) == 0)
    return {
        "active_count": len(slots),
        "ready_count": ready_count,
        "slots": slots,
    }

@router.get("")
async def list_ge_slots(
    account: str = Query("Main"),
    repo: Repository = Depends(get_repo),
) -> dict:
    slots = await repo.get_ge_slots(account)
    for s in slots:
        if not s.get("empty"):
            s["icon_url"] = icon_url(s.get("icon"), s["item_id"])
    return {"account": account, "slots": slots}

@router.put("/{slot_index}")
async def upsert_ge_slot(
    body: GeSlotUpsertRequest,
    slot_index: int = Path(..., ge=1, le=8),
    account: str = Query("Main"),
    repo: Repository = Depends(get_repo),
) -> dict:
    if not await repo.get_item(body.item_id):
        raise HTTPException(404, f"Unknown item id {body.item_id}")
    acc = (body.account_name or account or "Main").strip() or "Main"
    slot = await repo.upsert_ge_slot(
        slot_index=slot_index,
        item_id=body.item_id,
        offer_type=body.offer_type,
        target_price=body.target_price,
        quantity=body.quantity,
        filled_qty=body.filled_qty,
        buy_cost_ref=body.buy_cost_ref,
        reset_timer=body.reset_timer,
        notes=body.notes,
        account_name=acc,
    )
    if slot and not slot.get("empty"):
        slot["icon_url"] = icon_url(slot.get("icon"), slot["item_id"])
    return {"status": "ok", "slot": slot}

@router.post("/{slot_index}/complete")
async def complete_ge_slot(
    body: GeSlotCompleteRequest,
    slot_index: int = Path(..., ge=1, le=8),
    account: str = Query("Main"),
    repo: Repository = Depends(get_repo),
) -> dict:
    slots = await repo.get_ge_slots(account)
    slot = next((s for s in slots if s["slot_index"] == slot_index), None)
    if not slot or slot.get("empty"):
        raise HTTPException(404, f"GE Slot #{slot_index} is empty")

    acc = slot.get("account_name") or account or "Main"
    qty = body.quantity or slot["filled_qty"] or slot["quantity"] or 1
    offer_type = slot["offer_type"]
    action = body.action
    if action == "auto":
        action = "portfolio" if offer_type == "buy" else "flip"

    if action == "portfolio":
        port_id = await repo.add_portfolio_item(
            item_id=slot["item_id"],
            quantity=qty,
            buy_price_per_item=slot["target_price"],
            account_name=acc,
        )
        await repo.clear_ge_slot(slot_index, acc)
        return {"status": "ok", "action": "portfolio", "portfolio_id": port_id, "account_name": acc}

    buy_px = slot.get("buy_cost_ref") or slot.get("market_sell") or slot["target_price"]
    sell_px = body.sell_price or slot["target_price"]
    note_label = f"{acc} GE Slot #{slot_index}" if acc != "Main" else f"GE Slot #{slot_index}"
    flip = await repo.add_flip_history(
        item_id=slot["item_id"],
        quantity=qty,
        buy_price=buy_px,
        sell_price=sell_px,
        notes=note_label,
        account_name=acc,
    )
    await repo.clear_ge_slot(slot_index, acc)
    return {"status": "ok", "action": "flip", "flip": flip, "account_name": acc}

@router.delete("/{slot_index}")
async def clear_ge_slot(
    slot_index: int = Path(..., ge=1, le=8),
    account: str = Query("Main"),
    repo: Repository = Depends(get_repo),
) -> dict:
    await repo.clear_ge_slot(slot_index, account)
    return {"status": "ok", "slot_index": slot_index, "account_name": account}
