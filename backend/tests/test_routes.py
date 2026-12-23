import time

import httpx
import pytest

from app.main import create_app
from tests.conftest import make_points

NOW = int(time.time())

class DummyScheduler:
    running = True
    next_run_at = NOW + 300

    def __init__(self):
        self.triggered = False

    def trigger_now(self):
        self.triggered = True

@pytest.fixture
async def api(repo, collector, client, mock_api):

    await collector.run_cycle()
    app = create_app()
    scheduler = DummyScheduler()
    app.state.db = repo.db
    app.state.repo = repo
    app.state.client = client
    app.state.collector = collector
    app.state.scheduler = scheduler

    from contextlib import asynccontextmanager

    @asynccontextmanager
    async def noop_lifespan(_app):
        yield

    app.router.lifespan_context = noop_lifespan
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as ac:
        ac.scheduler = scheduler
        yield ac

async def test_health(api):
    r = await api.get("/api/health")
    assert r.json() == {"status": "ok"}

async def test_search_route(api):
    r = await api.get("/api/items/search", params={"q": "whip"})
    assert r.status_code == 200
    results = r.json()["results"]
    assert results[0]["name"] == "Abyssal whip"
    assert results[0]["current_price"] is not None
    assert results[0]["icon_url"] == "/api/icon/4151"

async def test_track_untrack_flow(api):
    r = await api.post("/api/tracked", json={"item_id": 4151})
    assert r.status_code == 201 and r.json()["added"] is True
    assert api.scheduler.triggered is True
    r = await api.get("/api/tracked")
    tracked = r.json()["tracked"]
    assert len(tracked) == 1 and tracked[0]["item_id"] == 4151
    assert "trend" in tracked[0] and "change_24h" in tracked[0]
    r = await api.put("/api/tracked/4151/favorite", json={"favorite": True})
    assert r.json()["favorite"] is True

    r = await api.put("/api/tracked/4151/group", json={"group": "Flipping"})
    assert r.status_code == 200 and r.json()["group"] == "Flipping"
    r = await api.get("/api/tracked")
    assert r.json()["tracked"][0]["group_name"] == "Flipping"

    r = await api.delete("/api/tracked/groups/Flipping")
    assert r.status_code == 200 and r.json()["items_moved_to_default"] == 1
    r = await api.get("/api/tracked")
    assert r.json()["tracked"][0]["group_name"] == "Default"

    r = await api.delete("/api/tracked/4151")
    assert r.json()["removed"] is True
    del_again = await api.delete("/api/tracked/4151")
    assert del_again.status_code == 404

async def test_track_unknown_item_404(api):
    r = await api.post("/api/tracked", json={"item_id": 999999})
    assert r.status_code == 404

async def test_prices_route_and_14day_filter(api, repo):

    await repo.insert_price_rows(make_points(NOW - 60 * 86400, 3600, [1.0] * 5))
    await repo.insert_price_rows([{**p, "item_id": 4151} for p in
                                  make_points(NOW - 60 * 86400, 3600, [1.0] * 5)])
    r = await api.get("/api/prices/4151", params={"range": "14d"})
    assert r.status_code == 200
    points = r.json()["points"]
    assert points
    assert all(p["timestamp"] >= NOW - 14 * 86400 - 60 for p in points)

    r90 = await api.get("/api/prices/4151", params={"range": "90d"})
    assert r90.status_code == 200
    r1y = await api.get("/api/prices/4151", params={"range": "1y"})
    assert r1y.status_code == 200

    bad = await api.get("/api/prices/4151", params={"range": "2y"})
    assert bad.status_code == 422

async def test_prices_moving_averages(api):
    r = await api.get("/api/prices/4151", params={"range": "24h", "ma": "1h,24h"})
    body = r.json()
    assert set(body["moving_averages"].keys()) == {"1h", "24h"}
    bad = await api.get("/api/prices/4151", params={"range": "24h", "ma": "3d"})
    assert bad.status_code == 422

async def test_stats_and_trends_routes(api):
    await api.post("/api/tracked", json={"item_id": 4151})
    r = await api.get("/api/stats/4151")
    assert r.status_code == 200
    body = r.json()
    for key in ("current_price", "change_24h", "high_7d", "low_7d",
                "average_7d", "median_7d", "volatility_7d", "total_volume"):
        assert key in body
    r = await api.get("/api/trends/4151")
    assert r.json()["classification"] in {
        "Strongly Rising", "Rising", "Neutral", "Falling", "Strongly Falling"}

async def test_movers_route(api):
    r = await api.get("/api/movers", params={"period": "24h"})
    assert r.status_code == 200
    body = r.json()
    assert {"gainers", "losers", "highest_volume"} <= set(body.keys())
    bad = await api.get("/api/movers", params={"period": "1y"})
    assert bad.status_code == 422

async def test_settings_roundtrip(api):
    r = await api.get("/api/settings")
    assert r.json()["update_interval_minutes"] == "5"
    r = await api.put("/api/settings", json={"update_interval_minutes": "15",
                                            "theme": "light",
                                            "default_chart_range": "90d"})
    assert r.status_code == 200
    assert r.json()["update_interval_minutes"] == "15"
    assert r.json()["default_chart_range"] == "90d"
    bad = await api.put("/api/settings", json={"update_interval_minutes": "7"})
    assert bad.status_code == 422
    empty = await api.put("/api/settings", json={})
    assert empty.status_code == 422

async def test_status_route(api):
    r = await api.get("/api/status")
    body = r.json()
    assert body["api_online"] is True
    assert body["collector_running"] is True
    assert body["database_records"] > 0
    assert body["item_count"] == 4

async def test_export_csv_and_json(api):
    await api.post("/api/tracked", json={"item_id": 4151})
    r = await api.get("/api/export/4151", params={"format": "csv", "range": "14d"})
    assert r.status_code == 200
    assert "text/csv" in r.headers["content-type"]
    lines = r.text.strip().splitlines()
    assert lines[0] == "timestamp,item_id,item_name,high_price,low_price,average_price,volume"
    r = await api.get("/api/export/4151", params={"format": "json"})
    body = r.json()
    assert body["item_name"] == "Abyssal whip"
    bad = await api.get("/api/export/4151", params={"format": "xml"})
    assert bad.status_code == 422

async def test_alerts_routes(api):
    r = await api.get("/api/alerts")
    assert r.status_code == 200
    assert r.json() == {"alerts": []}
    create_r = await api.post(
        "/api/alerts",
        json={
            "item_id": 4151,
            "condition": ">",
            "threshold_price": 75000,
            "metric": "high",
            "cooldown_minutes": 60,
        },
    )
    assert create_r.status_code == 201
    alert_id = create_r.json()["id"]
    r2 = await api.get("/api/alerts")
    alerts = r2.json()["alerts"]
    assert len(alerts) == 1
    assert alerts[0]["threshold_price"] == 75000
    assert alerts[0]["metric"] == "high"
    assert alerts[0]["cooldown_minutes"] == 60
    update_r = await api.put(f"/api/alerts/{alert_id}", json={"active": False})
    assert update_r.status_code == 200
    del_r = await api.delete(f"/api/alerts/{alert_id}")
    assert del_r.status_code == 200

async def test_portfolio_and_flip_ledger_routes(api):
    r = await api.get("/api/portfolio")
    assert r.status_code == 200
    assert r.json()["items"] == []
    add_r = await api.post("/api/portfolio", json={"item_id": 4151, "quantity": 5, "buy_price_per_item": 70000})
    assert add_r.status_code == 201
    port_id = add_r.json()["id"]
    r2 = await api.get("/api/portfolio")
    data = r2.json()
    assert len(data["items"]) == 1
    assert data["total_cost"] == 350000
    assert "net_liquidation_value" in data
    assert "total_tax" in data
    assert data["items"][0]["break_even_price"] > 70000

    close_r = await api.post(
        f"/api/portfolio/{port_id}/close",
        json={"sell_price_per_item": 75000, "quantity_sold": 2, "notes": "Partial flip"},
    )
    assert close_r.status_code == 200
    closed_data = close_r.json()
    assert closed_data["quantity_sold"] == 2
    assert closed_data["remaining_quantity"] == 3
    assert closed_data["tax_paid"] == 3000
    assert closed_data["net_profit"] == (75000 - 1500 - 70000) * 2

    hist_r = await api.get("/api/portfolio/history")
    assert hist_r.status_code == 200
    hist = hist_r.json()
    assert hist["trades_count"] == 1
    assert hist["total_realized_profit"] == closed_data["net_profit"]
    assert hist["win_rate_pct"] == 100.0

    del_r = await api.delete(f"/api/portfolio/{port_id}")
    assert del_r.status_code == 200

async def test_recipes_routes(api):
    r = await api.get("/api/recipes")
    assert r.status_code == 200
    assert r.json()["recipes"] == []
    create_r = await api.post("/api/recipes", json={
        "name": "Whip Dismantle",
        "output_item_id": 4151,
        "output_qty": 1,
        "ingredients": [{"item_id": 2, "qty": 50}]
    })
    assert create_r.status_code == 201
    rec_id = create_r.json()["id"]
    r2 = await api.get("/api/recipes")
    recipes = r2.json()["recipes"]
    assert len(recipes) == 1
    rec = recipes[0]
    assert "tax" in rec
    assert "patient_profit" in rec
    assert "patient_cost" in rec
    del_r = await api.delete(f"/api/recipes/{rec_id}")
    assert del_r.status_code == 200

async def test_scanner_routes(api):
    flips_r = await api.get("/api/scanner/flips", params={"min_price": 100, "sort_by": "limit_profit"})
    assert flips_r.status_code == 200
    data = flips_r.json()
    assert "items" in data and "count" in data
    assert data["count"] >= 1
    whip = next((i for i in data["items"] if i["item_id"] == 4151), None)
    assert whip is not None
    assert whip["net_profit"] > 0
    assert whip["limit_profit_4h"] == whip["net_profit"] * whip["buy_limit"]

    alch_r = await api.get("/api/scanner/alch", params={"sort_by": "limit_profit", "mode": "machine"})
    assert alch_r.status_code == 200
    alch_data = alch_r.json()
    assert alch_data["mode"] == "machine"
    assert "nature_rune_price" in alch_data
    assert "divine_charge_price" in alch_data
    assert "cast_cost" in alch_data
    assert isinstance(alch_data["items"], list)

    rec_scan = await api.get("/api/scanner/recipes", params={"execution_mode": "patient"})
    assert rec_scan.status_code == 200
    assert "items" in rec_scan.json()

async def test_ge_slots_and_backup_routes(api):
    slots_r = await api.get("/api/ge-slots")
    assert slots_r.status_code == 200
    assert len(slots_r.json()["slots"]) == 8

    put_r = await api.put(
        "/api/ge-slots/1",
        json={
            "item_id": 4151,
            "offer_type": "buy",
            "target_price": 71500,
            "quantity": 10,
            "filled_qty": 10,
        },
    )
    assert put_r.status_code == 200
    slot1 = put_r.json()["slot"]
    assert slot1["empty"] is False
    assert slot1["item_id"] == 4151
    assert slot1["limit_remaining_seconds"] > 0

    comp_r = await api.post("/api/ge-slots/1/complete", json={"action": "portfolio"})
    assert comp_r.status_code == 200
    assert comp_r.json()["action"] == "portfolio"

    exp_r = await api.get("/api/backup/export")
    assert exp_r.status_code == 200
    backup_payload = exp_r.json()
    assert backup_payload["version"] == "2.1.0"
    assert len(backup_payload["portfolio"]) >= 1

    imp_r = await api.post("/api/backup/import", json=backup_payload)
    assert imp_r.status_code == 200
    assert imp_r.json()["restored"]["portfolio"] >= 1

async def test_updater_routes(api):
    bad_apply = await api.post("/api/updater/apply", json={"download_url": "http://evil.example.com/setup.exe"})
    assert bad_apply.status_code == 400
    assert "Untrusted" in bad_apply.json()["detail"]


async def test_alert_events_lifecycle(api, repo):
    await repo.log_alert_event(
        alert_id=None,
        event_type="alert",
        item_id=4151,
        item_name="Abyssal whip",
        title="Price Alert: Abyssal whip",
        message="Whip crossed target",
    )
    r = await api.get("/api/alerts/events")
    assert r.status_code == 200
    data = r.json()
    assert data["unread_count"] == 1
    assert len(data["events"]) == 1
    assert data["events"][0]["icon_url"] == "/api/icon/4151"

    mark_r = await api.post("/api/alerts/events/read")
    assert mark_r.status_code == 200
    assert mark_r.json()["marked_read"] == 1
    assert (await api.get("/api/alerts/events")).json()["unread_count"] == 0

    clr_r = await api.delete("/api/alerts/events")
    assert clr_r.status_code == 200
    assert (await api.get("/api/alerts/events")).json()["events"] == []


async def test_portfolio_analytics_equity_curve(api):
    await api.post("/api/portfolio/history", json={
        "item_id": 4151, "quantity": 2, "buy_price": 70000, "sell_price": 80000, "notes": "Win"
    })
    await api.post("/api/portfolio/history", json={
        "item_id": 2, "quantity": 100, "buy_price": 800, "sell_price": 700, "notes": "Loss"
    })
    r = await api.get("/api/portfolio/analytics")
    assert r.status_code == 200
    data = r.json()
    assert data["trades_count"] == 2
    assert len(data["equity_curve"]) == 2
    assert data["win_rate_pct"] == 50.0
    assert data["profit_factor"] > 0
    assert len(data["daily_pnl"]) >= 1
    assert len(data["top_items"]) == 2
    assert data["top_items"][0]["icon_url"].startswith("/api/icon/")


async def test_recipe_catalog_and_movers_enriched(api):
    cat_r = await api.get("/api/recipes/catalog/9999999")
    assert cat_r.status_code == 200
    assert cat_r.json()["found"] is False

    mov_r = await api.get("/api/movers", params={"period": "24h", "limit": 5})
    assert mov_r.status_code == 200
    body = mov_r.json()
    assert "most_valuable" in body
    assert "flash_spreads" in body
    assert isinstance(body["flash_spreads"], list)

    pr_r = await api.get("/api/prices/4151", params={"range": "24h"})
    assert pr_r.status_code == 200
    assert "rsi_14" in pr_r.json()
    assert "net_spread" in pr_r.json()


async def test_sse_connected_event():
    from app.routes.events import stream_events
    from app.services.events import EventBus

    class FakeRequest:
        async def is_disconnected(self) -> bool:
            return False

    bus = EventBus()
    gen = stream_events(FakeRequest(), bus)
    first = await gen.__anext__()
    assert first.event == "connected"
    assert first.data["status"] == "live"

    bus.publish("cycle_complete", {"ok": True, "inserted": 5})
    second = await gen.__anext__()
    assert second.event == "cycle_complete"
    assert second.data["inserted"] == 5

    await gen.aclose()
    assert len(bus._subscribers) == 0


async def test_decanting_scanner_vials_and_flasks(api, repo):
    await repo.upsert_items([
        {"id": 6687, "name": "Saradomin brew (3)", "examine": "3 doses of brew.", "members": True, "limit": 1000, "icon": "brew3.png"},
        {"id": 6685, "name": "Saradomin brew (4)", "examine": "4 doses of brew.", "members": True, "limit": 1000, "icon": "brew4.png"},
        {"id": 23351, "name": "Saradomin brew flask (6)", "examine": "6 doses of brew.", "members": True, "limit": 1000, "icon": "brew6.png"},
        {"id": 23191, "name": "Potion flask", "examine": "A crystal-like flask.", "members": True, "limit": 2500, "icon": "flask.png"},
    ])
    await repo.upsert_latest({
        "6687": {"high": 3200, "low": 3000, "highTime": 1700000000, "lowTime": 1700000000},
        "6685": {"high": 5000, "low": 4600, "highTime": 1700000000, "lowTime": 1700000000},
        "23351": {"high": 15000, "low": 14000, "highTime": 1700000000, "lowTime": 1700000000},
        "23191": {"high": 3500, "low": 3200, "highTime": 1700000000, "lowTime": 1700000000},
    }, 1700000000)

    r_all = await api.get("/api/scanner/decant", params={"execution_mode": "patient", "target_type": "all"})
    assert r_all.status_code == 200
    items = r_all.json()["items"]
    assert any(i["target_type"] == "vial4" and i["target_item_id"] == 6685 for i in items)
    assert any(i["target_type"] == "flask6" and i["target_item_id"] == 23351 for i in items)

    r_flask = await api.get("/api/scanner/decant", params={"target_type": "flask6"})
    assert r_flask.status_code == 200
    assert all(i["target_type"] == "flask6" for i in r_flask.json()["items"])


async def test_shop_runs_scanner(api, repo):
    await repo.upsert_items([
        {"id": 566, "name": "Soul rune", "examine": "Magic rune.", "members": True, "limit": 25000, "icon": "soul.png"},
        {"id": 314, "name": "Feather", "examine": "For fletching.", "members": False, "limit": 25000, "icon": "feather.png"},
    ])
    await repo.upsert_latest({
        "566": {"high": 2200, "low": 2100, "highTime": 1700000000, "lowTime": 1700000000},
        "314": {"high": 45, "low": 40, "highTime": 1700000000, "lowTime": 1700000000},
    }, 1700000000)

    r = await api.get("/api/scanner/shops", params={"execution_mode": "instant"})
    assert r.status_code == 200
    data = r.json()
    assert data["total_daily_profit"] > 0
    assert any(it["item_id"] == 566 and it["daily_net_profit"] > 0 for it in data["items"])
    assert any(it["item_id"] == 314 and it["daily_net_profit"] > 0 for it in data["items"])

    r_cat = await api.get("/api/scanner/shops", params={"category": "Rune Shops"})
    assert r_cat.status_code == 200
    assert all(it["category"] == "Rune Shops" for it in r_cat.json()["items"])


async def test_invention_machines_scanner(api, repo):
    await repo.upsert_items([
        {"id": 36390, "name": "Divine charge", "examine": "Energy.", "members": True, "limit": 1000, "icon": "dc.png"},
        {"id": 1521, "name": "Oak logs", "examine": "Logs.", "members": False, "limit": 10000, "icon": "oak.png"},
        {"id": 8778, "name": "Oak plank", "examine": "Plank.", "members": True, "limit": 10000, "icon": "oakp.png"},
        {"id": 1753, "name": "Green dragonhide", "examine": "Hide.", "members": True, "limit": 5000, "icon": "gd.png"},
        {"id": 1745, "name": "Green dragon leather", "examine": "Leather.", "members": True, "limit": 5000, "icon": "gdl.png"},
        {"id": 257, "name": "Clean ranarr", "examine": "Herb.", "members": True, "limit": 10000, "icon": "ranarr.png"},
        {"id": 99, "name": "Ranarr potion (unfinished)", "examine": "Unf.", "members": True, "limit": 10000, "icon": "ranarr_u.png"},
        {"id": 227, "name": "Vial of water", "examine": "Water.", "members": False, "limit": 10000, "icon": "vow.png"},
    ])
    await repo.upsert_latest({
        "36390": {"high": 80000, "low": 78000, "highTime": 1700000000, "lowTime": 1700000000},
        "1521": {"high": 200, "low": 180, "highTime": 1700000000, "lowTime": 1700000000},
        "8778": {"high": 1200, "low": 1100, "highTime": 1700000000, "lowTime": 1700000000},
        "1753": {"high": 1500, "low": 1400, "highTime": 1700000000, "lowTime": 1700000000},
        "1745": {"high": 2100, "low": 2000, "highTime": 1700000000, "lowTime": 1700000000},
        "257": {"high": 3000, "low": 2900, "highTime": 1700000000, "lowTime": 1700000000},
        "99": {"high": 4500, "low": 4300, "highTime": 1700000000, "lowTime": 1700000000},
        "227": {"high": 20, "low": 15, "highTime": 1700000000, "lowTime": 1700000000},
    }, 1700000000)

    for machine, expected_id in (("plank", 8778), ("tanner", 1745), ("potion", 99), ("alcher", None)):
        r = await api.get("/api/scanner/machines", params={"machine": machine})
        assert r.status_code == 200
        body = r.json()
        assert body["machine"] == machine
        assert body["units_per_day"] > 0
        if expected_id is not None:
            assert any(it["item_id"] == expected_id for it in body["items"])


async def test_multi_account_ge_slots_and_csv_export(api):
    cr = await api.post("/api/ge-slots/accounts", json={"name": "Alt 1"})
    assert cr.status_code == 201
    assert "Alt 1" in cr.json()["accounts"]

    put_main = await api.put(
        "/api/ge-slots/1",
        params={"account": "Main"},
        json={"item_id": 4151, "offer_type": "buy", "target_price": 70000, "quantity": 1},
    )
    assert put_main.status_code == 200

    put_alt = await api.put(
        "/api/ge-slots/1",
        params={"account": "Alt 1"},
        json={"item_id": 2, "offer_type": "sell", "target_price": 800, "buy_cost_ref": 700, "quantity": 100},
    )
    assert put_alt.status_code == 200

    main_slots = (await api.get("/api/ge-slots", params={"account": "Main"})).json()["slots"]
    alt_slots = (await api.get("/api/ge-slots", params={"account": "Alt 1"})).json()["slots"]
    assert main_slots[0]["item_id"] == 4151
    assert alt_slots[0]["item_id"] == 2

    summary = (await api.get("/api/ge-slots/summary")).json()
    assert summary["active_count"] == 2

    comp_alt = await api.post("/api/ge-slots/1/complete", params={"account": "Alt 1"}, json={"action": "flip"})
    assert comp_alt.status_code == 200
    assert comp_alt.json()["account_name"] == "Alt 1"

    hist_alt = (await api.get("/api/portfolio/history", params={"account": "Alt 1"})).json()["flips"]
    assert len(hist_alt) == 1
    assert hist_alt[0]["account_name"] == "Alt 1"

    csv_flips = await api.get("/api/portfolio/export", params={"kind": "flips", "account": "Alt 1"})
    assert csv_flips.status_code == 200
    assert "text/csv" in csv_flips.headers["content-type"]
    assert "Account,Item ID,Item Name" in csv_flips.text
    assert "Alt 1" in csv_flips.text

    await api.post("/api/portfolio", json={"item_id": 4151, "quantity": 2, "buy_price_per_item": 68000, "account_name": "Main"})
    csv_hold = await api.get("/api/portfolio/export", params={"kind": "holdings"})
    assert csv_hold.status_code == 200
    assert "Abyssal whip" in csv_hold.text

    bad_del = await api.delete("/api/ge-slots/accounts/Main")
    assert bad_del.status_code == 400
    ok_del = await api.delete("/api/ge-slots/accounts/Alt%201")
    assert ok_del.status_code == 200
    assert "Alt 1" not in ok_del.json()["accounts"]


async def test_legacy_ge_slots_migration(tmp_path):
    import sqlite3
    from app.db.database import Database

    db_file = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_file)
    conn.execute(
        """CREATE TABLE ge_slots (
            slot_index INTEGER PRIMARY KEY CHECK(slot_index BETWEEN 1 AND 8),
            item_id INTEGER NOT NULL,
            offer_type TEXT NOT NULL DEFAULT 'buy',
            target_price INTEGER NOT NULL DEFAULT 0,
            buy_cost_ref INTEGER,
            quantity INTEGER NOT NULL DEFAULT 1,
            filled_qty INTEGER NOT NULL DEFAULT 0,
            started_at INTEGER NOT NULL,
            limit_started_at INTEGER,
            alerted_reset INTEGER NOT NULL DEFAULT 0,
            notes TEXT
        )"""
    )
    conn.execute(
        "INSERT INTO ge_slots (slot_index, item_id, offer_type, target_price, quantity, started_at) VALUES (3, 4151, 'buy', 70000, 1, 1700000000)"
    )
    conn.commit()
    conn.close()

    db = Database(db_file)
    await db.connect()
    row = await (await db.conn.execute("SELECT account_name, slot_index, item_id FROM ge_slots")).fetchone()
    assert dict(row) == {"account_name": "Main", "slot_index": 3, "item_id": 4151}
    await db.close()

