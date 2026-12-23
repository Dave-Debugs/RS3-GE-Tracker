# RS3 GE Tracker (v2.1)

Local desktop app for tracking **RuneScape 3** Grand Exchange prices, flipping margins, crafting and decanting arbitrage, Invention machines, daily NPC shop runs, and 8-slot GE offers across multiple accounts. Price data comes from the RuneScape Wiki real-time API and is stored locally in SQLite.

## What's Included

- **Flip Finder**: Scans tradeable items for active buy/sell spreads after the 2% GE tax (50M cap per item) and ranks them by 4h buy-limit profit, ROI, volume, fill speed, or tier score (`S`/`A`/`B`/`C`).
- **Potion Decanting**: Pairs multi-dose potions (`(1)-(3)` to `(4)` vials, and `(3)/(4)` plus `Potion flask` to `(6)` flasks) against live prices after tax.
- **Invention & Alchemy**: Evaluates Manual High Alch, Auto-Alchemiser Mk. II (600/day), Plank Maker Mk. II (600/day), Hide Tanner Mk. II (4,800/day), and Partial Potion Producer DX (1,440/day) using live `Divine charge` prices.
- **Daily Shop Runs**: Tracks fixed NPC shop prices vs live GE sell prices for runes, feathers, broad arrowheads, vials, yakhide, raw meats, seaweed, and pineapple. Checkboxes reset at `00:00 UTC`.
- **Crafting Arbitrage & Calculator**: Scores herblore, smithing, and combination recipes in both slow-buy/slow-sell and instant execution modes, with saved custom recipes.
- **Multi-Account GE Slots & Portfolio**: Track 8 GE slots and 4-hour buy limit timers per account (`Main`, `Alt 1`, etc.), log completed flips, view equity curve and daily P/L charts, and export holdings or flip history to CSV.
- **Charts & Alerts**: Zoomable `1H` to `1Y` charts with Line or Bid-Ask Spread Bars, Volume / RSI (14) / Net Spread sub-panes, Bollinger Bands, VWAP, moving averages, and reference lines for average buy cost, break-even, and alerts. Includes SSE live updates, alert history, Discord webhooks, optional chime sounds, `Ctrl+K` quick search, 1-click GP copy buttons, 5 themes, and JSON workspace backup/restore.

## Install (Windows)

### Installer
Download and run **`RS3-GE-Tracker-Setup-2.1.exe`** (or standalone `RS3Tracker.exe`) from the [Releases](https://github.com/dave-debugs/rs3-ge-tracker/releases) page. The app sits in your system tray (*Open RS3 GE Tracker*, *Sync Prices Now*, *Check GE Slot Timers*, *Check for Updates...*, *Quit*) and opens in your default browser.

Verify downloads with `installer/checksum.txt`:

```bat
python scripts\hash_checker.py installer\RS3-GE-Tracker-Setup-2.1.exe
```

### Run from Source

Requires Python 3.11+ and Node.js 18+.

```bat
scripts\setup.bat
scripts\start_all.bat
```

Open **http://localhost:5173** once both servers are up.

Manual startup:

```bash
# Backend (port 8000)
cd backend
python -m uvicorn app.main:app --port 8000

# Frontend (port 5173)
cd frontend
npm run dev
```

## Build Installer

Run `scripts\build_exe.bat`, or execute the steps manually:

```bat
cd frontend && npm run build
cd ..\backend && python -m PyInstaller RS3Tracker.spec --noconfirm
iscc ..\installer\RS3-GE-Tracker.iss
```

## Attribution

Price and item data comes from the [RuneScape Wiki Real-Time Prices API](https://runescape.wiki/w/RuneScape:Real-time_prices). Created by [dave-debugs](https://github.com/dave-debugs). Not affiliated with Jagex.
