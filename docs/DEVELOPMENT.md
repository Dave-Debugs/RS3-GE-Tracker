# Development Guide

## Setup

```bash
# Backend
cd backend
pip install -r requirements.txt
python -m pytest -v
python -m uvicorn app.main:app --port 8000 --reload

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Vite runs on `http://localhost:5173` and proxies `/api` to `http://localhost:8000`. The SQLite DB is created at `database/rs3_tracker.db` on first start (`RS3_DB_PATH` overrides it).

## Layout

```text
backend/
  app/
    api_client/client.py     Wiki API HTTP client
    collector/collector.py   Sync loop, backfill, retention, alerts, SSE publishing
    collector/scheduler.py   Async scheduler task
    db/database.py           SQLite setup, FTS5 triggers, migrations
    db/repository.py         Queries, scanners, accounts, analytics
    services/analytics.py    VWAP, Bollinger, RSI-14, spread series, Z-scores, LTTB
    services/events.py       In-process SSE EventBus
    services/shop_runs.py    Daily NPC shop catalog
    services/search.py       FTS5 and fuzzy search
    services/export.py       CSV/JSON price export
    services/updater.py      GitHub release check and installer runner
    routes/*.py              FastAPI endpoints under /api
  tests/
    conftest.py              MockAPI transport and temp SQLite fixtures
    test_*.py                Unit and route tests (71 tests)
frontend/
  src/
    App.tsx                  Shell, KPI strip, hotkeys, tab switching
    hooks.ts                 React Query hooks
    api.ts                   Fetch wrappers
    types.ts                 TypeScript types
    lib/echarts.ts           ECharts registration (Line, Bar, Candlestick)
    lib/account.ts           Active GE account state
    lib/useEventStream.ts    SSE client hook
    lib/sound.ts             Web Audio chime
    lib/format.ts            GP parsing and formatting
    components/              Views, modals, CopyGpButton, DealBadge, Sparkline
```

## Checks

```bash
# Backend tests (isolated temp DB, mocked HTTP)
cd backend
python -m pytest -v

# Frontend typecheck and bundle
cd frontend
npm run build
```
