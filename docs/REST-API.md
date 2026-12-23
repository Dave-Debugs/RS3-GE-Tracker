# REST API Reference

The backend serves endpoints under `http://localhost:8000/api`. OpenAPI docs are available at `http://localhost:8000/docs`.

Responses are JSON unless noted (`/api/icon/{item_id}`, `/api/export/{item_id}`, `/api/portfolio/export`, `/api/events`). Timestamps are UTC Unix seconds. Valid `range` values: `1h`, `6h`, `24h`, `7d`, `14d`, `30d`, `90d`, `6m`, `1y`.

## Status & Events

- `GET /api/health`: `{ "status": "ok" }`.
- `GET /api/status`: Collector state, last/next sync times, and row counts.
- `POST /api/status/collect-now`: Triggers an immediate sync cycle.
- `GET /api/events`: SSE stream emitting `connected`, `ping`, `cycle_complete`, `alert_triggered`, and `slot_reset`.

## Items

- `GET /api/items/search?q={query}&limit={n}`: FTS5 prefix search with substring and fuzzy fallback.
- `GET /api/items/{item_id}`: Single item metadata (`404` if missing).
- `GET /api/icon/{item_id}`: Cached PNG icon proxy (`database/icon_cache/`).

## Watchlist

- `GET /api/tracked`: Tracked items with quotes, 2% tax-adjusted profit, 4h limit profit, tier score, 24h sparkline, % changes, and trend.
- `POST /api/tracked`: `{ "item_id": 4151 }` (starts history backfill).
- `DELETE /api/tracked/{item_id}`: Remove item.
- `PUT /api/tracked/{item_id}/favorite`: `{ "favorite": true }`.
- `PUT /api/tracked/{item_id}/group`: `{ "group_name": "PvM Gear" }`.
- `DELETE /api/tracked/groups/{group}`: Moves items back to `Default`.

## Prices, Stats & Movers

- `GET /api/prices/{item_id}?range={range}&ma={list}`: LTTB-downsampled series with optional MAs (`1h`, `6h`, `24h`, `7d`), Bollinger Bands, VWAP, `rsi_14`, and `net_spread`. Auto-backfills `90d`, `6m`, and `1y`.
- `GET /api/stats/{item_id}`: Summary stats, `rsi_14`, `range_position_pct`, `vwap_7d`, volatility, Z-scores, and anomaly label.
- `GET /api/trends/{item_id}`: Regression slope, short/long MAs, momentum, volatility, `r_squared`, and classification.
- `GET /api/movers?period={period}&limit={n}`: `gainers`, `losers`, `highest_volume`, `most_valuable`, and `flash_spreads`.

## Scanners

- `GET /api/scanner/flips`: `min_price`, `max_price`, `min_volume`, `members`, `sort_by`, `limit`.
- `GET /api/scanner/alch`: `min_volume`, `members`, `mode` (`manual|machine`), `sort_by`, `limit`.
- `GET /api/scanner/recipes`: `execution_mode` (`patient|instant`), `min_volume`, `sort_by`, `limit`.
- `GET /api/scanner/decant`: `execution_mode`, `target_type` (`all|vial4|flask6`), `min_volume`, `sort_by`, `limit`.
- `GET /api/scanner/shops`: `execution_mode` (`instant|patient`), optional `category`.
- `GET /api/scanner/machines`: `machine` (`alcher|plank|tanner|potion`), `execution_mode`, `min_volume`, `sort_by`, `limit`.

## Portfolio, CSV Export & GE Slots

- `GET /api/portfolio?account={name}`: Holdings with tax and net liquidation P/L (omit `account` for all accounts).
- `POST /api/portfolio`: `{ item_id, quantity, buy_price_per_item, account_name }`.
- `POST /api/portfolio/{port_id}/close`: Closes full or partial lot into `flip_history`.
- `GET /api/portfolio/history?account={name}` & `POST /api/portfolio/history`: List or log completed flips.
- `GET /api/portfolio/analytics?account={name}`: Equity curve, daily P/L, top items, win rate, profit factor, best/worst trade.
- `GET /api/portfolio/export?kind={flips|holdings}&account={name}`: Downloads CSV (`rs3_flip_ledger.csv` or `rs3_open_holdings.csv`).
- `GET /api/ge-slots/accounts`, `POST /api/ge-slots/accounts`, `DELETE /api/ge-slots/accounts/{account_name}`: Manage account profiles (`Main` cannot be deleted).
- `GET /api/ge-slots/summary`: All active slots and ready timer counts across accounts.
- `GET /api/ge-slots?account={name}`, `PUT /api/ge-slots/{slot_index}?account={name}`, `POST /api/ge-slots/{slot_index}/complete?account={name}`, `DELETE /api/ge-slots/{slot_index}?account={name}`: Per-account 8-slot GE board.

## Recipes, Alerts, Settings & Backup

- `GET /api/recipes`, `GET /api/recipes/catalog/{item_id}`, `POST /api/recipes`, `DELETE /api/recipes/{id}`.
- `GET /api/alerts`, `POST /api/alerts`, `PUT /api/alerts/{id}`, `DELETE /api/alerts/{id}`.
- `GET /api/alerts/events`, `POST /api/alerts/events/read`, `DELETE /api/alerts/events`.
- `GET /api/settings` & `PUT /api/settings`.
- `GET /api/backup/export` & `POST /api/backup/import`.
