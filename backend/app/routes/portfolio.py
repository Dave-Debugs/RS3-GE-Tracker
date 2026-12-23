from __future__ import annotations

import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel

from ..db.repository import Repository
from ..deps import get_repo
from .helpers import icon_url

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])

class PortfolioItemAdd(BaseModel):
    item_id: int
    quantity: int
    buy_price_per_item: int
    account_name: str = "Main"

class PortfolioCloseRequest(BaseModel):
    sell_price_per_item: int
    quantity_sold: int | None = None
    notes: str | None = None

class FlipHistoryAdd(BaseModel):
    item_id: int
    quantity: int
    buy_price: int
    sell_price: int
    notes: str | None = None
    account_name: str = "Main"

def _fmt_utc(ts: int | None) -> str:
    if not ts:
        return ""
    return datetime.fromtimestamp(int(ts), tz=timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

@router.get("")
async def get_portfolio(
    account: str | None = Query(None),
    repo: Repository = Depends(get_repo),
) -> dict:
    data = await repo.get_portfolio(account_name=account)
    for item in data.get("items", []):
        resolved = icon_url(item.get("icon"), item["item_id"])
        item["icon"] = resolved
        item["icon_url"] = resolved
    return data

@router.post("", status_code=201)
async def add_portfolio_item(data: PortfolioItemAdd, repo: Repository = Depends(get_repo)) -> dict:
    if not await repo.get_item(data.item_id):
        raise HTTPException(404, f"Unknown item id {data.item_id}")

    port_id = await repo.add_portfolio_item(
        data.item_id,
        data.quantity,
        data.buy_price_per_item,
        account_name=data.account_name,
    )
    return {"status": "ok", "id": port_id}

@router.post("/{port_id}/close")
async def close_portfolio_item(
    port_id: int,
    body: PortfolioCloseRequest,
    repo: Repository = Depends(get_repo),
) -> dict:
    res = await repo.close_portfolio_item(
        port_id=port_id,
        sell_price_per_item=body.sell_price_per_item,
        quantity_sold=body.quantity_sold,
        notes=body.notes,
    )
    if not res:
        raise HTTPException(404, "Portfolio position not found")
    return {"status": "ok", **res}

@router.delete("/{port_id}")
async def delete_portfolio_item(port_id: int, repo: Repository = Depends(get_repo)) -> dict:
    deleted = await repo.delete_portfolio_item(port_id)
    if not deleted:
        raise HTTPException(404, "Portfolio position not found")
    return {"status": "ok", "id": port_id}

@router.get("/history")
async def get_flip_history(
    account: str | None = Query(None),
    repo: Repository = Depends(get_repo),
) -> dict:
    data = await repo.get_flip_history(account_name=account)
    for flip in data.get("flips", []):
        flip["icon_url"] = icon_url(flip.get("icon"), flip["item_id"])
    return data

@router.post("/history", status_code=201)
async def add_flip_history(body: FlipHistoryAdd, repo: Repository = Depends(get_repo)) -> dict:
    if not await repo.get_item(body.item_id):
        raise HTTPException(404, f"Unknown item id {body.item_id}")
    res = await repo.add_flip_history(
        item_id=body.item_id,
        quantity=body.quantity,
        buy_price=body.buy_price,
        sell_price=body.sell_price,
        notes=body.notes,
        account_name=body.account_name,
    )
    return {"status": "ok", **res}

@router.get("/analytics")
async def get_portfolio_analytics(
    account: str | None = Query(None),
    repo: Repository = Depends(get_repo),
) -> dict:
    data = await repo.get_portfolio_analytics(account_name=account)
    for it in data.get("top_items", []):
        it["icon_url"] = icon_url(it.get("icon"), it["item_id"])
    return data

@router.get("/export")
async def export_portfolio_csv(
    kind: str = Query("flips"),
    account: str | None = Query(None),
    repo: Repository = Depends(get_repo),
) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf)

    if kind == "holdings":
        data = await repo.get_portfolio(account_name=account)
        writer.writerow([
            "Account", "Item ID", "Item Name", "Quantity", "Buy Price",
            "Current Price", "Break-Even", "Tax/Item", "Net Value",
            "Net Unrealized P/L",
        ])
        for it in data.get("items", []):
            writer.writerow([
                it.get("account_name") or "Main",
                it["item_id"],
                it.get("name") or f"Item {it['item_id']}",
                it["quantity"],
                it["buy_price_per_item"],
                it.get("current_price") or "",
                it.get("break_even_price") or "",
                it.get("tax_per_item") or 0,
                it.get("lot_net_value") or 0,
                it.get("lot_net_profit") or 0,
            ])
        filename = "rs3_open_holdings.csv"
    else:
        data = await repo.get_flip_history(limit=10000, account_name=account)
        writer.writerow([
            "Account", "Item ID", "Item Name", "Quantity", "Buy Price",
            "Sell Price", "Tax Paid", "Net Profit", "ROI %", "Closed At (UTC)", "Notes",
        ])
        for f in data.get("flips", []):
            writer.writerow([
                f.get("account_name") or "Main",
                f["item_id"],
                f.get("name") or f"Item {f['item_id']}",
                f["quantity"],
                f["buy_price"],
                f["sell_price"],
                f["tax_paid"],
                f["net_profit"],
                f.get("roi_pct", 0.0),
                _fmt_utc(f.get("closed_at")),
                f.get("notes") or "",
            ])
        filename = "rs3_flip_ledger.csv"

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

@router.delete("/history/{flip_id}")
async def delete_flip_history(flip_id: int, repo: Repository = Depends(get_repo)) -> dict:
    deleted = await repo.delete_flip_history(flip_id)
    if not deleted:
        raise HTTPException(404, "Flip history record not found")
    return {"status": "ok", "id": flip_id}
