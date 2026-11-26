import test from "node:test";
import assert from "node:assert/strict";

import { prepareWorld } from "../../web/js/world.js";
import {
  createSimulation,
  stepSimulation,
  attemptUnification,
  deployTaskForce,
  estimateCombatForecast,
  computeWarStatus,
  computeExecutiveStatus,
  exportSaveState,
  hydrateSaveState,
} from "../../web/js/sim/engine.js";
import { buildSparklineSvg } from "../../web/js/ui/panels.js";

function makeMiniWarWorld() {
  const hexes = [
    { id: 0, q: 0, r: 0, x_km: 0, y_km: 0, water: false, owner_iso3: "EGY", original_iso3: "EGY", biome: "cropland", elev_m: 40, river_rank: 0, infra_score: 70, agri_score: 75, strategic_tag: "capital", city_id: "c_egy" },
    { id: 1, q: 1, r: 0, x_km: 95, y_km: 0, water: false, owner_iso3: "EGY", original_iso3: "EGY", biome: "arid_desert", elev_m: 50, river_rank: 0, infra_score: 60, agri_score: 40 },
    { id: 2, q: 2, r: 0, x_km: 190, y_km: 0, water: false, owner_iso3: "SDN", original_iso3: "SDN", biome: "highland", elev_m: 1100, river_rank: 1, infra_score: 45, agri_score: 35, strategic_tag: "capital", city_id: "c_sdn" },
    { id: 3, q: 3, r: 0, x_km: 285, y_km: 0, water: false, owner_iso3: "SDN", original_iso3: "SDN", biome: "savanna", elev_m: 320, river_rank: 0, infra_score: 42, agri_score: 50 },
    { id: 4, q: 1, r: -1, x_km: 47, y_km: 82, water: false, owner_iso3: "LBY", original_iso3: "LBY", biome: "arid_desert", elev_m: 90, river_rank: 0, infra_score: 55, agri_score: 30, strategic_tag: "capital", city_id: "c_lby" },
  ];
  const rawWorld = { grid: { radius_km: 55, lon0: 52 }, hexes, sea_lanes: [], chokepoints: [] };
  const countries = {
    doctrines: { arab_maghreb: { name: "Arab & Nile", members: ["EGY", "SDN", "LBY"] } },
    countries: {
      EGY: { iso3: "EGY", name: "Egypt", doctrine_id: "arab_maghreb", total_gdp: 400e9, total_pop: 110e6, base_power_mw: 900, indicators: { "EG.ELC.ACCS.ZS": { value: 65 } }, base_water_score: 55, base_hdi: 0.73, hubs: [["Cairo", 30, 31]] },
      SDN: { iso3: "SDN", name: "Sudan", doctrine_id: "arab_maghreb", total_gdp: 35e9, total_pop: 45e6, base_power_mw: 1200, indicators: { "EG.ELC.ACCS.ZS": { value: 92 } }, base_water_score: 60, base_hdi: 0.52, hubs: [["Khartoum", 15, 32]] },
      LBY: { iso3: "LBY", name: "Libya", doctrine_id: "arab_maghreb", total_gdp: 45e9, total_pop: 7e6, base_power_mw: 1400, indicators: { "EG.ELC.ACCS.ZS": { value: 95 } }, base_water_score: 65, base_hdi: 0.72, hubs: [["Tripoli", 32, 13]] },
    },
  };
  const cities = {
    cities: [
      { id: "c_egy", name: "Cairo", iso3: "EGY", hex_id: 0, is_capital: true },
      { id: "c_sdn", name: "Khartoum", iso3: "SDN", hex_id: 2, is_capital: true },
      { id: "c_lby", name: "Tripoli", iso3: "LBY", hex_id: 4, is_capital: true },
    ],
  };
  return { rawWorld, countries, cities };
}

test("engine records weekly budget, rolling 40-tick sparkline series, and actionable alerts", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, null, "EGY", { speed: 1 });

  // Force affinity high for LBY so referendum alert triggers cleanly, plus brownout in EGY
  sim.diplomacy.EGY.LBY.affinity = 82;
  sim.diplomacy.LBY.EGY.affinity = 82;

  for (let i = 0; i < 6; i++) stepSimulation(sim, world, 1.0);

  const exec = computeExecutiveStatus(sim, world);
  assert.ok(exec.historySeries.length >= 6);
  assert.ok(exec.budget.revenueB > 0);
  assert.equal(exec.milestones.length, 3);
  assert.ok(exec.alerts.some((a) => a.id === "brownout_EGY"), "Brownout alert pill expected when EGY elec < 70%");
  assert.ok(exec.alerts.some((a) => a.id === "ref_ready_LBY"), "Referendum-ready alert pill expected for high-affinity LBY");

  // Save & hydrate preserves historySeries and lastBudget cleanly
  const snap = exportSaveState(sim, world);
  const restored = hydrateSaveState(snap, prepareWorld(structuredClone(rawWorld), countries, cities, null));
  assert.equal(restored.historySeries.length, sim.historySeries.length);
  assert.equal(restored.lastBudget.revenueB, sim.lastBudget.revenueB);

  const svg = buildSparklineSvg(exec.historySeries.map((x) => x.gdpB));
  assert.match(svg, /<svg viewBox="0 0 160 34"/);
  assert.match(svg, /<polyline/);
});

test("combat forecast predicts terrain modifiers and War Room tracks Warscore & battles", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, null, "EGY", { speed: 1 });

  const warRes = attemptUnification(sim, world, "SDN", "war");
  assert.equal(warRes.ok, true);

  const dep = deployTaskForce(sim, world, 1, "armor");
  assert.equal(dep.ok, true);

  // Hex 2 is SDN highland + river capital
  const forecast = estimateCombatForecast(sim, world, dep.unit, 2);
  assert.ok(forecast);
  assert.equal(forecast.defenderIso, "SDN");
  assert.ok(forecast.modifiers.some((m) => /Highland/i.test(m)));
  assert.ok(forecast.modifiers.some((m) => /River/i.test(m)));
  assert.ok(forecast.modifiers.some((m) => /Capital/i.test(m)));
  assert.ok(forecast.ratio > 0);

  // Simulate capturing SDN hex 3 to verify War Room tracks positive warscore
  world.ownerByHex[3] = "EGY";
  sim.warStats.SDN = { battlesWon: 1, battlesLost: 0, hexesCaptured: 1, hexesLost: 0, lastBattle: "Wk 2: Captured Hex #3" };
  const wars = computeWarStatus(sim, world);
  assert.equal(wars.length, 1);
  assert.equal(wars[0].enemyIso3, "SDN");
  assert.ok(wars[0].warScorePct > 0);
  assert.equal(wars[0].battlesWon, 1);
  assert.equal(wars[0].hexesCaptured, 1);
});

import { buildStructure, orderMoveUnit } from "../../web/js/sim/engine.js";

test("grid interconnector sells surplus power cross-border for FX cash & cures deficit neighbor", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  // Give EGY a surplus (1900 MW Gen vs 1080 MW Demand) and SDN a severe deficit (450 MW Gen vs 1080 MW Demand)
  countries.countries.EGY.base_power_mw = 2200;
  countries.countries.EGY.indicators["EG.ELC.ACCS.ZS"].value = 100;
  countries.countries.SDN.base_power_mw = 450;
  countries.countries.SDN.indicators["EG.ELC.ACCS.ZS"].value = 50;

  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, null, "EGY", { speed: 1 });
  assert.equal(sim.provinces.SDN.brownout, true, "SDN starts in brownout");
  assert.equal(sim.provinces.EGY.soldForeignMw, 0, "No cross-border power sale yet before grid interconnector or trade pact");

  const bRes = buildStructure(sim, world, 0, "interconnector");
  assert.equal(bRes.ok, true);
  assert.ok(sim.provinces.EGY.soldForeignMw > 0, `Expected EGY to sell surplus MW cross-border, got ${sim.provinces.EGY.soldForeignMw}`);
  assert.ok(sim.provinces.EGY.powerExportRevB > 0, "Expected positive weekly power export revenue");
  assert.ok(sim.provinces.SDN.transferredMw > 0, "Expected SDN to import grid power");
  assert.equal(sim.provinces.SDN.brownout, false, "Cross-border interconnector sale should cure SDN brownout");
  assert.ok(sim.lastBudget.powerExportB > 0, "Player budget must reflect power export revenue");
});

test("factory, port, transport, city, and farm buildings boost GDP, unit transit speed, and compound growth", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  countries.countries.EGY.base_power_mw = 8500;
  countries.countries.EGY.indicators["EG.ELC.ACCS.ZS"].value = 100;
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, null, "EGY", { speed: 1 });

  const initialGdpB = sim.provinces.EGY.gdp / 1e9;
  const initialPop = sim.provinces.EGY.pop;
  const initialLegit = sim.provinces.EGY.legitimacy;

  const fac = buildStructure(sim, world, 0, "factory_zone");
  assert.equal(fac.ok, true);
  assert.ok(fac.capitalBoostB >= 3.0);
  assert.ok(sim.provinces.EGY.gdp / 1e9 > initialGdpB + 3.0, "Factory Zone must immediately raise provincial GDP");

  const port = buildStructure(sim, world, 0, "commercial_port");
  assert.equal(port.ok, true);
  const city = buildStructure(sim, world, 1, "urban_district");
  assert.equal(city.ok, true);
  assert.ok(sim.provinces.EGY.pop > initialPop, "Urban district must expand population");
  assert.ok(sim.provinces.EGY.legitimacy >= initialLegit, "Urban district must boost legitimacy");

  const farm = buildStructure(sim, world, 1, "irrigated_farm");
  assert.equal(farm.ok, true);

  // Measure transport hub speedup against baseline movement on flat terrain
  const hub = buildStructure(sim, world, 1, "transport_hub");
  assert.equal(hub.ok, true);
  const dep = deployTaskForce(sim, world, 0, "armor");
  assert.equal(dep.ok, true);
  orderMoveUnit(sim, world, dep.unit.id, 1);
  stepSimulation(sim, world, 1.0);
  // Armor base speed 0.85 * arid 0.78 * transport 1.18 = 0.782 -> after 2 steps moves into hex 1 (faster than without transport)
  assert.ok(dep.unit.progress > 0.7 || dep.unit.hexIdx === 1);

  const postBuildGdp = sim.provinces.EGY.gdp;
  for (let i = 0; i < 4; i++) stepSimulation(sim, world, 1.0);
  assert.ok(sim.provinces.EGY.gdp > postBuildGdp, "Powered industrial & trade infrastructure must compound GDP weekly");
});

test("peaceful unification delivers union GDP synergy, grid pooling, and FX relief", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, {
    fx_rates: { base: "USD", rates: { USD: 1.0, EGP: 48.5, LYD: 4.8 } },
  }, "EGY", { speed: 1 });
  sim.nations.EGY.fxStress = 24;
  sim.diplomacy.EGY.LBY.affinity = 84;
  sim.diplomacy.LBY.EGY.affinity = 84;

  const treasuryBefore = sim.nations.EGY.treasuryB;
  const fxStressBefore = sim.nations.EGY.fxStress;
  const capBefore = sim.nations.EGY.forceCap;
  const lbyGdpBefore = sim.provinces.LBY.gdp;

  const res = attemptUnification(sim, world, "LBY", "referendum");
  assert.equal(res.ok, true);
  assert.ok(res.unionGains, "Unification must return quantified unionGains");
  assert.ok(res.unionGains.addedGdpB > lbyGdpBefore / 1e9, "Joined province must gain single-market GDP synergy");
  assert.ok(sim.nations.EGY.treasuryB > treasuryBefore, "Union must pool target treasury");
  assert.ok(sim.nations.EGY.forceCap > capBefore, "Union must expand force cap");
  assert.ok(sim.nations.EGY.fxStress < fxStressBefore, "Union must relieve FX stress");
  assert.ok(sim.provinces.LBY.interconnectorCapMW >= 600, "Union must unlock continental grid capacity");
});

test("dynamic forex rates move with war/inflation while pegged SAR remains fixed", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  countries.countries.EGY.currency = "EGP";
  countries.countries.SDN.currency = "SDG";
  countries.countries.LBY.currency = "SAR"; // test pegged currency invariance
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, {
    fx_rates: { base: "USD", rates: { USD: 1.0, EGP: 50.0, SDG: 600.0, SAR: 3.75 } },
  }, "EGY", { speed: 1 });

  attemptUnification(sim, world, "SDN", "war");
  for (let i = 0; i < 6; i++) stepSimulation(sim, world, 1.0);

  assert.ok(sim.fxRates.rates.EGP > 50.0, `Floating EGP should depreciate under war/inflation shock (got ${sim.fxRates.rates.EGP})`);
  assert.ok(sim.nations.EGY.fxRateDeltaPct > 0, "Player fxRateDeltaPct should reflect depreciation");
  assert.equal(sim.fxRates.rates.SAR, 3.75, "Pegged SAR must stay fixed at 3.75");
});
