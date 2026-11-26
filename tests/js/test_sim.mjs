import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { prepareWorld } from "../../web/js/world.js";
import {
  STRUCTURE_CATALOG,
  UNIT_CATALOG,
  PROMOTION_CATALOG,
  createSimulation,
  stepSimulation,
  buildStructure,
  deployTaskForce,
  orderMoveUnit,
  attemptUnification,
  canControlChokepoint,
  setChokepointBlockade,
  unlockPromotion,
  resolveCrisis,
  ingestLiveOverlay,
  continueSandbox,
  computeLeadershipScorecard,
  exportSaveState,
  hydrateSaveState,
} from "../../web/js/sim/engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

function makeSimFixture() {
  const R = 55.0;
  const W = Math.sqrt(3) * R;
  const H = 1.5 * R;

  // Layout:
  // 0 (0,0)   EGY capital
  // 1 (1,0)   EGY east highland (borders SDN border hex 2)
  // 2 (1,-1)  SDN north border hex (borders EGY 1 and SDN 3)
  // 3 (0,-1)  SDN mid hex (borders SDN 2 and SDN 4)
  // 4 (-1,-1) SDN capital hex
  // 5 (-1,1)  MAR capital hex
  // 6 (0,1)   DZA capital hex (borders EGY 0? (0,1) borders (0,0) EGY and (-1,1) MAR!)
  // 7 (2,0)   Water chokepoint:Suez
  // 8 (3,0)   SAU capital hex (across Suez sea lane from EGY 0 / 1)
  // 9 (2,-2)  Isolated EGY enclave hex (separated by SDN, no city/depot/HQ)
  const rawHexes = [
    { id: 0, q: 0, r: 0, owner_iso3: "EGY", water: false, elev_m: 50, river_rank: 2, biome: "arid_desert", solar_kw: 6.4, wind_ms: 5.2, temp_c: 26, agri_score: 50, infra_score: 76, city_id: "EGY_001", strategic_tag: "capital" },
    { id: 1, q: 1, r: 0, owner_iso3: "EGY", water: false, elev_m: 650, river_rank: 0, biome: "highland", solar_kw: 6.6, wind_ms: 6.0, temp_c: 23, agri_score: 25, infra_score: 68, city_id: null, strategic_tag: null },
    { id: 2, q: 1, r: -1, owner_iso3: "SDN", water: false, elev_m: 280, river_rank: 0, biome: "semi_arid_steppe", solar_kw: 6.3, wind_ms: 4.5, temp_c: 31, agri_score: 48, infra_score: 60, city_id: null, strategic_tag: null },
    { id: 3, q: 0, r: -1, owner_iso3: "SDN", water: false, elev_m: 420, river_rank: 1, biome: "semi_arid_steppe", solar_kw: 6.2, wind_ms: 4.3, temp_c: 32, agri_score: 52, infra_score: 55, city_id: null, strategic_tag: null },
    { id: 4, q: -1, r: -1, owner_iso3: "SDN", water: false, elev_m: 380, river_rank: 2, biome: "savanna", solar_kw: 6.0, wind_ms: 4.1, temp_c: 33, agri_score: 58, infra_score: 52, city_id: "SDN_001", strategic_tag: "capital" },
    { id: 5, q: -1, r: 1, owner_iso3: "MAR", water: false, elev_m: 700, river_rank: 0, biome: "mediterranean", solar_kw: 5.7, wind_ms: 5.9, temp_c: 21, agri_score: 62, infra_score: 74, city_id: "MAR_001", strategic_tag: "capital" },
    { id: 6, q: 0, r: 1, owner_iso3: "DZA", water: false, elev_m: 850, river_rank: 0, biome: "arid_desert", solar_kw: 6.1, wind_ms: 4.8, temp_c: 24, agri_score: 36, infra_score: 70, city_id: "DZA_001", strategic_tag: "capital" },
    { id: 7, q: 2, r: 0, owner_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 5.0, wind_ms: 7.4, temp_c: 22, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: "chokepoint:Suez" },
    { id: 8, q: 3, r: 0, owner_iso3: "SAU", water: false, elev_m: 600, river_rank: 0, biome: "arid_desert", solar_kw: 7.0, wind_ms: 5.4, temp_c: 34, agri_score: 18, infra_score: 84, city_id: "SAU_001", strategic_tag: "capital" },
    { id: 9, q: 2, r: -2, owner_iso3: "EGY", water: false, elev_m: 150, river_rank: 0, biome: "arid_desert", solar_kw: 6.1, wind_ms: 4.4, temp_c: 29, agri_score: 20, infra_score: 40, city_id: null, strategic_tag: null },
    { id: 10, q: 4, r: 0, owner_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 5.1, wind_ms: 6.8, temp_c: 27, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: "chokepoint:Hormuz" },
  ].map((h) => ({
    ...h,
    original_iso3: h.owner_iso3,
    x_km: W * (h.q + h.r / 2),
    y_km: H * h.r,
    lat: 25 + h.r * 0.8,
    lon: 30 + h.q * 0.9,
  }));

  const hexWorld = {
    grid: { radius_km: R, lon0: 52.0, cols: 12, rows: 12 },
    hexes: rawHexes,
    sea_lanes: [
      { from_iso3: "EGY", to_iso3: "SAU", from_hex: 1, to_hex: 8, chokepoint: "Suez", distance_km: 1200 },
      { from_iso3: "EGY", to_iso3: "MAR", from_hex: 0, to_hex: 5, chokepoint: null, distance_km: 2400 },
      { from_iso3: "SAU", to_iso3: "SDN", from_hex: 8, to_hex: 2, chokepoint: "Suez", distance_km: 900 },
    ],
    chokepoints: [
      { name: "Suez", label: "Suez Canal", lat: 30.58, lon: 32.35, controllers: ["EGY"], toll_base: 35, hex_id: 7 },
      { name: "Hormuz", label: "Strait of Hormuz", lat: 26.57, lon: 56.25, controllers: ["SAU"], toll_base: 36, hex_id: 10 },
    ],
  };

  const countriesData = {
    countries: {
      EGY: {
        iso3: "EGY", name: "Egypt", ar_name: "مصر", currency: "EGP", doctrine_id: "nile_levant",
        total_gdp: 365e9, total_pop: 118e6, base_power_mw: 44000, base_water_score: 52, base_hdi: 0.79,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 365e9 }, "NY.GDP.PCAP.CD": { value: 3085 },
          "FP.CPI.TOTL.ZG": { value: 14.0 }, "NE.TRD.GNFS.ZS": { value: 51.3 },
          "SP.POP.TOTL": { value: 118e6 }, "MS.MIL.XPND.GD.ZS": { value: 1.2 },
          "EG.ELC.ACCS.ZS": { value: 100 }, "EG.FEC.RNEW.ZS": { value: 12 },
          "AG.LND.ARBL.ZS": { value: 3.3 }, "ER.H2O.FWST.ZS": { value: 110 },
        },
      },
      SDN: {
        iso3: "SDN", name: "Sudan", ar_name: "السودان", currency: "SDG", doctrine_id: "nile_levant",
        total_gdp: 32e9, total_pop: 49e6, base_power_mw: 4200, base_water_score: 54, base_hdi: 0.51,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 32e9 }, "NY.GDP.PCAP.CD": { value: 650 },
          "FP.CPI.TOTL.ZG": { value: 25.0 }, "NE.TRD.GNFS.ZS": { value: 35.0 },
          "SP.POP.TOTL": { value: 49e6 }, "MS.MIL.XPND.GD.ZS": { value: 2.3 },
          "EG.ELC.ACCS.ZS": { value: 61 }, "EG.FEC.RNEW.ZS": { value: 60 },
          "AG.LND.ARBL.ZS": { value: 11.0 }, "ER.H2O.FWST.ZS": { value: 88 },
        },
      },
      MAR: {
        iso3: "MAR", name: "Morocco", ar_name: "المغرب", currency: "MAD", doctrine_id: "maghreb_sahara",
        total_gdp: 152e9, total_pop: 38e6, base_power_mw: 11500, base_water_score: 58, base_hdi: 0.71,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 152e9 }, "NY.GDP.PCAP.CD": { value: 4000 },
          "FP.CPI.TOTL.ZG": { value: 3.2 }, "NE.TRD.GNFS.ZS": { value: 86.0 },
          "SP.POP.TOTL": { value: 38e6 }, "MS.MIL.XPND.GD.ZS": { value: 3.2 },
          "EG.ELC.ACCS.ZS": { value: 100 }, "EG.FEC.RNEW.ZS": { value: 22 },
          "AG.LND.ARBL.ZS": { value: 18.0 }, "ER.H2O.FWST.ZS": { value: 52 },
        },
      },
      DZA: {
        iso3: "DZA", name: "Algeria", ar_name: "الجزائر", currency: "DZD", doctrine_id: "maghreb_sahara",
        total_gdp: 247e9, total_pop: 46e6, base_power_mw: 21000, base_water_score: 55, base_hdi: 0.75,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 247e9 }, "NY.GDP.PCAP.CD": { value: 5300 },
          "FP.CPI.TOTL.ZG": { value: 6.1 }, "NE.TRD.GNFS.ZS": { value: 48.0 },
          "SP.POP.TOTL": { value: 46e6 }, "MS.MIL.XPND.GD.ZS": { value: 5.5 },
          "EG.ELC.ACCS.ZS": { value: 99.8 }, "EG.FEC.RNEW.ZS": { value: 4 },
          "AG.LND.ARBL.ZS": { value: 3.2 }, "ER.H2O.FWST.ZS": { value: 118 },
        },
      },
      SAU: {
        iso3: "SAU", name: "Saudi Arabia", ar_name: "السعودية", currency: "SAR", doctrine_id: "gulf_energy",
        total_gdp: 1100e9, total_pop: 36e6, base_power_mw: 88000, base_water_score: 55, base_hdi: 0.87,
        indicators: {
          "NY.GDP.MKTP.CD": { value: 1100e9 }, "NY.GDP.PCAP.CD": { value: 30500 },
          "FP.CPI.TOTL.ZG": { value: 2.1 }, "NE.TRD.GNFS.ZS": { value: 63.0 },
          "SP.POP.TOTL": { value: 36e6 }, "MS.MIL.XPND.GD.ZS": { value: 7.1 },
          "EG.ELC.ACCS.ZS": { value: 100 }, "EG.FEC.RNEW.ZS": { value: 2 },
          "AG.LND.ARBL.ZS": { value: 1.6 }, "ER.H2O.FWST.ZS": { value: 160 },
        },
      },
    },
    doctrines: {
      nile_levant: { id: "nile_levant", color: "#d4a024", bonuses: { transit_toll: 0.15 } },
      maghreb_sahara: { id: "maghreb_sahara", color: "#2f9e66", bonuses: { solar_yield: 0.25 } },
      gulf_energy: { id: "gulf_energy", color: "#d4a017", bonuses: { fx_buffer: 0.15 } },
    },
  };

  const citiesData = {
    cities: [
      { id: "EGY_001", name: "Cairo", country_iso3: "EGY", lat: 25.0, lon: 30.0, pop: 11893000, is_capital: true, hex_id: 0 },
      { id: "SDN_001", name: "Khartoum", country_iso3: "SDN", lat: 24.2, lon: 29.1, pop: 5500000, is_capital: true, hex_id: 4 },
      { id: "MAR_001", name: "Rabat", country_iso3: "MAR", lat: 25.8, lon: 29.1, pop: 1900000, is_capital: true, hex_id: 5 },
      { id: "DZA_001", name: "Algiers", country_iso3: "DZA", lat: 25.8, lon: 30.0, pop: 3200000, is_capital: true, hex_id: 6 },
      { id: "SAU_001", name: "Riyadh", country_iso3: "SAU", lat: 25.0, lon: 32.7, pop: 7600000, is_capital: true, hex_id: 8 },
    ],
  };

  const liveOverlay = {
    synced_at: "2026-11-26T14:11:56Z",
    weather_by_iso3: {
      EGY: { temp_c: 27.5, wind_ms: 4.8, precip_mm: 0.0, solar_kw: 0.72 },
      SDN: { temp_c: 35.0, wind_ms: 3.1, precip_mm: 0.0, solar_kw: 0.85 },
      MAR: { temp_c: 20.1, wind_ms: 6.2, precip_mm: 1.4, solar_kw: 0.55 },
      DZA: { temp_c: 22.0, wind_ms: 5.0, precip_mm: 0.2, solar_kw: 0.61 },
      SAU: { temp_c: 33.0, wind_ms: 4.5, precip_mm: 0.0, solar_kw: 0.90 },
    },
    fx_rates: { base: "USD", rates: { EGP: 49.5, SDG: 601.0, MAD: 9.9, DZD: 134.0, SAR: 3.75 } },
    hazards: [],
    news: [],
  };

  const worldState = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);
  return { hexWorld, countriesData, citiesData, liveOverlay, worldState };
}

test("catalogs export required structure, unit, and 3-tier promotion definitions", () => {
  for (const key of ["solar_wind", "power_plant", "desalination", "depot_port", "interconnector", "tech_campus", "command_hq"]) {
    assert.ok(STRUCTURE_CATALOG[key], `Missing STRUCTURE_CATALOG.${key}`);
    assert.ok(typeof STRUCTURE_CATALOG[key].costB === "number" && STRUCTURE_CATALOG[key].costB > 0);
    assert.ok(typeof STRUCTURE_CATALOG[key].buildWeeks === "number" && STRUCTURE_CATALOG[key].buildWeeks >= 1);
  }
  for (const key of ["infantry", "armor", "air_wing", "naval_amphib"]) {
    assert.ok(UNIT_CATALOG[key], `Missing UNIT_CATALOG.${key}`);
    assert.ok(typeof UNIT_CATALOG[key].costB === "number" && UNIT_CATALOG[key].speed > 0 && UNIT_CATALOG[key].strength > 0);
  }
  for (const key of ["grid_blitz", "interconnector_pact", "fx_shield", "humanitarian_airlift", "union_charter", "precision_deterrence"]) {
    assert.ok(PROMOTION_CATALOG[key], `Missing PROMOTION_CATALOG.${key}`);
    assert.ok([1, 2, 3].includes(PROMOTION_CATALOG[key].tier));
  }
});

test("province_brownout_supply_cutoff_and_secession_reinstatement", () => {
  const { countriesData, liveOverlay, worldState } = makeSimFixture();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");

  // 1) Localized province brownout + finite interconnector capacity (not unlimited pooling)
  // Annex SDN into EGY with a local power deficit and finite 500 MW interconnector cap
  for (const idx of sim.provinces.SDN.hexIndices) {
    worldState.ownerByHex[idx] = "EGY";
  }
  worldState.recolorWorld(worldState.ownerByHex);
  sim.provinces.SDN.ownerIso3 = "EGY";
  sim.provinces.SDN.integrationStage = "occupied";
  sim.provinces.SDN.stability = 50;
  sim.provinces.SDN.legitimacy = 50;
  sim.provinces.SDN.resistance = 20;
  delete sim.nations.SDN;

  // Give EGY large surplus and SDN severe deficit with finite interconnector cap 500 MW
  sim.provinces.EGY.powerMw = 52000;
  sim.provinces.EGY.demandMw = 40000;
  sim.provinces.SDN.powerMw = 1000;
  sim.provinces.SDN.demandMw = 4000;
  sim.provinces.SDN.interconnectorCapMW = 500;

  // Snapshot healthy vs brownout baseline yield
  stepSimulation(sim, worldState, 1);

  assert.equal(sim.provinces.EGY.brownout, false, "Capital province EGY must stay powered");
  assert.equal(sim.provinces.SDN.brownout, true, "Underserved SDN province must suffer local brownout");
  assert.ok(
    sim.provinces.SDN.powerMw <= 1550,
    `Expected finite 500MW interconnector cap (<= 1550MW total), got ${sim.provinces.SDN.powerMw}`
  );
  assert.ok(sim.provinces.SDN.transferredMw <= 500 + 1e-6, "Transferred MW must respect interconnectorCapMW");
  const expectedMaxBrownoutGdpFlow = (sim.provinces.SDN.gdp / 1e9 / 52) * 0.6;
  assert.ok(
    sim.provinces.SDN.gdpFlow <= expectedMaxBrownoutGdpFlow,
    `Brownout province gdpFlow should be halved, got ${sim.provinces.SDN.gdpFlow}`
  );

  // Building an interconnector (+2500 MW cap) + power plant clears the brownout
  const b1 = buildStructure(sim, worldState, 2, "interconnector");
  assert.equal(b1.ok, true);
  assert.ok(sim.builtByHex[2].includes("interconnector"));
  const b2 = buildStructure(sim, worldState, 2, "power_plant");
  assert.equal(b2.ok, true);
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.provinces.SDN.brownout, false, "Built interconnector + power plant must resolve SDN brownout");

  // 2) Supply cutoff: place an EGY unit on isolated enclave hex 9 (cut off from Cairo hex 0 & no depot/city/HQ)
  // First temporarily revert SDN hexes 2,3,4 or test on isolated enclave hex 9 while hex 9 has no depot/city/HQ:
  // Note: SDN hex 2 borders hex 9, so temporarily put SDN neutral/hostile on hex 2 OR place unit on hex 9 with SDN independent:
  // Actually let's test supply cutoff cleanly with a unit on hex 9 while SDN owns hex 2 (so hex 9 is completely surrounded/cut off from hex 0/1)!
  worldState.ownerByHex[2] = "SDN";
  worldState.ownerByHex[3] = "SDN";
  worldState.ownerByHex[4] = "SDN";
  worldState.recolorWorld(worldState.ownerByHex);

  const depIso = deployTaskForce(sim, worldState, 9, "infantry");
  assert.equal(depIso.ok, true);
  const isolatedUnit = depIso.unit;
  const depSup = deployTaskForce(sim, worldState, 0, "infantry");
  assert.equal(depSup.ok, true);
  const suppliedUnit = depSup.unit;

  const initReadiness = isolatedUnit.readiness;
  stepSimulation(sim, worldState, 1);
  stepSimulation(sim, worldState, 1);
  stepSimulation(sim, worldState, 1);

  assert.equal(isolatedUnit.supplied, false, "Cut-off unit with no reachable depot_port/city_id/command_hq must be unsupplied");
  assert.ok(isolatedUnit.readiness < initReadiness - 0.15, `Unsupplied unit readiness must drop (got ${isolatedUnit.readiness})`);
  assert.equal(suppliedUnit.supplied, true, "Unit at Cairo city_id hex 0 must remain supplied");

  // 3) Secession reinstatement: re-annex SDN, put an EGY unit + building in SDN, drive resistance >= 75 and stability < 20
  for (const idx of sim.provinces.SDN.hexIndices) {
    worldState.ownerByHex[idx] = "EGY";
  }
  worldState.recolorWorld(worldState.ownerByHex);
  sim.provinces.SDN.ownerIso3 = "EGY";
  sim.provinces.SDN.integrationStage = "occupied";
  delete sim.nations.SDN;

  // Put an EGY unit inside SDN hex 4 to ensure secession leaves zero orphaned units
  const depOcc = deployTaskForce(sim, worldState, 4, "armor");
  assert.equal(depOcc.ok, true);

  let recolorCalls = 0;
  const origRecolor = worldState.recolorWorld;
  worldState.recolorWorld = (...args) => {
    recolorCalls++;
    return origRecolor(...args);
  };

  sim.provinces.SDN.resistance = 82;
  sim.provinces.SDN.stability = 14;
  sim.provinces.SDN.legitimacy = 16;

  stepSimulation(sim, worldState, 1);

  assert.equal(sim.provinces.SDN.ownerIso3, "SDN", "Secession must restore prov.ownerIso3 to SDN");
  assert.equal(sim.provinces.SDN.integrationStage, "sovereign");
  assert.ok(sim.nations.SDN, "Secession must reinstate SDN sovereign NationState in simState.nations");
  for (const idx of sim.provinces.SDN.hexIndices) {
    assert.equal(worldState.ownerByHex[idx], "SDN", `Hex ${idx} must flip back to SDN`);
  }
  assert.ok(recolorCalls >= 1, "Secession must invoke worldState.recolorWorld");
  assert.equal(sim.bordersDirty, true, "Secession must set simState.bordersDirty = true");
  assert.ok(sim.secessionEvents.length >= 1);

  // Zero orphaned units (every unit sits on a valid hex owned by its owner or ally, not stuck inside hostile seceded territory)
  for (const u of sim.units) {
    assert.ok(u.hexIdx >= 0 && u.hexIdx < worldState.hexes.length);
    assert.ok(sim.nations[u.ownerIso3], `Unit ${u.id} owner ${u.ownerIso3} must exist in sim.nations`);
    assert.notEqual(worldState.ownerByHex[u.hexIdx], "SDN", "Occupying unit must be displaced or removed from seceded SDN hexes");
  }
  // Zero orphaned buildings (builtByHex stays synced with prov.buildings)
  assert.deepEqual(sim.builtByHex[2], sim.provinces.SDN.buildings[2]);
});

test("peaceful_referendum_vs_war_cost_and_chokepoint_blockade", () => {
  const { countriesData, liveOverlay, worldState } = makeSimFixture();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");

  // 1) Peaceful Union Referendum: 0% infra damage + legitimacy gain
  const marInfraBefore = worldState.hexes[5].infra_score;
  sim.diplomacy.EGY.MAR.affinity = 82;
  sim.diplomacy.MAR.EGY.affinity = 82;
  sim.provinces.EGY.legitimacy = 72;
  const egyLegBefore = sim.provinces.EGY.legitimacy;

  const refRes = attemptUnification(sim, worldState, "MAR", "referendum");
  assert.equal(refRes.ok, true);
  assert.equal(refRes.stage, "full_union");
  assert.equal(worldState.hexes[5].infra_score, marInfraBefore, "Peaceful referendum must cause 0% building/infra damage");
  assert.ok(sim.provinces.EGY.legitimacy > egyLegBefore, "Peaceful referendum must increase legitimacy");
  assert.equal(worldState.ownerByHex[5], "EGY");
  assert.equal(sim.provinces.MAR.integrationStage, "full_union");

  // 2) Confederation progression: trade -> confederation -> full_union via interconnector/pact
  sim.diplomacy.EGY.DZA.affinity = 64;
  sim.diplomacy.DZA.EGY.affinity = 64;
  const c1 = attemptUnification(sim, worldState, "DZA", "confederation");
  assert.equal(c1.ok, true);
  assert.equal(c1.stage, "trade");

  buildStructure(sim, worldState, 0, "interconnector");
  assert.equal(
    sim.diplomacy.EGY.DZA.affinity,
    sim.diplomacy.DZA.EGY.affinity,
    "Interconnector affinity boost must remain symmetric"
  );
  const c2 = attemptUnification(sim, worldState, "DZA", "confederation");
  assert.equal(c2.ok, true);
  assert.equal(c2.stage, "confederation");
  assert.equal(sim.provinces.DZA.integrationStage, "confederation");

  sim.diplomacy.EGY.DZA.affinity = 78;
  sim.diplomacy.DZA.EGY.affinity = 78;
  const c3 = attemptUnification(sim, worldState, "DZA", "confederation");
  assert.equal(c3.ok, true);
  assert.equal(c3.stage, "full_union");
  assert.equal(worldState.ownerByHex[6], "EGY");

  // 3) War: hex-by-hex movement & capture across terrain (NOT 1-tick full annexation),
  //    infra damage 25-45%, FX stress & inflation spike, coalition sanctions, and ceasefire
  const fxBefore = sim.nations.EGY.fxStress;
  const infBefore = sim.nations.EGY.inflationPct;
  const sdnBorderInfraBefore = worldState.hexes[2].infra_score;
  const sauAffBeforeWar = sim.diplomacy.EGY.SAU.affinity;

  const warRes = attemptUnification(sim, worldState, "SDN", "war");
  assert.equal(warRes.ok, true);
  assert.equal(warRes.stage, "war");
  assert.equal(
    sim.diplomacy.EGY.SAU.affinity,
    sauAffBeforeWar - 12,
    "War backlash must lower EGY->third-party affinity symmetrically"
  );
  assert.equal(
    sim.diplomacy.SAU.EGY.affinity,
    sim.diplomacy.EGY.SAU.affinity,
    "Diplomatic affinity must remain symmetric between EGY and SAU"
  );
  // Must NOT instantly annex SDN
  assert.equal(worldState.ownerByHex[2], "SDN");
  assert.equal(worldState.ownerByHex[4], "SDN");
  assert.ok(sim.nations.EGY.fxStress > fxBefore, "War must spike FX stress");
  assert.ok(sim.nations.EGY.inflationPct > infBefore, "War must spike inflation");

  // Deploy armored column on EGY hex 1 (adjacent to SDN border hex 2) and move toward SDN capital hex 4
  const arm = deployTaskForce(sim, worldState, 1, "armor");
  assert.equal(arm.ok, true);
  const mv = orderMoveUnit(sim, worldState, arm.unit.id, 4);
  assert.equal(mv.ok, true);

  // Step ticks until border hex 2 is captured, verifying capital hex 4 is NOT instantly captured on tick 1
  stepSimulation(sim, worldState, 1);
  assert.notEqual(worldState.ownerByHex[4], "EGY", "War must NOT teleport-annex capital in 1 tick");

  for (let t = 0; t < 4 && worldState.ownerByHex[2] !== "EGY"; t++) {
    stepSimulation(sim, worldState, 1);
  }
  assert.equal(worldState.ownerByHex[2], "EGY", "Armored column should capture border hex 2 hex-by-hex");
  assert.notEqual(worldState.ownerByHex[4], "EGY", "Distant SDN capital hex 4 should still be SDN before full march");

  // Verify 25-45% infrastructure damage on war-contested hex 2
  const damageRatio = (sdnBorderInfraBefore - worldState.hexes[2].infra_score) / sdnBorderInfraBefore;
  assert.ok(
    damageRatio >= 0.25 - 1e-3 && damageRatio <= 0.45 + 1e-3,
    `Expected 25-45% infra damage on contested hex 2, got ${(damageRatio * 100).toFixed(1)}%`
  );

  // Verify multilateral sanctions coalition forms against aggressor EGY
  assert.ok(
    sim.nations.SAU.sanctionsAgainst.includes("EGY"),
    "Neighbor/third-party state SAU should join sanctions coalition against aggressor EGY"
  );
  assert.ok(sim.nations.EGY.tradePenaltyPct > 0, "Sanctions must increase EGY tradePenaltyPct");

  // Negotiate ceasefire: halts combat cleanly & preserves partial border gain (hex 2 = EGY, hex 4 = SDN)
  const cfRes = attemptUnification(sim, worldState, "SDN", "ceasefire");
  assert.equal(cfRes.ok, true);
  assert.equal(cfRes.stage, "ceasefire");
  assert.equal(sim.diplomacy.EGY.SDN.pact, "ceasefire");
  assert.equal(sim.contestedHexes.size, 0, "Ceasefire must clear active contestedHexes");
  assert.equal(worldState.ownerByHex[2], "EGY", "Ceasefire must preserve partial border gain");
  assert.equal(worldState.ownerByHex[4], "SDN", "Ceasefire must preserve remaining SDN territory");

  // 4) Chokepoint blockade on Suez: blocks hostile naval routing and hits dependent SAU trade & FX
  const sauTradeBefore = sim.nations.SAU.tradePenaltyPct;
  const sauFxBefore = sim.nations.SAU.fxStress;
  const blk = setChokepointBlockade(sim, "Suez", true);
  assert.equal(blk.ok, true);
  assert.equal(sim.chokepoints.Suez.blockaded, true);

  // Deploy hostile naval_amphib for SAU at hex 8 and try routing through Suez sea_lane to hex 1 (EGY)
  sim.diplomacy.SAU.EGY.pact = "war";
  sim.diplomacy.EGY.SAU.pact = "war";
  sim.nations.SAU.atWarWith.push("EGY");
  sim.nations.EGY.atWarWith.push("SAU");
  const sauNav = deployTaskForce(sim, worldState, 8, "naval_amphib", { ownerIso3: "SAU" });
  assert.equal(sauNav.ok, true);
  const blockedRoute = orderMoveUnit(sim, worldState, sauNav.unit.id, 1);
  assert.equal(blockedRoute.ok, false, "Hostile naval unit must NOT route through blockaded Suez");

  stepSimulation(sim, worldState, 1);
  assert.ok(sim.nations.SAU.tradePenaltyPct > sauTradeBefore, "Blockaded Suez must inflict tradePenaltyPct on SAU");
  assert.ok(sim.nations.SAU.fxStress > sauFxBefore, "Blockaded Suez must inflict FX stress on SAU");

  // Lifting Suez blockade and testing Hormuz eligibility:
  // Distant actor EGY without naval_amphib nearby MUST be rejected from blockading Hormuz,
  // while controller SAU (and an actor with a ready naval_amphib stationed at Hormuz) succeeds.
  setChokepointBlockade(sim, "Suez", false, "EGY", worldState);
  assert.equal(sim.chokepoints.Suez.blockaded, false);
  const penaltyWarBaseline = sim.nations.SAU.tradePenaltyPct;

  assert.equal(canControlChokepoint(sim, worldState, sim.chokepoints.Hormuz, "EGY"), false);
  const forbiddenHormuz = setChokepointBlockade(sim, "Hormuz", true, "EGY", worldState);
  assert.equal(forbiddenHormuz.ok, false, "Distant actor EGY without naval presence must be rejected from blockading Hormuz");
  assert.equal(sim.chokepoints.Hormuz.blockaded, false);

  const sauHormuz = setChokepointBlockade(sim, "Hormuz", true, "SAU", worldState);
  assert.equal(sauHormuz.ok, true, "Hormuz controller SAU with naval presence must succeed");
  assert.equal(sim.chokepoints.Hormuz.blockaded, true);
  assert.ok(
    sim.nations.SAU.tradePenaltyPct > penaltyWarBaseline,
    `Expected immediate Hormuz blockade trade penalty > ${penaltyWarBaseline}, got ${sim.nations.SAU.tradePenaltyPct}`
  );
  setChokepointBlockade(sim, "Hormuz", false, "SAU", worldState);
  assert.equal(
    sim.nations.SAU.tradePenaltyPct,
    penaltyWarBaseline,
    "Lifting Hormuz blockade must immediately restore tradePenaltyPct to baseline"
  );

  // An actor with a ready (hp > 10) naval_amphib within <= 2 hexes of Hormuz also qualifies
  const egyFleet = deployTaskForce(sim, worldState, 1, "naval_amphib", { ownerIso3: "EGY" });
  assert.equal(egyFleet.ok, true);
  egyFleet.unit.hexIdx = 10;
  egyFleet.unit.hp = 85;
  assert.equal(canControlChokepoint(sim, worldState, sim.chokepoints.Hormuz, "EGY"), true);
  assert.equal(setChokepointBlockade(sim, "Hormuz", true, "EGY", worldState).ok, true);
  assert.equal(setChokepointBlockade(sim, "Hormuz", false, "EGY", worldState).ok, true);
  egyFleet.unit.hp = 5;
  assert.equal(canControlChokepoint(sim, worldState, sim.chokepoints.Hormuz, "EGY"), false, "Crippled naval unit (hp<=10) must not confer chokepoint control");

  // Speed 0 (paused) vs Speed 4 (fast-forward)
  const wBeforePause = sim.tickWeek;
  sim.speed = 0;
  stepSimulation(sim, worldState, 2);
  assert.equal(sim.tickWeek, wBeforePause, "Paused speed=0 must not advance tickWeek");
  sim.speed = 4;
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.tickWeek, wBeforePause + 4, "Speed 4x must advance 4 weeks per 1s");

  // 5) Crisis Stabilization Compact ("stabilize"): rescue fragile neighbor with 0% damage
  const { worldState: stabWs } = makeSimFixture();
  const stabSim = createSimulation(stabWs, countriesData, liveOverlay, "EGY");
  stabSim.provinces.SDN.stability = 28;
  stabSim.diplomacy.EGY.SDN.affinity = 60;
  const sdnCapInfra = stabWs.hexes[4].infra_score;
  const stabRes = attemptUnification(stabSim, stabWs, "SDN", "stabilize");
  assert.equal(stabRes.ok, true);
  assert.equal(stabRes.stage, "stabilization");
  assert.equal(stabWs.hexes[4].infra_score, sdnCapInfra, "Crisis stabilization must cause 0% infra damage");
  assert.equal(stabWs.ownerByHex[4], "EGY");
});

test("live_overlay_dedup_cooldown_and_promotions", () => {
  const { countriesData, liveOverlay, worldState } = makeSimFixture();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");

  const treasuryBefore = sim.nations.EGY.treasuryB;
  const builtBefore = JSON.stringify(sim.builtByHex);

  const eventOverlay = {
    synced_at: "2026-11-26T16:00:00Z",
    weather_by_iso3: {
      ...liveOverlay.weather_by_iso3,
      EGY: { temp_c: 39.5, wind_ms: 6.8, precip_mm: 0.0, solar_kw: 0.91 },
    },
    fx_rates: { base: "USD", rates: { EGP: 51.2, SDG: 615.0, MAD: 9.8, DZD: 135.0, SAR: 3.75 } },
    hazards: [
      { id: "eq-900", source: "USGS", title: "M 5.6 Red Sea Quake", category: "Earthquake", lat: 25.0, lon: 30.0, magnitude: 5.6, matched_iso3: "EGY" },
    ],
    news: [
      { id_hash: "rss-101", title: "Sudan grid tension", matched_iso3: ["SDN"], topic: "energy", severity: 3 },
      { id_hash: "rss-102", title: "Second Sudan bulletin same week", matched_iso3: ["SDN"], topic: "conflict", severity: 3 },
    ],
  };

  ingestLiveOverlay(sim, worldState, eventOverlay);
  const crisesCount1 = sim.pendingCrises.length;
  const egyStab1 = sim.provinces.EGY.stability;
  const sdnStab1 = sim.provinces.SDN.stability;
  assert.equal(crisesCount1, 2, "Should create 1 crisis for EGY quake and 1 for SDN (2nd SDN blocked by cooldown)");
  assert.equal(sim.nations.EGY.treasuryB, treasuryBefore, "ingestLiveOverlay must NEVER mutate treasuryB");
  assert.equal(JSON.stringify(sim.builtByHex), builtBefore, "ingestLiveOverlay must NEVER mutate builtByHex");
  assert.equal(sim.fxRates.rates.EGP, 51.2);

  // Second call with identical id / id_hash must NOT add duplicate crises or apply double stability damage
  ingestLiveOverlay(sim, worldState, eventOverlay);
  assert.equal(sim.pendingCrises.length, crisesCount1, "Repeated ingestLiveOverlay must not duplicate Crisis Cards");
  assert.equal(sim.provinces.EGY.stability, egyStab1, "Repeated ingestLiveOverlay must not double-damage EGY");
  assert.equal(sim.provinces.SDN.stability, sdnStab1, "Repeated ingestLiveOverlay must not double-damage SDN");

  // Resolve crisis card
  const firstCrisis = sim.pendingCrises[0];
  const resCrisis = resolveCrisis(sim, firstCrisis.id, 0);
  assert.equal(resCrisis.ok, true);
  assert.equal(sim.pendingCrises.length, crisesCount1 - 1);
  if (firstCrisis.iso3 !== "EGY") {
    assert.equal(
      sim.diplomacy.EGY[firstCrisis.iso3].affinity,
      sim.diplomacy[firstCrisis.iso3].EGY.affinity,
      "Crisis resolution affinity must remain symmetric"
    );
  }

  // 3-tier unlockPromotion progression
  sim.nations.EGY.commandPoints = 6;
  const badTier2 = unlockPromotion(sim, "fx_shield");
  assert.equal(badTier2.ok, false, "Tier 2 promotion must require at least one Tier 1 promotion first");

  assert.equal(unlockPromotion(sim, "grid_blitz").ok, true);
  assert.equal(unlockPromotion(sim, "fx_shield").ok, true);
  assert.equal(unlockPromotion(sim, "union_charter").ok, true);
  assert.deepEqual(sim.nations.EGY.unlockedPowers, ["grid_blitz", "fx_shield", "union_charter"]);

  // Victory -> continueSandbox -> Scorecard -> Export/Hydrate roundtrip
  // Unify 4 peaceful provinces to achieve Regional Federation Victory
  for (const iso of ["SDN", "MAR", "DZA", "SAU"]) {
    sim.diplomacy.EGY[iso].affinity = 90;
    sim.diplomacy[iso].EGY.affinity = 90;
    sim.provinces.EGY.legitimacy = 85;
    assert.equal(attemptUnification(sim, worldState, iso, "referendum").ok, true);
  }
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.outcome?.status, "victory", "5-province peaceful union should trigger Sovereign Leadership Victory");

  const pausedWeek = sim.tickWeek;
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.tickWeek, pausedWeek, "Simulation should pause at outcome until continueSandbox");

  continueSandbox(sim);
  assert.equal(sim.outcome.sandboxContinued, true);
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.tickWeek, pausedWeek + 1, "continueSandbox must allow ticks to continue");

  const card = computeLeadershipScorecard(sim);
  assert.ok(["S", "A", "B", "C", "D", "F"].includes(card.overallGrade));
  for (const field of ["gdpGrowthPct", "gridUptimePct", "peacefulUnions", "warAnnexations", "hdiDelta", "fxStability"]) {
    assert.ok(Number.isFinite(card[field]), `Scorecard ${field} must be finite, got ${card[field]}`);
  }
  assert.ok(Array.isArray(card.lessonsLearned) && card.lessonsLearned.length >= 1);
  assert.equal(card.peacefulUnions, 4);

  // Save/Load serialization roundtrip
  const savedJson = JSON.stringify(exportSaveState(sim));
  const { worldState: freshWorld } = makeSimFixture();
  const restored = hydrateSaveState(JSON.parse(savedJson), freshWorld);
  assert.equal(restored.playerIso3, "EGY");
  assert.equal(restored.tickWeek, sim.tickWeek);
  assert.ok(restored.contestedHexes instanceof Set);
  assert.ok(restored.seenEventHashes instanceof Set);
  assert.equal(freshWorld.ownerByHex[4], "EGY");
  // Verify hydrated save state retains chokepointDependents for immediate blockade updates
  const restoredPenaltyBefore = restored.nations.EGY.tradePenaltyPct;
  setChokepointBlockade(restored, "Hormuz", true);
  assert.ok(
    restored.nations.EGY.tradePenaltyPct > restoredPenaltyBefore,
    `Hydrated save state must immediately apply Hormuz blockade trade penalty (before=${restoredPenaltyBefore}, after=${restored.nations.EGY.tradePenaltyPct})`
  );
  setChokepointBlockade(restored, "Hormuz", false);
  assert.equal(restored.nations.EGY.tradePenaltyPct, restoredPenaltyBefore);
  stepSimulation(restored, freshWorld, 1);
  assert.equal(restored.tickWeek, sim.tickWeek + 1);
});

test("multi-province collapse and peaceful merger transfer all owned provinces and clear war links", () => {
  // Part A: 2-province state collapse (capitulation)
  const { countriesData, liveOverlay, worldState } = makeSimFixture();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");

  // Make SDN a 2-province state owning SDN (2,3,4) + annexed MAR (5), plus captured border hex 1
  worldState.ownerByHex[5] = "SDN";
  worldState.ownerByHex[1] = "SDN";
  worldState.recolorWorld(worldState.ownerByHex);
  sim.provinces.MAR.ownerIso3 = "SDN";
  sim.provinces.MAR.integrationStage = "occupied";
  delete sim.nations.MAR;

  // Give SDN an active war with third-party DZA as well as EGY
  sim.diplomacy.SDN.DZA.pact = "war";
  sim.diplomacy.DZA.SDN.pact = "war";
  sim.nations.SDN.atWarWith.push("DZA");
  sim.nations.DZA.atWarWith.push("SDN");

  attemptUnification(sim, worldState, "SDN", "war");
  // Overwhelm SDN across its remaining homeland hexes to trigger total capitulation
  for (const hexIdx of [1, 2, 3, 4]) {
    const unitRes = deployTaskForce(sim, worldState, 0, "armor");
    if (unitRes.ok) {
      unitRes.unit.hp = 100;
      unitRes.unit.readiness = 1.0;
    }
    if (sim.nations.SDN) {
      // Simulate sequential frontline conquest of SDN homeland hexes
      worldState.ownerByHex[hexIdx] = "EGY";
    }
  }
  // Trigger final capital assault via a deployed armor column at hex 3 -> hex 4
  worldState.ownerByHex[4] = "SDN";
  worldState.ownerByHex[3] = "EGY";
  const spearhead = deployTaskForce(sim, worldState, 3, "armor");
  assert.equal(spearhead.ok, true);
  assert.equal(orderMoveUnit(sim, worldState, spearhead.unit.id, 4).ok, true);
  for (let w = 0; w < 6 && sim.nations.SDN; w++) {
    stepSimulation(sim, worldState, 1);
  }

  assert.equal(sim.nations.SDN, undefined, "Collapsed SDN must be removed from sim.nations");
  assert.equal(sim.provinces.SDN.ownerIso3, "EGY", "Primary SDN province must belong to EGY");
  assert.equal(sim.provinces.MAR.ownerIso3, "EGY", "Secondary annexed MAR province must also transfer to EGY");
  assert.equal(worldState.ownerByHex[5], "EGY", "Secondary MAR hex 5 must flip to EGY");
  assert.equal(worldState.ownerByHex[1], "EGY", "Previously captured border hex 1 must flip back to EGY");
  assert.equal(sim.nations.DZA.atWarWith.includes("SDN"), false, "Third-party DZA.atWarWith must not reference deleted SDN");
  assert.equal(sim.diplomacy.DZA.SDN.pact, "none", "Third-party diplomacy pact with collapsed SDN must be cleared");
  for (const owner of worldState.ownerByHex) {
    assert.notEqual(owner, "SDN", "Zero hexes may remain owned by collapsed SDN");
  }

  // Part B: 2-province state peaceful referendum merger
  const { worldState: ws2 } = makeSimFixture();
  const sim2 = createSimulation(ws2, countriesData, liveOverlay, "EGY");
  ws2.ownerByHex[5] = "SDN";
  ws2.recolorWorld(ws2.ownerByHex);
  sim2.provinces.MAR.ownerIso3 = "SDN";
  sim2.provinces.MAR.integrationStage = "full_union";
  delete sim2.nations.MAR;

  sim2.diplomacy.SDN.DZA.pact = "war";
  sim2.diplomacy.DZA.SDN.pact = "war";
  sim2.nations.SDN.atWarWith.push("DZA");
  sim2.nations.DZA.atWarWith.push("SDN");

  sim2.diplomacy.EGY.SDN.affinity = 85;
  sim2.diplomacy.SDN.EGY.affinity = 85;
  sim2.provinces.EGY.legitimacy = 80;
  const mergeRes = attemptUnification(sim2, ws2, "SDN", "referendum");
  assert.equal(mergeRes.ok, true);
  assert.equal(sim2.nations.SDN, undefined);
  assert.equal(sim2.provinces.SDN.ownerIso3, "EGY");
  assert.equal(sim2.provinces.MAR.ownerIso3, "EGY", "Peaceful merger must transfer secondary province MAR too");
  assert.equal(ws2.ownerByHex[5], "EGY");
  assert.equal(sim2.nations.DZA.atWarWith.includes("SDN"), false, "Third-party DZA.atWarWith must clear merged SDN");
  assert.equal(sim2.diplomacy.DZA.SDN.pact, "none", "Third-party diplomacy war pact with merged SDN must clear");
});

test("defeat triggers cleanly when player capital falls or legitimacy drops to zero", () => {
  const { countriesData, liveOverlay, worldState } = makeSimFixture();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");

  sim.provinces.EGY.legitimacy = 0;
  stepSimulation(sim, worldState, 1);
  assert.equal(sim.outcome?.status, "defeat");

  const { worldState: ws2 } = makeSimFixture();
  const sim2 = createSimulation(ws2, countriesData, liveOverlay, "EGY");
  ws2.ownerByHex[0] = "SDN"; // Player original capital falls
  stepSimulation(sim2, ws2, 1);
  assert.equal(sim2.outcome?.status, "defeat");
});

test("197-nation global dataset simulation smoke and 20-tick benchmark", () => {
  const hexWorld = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hex_world.json"), "utf8"));
  const countriesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/countries.json"), "utf8"));
  const citiesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cities.json"), "utf8"));
  const liveOverlay = JSON.parse(fs.readFileSync(path.join(ROOT, "data/live_overlay.json"), "utf8"));

  const worldState = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);
  const t0 = performance.now();
  const sim = createSimulation(worldState, countriesData, liveOverlay, "EGY");
  assert.equal(Object.keys(sim.nations).length, 197);
  assert.equal(Object.keys(sim.provinces).length, 197);
  assert.ok(sim.chokepoints.Suez && sim.chokepoints.Hormuz && sim.chokepoints.Malacca && sim.chokepoints.Panama && sim.chokepoints.Dover);

  for (let w = 0; w < 20; w++) {
    stepSimulation(sim, worldState, 1);
  }
  const elapsedMs = performance.now() - t0;
  assert.equal(sim.tickWeek, 20);

  for (const [iso, nat] of Object.entries(sim.nations)) {
    assert.ok(Number.isFinite(nat.treasuryB), `NaN treasuryB for ${iso}`);
    assert.ok(Number.isFinite(nat.fxStress), `NaN fxStress for ${iso}`);
    assert.ok(Number.isFinite(nat.inflationPct), `NaN inflationPct for ${iso}`);
  }
  for (const [iso, prov] of Object.entries(sim.provinces)) {
    assert.ok(Number.isFinite(prov.powerMw), `NaN powerMw for ${iso}`);
    assert.ok(Number.isFinite(prov.demandMw), `NaN demandMw for ${iso}`);
    assert.ok(Number.isFinite(prov.stability), `NaN stability for ${iso}`);
    assert.ok(Number.isFinite(prov.legitimacy), `NaN legitimacy for ${iso}`);
  }
  assert.ok(elapsedMs < 5000, `20-tick 197-nation sim took too long: ${elapsedMs.toFixed(1)}ms`);
});
