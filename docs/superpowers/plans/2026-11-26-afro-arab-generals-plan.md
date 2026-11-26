# Sovereign Generals: Afro-Eurasia & Maritime Live Command Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a pausable real-time country-leadership strategy game spanning 90 nations across Africa, the Middle East, the Eastern Mediterranean/Balkans, Central Asia, South Asia, and Maritime Southeast Asia, using Andrej Karpathy's `usaciv` live-data hex-grid methodology and *Command & Conquer: Generals*-inspired gameplay.

**Architecture:** A Python (`uv`) ingestion, spatial reconciliation, and verification pipeline fetches zero-key global data onto an Equal Earth `R = 55 km` hex grid with `sources.json` SHA-256 provenance and `check.py` gating, served by a lightweight FastAPI app (`POST /api/sync-live` refreshes live telemetry without mutating campaign state). The frontend is a zero-bundler ES-module HTML5 2D Canvas engine with offscreen viewport caching (`CACHE_MARGIN = 160`), 12 data lenses, localized provincial Power/Water/Stability simulation, hex-by-hex supply-line warfare, 4-path country unification, 89-nation multi-polar AI, Almanac, and procedural Web Audio SFX.

**Tech Stack:** Python 3.12+ (`uv 0.12.6`, `fastapi`, `uvicorn`, `httpx`, `shapely`, `pytest`), Vanilla ES Modules, HTML5 Canvas 2D, Web Audio API, Node.js `v24.11.1` (`node --test` for JS simulation TDD).

**Spec:** [2026-11-26-afro-arab-generals-design.md](file:///D:/Antigravity/scratch/afro-arab-generals/docs/superpowers/specs/2026-11-26-afro-arab-generals-design.md)

## Global Constraints
- Physical workspace at `D:\Antigravity\scratch\afro-arab-generals` with NTFS Junction at `C:\Users\aakwa\.gemini\antigravity\scratch\afro-arab-generals` and Desktop `.lnk` via `.bat` (strictly no `.vbs` or `wscript.exe`).
- Exactly **90 playable nations** (`54 Africa + 13 Middle East + 6 Med/Balkans/Anatolia + 8 Iran/AfPak/Central Asia + 9 South & Maritime SE Asia`).
- `W. Sahara (732)` merges into `MAR`; `Somaliland` & `Puntland` merge into `SOM` (Hargeisa & Garowe surfaced as regional cities); `N. Cyprus` merges into `CYP`; `Indian Ocean Ter.` / `Br. Indian Ocean Ter.` excluded from playable ownership.
- Zero paid/keyed APIs; bulk `/country/all/` World Bank fetches; every generated dataset tracked with URL, UTC timestamp, HTTP status, record count, and SHA-256 hash in `data_pipeline/sources.json` and tagged `LIVE | CACHED | IMPUTED | CURATED | DERIVED`.
- Zero bundler / npm runtime dependencies for the browser client (`web/index.html`, `web/css/`, `web/js/`).

## Review Focus
1. **Micro-State & Island Disappearance / Unreachable Maritime Attack:** Small or island nations (`MLT`, `MDV`, `SGP`, `BHR`, `COM`, `SYC`, `MUS`, `STP`, `CPV`, `BRN`, `PSE`) vanishing on `R = 55 km` hex rasterization or becoming unreachable -> *Pinned in Task 2 (`test_microstate_hex_and_sealane_connectivity`)*: every one of the 90 ISO3 codes has `>= 1` land hex and connects via land neighbors or sea-lane edges.
2. **Territorial Merge Leakage:** `W. Sahara`, `Somaliland`, or `N. Cyprus` leaking as separate owners or leaving gaps in `MAR`/`SOM`/`CYP` -> *Pinned in Task 2 (`test_territorial_merges_and_exclusions`)*: exact country count `90`, `MAR`/`SOM`/`CYP` own merged centroids, zero orphan `ESH`/`SML`/`NCY` owners.
3. **Partial/Timed-Out Live Feed Breaking Sync or Wiping Campaign State:** Failed RSS/API feeds during `/api/sync-live` crashing or resetting player Treasury/structures/unifications -> *Pinned in Task 5 (`test_live_sync_partial_failure_preserves_campaign_state`)*: simulated feed timeouts still produce valid `LIVE/CACHED` overlay, `check.py` exits non-failing (`WARN`), and active campaign objects remain untouched.
4. **Bilingual Arabic/English RSS Disambiguation & Cooldown Spam:** Arabic outlets (`Sky News Arabia`, `RT Arabic`, `Al Qahera News`) failing entity matching or repeated syncs re-applying damage -> *Pinned in Task 4 (`test_arabic_english_rss_matching_and_dedup_cooldown`)*: normalized Arabic (`أ/إ/آ→ا`, `ة→ه`) and English headlines resolve to exact ISO3 codes and deduplicate by normalized headline hash.
5. **Localized Province Brownouts, Supply Cutoff & Secession Reinstatement Deadlock:** Neglected war-annexed provinces bypassing local brownouts, cut-off armies fighting at full power, or secession crashing border/ownership state -> *Pinned in Task 8 (`test_province_brownout_supply_cutoff_and_secession_reinstatement`)*: underserved provinces suffer local MW brownout capped by interconnector transfer, unsupplied units lose readiness, and secession cleanly restores `original_iso3` sovereignty.

---

### Task 1: Python `uv` Environment, 90-Country Registry & Equal Earth Hex Projection

**Files:**
- Create: `pyproject.toml`
- Create: `data_pipeline/__init__.py`
- Create: `data_pipeline/countries_catalog.py`
- Create: `data_pipeline/projection.py`
- Test: `tests/test_catalog_projection.py`

**Interfaces:**
- Produces in `data_pipeline/countries_catalog.py`:
  - `COUNTRIES: dict[str, CountryMeta]` (90 ISO3 entries with `iso3, iso_num, name, ar_name, capital, cap_lat, cap_lon, currency, doctrine_id, region, hubs: list[tuple[str, float, float]]`)
  - `TERRITORIAL_MERGES: dict[str, str]` (`{"732": "MAR", "W. Sahara": "MAR", "Somaliland": "SOM", "N. Cyprus": "CYP"}`)
  - `EXCLUDED_TERRITORIES: set[str]` (`{"Indian Ocean Ter.", "Br. Indian Ocean Ter."}`)
  - `CHOKEPOINTS: list[dict]` (8 entries: `Gibraltar, Otranto, Bosphorus, Suez, BabElMandeb, Hormuz, Malacca, Luzon`)
  - `SEA_LANES: list[tuple[str, str, str]]` (bidirectional maritime links connecting islands/straits + chokepoint tag)
  - `DOCTRINES: dict[str, dict]` (9 regional archetypes)
- Produces in `data_pipeline/projection.py`:
  - `equal_earth_km(lat: float, lon: float, lon0: float = 52.0) -> tuple[float, float]`
  - `inv_equal_earth(x_km: float, y_km: float, lon0: float = 52.0) -> tuple[float, float]`
  - `generate_hex_grid(lat_min: float = -36.0, lat_max: float = 56.0, lon_min: float = -26.0, lon_max: float = 142.0, radius_km: float = 55.0) -> list[dict]`

- [ ] **Step 1: Write failing tests for 90-country catalog and Equal Earth projection**

```python
# tests/test_catalog_projection.py
from data_pipeline.countries_catalog import COUNTRIES, CHOKEPOINTS, DOCTRINES, TERRITORIAL_MERGES
from data_pipeline.projection import equal_earth_km, inv_equal_earth, generate_hex_grid

def test_exact_90_countries_and_doctrines():
    assert len(COUNTRIES) == 90
    assert len(DOCTRINES) == 9
    assert len(CHOKEPOINTS) == 8
    for code in ("EGY", "SAU", "PSE", "ISR", "MAR", "SOM", "SEN", "COD", "TUR", "IRN", "KAZ", "IND", "IDN", "SGP", "PHL"):
        assert code in COUNTRIES
    assert TERRITORIAL_MERGES["732"] == "MAR"
    assert TERRITORIAL_MERGES["Somaliland"] == "SOM"
    assert TERRITORIAL_MERGES["N. Cyprus"] == "CYP"

def test_equal_earth_roundtrip_and_hex_grid():
    for lat, lon in [(30.04, 31.23), (14.71, -17.46), (1.35, 103.82), (-33.92, 18.42)]:
        x, y = equal_earth_km(lat, lon)
        lat2, lon2 = inv_equal_earth(x, y)
        assert abs(lat - lat2) < 1e-3
        assert abs(lon - lon2) < 1e-3
    hexes = generate_hex_grid(lat_min=20.0, lat_max=32.0, lon_min=25.0, lon_max=36.0, radius_km=55.0)
    assert len(hexes) > 100
    assert {"id", "q", "r", "x_km", "y_km", "lat", "lon"}.issubset(hexes[0].keys())
```

- [ ] **Step 2: Initialize `pyproject.toml`, install `uv` deps, and run test to confirm FAIL**

Run: `uv sync && uv run pytest tests/test_catalog_projection.py -v`
Expected: FAIL (`ModuleNotFoundError: No module named 'data_pipeline'`).

- [ ] **Step 3: Implement `pyproject.toml`, `countries_catalog.py`, and `projection.py`**

Create `pyproject.toml` with `fastapi`, `uvicorn`, `httpx`, `shapely`, `pytest`; populate all 90 `COUNTRIES` (with verified ISO3/ISO-numeric IDs, Arabic names, capitals, Laayoune/Dakhla under `MAR`, Hargeisa/Garowe under `SOM`), `DOCTRINES`, `CHOKEPOINTS`, `SEA_LANES`, and pure-math Equal Earth projection + pointy-top axial hex generator (`W = sqrt(3) * R`, `H = 1.5 * R`).

- [ ] **Step 4: Run tests to verify PASS**

Run: `uv run pytest tests/test_catalog_projection.py -v`
Expected: `2 passed`.

- [ ] **Step 5: Commit**

```bash
git add .gitignore pyproject.toml data_pipeline/__init__.py data_pipeline/countries_catalog.py data_pipeline/projection.py tests/test_catalog_projection.py
git commit -m "feat: add uv project, 90-nation catalog, and Equal Earth hex projection"
```

---

### Task 2: Live Source Fetchers, Provenance Manifest & Spatial Hex World Builder

**Files:**
- Create: `data_pipeline/fetch_sources.py`
- Create: `data_pipeline/build_world.py`
- Test: `tests/test_build_world.py`

**Interfaces:**
- Consumes: `COUNTRIES, TERRITORIAL_MERGES, EXCLUDED_TERRITORIES, CHOKEPOINTS, SEA_LANES` from `data_pipeline.countries_catalog`; `equal_earth_km, generate_hex_grid` from `data_pipeline.projection`.
- Produces in `data_pipeline/fetch_sources.py`:
  - `WB_INDICATORS: list[str]` (15 World Bank codes from spec)
  - `fetch_with_manifest(url: str, cache_path: Path, sources_log: list[dict], timeout: float = 20.0) -> tuple[bytes, str]` (returns `(payload, status_tag)` where `status_tag` is `"LIVE"` or `"CACHED"`, computes SHA-256)
  - `fetch_baseline_bundle(cache_dir: Path, offline_fallback: bool = True) -> dict` (fetches World Atlas 50m, Natural Earth 50m rivers + populated places, bulk World Bank `/country/all/` indicators, Open-Meteo batched Elevation across hex centers, writes `data_pipeline/sources.json`)
- Produces in `data_pipeline/build_world.py`:
  - `classify_biome(lat: float, elev_m: float, temp_c: float, precip_mm: float) -> str`
  - `build_world_artifacts(output_dir: Path, cache_dir: Path, use_live: bool = True) -> dict` — writes `hex_world.json`, `countries.json`, `cities.json`, `almanac.json`, `sources.json` (with micro-state 1–3 hex guarantee, `MAR`/`SOM`/`CYP` merges, river intersections, sea-lane corridors, and regional-median fallback imputation flagged `imputed: true`).

- [ ] **Step 1: Write failing tests covering spatial merges, micro-state anchors, sea lanes, and imputation**

```python
# tests/test_build_world.py
from pathlib import Path
from data_pipeline.countries_catalog import COUNTRIES
from data_pipeline.build_world import build_world_artifacts

def test_territorial_merges_and_exclusions(tmp_path: Path):
    # Fixture TopoJSON polygons for MAR, W. Sahara (732), SOM, Somaliland, CYP, N. Cyprus, IND, Br. Indian Ocean Ter.
    ...
    out = build_world_artifacts(tmp_path / "data", cache_dir=fixture_cache, use_live=False)
    owners = {h["owner_iso3"] for h in out["hexes"] if not h["water"]}
    assert "732" not in owners and "Somaliland" not in owners and "N. Cyprus" not in owners
    assert len(out["countries"]) == 90
    mar_hexes = [h for h in out["hexes"] if h["owner_iso3"] == "MAR"]
    som_hexes = [h for h in out["hexes"] if h["owner_iso3"] == "SOM"]
    assert any(abs(h["lat"] - 24.2) < 1.5 and abs(h["lon"] + 13.0) < 1.5 for h in mar_hexes)
    assert any(abs(h["lat"] - 9.56) < 1.5 and abs(h["lon"] - 44.06) < 1.5 for h in som_hexes)

def test_microstate_hex_and_sealane_connectivity(tmp_path: Path):
    out = build_world_artifacts(tmp_path / "data", cache_dir=fixture_cache, use_live=False)
    counts = {iso: 0 for iso in COUNTRIES}
    for h in out["hexes"]:
        if not h["water"] and h["owner_iso3"] in counts:
            counts[h["owner_iso3"]] += 1
    assert all(c >= 1 for c in counts.values())
    assert len(out["sea_lanes"]) >= 20
```

- [ ] **Step 2: Run test to confirm FAIL**

Run: `uv run pytest tests/test_build_world.py -v`
Expected: FAIL (`ModuleNotFoundError`).

- [ ] **Step 3: Implement `fetch_sources.py` and `build_world.py`**

Implement bulk `/country/all/` World Bank parsing with 10-year historical fallback -> regional doctrine median imputation (`imputed: true, obs_year`), `shapely` point-in-polygon + `W. Sahara -> MAR` / `Somaliland -> SOM` / `N. Cyprus -> CYP` assignment, micro-state nearest-hex anchor reservation (`>= 1` hexes for small islands/states), river & city spatial attachment, batched Open-Meteo Elevation lookup, SHA-256 manifest logging into `data_pipeline/sources.json`, and `data/` JSON artifact export.

- [ ] **Step 4: Run tests to verify PASS**

Run: `uv run pytest tests/test_build_world.py -v`
Expected: `2 passed`.

- [ ] **Step 5: Commit**

```bash
git add data_pipeline/fetch_sources.py data_pipeline/build_world.py tests/test_build_world.py
git commit -m "feat: implement spatial hex reconciler, merges, and SHA-256 provenance"
```

---

### Task 3: Automated Verification Gate (`check.py`) & Baseline Build

**Files:**
- Create: `data_pipeline/check.py`
- Generate: `data/hex_world.json`, `data/countries.json`, `data/cities.json`, `data/almanac.json`, `data/check_report.json`, `data_pipeline/sources.json`
- Test: `tests/test_check.py`

**Interfaces:**
- Consumes: `data/hex_world.json`, `data/countries.json`, `data/cities.json`, `data_pipeline/sources.json`.
- Produces in `data_pipeline/check.py`:
  - `run_checks(data_dir: Path, sources_path: Path) -> dict` returning `{"status": "PASS"|"WARN"|"FAIL", "checks": [{"name": str, "level": "PASS"|"INFO"|"WARN"|"FAIL", "detail": str}], "summary": dict}` and writing `data/check_report.json`.

- [ ] **Step 1: Write failing tests for `check.py` pass/warn/fail conditions**

```python
# tests/test_check.py
from data_pipeline.check import run_checks

def test_check_fails_on_missing_country_or_orphan_merge(valid_data_dir):
    # Mutate countries.json to 89 countries -> expects FAIL
    # Mutate one hex owner_iso3 to "Somaliland" -> expects FAIL
    ...

def test_check_warns_on_imputed_indicator_and_passes_baseline(valid_data_dir):
    report = run_checks(valid_data_dir, valid_data_dir / "sources.json")
    assert report["status"] in ("PASS", "WARN")
```

- [ ] **Step 2: Run test to verify FAIL**

Run: `uv run pytest tests/test_check.py -v`
Expected: FAIL.

- [ ] **Step 3: Implement `check.py` and run real baseline ingestion build**

Implement `run_checks` verifying exact 90-country count, zero zero-hex countries, zero orphan merges, valid finite GDP/population `> 0`, bounded `[0, 100]` percentages, city coordinates inside bounds, and `sources.json` SHA-256 checksums. Then run `uv run python -m data_pipeline.build_world && uv run python -m data_pipeline.check` to build and validate the live 90-country baseline dataset!

- [ ] **Step 4: Run tests and live baseline check to verify PASS**

Run: `uv run pytest tests/test_check.py -v && uv run python -m data_pipeline.check`
Expected: `pytest` passes; `check.py` exits `0` with `PASS` or `WARN` (zero `FAIL`).

- [ ] **Step 5: Commit**

```bash
git add data_pipeline/check.py tests/test_check.py data/ data_pipeline/sources.json
git commit -m "feat: add Karpathy-style verification gate and build 90-nation baseline"
```

---

### Task 4: Live Telemetry Overlay (Open-Meteo, FX, EONET, USGS) & Bilingual 11-Feed RSS Matcher

**Files:**
- Create: `data_pipeline/rss_matcher.py`
- Create: `data_pipeline/live_sync.py`
- Test: `tests/test_rss_fx_live.py`

**Interfaces:**
- Produces in `data_pipeline/rss_matcher.py`:
  - `RSS_FEEDS: list[dict]` (11 verified feeds: 4 BBC regions, Al Jazeera, Sky News World, Sky News Arabia, RT News, RT Arabic, Al Arabiya via Google News RSS, Al Qahera News via Google News RSS)
  - `normalize_arabic(text: str) -> str`
  - `match_rss_items(items: list[dict], countries: dict) -> list[dict]` (returns deduplicated items `{id_hash, title, outlet, lang, url, published, matched_iso3: list[str], topic: str, severity: int}`)
- Produces in `data_pipeline/live_sync.py`:
  - `sync_live_overlay(data_dir: Path, timeout: float = 10.0) -> dict` (updates `data/live_overlay.json` with batched Open-Meteo weather/solar/wind, Open ER FX rates, theatre-filtered NASA EONET + USGS quakes, and matched RSS briefings; falls back per-feed to cached values on error without throwing).

- [ ] **Step 1: Write failing tests for Arabic/English RSS matching, deduplication, and FX/weather fallback**

```python
# tests/test_rss_fx_live.py
from data_pipeline.rss_matcher import normalize_arabic, match_rss_items
from data_pipeline.countries_catalog import COUNTRIES

def test_arabic_english_rss_matching_and_dedup_cooldown():
    assert "القاهره" in normalize_arabic("أزمة كهرباء في القاهرة والخرطوم")
    items = [
        {"title": "أزمة كهرباء وطاقة في القاهرة والخرطوم", "outlet": "Sky News Arabia", "lang": "ar", "url": "https://a", "published": "2026-11-26"},
        {"title": "أزمة كهرباء وطاقة في القاهرة والخرطوم!", "outlet": "Al Qahera News", "lang": "ar", "url": "https://b", "published": "2026-11-26"},
        {"title": "Singapore and Malaysia boost Malacca port grid", "outlet": "BBC Asia", "lang": "en", "url": "https://c", "published": "2026-11-26"},
    ]
    matched = match_rss_items(items, COUNTRIES)
    assert len(matched) == 2
    assert set(matched[0]["matched_iso3"]) >= {"EGY", "SDN"}
    assert set(matched[1]["matched_iso3"]) >= {"SGP", "MYS"}
```

- [ ] **Step 2: Run test to verify FAIL**

Run: `uv run pytest tests/test_rss_fx_live.py -v`
Expected: FAIL.

- [ ] **Step 3: Implement `rss_matcher.py` and `live_sync.py`**

Implement Arabic diacritic/alef/ta-marbuta/alef-maqsura normalization, bilingual keyword/country dictionary matching across all 90 nations + capitals + hubs, token-similarity deduplication, and fault-tolerant async `httpx` fetchers for Open-Meteo Forecast, Open ER FX, EONET, USGS, and all 11 RSS feeds, then generate initial `data/live_overlay.json`.

- [ ] **Step 4: Run tests and execute live overlay sync**

Run: `uv run pytest tests/test_rss_fx_live.py -v && uv run python -m data_pipeline.live_sync`
Expected: `pytest` passes; `data/live_overlay.json` populated with live telemetry.

- [ ] **Step 5: Commit**

```bash
git add data_pipeline/rss_matcher.py data_pipeline/live_sync.py tests/test_rss_fx_live.py data/live_overlay.json
git commit -m "feat: add 11-outlet bilingual EN/AR RSS matcher and live telemetry sync"
```

---

### Task 5: FastAPI Local Server & State-Safe Live Refresh Endpoint

**Files:**
- Create: `server/__init__.py`
- Create: `server/app.py`
- Test: `tests/test_server_check.py`

**Interfaces:**
- Consumes: `sync_live_overlay` (`data_pipeline.live_sync`), `run_checks` (`data_pipeline.check`), `build_world_artifacts` (`data_pipeline.build_world`).
- Produces HTTP API:
  - `GET /` -> `web/index.html`
  - `GET /data/{filename}` -> JSON artifacts from `data/`
  - `GET /api/health` -> `{"ok": true, "countries": 90, "check_status": str}`
  - `POST /api/sync-live` -> runs `sync_live_overlay` + `run_checks`, returns `{"overlay": dict, "check_report": dict}` (never alters client campaign save or baseline files unless `rebuild` called)
  - `POST /api/rebuild-baseline` -> re-runs `build_world_artifacts` + `run_checks`.

- [ ] **Step 1: Write failing FastAPI TestClient tests including partial feed failure safety**

```python
# tests/test_server_check.py
from fastapi.testclient import TestClient
from server.app import create_app

def test_live_sync_partial_failure_preserves_campaign_state(tmp_data_dir, monkeypatch):
    # Mock 2 failing RSS/EONET feeds + valid weather/FX, call POST /api/sync-live
    app = create_app(data_dir=tmp_data_dir)
    client = TestClient(app)
    res = client.post("/api/sync-live")
    assert res.status_code == 200
    body = res.json()
    assert body["check_report"]["status"] in ("PASS", "WARN")
    assert "countries" not in body["overlay"]  # baseline campaign/country files untouched
```

- [ ] **Step 2: Run test to verify FAIL**

Run: `uv run pytest tests/test_server_check.py -v`
Expected: FAIL.

- [ ] **Step 3: Implement `server/app.py`**

Implement `create_app(data_dir: Path, web_dir: Path) -> FastAPI` mounting `web/` static files, `/data`, `/api/health`, `/api/sync-live` (with asyncio lock preventing concurrent overlapping fetches), and `/api/rebuild-baseline`.

- [ ] **Step 4: Run test to verify PASS**

Run: `uv run pytest tests/test_server_check.py -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/__init__.py server/app.py tests/test_server_check.py
git commit -m "feat: add FastAPI backend with state-safe /api/sync-live endpoint"
```

---

### Task 6: Frontend Hex Math, Dynamic World State & 12-Lens Color Engine

**Files:**
- Create: `web/js/hex.js`
- Create: `web/js/world.js`
- Test: `tests/js/test_world.mjs`

**Interfaces:**
- Produces in `web/js/hex.js`:
  - `makeGrid(gridMeta: object)` -> `{size, radius, hexes, at(q, r), neighbour(idx, dir), ring(idx, r), distance(i, j)}`
  - `hexCorners(xKm, yKm, radiusKm) -> Array<[number, number]>`
- Produces in `web/js/world.js`:
  - `prepareWorld(hexWorld, countries, cities, liveOverlay)` -> `worldState` with `shadeK` (NW hill-shading), `stateColor`, `ownerByHex`, `recolorWorld(ownerByHex)`, `computeLensColor(lensId, hexIdx, simState) -> string` for all 12 lenses (`political, terrain, gdp, population, power, water, military, union_affinity, weather, hazards, infra, hdi`).

- [ ] **Step 1: Write failing Node unit tests for `hex.js` and `world.js` dynamic recoloring & 12 lenses**

```javascript
// tests/js/test_world.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeGrid } from "../../web/js/hex.js";
import { prepareWorld } from "../../web/js/world.js";

test("prepareWorld computes NW hill-shading, greedy neighbor colors, and all 12 lenses", () => {
  // Minimal synthetic 6-hex fixture across 2 countries
  ...
  assert.notEqual(ws.stateColor.get("EGY"), ws.stateColor.get("SDN"));
  for (const lens of ["political","terrain","gdp","population","power","water","military","union_affinity","weather","hazards","infra","hdi"]) {
    assert.match(ws.computeLensColor(lens, 0, mockSim), /^#|rgb|hsl|oklch/);
  }
});
```

- [ ] **Step 2: Run Node test to verify FAIL**

Run: `node --test tests/js/test_world.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `web/js/hex.js` and `web/js/world.js`**

Port Karpathy's clean axial hex lookup, NW hill-shading (`shadeK`), and greedy graph coloring into `hex.js` and `world.js`, supporting live `recolorWorld()` when hexes flip in war/unification/secession plus color ramps for all 12 lenses.

- [ ] **Step 4: Run Node test to verify PASS**

Run: `node --test tests/js/test_world.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/js/hex.js web/js/world.js tests/js/test_world.mjs
git commit -m "feat: add client hex grid, dynamic graph coloring, and 12 data lenses"
```

---

### Task 7: Offscreen-Cached HTML5 2D Canvas Renderer (`render/map.js` & `camera.js`)

**Files:**
- Create: `web/js/camera.js`
- Create: `web/js/render/map.js`
- Test: `tests/js/test_camera.mjs`

**Interfaces:**
- Consumes: `worldState` (`web/js/world.js`), `hexCorners` (`web/js/hex.js`).
- Produces in `web/js/camera.js`:
  - `Camera` class with pan, zoom (`minZoom..maxZoom`), `worldToScreen(x, y)`, `screenToWorld(px, py)`, `fitCountry(iso3)`, and `CACHE_MARGIN = 160` dirty-cache check.
- Produces in `web/js/render/map.js`:
  - `drawStatic(ctx, vp, worldState, simState, options)` (Water & sea lanes -> Land & lens fills -> Hill-shade -> Hex grid -> Biome glyphs -> Rivers & dynamic provincial/union borders -> Cities/Capitals -> Built infrastructure & interconnectors -> Country labels)
  - `drawOverlay(ctx, vp, worldState, simState, uiState)` (Active combat frontlines, animated Task Force tokens with readiness rings, chokepoint blockade badges, hover/selected hex outline, NASA EONET/USGS/RSS live pins).

- [ ] **Step 1: Write failing Node test for Camera coordinate transforms and offscreen blit bounds**

```javascript
// tests/js/test_camera.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Camera } from "../../web/js/camera.js";

test("Camera roundtrips world and screen coordinates and triggers cache rebuild outside CACHE_MARGIN", () => {
  const cam = new Camera({ width: 1280, height: 720 });
  const [sx, sy] = cam.worldToScreen(100, -50);
  const [wx, wy] = cam.screenToWorld(sx, sy);
  assert.ok(Math.abs(wx - 100) < 1e-6 && Math.abs(wy + 50) < 1e-6);
});
```

- [ ] **Step 2: Run Node test to verify FAIL**

Run: `node --test tests/js/test_camera.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `web/js/camera.js` and `web/js/render/map.js`**

Implement smooth zoom-to-cursor camera and layered Canvas 2D rendering using `CACHE_MARGIN = 160` offscreen canvas blitting, dynamic dashed provincial borders vs. solid sovereign borders, and sharp LOD label scaling across all 90 nations.

- [ ] **Step 4: Run Node test to verify PASS**

Run: `node --test tests/js/test_camera.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/js/camera.js web/js/render/map.js tests/js/test_camera.mjs
git commit -m "feat: add Camera and offscreen-cached 2D Canvas tactical renderer"
```

---

### Task 8: Realistic *C&C: Generals* Simulation, Constituent Provinces, 4-Path Unification & AI

**Files:**
- Create: `web/js/sim/engine.js`
- Test: `tests/js/test_sim.mjs`

**Interfaces:**
- Consumes: `worldState`, `countries.json`, `live_overlay.json`.
- Produces in `web/js/sim/engine.js`:
  - `createSimulation(data, playerIso3, options)` -> `simState` (with `tickWeek`, `speed: 0|1|2|4`, `provinces[originalIso3]`, `unions[sovereignIso3]`, `diplomacy[isoA][isoB]`, `chokepoints`, `units`, `pendingCrises`, `history`, `outcome`)
  - `stepSimulation(simState, dtSeconds)` — advances weekly ticks, localized provincial Power MW & interconnector transfer, solar/wind scaling from Open-Meteo, water/FX/inflation economics, supply-line BFS from depots/ports, hex-by-hex combat & terrain/weather attrition, active chokepoint tolls/blockades, AI build/coalition/sanction decisions, secession checks, and victory/defeat evaluation
  - `buildStructure(simState, hexIdx, kind)` (`solar_wind`, `power_plant`, `desalination`, `depot_port`, `interconnector`, `tech_campus`, `command_hq`)
  - `deployTaskForce(simState, hexIdx, unitType)` & `orderMoveUnit(simState, unitId, targetHexIdx)`
  - `attemptUnification(simState, targetIso3, path)` (`"referendum" | "confederation" | "war" | "ceasefire" | "stabilize"`)
  - `unlockPromotion(simState, powerId)` & `resolveCrisis(simState, crisisId, choiceIdx)`
  - `ingestLiveOverlay(simState, overlay)` (state-safe update + bilingual RSS crisis queuing with per-country cooldown & `eventHash` dedup).

- [ ] **Step 1: Write failing comprehensive simulation tests (covering Review Focus #5, 4-path joining, chokepoints, and promotions)**

```javascript
// tests/js/test_sim.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createSimulation, stepSimulation, buildStructure, attemptUnification, deployTaskForce, orderMoveUnit, ingestLiveOverlay } from "../../web/js/sim/engine.js";

test("province_brownout_supply_cutoff_and_secession_reinstatement", () => {
  // 1) Underserved annexed province suffers local brownout when interconnector cap exceeded
  // 2) Encircled/unsupplied combat unit loses readiness
  // 3) High resistance + <15 stability triggers clean secession restoring original_iso3 sovereignty
  ...
});

test("peaceful_referendum_vs_war_cost_and_chokepoint_blockade", () => {
  // Peaceful union yields 0% infra damage and +legitimacy; war damages hexes, raises FX stress, triggers coalition tension
  // Blocking Suez/Hormuz reduces dependent neighbor trade yield
  ...
});
```

- [ ] **Step 2: Run Node test to verify FAIL**

Run: `node --test tests/js/test_sim.mjs`
Expected: FAIL.

- [ ] **Step 3: Implement `web/js/sim/engine.js`**

Implement modular simulation subsystems (localized provincial Power MW & finite interconnectors, BFS depot/port logistics supply, terrain/weather-scaled hex combat & frontlines, active chokepoint routing modifier, 4 unification state transitions + ceasefire treaty, secession restoration, 89-nation AI statecraft + sanctions coalitions, 3-tier General Promotions, live crisis cooldowns, and Leadership Scorecard computation).

- [ ] **Step 4: Run Node test to verify PASS**

Run: `node --test tests/js/test_sim.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web/js/sim/engine.js tests/js/test_sim.mjs
git commit -m "feat: implement realistic Generals simulation, local grids, 4-path union, and AI"
```

---

### Task 9: Command HUD, Almanac, Leadership Debrief & Procedural Web Audio

**Files:**
- Create: `web/index.html`
- Create: `web/css/style.css`
- Create: `web/js/audio.js`
- Create: `web/js/ui/panels.js`
- Create: `web/js/ui/almanac.js`
- Create: `web/js/main.js`

**Interfaces:**
- Consumes: `Camera` (`camera.js`), `prepareWorld`/`recolorWorld` (`world.js`), `drawStatic`/`drawOverlay` (`render/map.js`), all simulation actions (`sim/engine.js`), `POST /api/sync-live`.
- Produces: Complete playable single-viewport UI with Country Selection launcher (search any of the 90 countries), Top Yield & Speed bar (`Pause/1x/2x/4x`, Sync Live button, Audio mute), Country/Province Inspector, Hex Build & Task Force drawer, Diplomacy & 4-Path Unification drawer (showing Popular Affinity %, Confederation stage, Ceasefire/War controls), Live Wire 11-outlet News & Crisis Ticker, Bottom 12-Lens Dock, Minimap, and Almanac Modal (About + Formulas + All 90 Countries Table + Sources SHA-256 + `check.py` Pipeline Audit + Leadership Debrief).

- [ ] **Step 1: Implement `web/index.html`, `web/css/style.css`, and `web/js/audio.js`**

Build WCAG-accessible dark geopolitical command slate UI (`#0d1520` + warm gold `#c9a45c` + cyan `#38bdf8`) and Web Audio API synthesizer (`playClick, playBuild, playBrownout, playTriumph, playAlert`) with mute toggle and graceful AudioContext unlock.

- [ ] **Step 2: Implement `web/js/ui/panels.js`, `web/js/ui/almanac.js`, and `web/js/main.js`**

Wire full keyboard shortcuts (`/`, `Space`, `1-4`, `M`, `R`, `Esc`), `localStorage` autosave/resume, Crisis Decision modal, 4-Path Unification controls, Live Wire outlet links, Almanac tabs, and Leadership Scorecard.

- [ ] **Step 3: Run static & runtime integration smoke check (Python + JS tests + headless HTTP serve test)**

Run: `uv run pytest -v && node --test tests/js/*.mjs`
Expected: All Python & JS unit tests PASS; zero console/import syntax errors across `web/js/*.js` verified via `node --check`.

- [ ] **Step 4: Commit**

```bash
git add web/
git commit -m "feat: add Command HUD, 12-lens dock, Almanac, Leadership Debrief, and WebAudio"
```

---

### Task 10: Desktop `.lnk` Shortcut, `.bat` Launcher & End-to-End Live Verification

**Files:**
- Create: `launch_app.bat`
- Create: `scripts/create_shortcut.ps1`

**Interfaces:**
- `launch_app.bat`: Starts `uv run uvicorn server.app:create_app --factory --host 127.0.0.1 --port 8765` hidden/background if port 8765 isn't already listening, waits for `/api/health`, and launches Chrome `--app=http://127.0.0.1:8765`.
- `C:\Users\aakwa\Desktop\Sovereign Generals.lnk`: Targets `cmd.exe /c "D:\Antigravity\scratch\afro-arab-generals\launch_app.bat"` (`WindowStyle = 7`), strictly NO `.vbs` or `wscript.exe`.

- [ ] **Step 1: Create `launch_app.bat` and `scripts/create_shortcut.ps1`, and generate Desktop `.lnk`**

Run `powershell -ExecutionPolicy Bypass -File scripts\create_shortcut.ps1` and verify `C:\Users\aakwa\Desktop\Sovereign Generals.lnk` exists without any `.vbs` files.

- [ ] **Step 2: End-to-end live verification (Server + Live Sync + Browser Verification)**

Start `uvicorn`, verify `/api/health`, `/data/hex_world.json`, `/data/countries.json`, `POST /api/sync-live` (live Open-Meteo, FX, EONET, USGS, 11 RSS feeds), and open the running app via the `browser` subagent at `http://127.0.0.1:8765` to visually inspect the 90-country hex map, select countries (e.g. Egypt, Morocco/W. Sahara, Somalia/Hargeisa, Senegal, India, Indonesia), toggle lenses, construct buildings, test peaceful referendum / unification UI, and inspect the Almanac + zero console errors.

- [ ] **Step 3: Final full test pass & commit**

Run: `uv run pytest -v && node --test tests/js/*.mjs && uv run python -m data_pipeline.check`
Expected: 100% PASS, clean working tree.

```bash
git add launch_app.bat scripts/create_shortcut.ps1
git commit -m "chore: add minimized bat launcher and Desktop shortcut"
```
