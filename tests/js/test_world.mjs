import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { makeGrid, hexCorners, HEX_DIRS } from "../../web/js/hex.js";
import { LENSES, prepareWorld } from "../../web/js/world.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

const ALL_12_LENSES = [
  "political",
  "terrain",
  "gdp",
  "population",
  "power",
  "water",
  "military",
  "union_affinity",
  "weather",
  "hazards",
  "infra",
  "hdi",
];

const CSS_COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))$/i;

function makeSyntheticFixture() {
  const R = 55.0;
  const W = Math.sqrt(3) * R;
  const H = 1.5 * R;
  const rawHexes = [
    // 0: EGY NW low
    { id: 0, q: 0, r: 0, owner_iso3: "EGY", water: false, elev_m: 50, river_rank: 2, biome: "arid_desert", solar_kw: 6.4, wind_ms: 5.1, temp_c: 26, agri_score: 45, infra_score: 72, city_id: "EGY_001", strategic_tag: "capital" },
    // 1: EGY East higher (faces NW sun -> brighter shadeK)
    { id: 1, q: 1, r: 0, owner_iso3: "EGY", water: false, elev_m: 1200, river_rank: 0, biome: "alpine", solar_kw: 6.8, wind_ms: 6.4, temp_c: 19, agri_score: 20, infra_score: 64, city_id: null, strategic_tag: null },
    // 2: SDN South-West of (1,0) / South of (0,0) -> (0, -1)
    { id: 2, q: 0, r: -1, owner_iso3: "SDN", water: false, elev_m: 400, river_rank: 1, biome: "semi_arid_steppe", solar_kw: 6.2, wind_ms: 4.3, temp_c: 31, agri_score: 52, infra_score: 41, city_id: "SDN_001", strategic_tag: "capital" },
    // 3: MAR North-West cluster
    { id: 3, q: -1, r: 1, owner_iso3: "MAR", water: false, elev_m: 700, river_rank: 0, biome: "mediterranean", solar_kw: 5.7, wind_ms: 5.9, temp_c: 22, agri_score: 61, infra_score: 74, city_id: "MAR_001", strategic_tag: "capital" },
    // 4: DZA adjacent to MAR at (0, 1)
    { id: 4, q: 0, r: 1, owner_iso3: "DZA", water: false, elev_m: 900, river_rank: 0, biome: "arid_desert", solar_kw: 6.1, wind_ms: 4.8, temp_c: 24, agri_score: 34, infra_score: 68, city_id: "DZA_001", strategic_tag: "capital" },
    // 5: Ocean hex adjacent to EGY & DZA at (1, 1) with chokepoint tag
    { id: 5, q: 1, r: 1, owner_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 4.9, wind_ms: 7.5, temp_c: 21, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: "chokepoint:Suez" },
    // 6: Ocean hex at (2, 0) - gap test if we omit (2, 1)
    { id: 6, q: 2, r: 0, owner_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 4.8, wind_ms: 8.1, temp_c: 20, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: null },
  ].map((h) => ({
    ...h,
    original_iso3: h.owner_iso3,
    x_km: W * (h.q + h.r / 2),
    y_km: H * h.r,
    lat: 25 + h.r * 0.8,
    lon: 30 + h.q * 0.9,
  }));

  const hexWorld = {
    grid: { radius_km: R, lon0: 52.0, cols: 10, rows: 10 },
    hexes: rawHexes,
    sea_lanes: [
      { from_iso3: "EGY", to_iso3: "MAR", from_hex: 0, to_hex: 3, chokepoint: "Suez", distance_km: 2400 },
    ],
    chokepoints: [
      { name: "Suez", label: "Suez Canal", lat: 30.58, lon: 32.35, controllers: ["EGY"], toll_base: 35, hex_id: 5 },
    ],
  };

  const countriesData = {
    countries: {
      EGY: {
        iso3: "EGY", name: "Egypt", ar_name: "مصر", doctrine_id: "nile_levant",
        total_gdp: 365e9, total_pop: 118e6, base_power_mw: 44000, base_water_score: 39, base_hdi: 0.79,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 365e9 },
          "NY.GDP.PCAP.CD": { value: 3085 },
          "SP.POP.TOTL": { value: 118e6 },
          "MS.MIL.XPND.GD.ZS": { value: 1.1 },
          "EG.ELC.ACCS.ZS": { value: 100 },
          "AG.LND.ARBL.ZS": { value: 3.3 },
          "ER.H2O.FWST.ZS": { value: 141 },
        },
      },
      SDN: {
        iso3: "SDN", name: "Sudan", ar_name: "السودان", doctrine_id: "nile_levant",
        total_gdp: 32e9, total_pop: 49e6, base_power_mw: 4200, base_water_score: 54, base_hdi: 0.51,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 32e9 },
          "NY.GDP.PCAP.CD": { value: 650 },
          "SP.POP.TOTL": { value: 49e6 },
          "MS.MIL.XPND.GD.ZS": { value: 2.3 },
          "EG.ELC.ACCS.ZS": { value: 61 },
          "AG.LND.ARBL.ZS": { value: 11.0 },
          "ER.H2O.FWST.ZS": { value: 88 },
        },
      },
      MAR: {
        iso3: "MAR", name: "Morocco", ar_name: "المغرب", doctrine_id: "maghreb_sahara",
        total_gdp: 152e9, total_pop: 38e6, base_power_mw: 11500, base_water_score: 48, base_hdi: 0.71,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 152e9 },
          "NY.GDP.PCAP.CD": { value: 4000 },
          "SP.POP.TOTL": { value: 38e6 },
          "MS.MIL.XPND.GD.ZS": { value: 3.2 },
          "EG.ELC.ACCS.ZS": { value: 100 },
          "AG.LND.ARBL.ZS": { value: 18.0 },
          "ER.H2O.FWST.ZS": { value: 52 },
        },
      },
      DZA: {
        iso3: "DZA", name: "Algeria", ar_name: "الجزائر", doctrine_id: "maghreb_sahara",
        total_gdp: 247e9, total_pop: 46e6, base_power_mw: 21000, base_water_score: 42, base_hdi: 0.75,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 247e9 },
          "NY.GDP.PCAP.CD": { value: 5300 },
          "SP.POP.TOTL": { value: 46e6 },
          "MS.MIL.XPND.GD.ZS": { value: 5.5 },
          "EG.ELC.ACCS.ZS": { value: 99.8 },
          "AG.LND.ARBL.ZS": { value: 3.2 },
          "ER.H2O.FWST.ZS": { value: 138 },
        },
      },
    },
    doctrines: {
      nile_levant: { id: "nile_levant", color: "#d4a024" },
      maghreb_sahara: { id: "maghreb_sahara", color: "#2f9e66" },
    },
  };

  const citiesData = {
    cities: [
      { id: "EGY_001", name: "Cairo", country_iso3: "EGY", lat: 25.0, lon: 30.0, pop: 11893000, is_capital: true, hex_id: 0 },
      { id: "SDN_001", name: "Khartoum", country_iso3: "SDN", lat: 24.2, lon: 30.0, pop: 5500000, is_capital: true, hex_id: 2 },
      { id: "MAR_001", name: "Rabat", country_iso3: "MAR", lat: 25.8, lon: 29.1, pop: 1900000, is_capital: true, hex_id: 3 },
      { id: "DZA_001", name: "Algiers", country_iso3: "DZA", lat: 25.8, lon: 30.0, pop: 3200000, is_capital: true, hex_id: 4 },
    ],
  };

  const liveOverlay = {
    synced_at: "2026-11-26T14:11:56Z",
    weather_by_iso3: {
      EGY: { temp_c: 27.5, wind_ms: 4.8, precip_mm: 0.0, solar_kw: 0.72 },
      SDN: { temp_c: 36.2, wind_ms: 3.1, precip_mm: 0.0, solar_kw: 0.85 },
      MAR: { temp_c: 20.1, wind_ms: 6.2, precip_mm: 1.4, solar_kw: 0.55 },
      DZA: { temp_c: 22.0, wind_ms: 5.0, precip_mm: 0.2, solar_kw: 0.61 },
    },
    fx_rates: { base: "USD", rates: { EGP: 49.5, SDG: 601.0, MAD: 9.9, DZD: 134.0 } },
    hazards: [
      { id: "eq1", source: "USGS", title: "M 4.9 Quake", category: "Earthquake", lat: 25.8, lon: 30.0, magnitude: 4.9, matched_iso3: "DZA" },
    ],
    news: [
      { id_hash: "h1", title: "Grid surge in Sudan", matched_iso3: ["SDN"], topic: "energy", severity: 3 },
      { id_hash: "h2", title: "Suez transit record", matched_iso3: ["EGY"], topic: "trade", severity: 1 },
    ],
  };

  return { hexWorld, countriesData, citiesData, liveOverlay };
}

test("makeGrid resolves axial lookups, 6-direction pointy-top neighbors, rings, distances, and hexCorners", () => {
  const { hexWorld } = makeSyntheticFixture();
  const grid = makeGrid(hexWorld.grid, hexWorld.hexes);

  assert.equal(grid.size, 7);
  assert.equal(grid.radius, 55.0);
  assert.equal(grid.at(0, 0), 0);
  assert.equal(grid.at(1, 0), 1);
  assert.equal(grid.at(-99, 99), -1);

  // Verify pointy-top 6 directions from hex 0 (0,0)
  assert.deepEqual(HEX_DIRS, [
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ]);
  assert.equal(grid.neighbour(0, 0), 1); // (1, 0)
  assert.equal(grid.neighbour(0, 1), 4); // (0, 1)
  assert.equal(grid.neighbour(0, 2), 3); // (-1, 1)
  assert.equal(grid.neighbour(0, 3), -1); // (-1, 0) absent
  assert.equal(grid.neighbour(0, 4), 2); // (0, -1)
  assert.equal(grid.neighbour(0, 5), -1); // (1, -1) absent

  // Distances
  assert.equal(grid.distance(0, 0), 0);
  assert.equal(grid.distance(0, 1), 1);
  assert.equal(grid.distance(0, 6), 2);
  assert.equal(grid.distance(3, 5), 2); // (-1,1) to (1,1)

  // Rings
  assert.deepEqual(grid.ring(0, 0), [0]);
  const r1 = grid.ring(0, 1);
  assert.deepEqual(new Set(r1), new Set([1, 2, 3, 4]));
  assert.equal(r1.length, 4);
  const r2 = grid.ring(0, 2);
  assert.ok(r2.includes(5));
  assert.ok(r2.includes(6));

  // hexCorners: 6 pointy-top corners at exact radiusKm distance
  const corners = hexCorners(100, -50, 55);
  assert.equal(corners.length, 6);
  for (const [cx, cy] of corners) {
    const dist = Math.hypot(cx - 100, cy - -50);
    assert.ok(Math.abs(dist - 55) < 1e-6, `Expected corner distance 55, got ${dist}`);
  }
  // Pointy-top: top vertex (angle 90 deg) has x == 100, y == -50 + 55 = 5
  const topCorner = corners.reduce((best, c) => (c[1] > best[1] ? c : best), corners[0]);
  assert.ok(Math.abs(topCorner[0] - 100) < 1e-6);
  assert.ok(Math.abs(topCorner[1] - 5) < 1e-6);
});

test("prepareWorld computes NW hill-shading, distinct greedy neighbor colors, dynamic recolorWorld, and all 12 lenses", () => {
  const { hexWorld, countriesData, citiesData, liveOverlay } = makeSyntheticFixture();
  const ws = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);

  assert.equal(LENSES.length, 12);
  assert.deepEqual(
    LENSES.map((l) => l.id),
    ALL_12_LENSES
  );
  for (const lens of LENSES) {
    assert.ok(lens.label && lens.unit !== undefined && lens.minLabel && lens.maxLabel && lens.sourceNote);
  }

  // shadeK Float32Array check
  assert.ok(ws.shadeK instanceof Float32Array);
  assert.equal(ws.shadeK.length, hexWorld.hexes.length);
  // Water hexes have neutral shadeK == 1.0
  assert.ok(Math.abs(ws.shadeK[5] - 1.0) < 1e-5);
  // Hex 1 (1200m east of 50m hex 0) faces NW light -> brighter than hex 0
  assert.ok(ws.shadeK[1] > 1.0, `Expected hex 1 shadeK > 1, got ${ws.shadeK[1]}`);

  // Neighboring states never share the same color
  assert.notEqual(ws.stateColor.get("EGY"), ws.stateColor.get("SDN"));
  assert.notEqual(ws.stateColor.get("MAR"), ws.stateColor.get("DZA"));

  // Cities lookup populated
  assert.equal(ws.citiesById.get("EGY_001").name, "Cairo");
  assert.ok(ws.citiesByHex.get(0).length === 1);

  // All 12 lenses return valid CSS colors on both land (hex 0) and water (hex 5) with null simState
  for (const lensId of ALL_12_LENSES) {
    const landColor = ws.computeLensColor(lensId, 0, null);
    const waterColor = ws.computeLensColor(lensId, 5, null);
    assert.match(landColor, CSS_COLOR_RE, `Invalid baseline land color for ${lensId}: ${landColor}`);
    assert.match(waterColor, CSS_COLOR_RE, `Invalid baseline water color for ${lensId}: ${waterColor}`);
  }

  // All 12 lenses with active simState
  const mockSim = {
    playerIso3: "EGY",
    provinces: {
      EGY: { powerMw: 50000, demandMw: 42000, stability: 85, resistance: 5, legitimacy: 82 },
      SDN: { powerMw: 3000, demandMw: 5000, stability: 40, resistance: 45, legitimacy: 45 },
      MAR: { powerMw: 12000, demandMw: 10500, stability: 80, resistance: 8, legitimacy: 78 },
      DZA: { powerMw: 22000, demandMw: 18000, stability: 75, resistance: 12, legitimacy: 74 },
    },
    diplomacy: {
      EGY: { SDN: { affinity: 72, treaty: "trade" }, MAR: { affinity: 64, treaty: "none" }, DZA: { affinity: 48, treaty: "none" } },
    },
    units: [{ id: "u1", ownerIso3: "EGY", hexIdx: 0, readiness: 0.95 }],
    chokepoints: { Suez: { blockaded: true, controller: "EGY" } },
    builtByHex: { 0: ["solar_wind", "interconnector"], 2: [] },
    contestedHexes: new Set([2]),
  };

  for (const lensId of ALL_12_LENSES) {
    const landColor = ws.computeLensColor(lensId, 0, mockSim);
    const contestedColor = ws.computeLensColor(lensId, 2, mockSim);
    const waterColor = ws.computeLensColor(lensId, 5, mockSim);
    assert.match(landColor, CSS_COLOR_RE, `Invalid sim land color for ${lensId}: ${landColor}`);
    assert.match(contestedColor, CSS_COLOR_RE, `Invalid sim contested color for ${lensId}: ${contestedColor}`);
    assert.match(waterColor, CSS_COLOR_RE, `Invalid sim water color for ${lensId}: ${waterColor}`);
  }

  // Dynamic recolorWorld when SDN unifies/flips into EGY, and MAR flips to DZA
  const newOwners = [...ws.ownerByHex];
  newOwners[2] = "EGY"; // SDN hex now owned by EGY
  ws.recolorWorld(newOwners);
  assert.equal(ws.ownerByHex[2], "EGY");
  assert.equal(ws.stateColor.get(ws.ownerByHex[2]), ws.stateColor.get(ws.ownerByHex[0]));
  assert.notEqual(ws.stateColor.get("EGY"), ws.stateColor.get("MAR"));
  assert.notEqual(ws.stateColor.get("MAR"), ws.stateColor.get("DZA"));

  // updateLiveOverlay shifts weather/hazards dynamically
  const updatedOverlay = {
    ...liveOverlay,
    weather_by_iso3: {
      ...liveOverlay.weather_by_iso3,
      EGY: { temp_c: 44.0, wind_ms: 1.2, precip_mm: 0.0, solar_kw: 0.95 },
    },
    hazards: [
      { id: "eq2", source: "USGS", title: "M 6.4 Quake", category: "Earthquake", lat: 25.0, lon: 30.0, magnitude: 6.4, matched_iso3: "EGY" },
    ],
  };
  const beforeWeather = ws.computeLensColor("weather", 0, null);
  const beforeHazards = ws.computeLensColor("hazards", 0, null);
  ws.updateLiveOverlay(updatedOverlay);
  const afterWeather = ws.computeLensColor("weather", 0, null);
  const afterHazards = ws.computeLensColor("hazards", 0, null);
  assert.notEqual(beforeWeather, afterWeather);
  assert.notEqual(beforeHazards, afterHazards);
});

test("weather, hazards, and news lenses preserve original geography (orig ?? owner) after conquest", () => {
  const { hexWorld, countriesData, citiesData, liveOverlay } = makeSyntheticFixture();
  // Set distinct weather/hazards/news for EGY vs MAR (far apart geographically)
  const overlay = {
    ...liveOverlay,
    weather_by_iso3: {
      ...liveOverlay.weather_by_iso3,
      EGY: { temp_c: 44.0, wind_ms: 1.0, precip_mm: 0.0, solar_kw: 0.95 },
      MAR: { temp_c: 8.0, wind_ms: 8.0, precip_mm: 4.0, solar_kw: 0.35 },
    },
    hazards: [
      { id: "eq-egy", source: "USGS", title: "M 6.4 Cairo Quake", category: "Earthquake", lat: 25.0, lon: 30.0, magnitude: 6.4, matched_iso3: "EGY" },
    ],
    news: [
      { id_hash: "n-mar", title: "Atlantic storm in Rabat", matched_iso3: ["MAR"], topic: "weather", severity: 3 },
    ],
  };

  const ws = prepareWorld(hexWorld, countriesData, citiesData, overlay);
  // Before conquest: MAR hex 3 has MAR's cold weather (8C) and MAR's news heat (no EGY quake)
  const marWeatherBefore = ws.computeLensColor("weather", 3, null);
  const marHazardsBefore = ws.computeLensColor("hazards", 3, null);
  const egyWeather = ws.computeLensColor("weather", 0, null);
  const egyHazards = ws.computeLensColor("hazards", 0, null);
  assert.notEqual(marWeatherBefore, egyWeather);
  assert.notEqual(marHazardsBefore, egyHazards);

  // Conquer MAR hex 3 -> owner_iso3 becomes "EGY" while originalByHex[3] stays "MAR"
  const conquered = [...ws.ownerByHex];
  conquered[3] = "EGY";
  ws.recolorWorld(conquered);
  assert.equal(ws.ownerByHex[3], "EGY");
  assert.equal(ws.originalByHex[3], "MAR");

  // Weather & hazards/news on hex 3 must still reflect MAR's geography, not EGY's
  assert.equal(ws.computeLensColor("weather", 3, null), marWeatherBefore);
  assert.equal(ws.computeLensColor("hazards", 3, null), marHazardsBefore);
  assert.notEqual(ws.computeLensColor("weather", 3, null), egyWeather);
  assert.notEqual(ws.computeLensColor("hazards", 3, null), egyHazards);
});

test("prepareWorld produces zero border color collisions on the full 197-country baseline dataset", () => {
  const hexWorld = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hex_world.json"), "utf8"));
  const countriesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/countries.json"), "utf8"));
  const citiesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cities.json"), "utf8"));
  const liveOverlay = JSON.parse(fs.readFileSync(path.join(ROOT, "data/live_overlay.json"), "utf8"));

  const ws = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);
  assert.equal(ws.grid.size, hexWorld.hexes.length);
  assert.equal(ws.stateColor.size, 197);

  // Verify EGY vs SDN, MAR vs DZA, and EVERY adjacent land border pair has distinct colors
  assert.notEqual(ws.stateColor.get("EGY"), ws.stateColor.get("SDN"));
  assert.notEqual(ws.stateColor.get("MAR"), ws.stateColor.get("DZA"));

  let collisions = 0;
  for (let i = 0; i < ws.grid.size; i++) {
    const h = ws.hexes[i];
    if (h.water || !ws.ownerByHex[i]) continue;
    for (let d = 0; d < 6; d++) {
      const nb = ws.grid.neighbour(i, d);
      if (nb < 0) continue;
      if (ws.hexes[nb].water || !ws.ownerByHex[nb]) continue;
      if (ws.ownerByHex[nb] !== ws.ownerByHex[i]) {
        if (ws.stateColor.get(ws.ownerByHex[i]) === ws.stateColor.get(ws.ownerByHex[nb])) {
          collisions++;
        }
      }
    }
  }
  assert.equal(collisions, 0, `Found ${collisions} same-color land border collisions`);

  // Check all 12 lenses on Cairo hex and a water hex
  const cairoHex = ws.citiesById.get("EGY_001").hex_id;
  const waterIdx = ws.hexes.findIndex((h) => h.water);
  for (const lensId of ALL_12_LENSES) {
    assert.match(ws.computeLensColor(lensId, cairoHex, null), CSS_COLOR_RE);
    assert.match(ws.computeLensColor(lensId, waterIdx, null), CSS_COLOR_RE);
  }
});
