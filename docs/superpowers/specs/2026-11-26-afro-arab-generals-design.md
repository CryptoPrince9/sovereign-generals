# Design Document: Sovereign Generals — Afro-Eurasia & Maritime Live Command

## 1. Intent & Why
Build an interactive browser-based grand strategy and country-leadership learning game that replicates Andrej Karpathy's [`usaciv`](https://karpathy.ai/usaciv/) methodology (multi-source public data reconciled onto an equal-area hex grid with SHA-256 provenance, automated verification checks, map lenses, regional panels, and an Almanac) while applying **Command & Conquer: Generals**-inspired real-time asymmetrical command to **live global data** across **90 sovereign nations** spanning **All of Africa, the Middle East, Anatolia/Balkans/East Med, Central Asia, South Asia, and Maritime Southeast Asia**.

The core educational goal is teaching **country leadership under real-world constraints**: leaders must balance electricity grids, water and food security, currency/FX stability, public legitimacy, strategic maritime chokepoints and land corridors, and geopolitical/environmental crises—and learn empirically when **peaceful popular union, economic/grid confederation, humanitarian stabilization, or costly military war** changes a nation's trajectory.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Karpathy `usaciv` Pipeline Fidelity:** Reconcile heterogeneous live global APIs and geographic datasets in Python (`uv`) onto a unified equal-area hexagonal grid, recording exact URLs, fetch timestamps, and SHA-256 checksums in `sources.json`, gated by an automated `check.py` validation suite (`PASS / INFO / WARN / FAIL`).
- **90-Country Theatre with Explicit Territorial Rules:** Simulate all 54 African nations plus 36 Middle Eastern, Mediterranean/Balkan, Central Asian, South Asian, and Southeast Asian nations, explicitly merging **Western Sahara** into **Morocco**, unifying **Somaliland and Puntland** within **Somalia**, and normalizing **N. Cyprus** geometry under **Cyprus** (while surfacing regional cities such as Laayoune, Dakhla, Hargeisa, and Garowe inside their parent country panels).
- **Live Zero-Key Global Data + Reliable Offline Baseline:** Ship a verified pre-built baseline dataset so the app launches instantaneously, paired with an on-demand/startup **"Sync Live World Data"** pipeline fetching fresh World Bank indicators (via bulk `/country/all/indicator/...` queries), Open-Meteo weather/solar/wind/elevation telemetry, Natural Earth rivers & populated places, live FX rates, NASA EONET natural hazards, USGS seismic alerts, and regional BBC/Al Jazeera RSS briefings.
- **Realistic *C&C: Generals* Warfare & Leadership Loop:** Provide pausable real-time gameplay (`Pause / 1x / 2x / 4x`) with localized Power MW grids (brownouts degrade output), Treasury & FX reserves, hex-level construction, General Doctrine Promotions, realistic hex-by-hex tactical frontlines with supply lines and terrain/weather attrition, and live Crisis Decision Cards.
- **Multi-Path Country Unification with Constituent Provinces:** Allow countries to join the player's (or an AI nation's) original country via **peaceful popular choice (Union Referendum)**, **economic/grid confederation**, **crisis stabilization compact**, or **hex-by-hex military campaign / ceasefire**—keeping constituent provincial ledgers (`original_iso3`) so war-annexed or neglected provinces can suffer local brownouts, resistance, or secede unless properly governed.
- **Almanac & Leadership Debrief:** Document every metric, real-world source, classification (`LIVE`, `CACHED`, `IMPUTED`, `CURATED`, `DERIVED`), and live sync status, alongside a Leadership Scorecard grading fiscal health, grid reliability, human development, and diplomatic cost.

### Non-Goals
- No true 3D WebGL terrain/mesh engine in v1 (Approach A / Option 1 selected: crisp 2D HTML5 Canvas hex cartography mirroring `usaciv`).
- No paid or API-key-gated commercial data feeds.
- No multiplayer matchmaking server (single-player command against 89 autonomous AI-led states).

### Anti-Goals
- **No silent fake "live" numbers:** Every indicator displays its exact data year/timestamp, source agency, and provenance tag (`LIVE`, `CACHED`, `IMPUTED`, `CURATED`, `DERIVED`) in the Almanac.
- **No unrealistic instant-annexation or cost-free war:** Military campaigns require real terrain traversal, sustained logistics supply from depots/ports, and inflict infrastructure damage, FX/inflation shocks, coalition pushback, and post-war insurgency/reconstruction costs.
- **No vanishing micro-states:** Small or island nations (Singapore, Maldives, Malta, Bahrain, Brunei, Comoros, Seychelles, Mauritius, São Tomé & Príncipe, Cabo Verde, Palestine, Djibouti, Gambia) must never disappear during hex rasterization.

---

## 3. Approaches Considered
- **Approach A — Pure `usaciv` Method: Python (`uv`) Live Pipeline + ES-Module 2D Canvas Theatre *(Selected by User — Option 1)***
  - Mirrors Karpathy's exact architecture: Python (`uv`) data reconciler & `check.py` gate + lightweight local server + zero-bundler ES-module Canvas UI with offscreen viewport caching, 12 map lenses, and Almanac. Handles ~10,000+ Afro-Eurasian hexes smoothly at 60fps and keeps dense multi-country telemetry legible.
- **Approach B — Three.js WebGL 3D Command Table** *(Rejected: heavier build/GPU footprint and busier lens readability).*
- **Approach C — Turn-Based Cabinet Simulator** *(Rejected: loses the real-time C&C: Generals power-grid, supply-line, and tactical theatre tension).*

---

## 4. Storage, Environment & Launcher Constraints
- **Physical Project Directory:** `D:\Antigravity\scratch\afro-arab-generals`
- **Directory Junction:** `C:\Users\aakwa\.gemini\antigravity\scratch\afro-arab-generals` → `D:\Antigravity\scratch\afro-arab-generals` (via NTFS Junction).
- **Desktop Shortcut:** `C:\Users\aakwa\Desktop\Sovereign Generals.lnk` pointing to `cmd.exe /c "D:\Antigravity\scratch\afro-arab-generals\launch_app.bat"` (minimized window style, strictly NO `.vbs` or `wscript.exe`). `launch_app.bat` starts the local `uv` Python server if the port is free and opens Chrome in `--app=http://127.0.0.1:<port>` mode.
- **Runtime Dependencies:** `uv 0.12.6` (Python 3.12+ virtual environment via `pyproject.toml`, e.g., `fastapi`, `uvicorn`, `httpx`, `shapely`), zero frontend build step (`web/index.html`, `web/css/`, `web/js/`).

---

## 5. Complete 90-Nation Theatre & Territorial Rules

### Geographic & Political Coverage (90 Playable Nations)
1. **North Africa (6):** Egypt (`EGY`), Libya (`LBY`), Tunisia (`TUN`), Algeria (`DZA`), Morocco (`MAR`, **includes W. Sahara `732`**), Sudan (`SDN`).
2. **West Africa (16):** Senegal (`SEN`), Mauritania (`MRT`), Gambia (`GMB`), Guinea (`GIN`), Guinea-Bissau (`GNB`), Niger (`NER`), Mali (`MLI`), Sierra Leone (`SLE`), Liberia (`LBR`), Nigeria (`NGA`), Benin (`BEN`), Togo (`TGO`), Burkina Faso (`BFA`), Côte d'Ivoire (`CIV`), Ghana (`GHA`), Cabo Verde (`CPV`).
3. **Central Africa (9):** Cameroon (`CMR`), DR Congo (`COD`), Republic of the Congo (`COG`), Gabon (`GAB`), Equatorial Guinea (`GNQ`), Central African Republic (`CAF`), Chad (`TCD`), São Tomé & Príncipe (`STP`), Angola (`AGO`).
4. **East / Horn Africa & Indian Ocean (14):** Eritrea (`ERI`), Somalia (`SOM`, **includes Somaliland & Puntland**), Djibouti (`DJI`), Ethiopia (`ETH`), South Sudan (`SSD`), Kenya (`KEN`), Uganda (`UGA`), Tanzania (`TZA`), Rwanda (`RWA`), Burundi (`BDI`), Comoros (`COM`), Madagascar (`MDG`), Mauritius (`MUS`), Seychelles (`SYC`).
5. **Southern Africa (9):** South Africa (`ZAF`), Namibia (`NAM`), Botswana (`BWA`), Zimbabwe (`ZWE`), Zambia (`ZMB`), Malawi (`MWI`), Mozambique (`MOZ`), Eswatini (`SWZ`), Lesotho (`LSO`).
6. **Middle East / Levant / Gulf (13):** Saudi Arabia (`SAU`), Yemen (`YEM`), Jordan (`JOR`), UAE (`ARE`), Oman (`OMN`), Bahrain (`BHR`), Qatar (`QAT`), Kuwait (`KWT`), Iraq (`IRQ`), Syria (`SYR`), Lebanon (`LBN`), Palestine (`PSE`), Israel (`ISR`).
7. **Anatolia, Balkans & Mediterranean (6):** Turkey (`TUR`), Greece (`GRC`), Cyprus (`CYP`, **includes N. Cyprus geometry**), Albania (`ALB`), Bosnia and Herzegovina (`BIH`), Malta (`MLT`).
8. **Iran, Afghanistan, Pakistan & Central Asia (8):** Iran (`IRN`), Afghanistan (`AFG`), Pakistan (`PAK`), Kazakhstan (`KAZ`), Uzbekistan (`UZB`), Turkmenistan (`TKM`), Kyrgyzstan (`KGZ`), Tajikistan (`TJK`).
9. **South & Maritime Southeast Asia (9):** India (`IND`), Sri Lanka (`LKA`), Maldives (`MDV`), Myanmar (`MMR`), Malaysia (`MYS`), Singapore (`SGP`), Indonesia (`IDN`), Brunei (`BRN`), Philippines (`PHL`).

### Territorial Unification & Micro-State Grid Guarantees
- In `world-atlas@2/countries-50m.json`:
  - `732` (`W. Sahara`) merges into `MAR` (Morocco).
  - `Somaliland` (blank numeric ID) merges into `SOM` (Somalia), with Hargeisa and Garowe (Puntland) featured alongside Mogadishu as regional cities.
  - `N. Cyprus` (blank numeric ID) merges into `CYP` (Cyprus).
  - Non-sovereign territories (`Indian Ocean Ter.`, `Br. Indian Ocean Ter.`) and out-of-theatre countries are excluded from playable ownership.
- **Micro-State Anchor Guarantee:** Any of the 90 countries whose polygon covers 0 hex centers at the grid resolution (e.g., Malta `MLT`, Maldives `MDV`, Singapore `SGP`, Bahrain `BHR`, Comoros `COM`, Seychelles `SYC`, Mauritius `MUS`, São Tomé & Príncipe `STP`, Cabo Verde `CPV`, Brunei `BRN`, Palestine `PSE`, Djibouti `DJI`, Gambia `GMB`) receives a guaranteed 1–3 hex cluster centered at its real capital coordinates, ensuring every single nation is clickable, buildable, and unifiable.

---

## 6. Spatial Grid, Live Data Pipeline & Verification Architecture

### Equal-Area Hex Grid & Sea-Lane Graph
- **Projection:** **Equal Earth projection** centered on `lon0 = 52° E` across the theatre bounding box (`lon [-26°, +142°]`, `lat [-36°, +56°]`). Equal Earth preserves exact relative land areas across Africa, the Mediterranean, Central Asia, India, and archipelagic Southeast Asia while keeping maritime shipping lanes intuitive.
- **Resolution:** Hex circumradius `R = 55 km` (~7,860 km² per hex), yielding ~9,500–11,500 land hexes plus navigable sea-lane corridor hexes connecting island and strait states.
- **Hex Attributes:** `id, q, r, x_km, y_km, lat, lon, owner_iso3, original_iso3, city_id, elev_m, river_rank, biome, water, solar_kw, wind_ms, temp_c, agri_score, infra_score, strategic_tag`.

### Verified Live & Spatial Data Feeds (Zero-Key Endpoints)
1. **Basemap Geometries:** `https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json` (Natural Earth 50m TopoJSON).
2. **Elevation (`elev_m`):** `https://api.open-meteo.com/v1/elevation` queried in batched coordinate chunks across all land hex centroids during baseline build (`[LIVE/CACHED]` DEM telemetry).
3. **Rivers (`river_rank`, `water`):** `https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_50m_rivers_lake_centerlines.geojson` spatially intersected with hex polygons (`shapely`) to populate major river corridors (Nile, Congo, Niger, Tigris/Euphrates, Indus, Mekong/Irrawaddy, Zambezi, etc.).
4. **Cities & Regional Hubs:** `https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_50m_populated_places_simple.geojson`, supplemented with an explicit `[CURATED]` gazetteer for any missing national capitals or regional sub-hubs (e.g., Laayoune, Dakhla, Hargeisa, Garowe, micro-state capitals) tracked in `sources.json`.
5. **Biomes:** `[DERIVED]` climate biome classification computed transparently from latitude, `elev_m`, and Open-Meteo temperature/precipitation normals, documented in the Almanac.
6. **World Bank Indicators API v2 (`https://api.worldbank.org/v2/country/all/indicator/{code}?format=json&mrv=5&per_page=1500`):** Bulk `country/all` fetches across all 90 ISO3 codes for GDP, GDP/capita, Inflation, Trade % GDP, Population, Urban %, Unemployment %, Literacy %, Internet %, Health Spend % GDP, Electricity Access %, Renewables %, Arable Land %, Freshwater Stress %, and Military Spend % GDP.
7. **Open-Meteo Live Weather (`https://api.open-meteo.com/v1/forecast`):** Batched live `temperature_2m`, `wind_speed_10m`, `precipitation`, `shortwave_radiation` across the 90 capitals + major regional hubs.
8. **Live FX Rates (`https://open.er-api.com/v6/latest/USD`):** Live USD exchange rates for national currencies.
9. **NASA EONET v3 (`https://eonet.gsfc.nasa.gov/api/v3/events?status=open`) & USGS (`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=60`):** Live environmental hazards & earthquakes filtered to `lon [-26, 142], lat [-36, 56]`.
10. **Multi-Perspective Regional & Global News RSS (11 Verified Feeds, English + Arabic):**
    - *BBC World (4):* Africa, Middle East, Asia, Europe (`feeds.bbci.co.uk/news/world/{africa,middle_east,asia,europe}/rss.xml`)
    - *Al Jazeera (1):* `www.aljazeera.com/xml/rss/all.xml`
    - *Sky News & Sky News Arabia (2):* `feeds.skynews.com/feeds/rss/world.xml` + `www.skynewsarabia.com/rss`
    - *RT News & RT Arabic (2):* `www.rt.com/rss/news/` + `arabic.rt.com/rss/`
    - *Al Arabiya & Al Qahera News via Google News RSS site-index (2 — since direct `alarabiya.net` RSS drops TLS and `alqaheranews.net` has no native `/rss` endpoint):* `news.google.com/rss/search?q=site:alarabiya.net&hl=en-US&gl=US&ceid=US:en` and `news.google.com/rss/search?q=site:alqaheranews.net&hl=ar&gl=EG&ceid=EG:ar`
    - **Bilingual Entity & Event Matcher:** Python normalizes Arabic (`أ/إ/آ→ا`, `ة→ه`, diacritics stripped) and English headlines against all 90 country names, capitals, major hubs, and bilingual economic/energy/security keywords, deduplicating overlapping headlines across outlets while preserving outlet attribution and links.

### State-Safe Live Sync & Provenance Rules
- **Startup & Mid-Campaign Sync (`POST /api/sync-live`):** Refreshes **live telemetry overlays** (Open-Meteo weather/solar/wind, FX anchor, EONET hazards, USGS seismic events, and all 11 English/Arabic RSS briefings) **without resetting** an active campaign's Treasury, built hex infrastructure, unit positions, or country unifications. World Bank macro baselines update on new campaign start or explicit baseline rebuild.
- **Imputation & `sources.json`:** Missing World Bank indicators fall back to (a) most recent non-null World Bank observation within 10 years, else (b) regional doctrine median, flagged `imputed: true` with `obs_year`. Every fetched dataset records URL, UTC timestamp, HTTP status, record count, and SHA-256 hash in `data_pipeline/sources.json`.
- **Verification Gate (`data_pipeline/check.py`):** Emits `data/check_report.json` (`PASS / INFO / WARN / FAIL`): `FAIL` if country count != 90, any country has 0 land hexes, `W. Sahara`/`Somaliland`/`N. Cyprus` appear as separate `owner_iso3`, invalid GDP/population, or checksum mismatch; `WARN` on median imputation or cached live fallback.

---

## 7. Gameplay & Country Leadership Mechanics (Realistic *C&C: Generals* Model)

### Regional Doctrine Archetypes (9 Families Across 90 Nations)
1. **Gulf & Red Sea Energy Vanguard** (*SAU, ARE, QAT, KWT, OMN, BHR*)
2. **Nile, Levant & Mesopotamia Nexus** (*EGY, IRQ, JOR, SYR, LBN, PSE, ISR*)
3. **Anatolia, Aegean & Adriatic Gateway** (*TUR, GRC, CYP, ALB, BIH, MLT*)
4. **Maghreb & Sahara–Atlantic Powerhouse** (*MAR, DZA, TUN, LBY, MRT*)
5. **West African Atlantic & ECOWAS Belt** (*SEN, NGA, GHA, CIV, GMB, GIN, GNB, SLE, LBR, BEN, TGO, BFA, NER, MLI, CPV*)
6. **Horn & Indian Ocean Maritime Rim** (*SOM, ERI, DJI, ETH, SSD, KEN, UGA, TZA, RWA, BDI, COM, MDG, MUS, SYC*)
7. **Central & Southern African Mineral & Hydro Giants** (*COD, CMR, ZAF, AGO, GAB, COG, GNQ, CAF, TCD, ZMB, ZWE, NAM, BWA, MOZ, MWI, SWZ, LSO, STP*)
8. **Persian–Steppe & Silk Road Crossroads** (*IRN, AFG, PAK, KAZ, UZB, TKM, KGZ, TJK*)
9. **South & Maritime Southeast Asia Engine** (*IND, LKA, MDV, MMR, MYS, SGP, IDN, BRN, PHL*)

### Constituent Province Architecture & Local Grids *(Confirmed Option 2A)*
- Every country retains its **`original_iso3` provincial ledger** even after joining a Union/Federation:
  - **Localized Power MW & Water:** Each province tracks its own Power MW generation vs. demand and water balance. Cross-border **Grid Interconnectors** carry finite MW transfer capacity between neighboring provinces—so neglecting a province's infrastructure causes local brownouts and unrest even if the capital has surplus power.
  - **Localized Stability & Secession Risk:** War-annexed or poorly governed provinces accumulate Resistance/Secession pressure. If Provincial Stability falls below critical threshold while Resistance is high, the province can **revolt and secede back to `original_iso3`** (or be liberated by rival coalitions), reinstating its sovereign AI state!
  - **Intermediate Stages:** `Confederal Associate` grants shared grid/trade transit and peaceful integration momentum (while retaining domestic autonomy); `Interim Reconstruction Union` stabilizes crisis-rescued states under temporary federal administration; `Full Union` grants full hex construction and provincial budget allocation.

### Realistic Hex-by-Hex Warfare & Active Chokepoints *(Confirmed Realistic Warfare + Builder Call)*
- **Hex-by-Hex Frontlines & Supply Lines:**
  - Task Forces (`Armored Column`, `Mechanized Infantry`, `Air Wing`, `Naval Amphibious` across sea lanes) move hex-by-hex with speed and attrition shaped by real **`elev_m` slopes, desert/mountain biomes, river crossings, and live Open-Meteo weather**.
  - Territory flips **hex-by-hex** as forces occupy land, forming real frontlines and dynamic `world.js` borders!
  - **Logistics Supply Rule:** Units trace supply to the nearest connected owned Supply Depot, Port, or City. Encircled/cut-off forces lose readiness and combat effectiveness rapidly.
  - **Partial Peace & Full Surrender:** Wars can end either via negotiated **Ceasefire / Border Treaty** (freezing frontlines or returning occupied hexes) or **Total Capitulation** when all major city hexes and the capital fall.
  - **Real Cost of War:** Combat damages local hex infrastructure (25–45%), spikes inflation and currency depreciation (`FX Stress`), triggers diplomatic tension/coalitions, and leaves multi-year **Reconstruction & Insurgency Burden** on captured hexes.
- **8 Active Maritime Chokepoints (`Gibraltar`, `Otranto`, `Bosphorus`, `Suez`, `BabElMandeb`, `Hormuz`, `Malacca`, `Luzon`):**
  - Modeled as active gates on the sea-lane shipping graph: controlling nations or treaty partners earn transit toll revenue, while wartime blockades/closures block hostile naval/amphibious transit and inflict severe Trade `% GDP` and FX supply shocks on route-dependent states.

### Active Multi-Polar AI, Live Crisis Coupling & Win/Loss *(Confirmed Option 3A)*
- **89 Autonomous AI Nations:** AI leaders invest in power/desalination/ports, respond to crises, pursue trade/confederation compacts, expand if opportunistic, and dynamically form **Multilateral Defensive Pacts & Sanctions Coalitions** (`90×90` diplomatic posture matrix) when an expansionist (player or AI) launches aggressive wars.
- **Live Crisis Decision Cards:** Live NASA EONET hazards, USGS earthquakes, and multi-outlet RSS events across all 11 English/Arabic feeds (matched via bilingual country/capital disambiguation and per-country cooldowns so repeated syncs never re-apply duplicate damage, with a campaign toggle for **Live Hazard Shocks: On/Informational**) generate authentic Crisis Decision Cards (e.g., emergency grid diversion, FX intervention, humanitarian corridor, diplomatic mediation).
- **Campaign Modes & Victory/Defeat:**
  - **Defeat:** Your original capital falls or national Legitimacy drops to `0%`.
  - **Victory Milestones + Endless Sandbox:** Achieve a **Sovereign Leadership Victory** (via Peaceful Regional Federation, Continental Grid & HDI Mastery, or Strategic Hegemony), with the option to **Continue in Endless Sandbox** and open the **Leadership Debrief** anytime.

### Hex Construction, Promotions & Multi-Path Joining
- **Hex Construction:** *Solar/Wind Farm* (scaled live by Open-Meteo irradiance/wind), *Hydro/Gas Plant*, *Desalination & Water Hub*, *Supply Depot & Port/Rail*, *Grid Interconnector* (links adjacent/maritime provinces), *Tech Campus / University*, *Regional Command HQ & Air/Naval Base*.
- **General Promotions (3 Tiers):** Spend Command Points on Doctrine Powers (*Sovereign Grid Blitz*, *Cross-Border Interconnector Pact*, *FX Liquidity Shield*, *Humanitarian Airlift*, *Popular Union Charter*, *Precision Deterrence*).
- **4 Ways to Join Countries:**
  1. *Peaceful Choice of the People (Union Referendum)* — Driven by comparative GDP/capita, Grid Uptime, Legitimacy, HDI, and aid/cultural exchanges (0% damage, +Legitimacy).
  2. *Economic & Grid Confederation* — Interconnectors + Trade/Customs Pacts (`Partner → Confederal Associate → Full Union`).
  3. *War / Hex-by-Hex Campaign* — Frontline capture + Ceasefire or Annexation (high real economic/legitimacy/reconstruction cost).
  4. *Crisis Stabilization Compact* — Deploy Humanitarian & Grid Rescue when a neighbor collapses under crisis.

---

## 8. Frontend Architecture, 12 Lenses & Audio
- **Modular Zero-Build Browser App:** `web/index.html`, `web/css/style.css`, `web/js/main.js`, `hex.js`, `world.js`, `render/map.js`, `sim/engine.js`, `ui/topbar.js`, `ui/countryPanel.js`, `ui/diplomacy.js`, `ui/pedia.js` (Almanac + Pipeline Audit + Leadership Debrief), `audio.js` (procedural Web Audio SFX + mute toggle).
- **12 Map Lenses:**
  1. Political Union (dynamic provincial/union borders & colors)
  2. Terrain & Elevation (`elev_m` hill-shading + rivers)
  3. GDP & Treasury Yield (`NY.GDP.MKTP.CD`)
  4. Population & Urbanization (`SP.POP.TOTL`)
  5. Power Grid & Renewables (localized MW surplus/deficit + solar/wind)
  6. Water & Food Security (arable + freshwater stress)
  7. Military, Frontlines & Active Chokepoints
  8. Popular Union Affinity (peaceful referendum readiness)
  9. Live Weather & Solar/Wind (Open-Meteo live feed)
  10. Live Hazards & News Heat (NASA EONET + USGS + 11 English/Arabic RSS outlets)
  11. Infrastructure, Interconnectors & Supply Lines
  12. HDI, Legitimacy & Secession Risk

---

## 9. Decisions Made & Left to the Builder
- **User-Confirmed Decisions:**
  - Approach A (Option 1): Pure `usaciv` Python (`uv`) pipeline + zero-bundler 2D Canvas ES-module theatre.
  - All 90 requested countries (54 Africa + 13 Middle East + 6 Med/Balkans/Anatolia + 8 Iran/AfPak/Central Asia + 9 South & Maritime SE Asia).
  - Realistic hex-by-hex frontlines with supply lines, terrain/weather attrition, partial ceasefires, and real war costs.
  - Constituent provinces (`original_iso3`) with localized Power MW grids, finite interconnectors, and secession/liberation risk.
  - Active multi-polar AI (coalitions & sanctions), live EONET/USGS/RSS Crisis Decision Cards (with cooldowns & toggle), and Victory/Defeat + Endless Sandbox.
- **Calls Made (For Your Review):**
  - Unified `W. Sahara` into `MAR`, `Somaliland`/`Puntland` into `SOM`, and `N. Cyprus` into `CYP`, with regional sub-hubs (Laayoune, Dakhla, Hargeisa, Garowe) shown in country panels.
  - Chose **Equal Earth projection (`lon0 = 52°E`)** with **`R = 55 km` hexes**, **micro-state 1–3 hex anchor guarantees**, and navigable **sea-lane corridors**.
  - Added **Open-Meteo Elevation API**, **Natural Earth 50m Rivers**, and **Natural Earth 50m Populated Places** (plus `[CURATED]` hub coordinates & `[DERIVED]` climate biomes) to `sources.json` so terrain, rivers, and cities are 100% provenance-tracked.
  - Made all **8 maritime chokepoints active strategic gates** (tolls + blockade impact on Trade/FX).
  - Scoped `POST /api/sync-live` to refresh live telemetry overlays without resetting active campaign progress.
  - Selected **bulk `/country/all/` World Bank queries** + **11 verified English & Arabic RSS feeds** (BBC Africa/Middle East/Asia/Europe, Al Jazeera, Sky News World, Sky News Arabia, RT News, RT Arabic, plus Google News RSS site-indexes for Al Arabiya & Al Qahera News) with bilingual Arabic/English entity matching and outlet attribution, excluding key-gated/failing endpoints discovered during testing.
- **Left to the Builder:**
  - Exact `uv` Python dependencies (`fastapi`, `uvicorn`, `httpx`, `shapely`, etc.) and numeric game-balance constants (construction prices, promotion XP curves, AI aggression cooldowns, UI color tokens).
