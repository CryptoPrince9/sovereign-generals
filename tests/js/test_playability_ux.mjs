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
