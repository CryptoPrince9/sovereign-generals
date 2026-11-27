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

import {
  evaluateBuildSite,
  ingestLiveOverlay,
  resolveCrisis,
} from "../../web/js/sim/engine.js";

test("real country capabilities and hex resources scale structure suitability and GDP yields", () => {
  const rawWorld = {
    grid: { radius_km: 55, lon0: 0 },
    hexes: [
      { id: 0, q: 0, r: 0, x_km: 0, y_km: 0, water: false, owner_iso3: "EGY", original_iso3: "EGY", biome: "monsoon_forest", elev_m: 30, river_rank: 2, infra_score: 78, agri_score: 82, solar_kw: 6.2, wind_ms: 5.5, strategic_tag: "capital" },
      { id: 1, q: 1, r: 0, x_km: 95, y_km: 0, water: true, owner_iso3: null, original_iso3: null, biome: "ocean" },
      { id: 2, q: -1, r: 0, x_km: -95, y_km: 0, water: false, owner_iso3: "SDN", original_iso3: "SDN", biome: "arid_desert", elev_m: 400, river_rank: 0, infra_score: 35, agri_score: 14, solar_kw: 6.4, wind_ms: 4.1, strategic_tag: "capital" },
    ],
    sea_lanes: [],
    chokepoints: [],
  };
  const countries = {
    doctrines: { nile_levant: { name: "Nile", members: ["EGY", "SDN"] } },
    countries: {
      EGY: {
        iso3: "EGY", name: "Coastal High-Cap", doctrine_id: "nile_levant", total_gdp: 400e9, total_pop: 40e6, base_power_mw: 9000, base_water_score: 42, base_hdi: 0.85,
        indicators: {
          "NY.GDP.PCAP.CD": { value: 28000 }, "NE.TRD.GNFS.ZS": { value: 115 }, "SE.ADT.LITR.ZS": { value: 98 }, "IT.NET.USER.ZS": { value: 91 },
          "AG.LND.ARBL.ZS": { value: 24 }, "ER.H2O.FWST.ZS": { value: 120 }, "EG.ELC.ACCS.ZS": { value: 100 }, "SH.XPD.CHEX.GD.ZS": { value: 8.5 },
        },
      },
      SDN: {
        iso3: "SDN", name: "Landlocked Arid Low-Cap", doctrine_id: "nile_levant", total_gdp: 30e9, total_pop: 40e6, base_power_mw: 2000, base_water_score: 45, base_hdi: 0.50,
        indicators: {
          "NY.GDP.PCAP.CD": { value: 900 }, "NE.TRD.GNFS.ZS": { value: 32 }, "SE.ADT.LITR.ZS": { value: 48 }, "IT.NET.USER.ZS": { value: 22 },
          "AG.LND.ARBL.ZS": { value: 3.0 }, "ER.H2O.FWST.ZS": { value: 45 }, "EG.ELC.ACCS.ZS": { value: 55 }, "SH.XPD.CHEX.GD.ZS": { value: 2.5 },
        },
      },
    },
  };
  const world = prepareWorld(rawWorld, countries, { cities: [] }, null);
  const sim = createSimulation(world, countries, null, "EGY", { speed: 1 });

  const portCoastal = evaluateBuildSite(sim, world, "EGY", 0, "commercial_port");
  const portInland = evaluateBuildSite(sim, world, "SDN", 2, "commercial_port");
  assert.ok(portCoastal.mult > portInland.mult * 1.4, `Coastal high-trade port (${portCoastal.mult}) must far exceed landlocked dry port (${portInland.mult})`);
  assert.ok(portCoastal.capitalBoostB > portInland.capitalBoostB);

  const farmFertile = evaluateBuildSite(sim, world, "EGY", 0, "irrigated_farm");
  const farmArid = evaluateBuildSite(sim, world, "SDN", 2, "irrigated_farm");
  assert.ok(farmFertile.mult > farmArid.mult * 1.4, `Arable river basin farm (${farmFertile.mult}) must beat arid desert (${farmArid.mult})`);

  const techAdvanced = evaluateBuildSite(sim, world, "EGY", 0, "tech_campus");
  const techEmerging = evaluateBuildSite(sim, world, "SDN", 2, "tech_campus");
  assert.ok(techAdvanced.scienceDelta > techEmerging.scienceDelta, "High-literacy/internet nation must gain higher tech R&D yield");
});

test("live weather, positive opportunity news, and real disaster hazards trigger tailored bidirectional effects & relevant solutions", () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  countries.countries.EGY.currency = "EGP";
  countries.countries.SDN.currency = "SDG";
  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, {
    fx_rates: { base: "USD", rates: { USD: 1.0, EGP: 48.0, SDG: 600.0 } },
    weather_by_iso3: {
      EGY: { temp_c: 22.0, wind_ms: 7.2, precip_mm: 3.5, solar_kw: 0.78 }, // Positive solar/wind/rain climate
      SDN: { temp_c: 42.5, wind_ms: 2.0, precip_mm: 0.0, solar_kw: 0.90 }, // Severe heatwave & drought
    },
  }, "EGY", { speed: 1, liveCrisisShocks: true });

  const egyWater0 = sim.provinces.EGY.waterScore;
  const sdnWater0 = sim.provinces.SDN.waterScore;
  stepSimulation(sim, world, 1.0);
  assert.ok(sim.provinces.EGY.waterScore > egyWater0, "Favorable rain must increase waterScore positively");
  assert.ok(sim.provinces.SDN.waterScore < sdnWater0, "Severe heatwave must erode waterScore negatively");
  assert.ok(sim.provinces.EGY.liveEffects.tags.some((t) => t.mood === "positive"), "Expected live positive weather tags on EGY");
  assert.ok(sim.provinces.SDN.liveEffects.tags.some((t) => t.mood === "negative"), "Expected live negative heatwave tag on SDN");

  // Feed 1 Flood hazard (EGY) + 1 Positive Solar Agreement (LBY)
  sim.crisisCooldowns = {};
  const egyStabBefore = sim.provinces.EGY.stability;
  const lbyStabBefore = sim.provinces.LBY.stability;
  ingestLiveOverlay(sim, world, {
    weather_by_iso3: sim.weatherByIso3,
    hazards: [
      { id: "eonet_flood_1", source: "EONET", title: "Nile Delta Severe Floods", category: "Floods", matched_iso3: "EGY", magnitude: 5.5 },
    ],
    news: [
      { id_hash: "pos_deal_lby", title: "Libya signs solar power corridor investment agreement", outlet: "Al Jazeera", matched_iso3: ["LBY"], topic: "energy", severity: 1 },
    ],
  }, { queueInitialCrises: true });

  assert.equal(sim.pendingCrises.length, 2);
  const floodCard = sim.pendingCrises.find((c) => c.iso3 === "EGY");
  const oppCard = sim.pendingCrises.find((c) => c.iso3 === "LBY");
  assert.equal(floodCard.category, "flood_storm");
  assert.equal(oppCard.category, "opportunity");
  assert.equal(oppCard.polarity, "positive");
  assert.ok(sim.provinces.EGY.stability < egyStabBefore, "Negative flood event must reduce EGY stability");
  assert.ok(sim.provinces.LBY.stability > lbyStabBefore, "Positive opportunity news must boost LBY stability");

  // Verify choices differ completely by event type (reservoir storm capture for flood vs joint venture investment for opportunity)
  assert.ok(floodCard.choices.some((c) => /Reservoir|Flood Barriers/i.test(c.label)));
  assert.ok(!floodCard.choices.some((c) => /FX Buffer/i.test(c.label)), "Flood crisis must NOT offer canned unrelated FX buffer option");
  assert.ok(oppCard.choices.some((c) => (c.gdpBoostB ?? 0) > 0 && (c.affinityDelta ?? 0) > 5));

  // Resolve Flood choice 1 ("Divert Storm Surge into Strategic Reservoirs") -> water & stability gain!
  const waterBeforeResolve = sim.provinces.EGY.waterScore;
  const resFlood = resolveCrisis(sim, floodCard.id, 1, world);
  assert.equal(resFlood.ok, true);
  assert.ok(sim.provinces.EGY.waterScore > waterBeforeResolve + 5, "Reservoir flood solution must sharply recharge water reserves");
});

test("Treasury reflects building cashflows up & down immediately and tracks all 6 PESTEL live pillars without stalling small nations", async () => {
  const { rawWorld, countries, cities } = makeMiniWarWorld();
  countries.countries.EGY.base_power_mw = 9500;
  countries.countries.EGY.indicators["EG.ELC.ACCS.ZS"].value = 100;
  countries.countries.EGY.currency = "EGP";
  // Give SDN tiny $3.5B GDP to verify round4 prevents zero-quantization treasury stall
  countries.countries.SDN.total_gdp = 3.5e9;
  countries.countries.SDN.base_power_mw = 2000;
  countries.countries.SDN.indicators["EG.ELC.ACCS.ZS"].value = 95;

  const world = prepareWorld(structuredClone(rawWorld), countries, cities, null);
  const sim = createSimulation(world, countries, {
    fx_rates: { base: "USD", rates: { USD: 1.0, EGP: 50.0 } },
    weather_by_iso3: {
      EGY: { temp_c: 22.0, wind_ms: 8.0, precip_mm: 3.0, solar_kw: 0.8 },
    },
  }, "EGY", { speed: 1, liveCrisisShocks: true });

  const net0 = sim.lastBudget.netB;
  assert.equal(sim.provinces.EGY.pestel.factors.length, 6, "Province must expose all 6 PESTEL pillars");
  assert.ok(sim.lastBudget.pestelB > 0, `Positive climate PESTEL should give positive weekly fiscal impact, got ${sim.lastBudget.pestelB}`);

  // 1) Build positive-yield Factory Zone -> buildingB & netB must immediately jump cleanly and hold at Wk 1+
  const facRes = buildStructure(sim, world, 0, "factory_zone");
  assert.equal(facRes.ok, true);
  assert.ok(facRes.treasuryDelta >= 0.35, `Expected strong positive factory fiscal return, got ${facRes.treasuryDelta}`);
  const netAfterFactory = sim.lastBudget.netB;
  const bldAfterFactory = sim.lastBudget.buildingB;
  assert.ok(bldAfterFactory >= 0.35, `lastBudget.buildingB (${bldAfterFactory}) must reflect factory 1:1`);
  assert.ok(netAfterFactory >= net0 + bldAfterFactory - 0.02, "Immediate netB must include full factory fiscal delta");

  stepSimulation(sim, world, 1.0);
  assert.ok(sim.lastBudget.netB >= netAfterFactory - 0.03, `Wk 1 netB (${sim.lastBudget.netB}) must not collapse below post-build rate (${netAfterFactory})`);

  // 2) Build negative-upkeep structures (Command HQ + Desalination) -> buildingB & netB must visibly go DOWN
  const hqRes = buildStructure(sim, world, 0, "command_hq");
  const desalRes = buildStructure(sim, world, 0, "desalination");
  assert.equal(hqRes.ok, true);
  assert.equal(desalRes.ok, true);
  assert.ok(hqRes.treasuryDelta < 0, "Command HQ must charge negative weekly upkeep");
  assert.ok(desalRes.treasuryDelta < 0, "Desalination must charge negative weekly RO upkeep");
  assert.ok(sim.lastBudget.buildingB < bldAfterFactory, "Building upkeep structures must lower net building cashflow");

  // 3) Negative PESTEL live shock (FX crash + severe earthquake + conflict news) pulls pestelB negative & reduces treasury growth
  const treasBeforeSync = sim.nations.EGY.treasuryB;
  sim.crisisCooldowns = {};
  ingestLiveOverlay(sim, world, {
    weather_by_iso3: {
      EGY: { temp_c: 42.0, wind_ms: 19.0, precip_mm: 22.0, solar_kw: 0.2 },
    },
    fx_rates: { base: "USD", rates: { USD: 1.0, EGP: 58.0 } },
    hazards: [
      { id: "hz-neg-1", source: "USGS", title: "M 6.1 Quake near Nile Delta", category: "Earthquake", matched_iso3: "EGY", magnitude: 6.1 },
    ],
    news: [
      { id_hash: "rss-neg-war", title: "Red Sea shipping disruption & tariffs", outlet: "Reuters", matched_iso3: ["EGY"], topic: "conflict", severity: 4 },
    ],
  }, { queueInitialCrises: true });
  assert.equal(sim.nations.EGY.treasuryB, treasBeforeSync, "ingestLiveOverlay must not directly mutate treasuryB synchronously");
  assert.ok(sim.lastBudget.pestelB < 0, `Negative PESTEL shock must lower weekly PESTEL cashflow below 0, got ${sim.lastBudget.pestelB}`);

  // 4) Opportunity Crisis Card grants Treasury bonus when resolved
  sim.crisisCooldowns = {};
  ingestLiveOverlay(sim, world, {
    news: [
      { id_hash: "rss-pos-deal", title: "Egypt signs major solar trade investment deal", outlet: "Al Jazeera", matched_iso3: ["EGY"], topic: "trade", severity: 1 },
    ],
  }, { queueInitialCrises: true });
  const oppCard = sim.pendingCrises.find((c) => c.category === "opportunity" && c.iso3 === "EGY");
  assert.ok(oppCard, "Positive opportunity RSS news must create actionable Opportunity decision card");
  const treasBeforeOpp = sim.nations.EGY.treasuryB;
  const oppExec = resolveCrisis(sim, oppCard.id, 1, world); // Private-sector incentive (free + treasury boost)
  assert.equal(oppExec.ok, true);
  assert.ok(sim.nations.EGY.treasuryB > treasBeforeOpp, "Resolving economic opportunity must boost sovereign Treasury");

  // 5) Small $3.5B economy must still tick treasury up continuously (round4 anti-stall check)
  const smallSim = createSimulation(world, countries, null, "SDN", { speed: 1 });
  const sdnTreas0 = smallSim.nations.SDN.treasuryB;
  for (let i = 0; i < 4; i++) stepSimulation(smallSim, world, 1.0);
  assert.ok(smallSim.nations.SDN.treasuryB > sdnTreas0, `Tiny $3.5B economy treasury must keep growing (${sdnTreas0} -> ${smallSim.nations.SDN.treasuryB})`);
});
