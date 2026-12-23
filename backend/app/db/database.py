from __future__ import annotations

import asyncio
import logging
from pathlib import Path
import aiosqlite

log = logging.getLogger(__name__)

SCHEMA = """
CREATE TABLE IF NOT EXISTS items (
    item_id      INTEGER PRIMARY KEY,
    name         TEXT NOT NULL,
    description  TEXT,
    members      INTEGER NOT NULL DEFAULT 0,
    icon         TEXT,
    category     TEXT,
    buy_limit    INTEGER,
    value        INTEGER,
    highalch     INTEGER,
    lowalch      INTEGER,
    last_updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_name ON items(name COLLATE NOCASE);
CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
    name,
    description,
    content='items',
    content_rowid='item_id',
    tokenize='unicode61'
);
CREATE TRIGGER IF NOT EXISTS items_ai AFTER INSERT ON items BEGIN
    INSERT INTO items_fts(rowid, name, description)
    VALUES (new.item_id, new.name, COALESCE(new.description, ''));
END;
CREATE TRIGGER IF NOT EXISTS items_ad AFTER DELETE ON items BEGIN
    INSERT INTO items_fts(items_fts, rowid, name, description)
    VALUES ('delete', old.item_id, old.name, COALESCE(old.description, ''));
END;
CREATE TRIGGER IF NOT EXISTS items_au AFTER UPDATE ON items BEGIN
    INSERT INTO items_fts(items_fts, rowid, name, description)
    VALUES ('delete', old.item_id, old.name, COALESCE(old.description, ''));
    INSERT INTO items_fts(rowid, name, description)
    VALUES (new.item_id, new.name, COALESCE(new.description, ''));
END;
CREATE TABLE IF NOT EXISTS price_history (
    item_id       INTEGER NOT NULL,
    timestamp     INTEGER NOT NULL,
    high_price    REAL,
    low_price     REAL,
    average_price REAL,
    volume        INTEGER NOT NULL DEFAULT 0,
    source        TEXT NOT NULL,
    created_at    INTEGER NOT NULL,
    PRIMARY KEY (item_id, timestamp, source)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_price_ts ON price_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_price_source_ts ON price_history(source, timestamp);
CREATE TABLE IF NOT EXISTS latest_prices (
    item_id    INTEGER PRIMARY KEY,
    high       INTEGER,
    high_time  INTEGER,
    low        INTEGER,
    low_time   INTEGER,
    fetched_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tracked_items (
    item_id    INTEGER PRIMARY KEY,
    added_at   INTEGER NOT NULL,
    favorite   INTEGER NOT NULL DEFAULT 0,
    backfilled INTEGER NOT NULL DEFAULT 0,
    group_name TEXT DEFAULT 'Default'
);
CREATE TABLE IF NOT EXISTS sync_state (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS collection_runs (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at        INTEGER NOT NULL,
    finished_at       INTEGER,
    ok                INTEGER NOT NULL DEFAULT 0,
    inserted          INTEGER NOT NULL DEFAULT 0,
    skipped           INTEGER NOT NULL DEFAULT 0,
    deleted           INTEGER NOT NULL DEFAULT 0,
    api_requests      INTEGER NOT NULL DEFAULT 0,
    error             TEXT
);
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS alerts (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id          INTEGER NOT NULL,
    condition        TEXT NOT NULL,
    threshold_price  INTEGER NOT NULL,
    active           INTEGER NOT NULL DEFAULT 1,
    last_triggered   INTEGER,
    metric           TEXT NOT NULL DEFAULT 'either',
    cooldown_minutes INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_alerts_active ON alerts(active, item_id);
CREATE TABLE IF NOT EXISTS alert_events (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id     INTEGER,
    event_type   TEXT NOT NULL DEFAULT 'alert',
    item_id      INTEGER,
    item_name    TEXT NOT NULL,
    title        TEXT NOT NULL,
    message      TEXT NOT NULL,
    triggered_at INTEGER NOT NULL,
    read         INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_alert_events_ts ON alert_events(triggered_at DESC);
CREATE TABLE IF NOT EXISTS portfolio (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id            INTEGER NOT NULL,
    quantity           INTEGER NOT NULL DEFAULT 0,
    buy_price_per_item INTEGER NOT NULL DEFAULT 0,
    account_name       TEXT NOT NULL DEFAULT 'Main'
);
CREATE INDEX IF NOT EXISTS idx_portfolio_item ON portfolio(item_id);
CREATE TABLE IF NOT EXISTS flip_history (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id      INTEGER NOT NULL,
    quantity     INTEGER NOT NULL DEFAULT 1,
    buy_price    INTEGER NOT NULL DEFAULT 0,
    sell_price   INTEGER NOT NULL DEFAULT 0,
    tax_paid     INTEGER NOT NULL DEFAULT 0,
    net_profit   INTEGER NOT NULL DEFAULT 0,
    closed_at    INTEGER NOT NULL,
    notes        TEXT,
    account_name TEXT NOT NULL DEFAULT 'Main'
);
CREATE INDEX IF NOT EXISTS idx_flip_history_closed ON flip_history(closed_at DESC);
CREATE TABLE IF NOT EXISTS ge_slots (
    account_name     TEXT NOT NULL DEFAULT 'Main',
    slot_index       INTEGER NOT NULL CHECK(slot_index BETWEEN 1 AND 8),
    item_id          INTEGER NOT NULL,
    offer_type       TEXT NOT NULL DEFAULT 'buy',
    target_price     INTEGER NOT NULL DEFAULT 0,
    buy_cost_ref     INTEGER,
    quantity         INTEGER NOT NULL DEFAULT 1,
    filled_qty       INTEGER NOT NULL DEFAULT 0,
    started_at       INTEGER NOT NULL,
    limit_started_at INTEGER,
    alerted_reset    INTEGER NOT NULL DEFAULT 0,
    notes            TEXT,
    PRIMARY KEY (account_name, slot_index)
);
CREATE TABLE IF NOT EXISTS recipes (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT NOT NULL,
    output_item_id INTEGER NOT NULL,
    output_qty     INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    recipe_id INTEGER NOT NULL,
    item_id   INTEGER NOT NULL,
    qty       INTEGER NOT NULL DEFAULT 1
);
"""


class Database:

    def __init__(self, path: str | Path):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.conn: aiosqlite.Connection | None = None
        self.write_lock = asyncio.Lock()

    async def connect(self) -> None:
        if self.conn is None:
            self.conn = await aiosqlite.connect(self.path, timeout=30)
            self.conn.row_factory = aiosqlite.Row
            await self.conn.execute("PRAGMA journal_mode=WAL")
            await self.conn.execute("PRAGMA synchronous=NORMAL")
            await self.conn.execute("PRAGMA busy_timeout=30000")
            await self.conn.execute("PRAGMA foreign_keys=ON")
            await self.init_schema()

    async def init_schema(self) -> None:
        if not self.conn:
            return
        await self.conn.executescript(SCHEMA)
        await self.conn.execute("DROP INDEX IF EXISTS idx_price_item")
        await self.conn.execute("DROP INDEX IF EXISTS idx_price_item_ts")
        await self.conn.commit()

        cursor = await self.conn.execute("PRAGMA table_info(tracked_items)")
        rows = await cursor.fetchall()
        columns = [row["name"] for row in rows]
        if "group_name" not in columns:
            await self.conn.execute("ALTER TABLE tracked_items ADD COLUMN group_name TEXT DEFAULT 'Default'")
            await self.conn.commit()

        cursor_alerts = await self.conn.execute("PRAGMA table_info(alerts)")
        alert_cols = [row["name"] for row in await cursor_alerts.fetchall()]
        if "metric" not in alert_cols:
            await self.conn.execute("ALTER TABLE alerts ADD COLUMN metric TEXT NOT NULL DEFAULT 'either'")
        if "cooldown_minutes" not in alert_cols:
            await self.conn.execute("ALTER TABLE alerts ADD COLUMN cooldown_minutes INTEGER NOT NULL DEFAULT 0")
        await self.conn.commit()

        cursor_port = await self.conn.execute("PRAGMA table_info(portfolio)")
        port_cols = [row["name"] for row in await cursor_port.fetchall()]
        if "account_name" not in port_cols:
            await self.conn.execute("ALTER TABLE portfolio ADD COLUMN account_name TEXT NOT NULL DEFAULT 'Main'")

        cursor_flip = await self.conn.execute("PRAGMA table_info(flip_history)")
        flip_cols = [row["name"] for row in await cursor_flip.fetchall()]
        if "account_name" not in flip_cols:
            await self.conn.execute("ALTER TABLE flip_history ADD COLUMN account_name TEXT NOT NULL DEFAULT 'Main'")

        cursor_slots = await self.conn.execute("PRAGMA table_info(ge_slots)")
        slot_cols = [row["name"] for row in await cursor_slots.fetchall()]
        if "account_name" not in slot_cols:
            await self.conn.executescript(
                """
                CREATE TABLE ge_slots_v2 (
                    account_name     TEXT NOT NULL DEFAULT 'Main',
                    slot_index       INTEGER NOT NULL CHECK(slot_index BETWEEN 1 AND 8),
                    item_id          INTEGER NOT NULL,
                    offer_type       TEXT NOT NULL DEFAULT 'buy',
                    target_price     INTEGER NOT NULL DEFAULT 0,
                    buy_cost_ref     INTEGER,
                    quantity         INTEGER NOT NULL DEFAULT 1,
                    filled_qty       INTEGER NOT NULL DEFAULT 0,
                    started_at       INTEGER NOT NULL,
                    limit_started_at INTEGER,
                    alerted_reset    INTEGER NOT NULL DEFAULT 0,
                    notes            TEXT,
                    PRIMARY KEY (account_name, slot_index)
                );
                INSERT INTO ge_slots_v2 (
                    account_name, slot_index, item_id, offer_type, target_price, buy_cost_ref,
                    quantity, filled_qty, started_at, limit_started_at, alerted_reset, notes
                )
                SELECT 'Main', slot_index, item_id, offer_type, target_price, buy_cost_ref,
                       quantity, filled_qty, started_at, limit_started_at, alerted_reset, notes
                FROM ge_slots;
                DROP TABLE ge_slots;
                ALTER TABLE ge_slots_v2 RENAME TO ge_slots;
                """
            )
        await self.conn.commit()

        item_cnt_row = await (await self.conn.execute("SELECT COUNT(*) FROM items")).fetchone()
        item_cnt = int(item_cnt_row[0]) if item_cnt_row else 0
        fts_cnt = 0
        try:
            fts_cnt_row = await (await self.conn.execute("SELECT COUNT(*) FROM items_fts_docsize")).fetchone()
            fts_cnt = int(fts_cnt_row[0]) if fts_cnt_row else 0
        except Exception:
            fts_cnt = 0
        if item_cnt > 0 and fts_cnt != item_cnt:
            await self.conn.execute("INSERT INTO items_fts(items_fts) VALUES ('rebuild')")
            await self.conn.commit()

        log.debug("Database schema ensured at %s", self.path)

    async def close(self) -> None:
        if self.conn is not None:
            await self.conn.close()
            self.conn = None
