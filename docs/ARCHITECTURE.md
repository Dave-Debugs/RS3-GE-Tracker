# Architecture

**RS3 GE Tracker v2.1** pairs a local FastAPI backend and SQLite database (`WAL` mode with FTS5 search) with a React + TypeScript frontend. A background collector runs inside the FastAPI lifespan to sync item metadata, live buy/sell prices, 5-minute tracked history, and hourly market-wide buckets. Updates are pushed to open clients over Server-Sent Events (`/api/events`).

## Modules

- `backend/app/api_client/client.py`: `RS3PriceClient` wraps HTTP requests to `prices.runescape.wiki/api/v2/rs` with throttling, retries, and User-Agent configuration.
- `backend/app/collector/collector.py` & `scheduler.py`: Runs sync cycles, backfills newly tracked items and long chart windows (`90d`, `6m`, `1y`), checks alerts and 4-hour GE slot timers across all accounts, pushes SSE events, logs `alert_events`, and sends desktop/Discord notifications.
- `backend/app/db/database.py` & `repository.py`: Manages SQLite connections, FTS5 sync triggers, schema migrations (including composite `(account_name, slot_index)` GE slots), 30-second scanner caching, and all queries.
- `backend/app/services/`: Domain logic for stats and indicators (`analytics.py`), daily NPC shop catalog (`shop_runs.py`), SSE pub/sub (`events.py`), search (`search.py`), CSV/JSON export (`export.py`), and GitHub release checks (`updater.py`).
- `backend/app/routes/`: FastAPI routers under `/api/*`.
- `frontend/src/`: React + TypeScript app using React Query, tree-shaken ECharts (`LineChart`, `BarChart`, `CandlestickChart`), and `lib/useEventStream.ts`.

## SQLite Tables

All timestamps are UTC Unix seconds.

| Table | Purpose | Notes |
|---|---|---|
| `items` | Item catalog from `/mapping` (~7.3k rows) | Refreshed once every 24h |
| `items_fts` | FTS5 external-content index | Kept in sync via triggers on `items` |
| `price_history` | Historical buckets | `PRIMARY KEY (item_id, timestamp, source) WITHOUT ROWID` |
| `latest_prices` | Latest instant buy (`high`) and sell (`low`) | Updated every cycle |
| `tracked_items` | Watchlist and group names | `backfilled` triggers initial history fetch |
| `portfolio` | Open holdings | Tagged with `account_name` |
| `flip_history` | Closed flips | Stores tax paid, net profit, and `account_name` |
| `ge_slots` | Multi-account 8-slot GE board | `PRIMARY KEY (account_name, slot_index)` |
| `recipes` & `recipe_ingredients` | Saved crafting recipes | Patient and Instant pricing modes |
| `alerts` | Alert rules | Supports `either`, `high`, `low`, `net_margin`, `volume_24h` |
| `alert_events` | Notification log | Triggered alerts and 4h slot resets |
| `sync_state` | Last fetched bucket timestamp | Drives incremental `/5m` and `/1h` sync |
| `collection_runs` | Cycle audit log | Pruned after 30 days |
| `settings` | Key/value preferences | Includes `ge_accounts` |

## Sync Cycle

`Collector.run_cycle()` runs in this order:
1. Refresh `/mapping` if older than 24 hours.
2. Fetch `/latest` and upsert `latest_prices`.
3. Evaluate alerts and 4h GE slot resets across all accounts; publish SSE events and record `alert_events`.
4. Backfill any tracked items where `backfilled = 0`.
5. Catch up missed `/5m` buckets for tracked items.
6. Catch up missed `/1h` buckets for all items.
7. Prune expired intraday price rows (keeping daily data up to 370 days) and old `collection_runs`.
8. Write the run result and publish `cycle_complete` over SSE.
