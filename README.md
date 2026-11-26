# Sovereign Generals — Afro-Eurasia & Maritime Live Command

**[Play Free Online on GitHub Pages](https://cryptoprince9.github.io/sovereign-generals/)**

An educational 90-nation real-time geopolitics, infrastructure, and crisis-command strategy simulation inspired by *Command & Conquer: Generals* and built with empirical macro data pipelines (World Bank, Open-Meteo, NASA EONET, USGS, Open ER FX, and 11 bilingual EN/AR RSS feeds).

## Core Gameplay & Educational Features

- **Interactive 7-Step Leadership Tutorial:** Guided live-HUD walkthrough covering provincial power surpluses & brownouts, Equal Earth hex cartography, infrastructure & interconnectors, 12 data lenses, 4-path country unification vs. war costs, doctrine promotions & BFS supply logistics, and Live Wire provenance.
- **Personalized Victory Leadership Certificate:** Upon winning via Regional Federation, Grid & HDI Mastery, or Strategic Hegemony, earn an individualized certificate displaying your **Name**, **Earned Leadership Qualities & Competencies**, and **Campaign Summary**, exportable as **SVG**, **PNG**, or **Print / PDF**.
- **Localized Power Grids & Real Telemetry:** Manage megawatt surpluses vs. demand across every province, construct solar/wind (scaled by real Open-Meteo irradiation), desalination, thermal power, interconnectors, depots, and tech campuses.
- **4-Path Country Integration & 8 Maritime Chokepoints:** Expand peacefully via Economic Confederation, Popular Referendum, Mutual Defense Alliance, or confront armed conflict costs across Suez, Bab el-Mandeb, Hormuz, Malacca, Bosphorus, Gibraltar, Dardanelles, and Sicily.
- **Zero-Key Static Web & Local FastAPI Modes:** Runs statically on GitHub Pages (with 6-hour scheduled GitHub Actions live data refreshes plus browser-direct CORS live sync fallback) and locally via FastAPI (`server/app.py`).

## Run Locally

```bash
uv sync
uv run python -m data_pipeline.check
uv run uvicorn server.app:app --host 127.0.0.1 --port 8765
```

Open `http://127.0.0.1:8765/`.

## Automated Verification

```bash
uv run pytest -v
uv run python -m data_pipeline.check
node --test tests/js/*.mjs
```
