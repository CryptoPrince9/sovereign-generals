/**
 * Realistic Command & Conquer: Generals Simulation Engine
 * Pure headless ES module (zero DOM/window globals).
 *
 * Subsystems:
 *  - Catalogs (Structures, Task Force Units, 3-Tier General Promotions)
 *  - Localized Provincial Grids & Finite Cross-Border Interconnectors
 *  - Logistics Supply BFS (cities, depot_ports, command_hqs, open sea lanes)
 *  - Hex-by-Hex Tactical Movement, Terrain/Weather Attrition & Combat
 *  - Active 8 Maritime Chokepoints (tolls & blockades)
 *  - 4-Path Unification (Referendum, Confederation, Stabilization, War/Ceasefire) & Secession
 *  - 89-Nation Autonomous AI & Multilateral Sanctions Coalitions
 *  - Live Telemetry Overlay Ingestion, Event Dedup & Crisis Decision Cards
 *  - Victory/Defeat, Endless Sandbox, Leadership Scorecard & Save/Load Hydration
 */

export const STRUCTURE_CATALOG = Object.freeze({
  solar_wind: Object.freeze({
    id: "solar_wind",
    name: "Solar & Wind Park",
    costB: 0.6,
    buildWeeks: 1,
    powerMw: 900,
    demandDeltaMw: 0,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: 0.08,
    capitalBoostB: 0.9,
    gdpGrowthBonus: 0.0002,
    scienceDelta: 0.4,
    forceCapDelta: 0,
    infraBoost: 8,
    description: "Clean energy (+900 MW) scaled by irradiance/wind. Exports surplus MW across grid ties.",
  }),
  power_plant: Object.freeze({
    id: "power_plant",
    name: "Combined-Cycle Power Plant",
    costB: 1.2,
    buildWeeks: 2,
    powerMw: 2600,
    demandDeltaMw: 0,
    interconnectorMw: 0,
    waterDelta: -1,
    treasuryDelta: 0.1,
    capitalBoostB: 2.0,
    gdpGrowthBonus: 0.0003,
    scienceDelta: 0.2,
    forceCapDelta: 0,
    infraBoost: 10,
    description: "Baseload +2,600 MW thermal/hydro station ending brownouts and fueling industry.",
  }),
  interconnector: Object.freeze({
    id: "interconnector",
    name: "Grid Interconnector",
    costB: 0.7,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 0,
    interconnectorMw: 2500,
    waterDelta: 0,
    treasuryDelta: 0.08,
    capitalBoostB: 1.3,
    gdpGrowthBonus: 0.0004,
    scienceDelta: 0.2,
    forceCapDelta: 0,
    infraBoost: 8,
    description: "+2,500 MW tie-line & +3.5% grid efficiency; sells surplus MW to deficit neighbors for FX cash.",
  }),
  factory_zone: Object.freeze({
    id: "factory_zone",
    name: "Industrial Factory Zone",
    costB: 1.3,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 450,
    interconnectorMw: 0,
    waterDelta: -2,
    treasuryDelta: 0.45,
    capitalBoostB: 3.8,
    gdpGrowthBonus: 0.0018,
    scienceDelta: 0.5,
    forceCapDelta: 0,
    infraBoost: 12,
    description: "Heavy manufacturing & export zone (+$3.8B GDP base, strong tax yield). Draws 450 MW; throttles in brownouts.",
  }),
  commercial_port: Object.freeze({
    id: "commercial_port",
    name: "Deepwater Commercial Port",
    costB: 1.1,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 90,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: 0.38,
    capitalBoostB: 2.8,
    gdpGrowthBonus: 0.0011,
    fxRelief: 1.8,
    scienceDelta: 0.2,
    forceCapDelta: 1,
    infraBoost: 14,
    description: "Maritime export terminal (+$2.8B GDP, customs duties, bolsters FX reserves & eases trade friction).",
  }),
  transport_hub: Object.freeze({
    id: "transport_hub",
    name: "Rail & Highway Corridor",
    costB: 0.95,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 110,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: 0.24,
    capitalBoostB: 2.2,
    gdpGrowthBonus: 0.001,
    scienceDelta: 0.3,
    forceCapDelta: 0,
    infraBoost: 18,
    description: "High-speed freight rail & highways (+18 Infra, +18% unit transit speed, +$2.2B GDP).",
  }),
  urban_district: Object.freeze({
    id: "urban_district",
    name: "Smart City & Housing District",
    costB: 1.0,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 220,
    interconnectorMw: 0,
    waterDelta: -2,
    treasuryDelta: 0.28,
    capitalBoostB: 2.5,
    popBoost: 350000,
    legitimacyBoost: 4,
    gdpGrowthBonus: 0.0009,
    scienceDelta: 0.9,
    forceCapDelta: 0,
    infraBoost: 11,
    description: "Modern urban core (+350K citizens, +$2.5B GDP base, +4% Legitimacy, 220 MW demand).",
  }),
  irrigated_farm: Object.freeze({
    id: "irrigated_farm",
    name: "Agro-Industrial Farm & Canal",
    costB: 0.75,
    buildWeeks: 1,
    powerMw: 0,
    demandDeltaMw: 60,
    interconnectorMw: 0,
    waterDelta: 8,
    treasuryDelta: 0.22,
    capitalBoostB: 1.8,
    inflationRelief: 0.16,
    gdpGrowthBonus: 0.0007,
    scienceDelta: 0.1,
    forceCapDelta: 0,
    infraBoost: 8,
    description: "Modernized agriculture (+8% Water security, tames food inflation, scaled by hex Agri/rivers).",
  }),
  desalination: Object.freeze({
    id: "desalination",
    name: "Desalination & Water Hub",
    costB: 0.9,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 120,
    interconnectorMw: 0,
    waterDelta: 14,
    treasuryDelta: -0.06,
    capitalBoostB: 1.4,
    gdpGrowthBonus: 0.0003,
    scienceDelta: 0.2,
    forceCapDelta: 0,
    infraBoost: 7,
    description: "Secures coastal/arid Water & Food (-$0.06B/wk RO upkeep at 120 MW load).",
  }),
  depot_port: Object.freeze({
    id: "depot_port",
    name: "Supply Depot & Logistics",
    costB: 0.8,
    buildWeeks: 1,
    powerMw: 0,
    demandDeltaMw: 40,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: -0.05,
    capitalBoostB: 1.2,
    gdpGrowthBonus: 0.0004,
    scienceDelta: 0.1,
    forceCapDelta: 1,
    infraBoost: 9,
    description: "Anchors military supply BFS across corridors (+1 Force Cap, -$0.05B/wk logistics upkeep).",
  }),
  tech_campus: Object.freeze({
    id: "tech_campus",
    name: "Tech Campus & University",
    costB: 1.1,
    buildWeeks: 3,
    powerMw: 0,
    demandDeltaMw: 60,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: 0.16,
    capitalBoostB: 2.4,
    gdpGrowthBonus: 0.0009,
    scienceDelta: 2.5,
    forceCapDelta: 0,
    infraBoost: 12,
    description: "Accelerates high-tech GDP growth, HDI gains, and Command Point generation.",
  }),
  command_hq: Object.freeze({
    id: "command_hq",
    name: "Regional Command HQ",
    costB: 1.4,
    buildWeeks: 2,
    powerMw: 0,
    demandDeltaMw: 80,
    interconnectorMw: 0,
    waterDelta: 0,
    treasuryDelta: -0.1,
    capitalBoostB: 1.0,
    scienceDelta: 0.4,
    forceCapDelta: 3,
    infraBoost: 10,
    description: "Expands force cap (+3) & regional military defense (-$0.10B/wk HQ upkeep).",
  }),
});

export const UNIT_CATALOG = Object.freeze({
  infantry: Object.freeze({
    id: "infantry",
    name: "Mechanized Infantry",
    costB: 0.45,
    speed: 1.0,
    strength: 24,
    supplyConsumption: 1.0,
    domain: "land",
    description: "Resilient line force with low mountain/forest attrition.",
  }),
  armor: Object.freeze({
    id: "armor",
    name: "Armored Column",
    costB: 0.85,
    speed: 1.45,
    strength: 42,
    supplyConsumption: 1.8,
    domain: "land",
    description: "High-shock breakthrough force; slowed by alpine peaks, rainforests, and rivers.",
  }),
  air_wing: Object.freeze({
    id: "air_wing",
    name: "Tactical Air Wing",
    costB: 1.25,
    speed: 2.5,
    strength: 38,
    supplyConsumption: 2.0,
    domain: "air",
    description: "Rapid long-range strike wing bypassing terrain bottlenecks.",
  }),
  naval_amphib: Object.freeze({
    id: "naval_amphib",
    name: "Naval Amphibious Group",
    costB: 0.95,
    speed: 1.5,
    strength: 34,
    supplyConsumption: 1.5,
    domain: "sea_amphib",
    description: "Projects force across sea lanes and coastal landings; gated by chokepoint blockades.",
  }),
});

export const PROMOTION_CATALOG = Object.freeze({
  grid_blitz: Object.freeze({
    id: "grid_blitz",
    tier: 1,
    costCp: 1,
    name: "Sovereign Grid Blitz",
    description: "+25% provincial power output across owned power infrastructure.",
  }),
  interconnector_pact: Object.freeze({
    id: "interconnector_pact",
    tier: 1,
    costCp: 1,
    name: "Cross-Border Interconnector Pact",
    description: "+50% interconnector MW capacity and +1.5/wk diplomatic affinity with neighbors.",
  }),
  fx_shield: Object.freeze({
    id: "fx_shield",
    tier: 2,
    costCp: 2,
    name: "FX Liquidity Shield",
    description: "Halves wartime/blockade FX stress and dampens inflation shocks.",
  }),
  humanitarian_airlift: Object.freeze({
    id: "humanitarian_airlift",
    tier: 2,
    costCp: 2,
    name: "Humanitarian Airlift",
    description: "Reduces provincial resistance (-3/wk), raises stability, and widens stabilization.",
  }),
  union_charter: Object.freeze({
    id: "union_charter",
    tier: 3,
    costCp: 3,
    name: "Popular Union Charter",
    description: "-15% affinity threshold for referendums/confederation and +2 legitimacy/wk.",
  }),
  precision_deterrence: Object.freeze({
    id: "precision_deterrence",
    tier: 3,
    costCp: 3,
    name: "Precision Deterrence",
    description: "+30% unit combat strength and -40% collateral hex infrastructure damage.",
  }),
});

const BIOME_MOVE_MULT = Object.freeze({
  ocean: 1.0,
  arid_desert: 0.78,
  semi_arid_steppe: 0.88,
  mediterranean: 1.0,
  savanna: 0.92,
  tropical_rainforest: 0.62,
  monsoon_forest: 0.78,
  temperate_grassland: 1.0,
  highland: 0.72,
  alpine: 0.55,
});

const PEGGED_CURRENCIES = new Set([
  "USD", "SAR", "AED", "QAR", "BHD", "OMR", "JOD", "BND",
  "XOF", "XAF", "BAM", "PAB", "BSD", "BBD", "BZD", "XCD",
  "AWG", "ANG", "CVE", "STN", "DJF", "ERN",
]);

const WORLD_TOPOLOGIES = new WeakMap();
const SIM_CHOKEPOINT_DEPS = new WeakMap();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

function getCountriesMap(worldState, countriesData) {
  return countriesData?.countries ?? countriesData ?? worldState?.countries ?? {};
}

function resolveHexIdx(worldState, hexIdOrIdx) {
  if (hexIdOrIdx === null || hexIdOrIdx === undefined) return -1;
  const byId = worldState?.grid?.byId;
  if (byId && byId.has(hexIdOrIdx)) return byId.get(hexIdOrIdx);
  if (typeof hexIdOrIdx === "number" && hexIdOrIdx >= 0 && hexIdOrIdx < (worldState?.hexes?.length ?? 0)) {
    return hexIdOrIdx;
  }
  return -1;
}

/**
 * Derive normalized macro, human-capital, agricultural, water, and trade capability multipliers
 * directly from a country's 15 World Bank indicators and demographic baseline.
 */
export function evaluateCountryCapabilities(country) {
  const ind = country?.indicators ?? {};
  const num = (code, fallback) => {
    const v = Number(ind[code]?.value);
    return Number.isFinite(v) ? v : fallback;
  };
  const gdp = Math.max(1e9, Number(country?.total_gdp ?? 20e9));
  const pop = Math.max(1e5, Number(country?.total_pop ?? 5e6));
  const gdpPcap = num("NY.GDP.PCAP.CD", gdp / pop);
  const inflationPct = num("FP.CPI.TOTL.ZG", 5.0);
  const tradePct = clamp(num("NE.TRD.GNFS.ZS", 65), 10, 260);
  const urbanPct = clamp(num("SP.URB.TOTL.IN.ZS", 55), 5, 100);
  const unempPct = clamp(num("SL.UEM.TOTL.ZS", 8.0), 0.5, 45);
  const literacyPct = clamp(num("SE.ADT.LITR.ZS", 78), 15, 100);
  const internetPct = clamp(num("IT.NET.USER.ZS", 58), 5, 100);
  const healthPct = clamp(num("SH.XPD.CHEX.GD.ZS", 5.0), 1, 20);
  const elecAccessPct = clamp(num("EG.ELC.ACCS.ZS", 85), 5, 100);
  const renewSharePct = clamp(num("EG.FEC.RNEW.ZS", 18), 0, 95);
  const arablePct = clamp(num("AG.LND.ARBL.ZS", 12), 0.2, 70);
  const waterStressPct = clamp(num("ER.H2O.FWST.ZS", 45), 1, 400);
  const milPct = clamp(num("MS.MIL.XPND.GD.ZS", 2.0), 0.1, 15);

  const techReadiness = round2(
    clamp(
      0.55 +
        (literacyPct / 100) * 0.32 +
        (internetPct / 100) * 0.34 +
        Math.min(0.42, Math.log10(Math.max(1000, gdpPcap) / 1000) * 0.24),
      0.68,
      1.62
    )
  );
  const industrialEfficiency = round2(
    clamp(
      0.68 +
        (techReadiness - 0.68) * 0.44 +
        Math.min(0.28, (tradePct / 100) * 0.22) +
        Math.min(0.14, (unempPct / 25) * 0.12),
      0.72,
      1.55
    )
  );
  const tradeMultiplier = round2(clamp(0.75 + (tradePct / 100) * 0.42, 0.78, 1.55));
  const agriPotential = round2(clamp(0.65 + (arablePct / 24) * 0.55, 0.65, 1.62));
  const healthResilience = round2(clamp(0.7 + (healthPct / 10) * 0.55, 0.75, 1.45));
  const desalinationNeed = round2(clamp(0.75 + (waterStressPct / 120) * 0.58, 0.75, 1.65));
  const laborHeadroomBonus = round2(clamp((unempPct - 4) * 0.14, 0, 2.5));

  return {
    gdpPcap: round1(gdpPcap),
    inflationPct: round1(inflationPct),
    tradePct: round1(tradePct),
    urbanPct: round1(urbanPct),
    unempPct: round1(unempPct),
    literacyPct: round1(literacyPct),
    internetPct: round1(internetPct),
    healthPct: round1(healthPct),
    elecAccessPct: round1(elecAccessPct),
    renewSharePct: round1(renewSharePct),
    arablePct: round1(arablePct),
    waterStressPct: round1(waterStressPct),
    milPct: round1(milPct),
    techReadiness,
    industrialEfficiency,
    tradeMultiplier,
    agriPotential,
    healthResilience,
    desalinationNeed,
    laborHeadroomBonus,
  };
}

function isHexCoastal(worldState, hexIdx) {
  if (!worldState?.grid || !worldState?.hexes?.[hexIdx]) return false;
  const h = worldState.hexes[hexIdx];
  if (h.water) return false;
  for (let d = 0; d < 6; d++) {
    const nb = worldState.grid.neighbour(hexIdx, d);
    if (nb >= 0 && worldState.hexes[nb]?.water) return true;
  }
  return false;
}

/**
 * Evaluate how suitable a country + hex site is for building `kind`, scaling real GDP,
 * recurring revenue, water/science returns, and displaying transparent site ratings in UI.
 */
export function evaluateBuildSite(simState, worldState, actorIso, hexIdx, kind) {
  const spec = STRUCTURE_CATALOG[kind];
  if (!spec) {
    return {
      mult: 1.0,
      tag: "Standard",
      tier: "curated",
      capitalBoostB: 0,
      treasuryDelta: 0,
      waterDelta: 0,
      scienceDelta: 0,
      popBoost: 0,
      legitimacyBoost: 0,
      forceCapDelta: 0,
      fxRelief: 0,
      gdpGrowthBonus: 0,
      isCoastal: false,
    };
  }

  const countries = getCountriesMap(worldState, null);
  const country = countries?.[actorIso] ?? {};
  const caps = evaluateCountryCapabilities(country);
  const prov = simState?.provinces?.[actorIso];
  const targetHexIdx =
    typeof hexIdx === "number" && hexIdx >= 0 && worldState?.hexes?.[hexIdx] && !worldState.hexes[hexIdx].water
      ? hexIdx
      : (prov?.capitalHexIdx ?? -1);
  const hx = targetHexIdx >= 0 ? worldState?.hexes?.[targetHexIdx] : null;
  const origIso = hx?.original_iso3 ?? actorIso;
  const targetCountry = countries?.[origIso] ?? country;
  const siteCaps = origIso === actorIso ? caps : evaluateCountryCapabilities(targetCountry);
  const liveW = simState?.weatherByIso3?.[origIso] ?? simState?.weatherByIso3?.[actorIso];

  const coastal = targetHexIdx >= 0 ? isHexCoastal(worldState, targetHexIdx) : false;
  const riverRank = Number(hx?.river_rank ?? 0);
  const agriScore = Number(hx?.agri_score ?? 45);
  const infraScore = Number(hx?.infra_score ?? 60);
  const elevM = Number(hx?.elev_m ?? 250);
  const hexSolar = Number(hx?.solar_kw ?? 5.5);
  const hexWind = Number(hx?.wind_ms ?? 4.5);
  const provHexCount = simState?.provinces?.[origIso]?.hexIndices?.length ?? 1;

  let mult = 1.0;
  let tag = "Balanced Fit";
  let tier = "curated";
  let extraWaterDelta = 0;
  let extraLegit = 0;
  let extraForceCap = 0;
  let extraSci = 0;

  if (kind === "solar_wind") {
    const resMult = clamp((hexSolar / 5.5) * 0.65 + (hexWind / 5.0) * 0.35, 0.72, 1.42);
    const liveWeatherMult = liveW ? getWeatherSolarWindMultiplier(liveW, hx) : 1.0;
    const expBonus = 1 + Math.min(0.12, (siteCaps.renewSharePct / 100) * 0.14);
    mult = clamp(resMult * (0.6 + 0.4 * liveWeatherMult) * expBonus, 0.72, 1.55);
    tag = mult >= 1.2 ? "High Solar/Wind Site" : mult <= 0.85 ? "Low Irradiance Zone" : "Moderate Renewables";
  } else if (kind === "power_plant") {
    const coolingMult = coastal || riverRank > 0 || siteCaps.waterStressPct < 80 ? 1.08 : 0.88;
    const indScale = clamp(0.82 + (siteCaps.industrialEfficiency - 0.7) * 0.4, 0.82, 1.32);
    mult = clamp(coolingMult * indScale, 0.8, 1.42);
    tag = !coastal && riverRank === 0 && siteCaps.waterStressPct >= 90
      ? "Dry Cooling Penalty"
      : coastal || riverRank > 0
        ? "Water-Cooled Baseload"
        : "Grid Baseload";
  } else if (kind === "interconnector") {
    const smartBonus = 0.88 + (siteCaps.internetPct / 100) * 0.22;
    mult = clamp(siteCaps.tradeMultiplier * 0.75 * smartBonus + 0.25, 0.85, 1.48);
    tag = siteCaps.tradePct >= 80 ? "High Trade Corridor" : "Grid Interconnect";
  } else if (kind === "factory_zone") {
    const infraFactor = clamp(0.8 + (infraScore / 100) * 0.38, 0.8, 1.2);
    const elecFactor = siteCaps.elecAccessPct >= 85 ? 1.05 : 0.86;
    mult = clamp(siteCaps.industrialEfficiency * infraFactor * elecFactor, 0.68, 1.58);
    extraLegit = Math.round(siteCaps.laborHeadroomBonus);
    tag = mult >= 1.2 ? "High-Yield Manufacturing" : mult <= 0.86 ? "Grid/Infra Constrained" : "Industrial Base";
  } else if (kind === "commercial_port") {
    const tradeScale = clamp(siteCaps.tradePct / 70, 0.82, 1.32);
    if (coastal) {
      mult = clamp(1.32 * tradeScale, 1.05, 1.65);
      extraForceCap = 1;
      tag = "Deepwater Coastal Hub";
    } else if (riverRank > 0) {
      mult = clamp(1.02 * tradeScale, 0.85, 1.35);
      tag = "River Trade Terminal";
    } else {
      mult = clamp(0.66 * tradeScale, 0.58, 0.92);
      tag = "Inland Dry Port (Non-Coastal)";
    }
  } else if (kind === "transport_hub") {
    const terrainNeed = hx?.biome === "alpine" || hx?.biome === "highland" || elevM >= 900 || provHexCount >= 10 ? 1.24 : 1.0;
    const urbanDemand = clamp(0.86 + (siteCaps.urbanPct / 100) * 0.3, 0.86, 1.22);
    mult = clamp(terrainNeed * urbanDemand, 0.84, 1.48);
    tag = terrainNeed > 1.1 ? "High-Value Corridor" : "Freight Logistics";
  } else if (kind === "urban_district") {
    const urbanHeadroom = clamp(0.84 + ((100 - siteCaps.urbanPct) / 60) * 0.36, 0.82, 1.34);
    const smartTech = 0.88 + (siteCaps.techReadiness - 0.7) * 0.45;
    mult = clamp(urbanHeadroom * smartTech, 0.78, 1.48);
    if (siteCaps.internetPct >= 72) extraSci = 0.3;
    tag = siteCaps.internetPct >= 75 ? "Smart Digital City" : siteCaps.urbanPct < 55 ? "Rapid Urbanization Boom" : "Urban Expansion";
  } else if (kind === "irrigated_farm") {
    const soilQuality = clamp((agriScore / 52) * 0.55 + (siteCaps.agriPotential) * 0.45, 0.62, 1.55);
    const riverBonus = riverRank >= 2 ? 1.22 : riverRank === 1 ? 1.12 : 0.95;
    const rainMod = liveW
      ? liveW.precip_mm >= 0.5 && liveW.precip_mm <= 12
        ? 1.14
        : liveW.temp_c >= 39 && riverRank === 0
          ? 0.82
          : 1.0
      : 1.0;
    mult = clamp(soilQuality * riverBonus * rainMod, 0.58, 1.65);
    tag = mult >= 1.25 ? "Fertile Basin/Delta" : mult <= 0.78 ? "Arid Marginal Soil" : "Irrigated Cropland";
  } else if (kind === "desalination") {
    const stressUrgency = siteCaps.waterStressPct >= 70 || (simState?.provinces?.[origIso]?.waterScore ?? 50) < 48 ? 1.25 : 0.82;
    const coastRO = coastal ? 1.18 : 0.82;
    mult = clamp(stressUrgency * coastRO, 0.68, 1.55);
    if (coastal && siteCaps.waterStressPct >= 65) extraWaterDelta = 4;
    tag = coastal && siteCaps.waterStressPct >= 65
      ? "Priority Coastal Desalination"
      : !coastal
        ? "Inland Brackish RO"
        : "Low Water Stress Region";
  } else if (kind === "tech_campus") {
    mult = clamp(siteCaps.techReadiness, 0.68, 1.62);
    tag = siteCaps.techReadiness >= 1.25
      ? "High-Skill R&D Ecosystem"
      : siteCaps.techReadiness <= 0.88
        ? "Foundational Literacy Push"
        : "Emerging Tech Cluster";
  } else if (kind === "depot_port" || kind === "command_hq") {
    const defenseScale = clamp(0.85 + (siteCaps.milPct / 6) * 0.35 + (coastal ? 0.12 : 0), 0.85, 1.42);
    mult = defenseScale;
    tag = coastal ? "Littoral Command Post" : "Interior Logistics Base";
  }

  mult = round2(mult);
  if (mult >= 1.2) tier = "live";
  else if (mult <= 0.8) tier = "imputed";

  const scaleVal = (v) => (v ? round2(v * mult) : 0);
  const rawFiscal = spec.treasuryDelta ?? 0;
  const scaledFiscal =
    rawFiscal >= 0
      ? round3(rawFiscal * mult)
      : round3(rawFiscal / clamp(mult, 0.78, 1.35));
  return {
    mult,
    tag,
    tier,
    isCoastal: coastal,
    capabilities: siteCaps,
    costB: spec.costB,
    demandDeltaMw: spec.demandDeltaMw ?? 0,
    capitalBoostB: scaleVal(spec.capitalBoostB),
    treasuryDelta: scaledFiscal,
    waterDelta: (spec.waterDelta ?? 0) + extraWaterDelta,
    scienceDelta: round2((spec.scienceDelta ?? 0) * (kind === "tech_campus" ? mult : (0.85 + 0.15 * mult)) + extraSci),
    popBoost: Math.round((spec.popBoost ?? 0) * (kind === "urban_district" ? mult : 1)),
    legitimacyBoost: (spec.legitimacyBoost ?? 0) + extraLegit,
    forceCapDelta: (spec.forceCapDelta ?? 0) + extraForceCap,
    fxRelief: round2((spec.fxRelief ?? 0) * mult),
    gdpGrowthBonus: (spec.gdpGrowthBonus ?? 0) * mult,
    powerMw: Math.round((spec.powerMw ?? 0) * (kind === "solar_wind" ? mult : 1)),
  };
}

function getTopology(worldState) {
  if (!worldState) return null;
  if (WORLD_TOPOLOGIES.has(worldState)) return WORLD_TOPOLOGIES.get(worldState);

  const hexes = worldState.hexes ?? [];
  const grid = worldState.grid;
  const seaLanes = worldState.seaLanes ?? [];
  const chokepoints = worldState.chokepoints ?? [];

  const hexIndicesByOrig = new Map();
  const landAdjProvs = new Map();
  const seaAdjProvs = new Map();
  const seaLanesByHex = new Map();
  const coastalLandByOrig = new Map();
  const capitalHexByOrig = new Map();
  const cityHexesSet = new Set();

  for (let i = 0; i < hexes.length; i++) {
    const h = hexes[i];
    const hasCity = Boolean(h.city_id) || Boolean(worldState.citiesByHex?.has(i));
    if (hasCity) cityHexesSet.add(i);

    if (h.water) continue;
    const orig = h.original_iso3 ?? h.owner_iso3;
    if (!orig) continue;

    if (!hexIndicesByOrig.has(orig)) hexIndicesByOrig.set(orig, []);
    hexIndicesByOrig.get(orig).push(i);

    if (!landAdjProvs.has(orig)) landAdjProvs.set(orig, new Set());
    if (!seaAdjProvs.has(orig)) seaAdjProvs.set(orig, []);

    const cityArr = worldState.citiesByHex?.get(i);
    if (h.strategic_tag === "capital" || cityArr?.some?.((c) => c.is_capital)) {
      if (!capitalHexByOrig.has(orig)) capitalHexByOrig.set(orig, i);
    }

    let touchesWater = false;
    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(i, d);
      if (nb < 0) continue;
      const nh = hexes[nb];
      if (nh.water) {
        touchesWater = true;
      } else {
        const nbOrig = nh.original_iso3 ?? nh.owner_iso3;
        if (nbOrig && nbOrig !== orig) {
          landAdjProvs.get(orig).add(nbOrig);
        }
      }
    }
    if (touchesWater) {
      if (!coastalLandByOrig.has(orig)) coastalLandByOrig.set(orig, []);
      coastalLandByOrig.get(orig).push(i);
    }
  }

  for (const [orig, list] of hexIndicesByOrig.entries()) {
    if (!capitalHexByOrig.has(orig) && list.length > 0) {
      const cityHit = list.find((idx) => cityHexesSet.has(idx));
      capitalHexByOrig.set(orig, cityHit ?? list[0]);
    }
  }

  const chokepointDependents = new Map();
  for (const cp of chokepoints) {
    chokepointDependents.set(cp.name, new Set());
  }

  const addLane = (fromIdx, toIdx, cpName) => {
    if (fromIdx < 0 || toIdx < 0) return;
    if (!seaLanesByHex.has(fromIdx)) seaLanesByHex.set(fromIdx, []);
    seaLanesByHex.get(fromIdx).push({ toIdx, chokepoint: cpName ?? null });
  };

  for (const lane of seaLanes) {
    const fromIdx = resolveHexIdx(worldState, lane.from_hex);
    const toIdx = resolveHexIdx(worldState, lane.to_hex);
    const cpName = lane.chokepoint ?? null;
    addLane(fromIdx, toIdx, cpName);
    addLane(toIdx, fromIdx, cpName);

    const a = lane.from_iso3 ?? hexes[fromIdx]?.original_iso3;
    const b = lane.to_iso3 ?? hexes[toIdx]?.original_iso3;
    if (a && b && a !== b) {
      if (!seaAdjProvs.has(a)) seaAdjProvs.set(a, []);
      if (!seaAdjProvs.has(b)) seaAdjProvs.set(b, []);
      seaAdjProvs.get(a).push({ peer: b, chokepoint: cpName });
      seaAdjProvs.get(b).push({ peer: a, chokepoint: cpName });
    }
    if (cpName) {
      if (!chokepointDependents.has(cpName)) chokepointDependents.set(cpName, new Set());
      if (a) chokepointDependents.get(cpName).add(a);
      if (b) chokepointDependents.get(cpName).add(b);
    }
  }

  // Regional basin dependencies for key strategic gates
  const basinExtras = {
    Hormuz: ["IRN", "OMN", "ARE", "QAT", "BHR", "KWT", "IRQ", "SAU", "PAK"],
    Suez: ["EGY", "SDN", "SAU", "JOR", "ISR", "PSE", "ERI", "DJI", "YEM"],
    BabElMandeb: ["DJI", "YEM", "ERI", "SOM", "SDN", "EGY", "SAU", "JOR"],
    Malacca: ["MYS", "SGP", "IDN", "MMR", "BRN"],
    Luzon: ["PHL", "BRN", "MYS", "IDN"],
    Gibraltar: ["MAR", "DZA", "TUN"],
    Bosphorus: ["TUR", "GRC"],
    Otranto: ["ALB", "GRC", "BIH"],
  };
  for (const [cpName, extras] of Object.entries(basinExtras)) {
    if (!chokepointDependents.has(cpName)) chokepointDependents.set(cpName, new Set());
    for (const iso of extras) {
      if (hexIndicesByOrig.has(iso)) chokepointDependents.get(cpName).add(iso);
    }
  }

  const topo = {
    hexIndicesByOrig,
    landAdjProvs,
    seaAdjProvs,
    seaLanesByHex,
    coastalLandByOrig,
    capitalHexByOrig,
    cityHexesSet,
    chokepointDependents,
  };
  WORLD_TOPOLOGIES.set(worldState, topo);
  return topo;
}

function getAllProvinceIsos(simState) {
  return Object.keys(simState.provinces);
}

function buildDiplomacyRow(simState, isoA, countries, isoList) {
  const docA = countries[isoA]?.doctrine_id;
  if (!simState.diplomacy[isoA]) simState.diplomacy[isoA] = {};
  const row = simState.diplomacy[isoA];
  for (const isoB of isoList) {
    if (isoA === isoB) continue;
    if (!row[isoB]) {
      const docB = countries[isoB]?.doctrine_id;
      const baseAff = docA && docB && docA === docB ? 58 : 44;
      row[isoB] = {
        affinity: baseAff,
        pact: "none",
        ceasefireWeeks: 0,
        warExhaustion: 0,
      };
    }
  }
}

function setSymmetricAffinity(simState, isoA, isoB, value) {
  if (!isoA || !isoB || isoA === isoB) return;
  const clamped = round1(clamp(value, 0, 100));
  if (simState.diplomacy[isoA]?.[isoB]) simState.diplomacy[isoA][isoB].affinity = clamped;
  if (simState.diplomacy[isoB]?.[isoA]) simState.diplomacy[isoB][isoA].affinity = clamped;
}

function adjustSymmetricAffinity(simState, isoA, isoB, delta) {
  if (!isoA || !isoB || isoA === isoB || !delta) return;
  const cur = simState.diplomacy[isoA]?.[isoB]?.affinity ?? simState.diplomacy[isoB]?.[isoA]?.affinity ?? 50;
  setSymmetricAffinity(simState, isoA, isoB, cur + delta);
}

function cacheChokepointDependents(simState, worldState) {
  const topo = getTopology(worldState);
  if (topo?.chokepointDependents) {
    SIM_CHOKEPOINT_DEPS.set(simState, topo.chokepointDependents);
  }
  return topo;
}

function isFriendlyPact(simState, isoA, isoB) {
  if (!isoA || !isoB) return false;
  if (isoA === isoB) return true;
  const pact = simState.diplomacy?.[isoA]?.[isoB]?.pact;
  return pact === "alliance" || pact === "confederation";
}

function isAtWar(simState, isoA, isoB) {
  if (!isoA || !isoB || isoA === isoB) return false;
  return (
    simState.diplomacy?.[isoA]?.[isoB]?.pact === "war" ||
    Boolean(simState.nations?.[isoA]?.atWarWith?.includes(isoB))
  );
}

function canChokepointPass(simState, cpName, unitOwnerIso) {
  if (!cpName) return true;
  const cp = simState.chokepoints?.[cpName];
  if (!cp || !cp.blockaded) return true;
  const blockader = cp.blockadedBy ?? cp.controllerIso3;
  if (!blockader) return true;
  return blockader === unitOwnerIso || isFriendlyPact(simState, unitOwnerIso, blockader);
}

function createNationState(iso3, country, doctrineId, capitalHexIdx, forceCapBonus = 0) {
  const gdp = Number(country?.total_gdp ?? 20e9);
  const gdpB = gdp / 1e9;
  const milPct = Number(country?.indicators?.["MS.MIL.XPND.GD.ZS"]?.value ?? 2.0);
  const inflation = Number(country?.indicators?.["FP.CPI.TOTL.ZG"]?.value ?? 4.5);
  const baseForceCap = clamp(Math.round(4 + Math.log10(Math.max(1e9, gdp)) * 1.4 + milPct * 0.6), 4, 24) + forceCapBonus;
  return {
    iso3,
    doctrineId: doctrineId ?? country?.doctrine_id ?? "nile_levant",
    capitalHexIdx,
    treasuryB: round2(Math.max(2.5, gdpB * 0.14)),
    fxStress: clamp(round1(Math.max(0, inflation - 3.5) * 0.6), 0, 35),
    inflationPct: round2(clamp(inflation, 0.5, 80)),
    initialInflationPct: round2(clamp(inflation, 0.5, 80)),
    commandPoints: 1,
    scienceProgress: 0,
    unlockedPowers: [],
    forceCap: baseForceCap,
    atWarWith: [],
    sanctionsAgainst: [],
    tradePenaltyPct: 0,
    warAnnexations: 0,
    fxRateDeltaPct: 0,
  };
}

/**
 * Initialize a full simulation state from worldState, countriesData, and liveOverlay.
 */
export function createSimulation(worldState, countriesData, liveOverlay, playerIso3 = "EGY", options = {}) {
  const countries = getCountriesMap(worldState, countriesData);
  const topo = getTopology(worldState);
  const opts = { liveCrisisShocks: true, ...options };

  const allIsos = [...new Set([...Object.keys(countries), ...(topo ? [...topo.hexIndicesByOrig.keys()] : [])])];
  const resolvedPlayer = allIsos.includes(playerIso3) ? playerIso3 : (allIsos[0] ?? "EGY");

  const provinces = {};
  const nations = {};
  const builtByHex = {};

  for (const iso of allIsos) {
    const c = countries[iso] ?? {};
    const hexIndices = topo?.hexIndicesByOrig.get(iso) ?? [];
    const capHex = topo?.capitalHexByOrig.get(iso) ?? hexIndices[0] ?? -1;

    const gdp = Number(c.total_gdp ?? 20e9);
    const pop = Number(c.total_pop ?? 5e6);
    const basePowerMw = Number(c.base_power_mw ?? Math.max(250, gdp / 1e7));
    const elecAccess = Number(c.indicators?.["EG.ELC.ACCS.ZS"]?.value ?? 85);
    // Access >= 90% starts with healthy surplus; < 70% starts near/below capacity
    const demandRatio = elecAccess >= 90 ? 0.86 : elecAccess >= 70 ? 0.96 : 1.08;
    const baseDemandMw = round1(Math.max(100, basePowerMw * demandRatio));
    const baseWater = Number(c.base_water_score ?? 50);
    const baseHdi = Number(c.base_hdi ?? 0.65);

    const stability = clamp(Math.round(45 + baseHdi * 45), 25, 92);
    const legitimacy = clamp(Math.round(48 + baseHdi * 42), 25, 92);
    const interconnectorCapMW = round1(Math.max(120, Math.min(600, baseDemandMw * 0.08)));

    // Determine initial sovereign owner from hexes (usually === iso)
    const ownerCounts = new Map();
    for (const idx of hexIndices) {
      const ow = worldState.ownerByHex?.[idx] ?? iso;
      ownerCounts.set(ow, (ownerCounts.get(ow) ?? 0) + 1);
      builtByHex[idx] = [];
    }
    let ownerIso3 = iso;
    let bestCount = -1;
    for (const [ow, cnt] of ownerCounts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        ownerIso3 = ow;
      }
    }

    const buildings = {};
    for (const idx of hexIndices) {
      buildings[idx] = [];
    }

    provinces[iso] = {
      iso3: iso,
      ownerIso3,
      integrationStage: ownerIso3 === iso ? "sovereign" : "occupied",
      gdp,
      initialGdp: gdp,
      pop,
      basePowerMw: round1(basePowerMw),
      baseDemandMw,
      powerMw: round1(basePowerMw),
      demandMw: baseDemandMw,
      localGeneratedMw: round1(basePowerMw),
      transferredMw: 0,
      exportedMw: 0,
      soldForeignMw: 0,
      powerExportRevB: 0,
      interconnectorCapMW,
      brownout: basePowerMw < baseDemandMw,
      waterScore: round1(baseWater),
      baseHdi,
      stability,
      legitimacy,
      resistance: ownerIso3 === iso ? 4 : 35,
      insurrectionTicks: 0,
      gdpFlow: round3(gdp / 1e9 / 52),
      structFiscalWk: 0,
      pestelEvents: [],
      _seenPestelHashes: [],
      pestel: null,
      liveEffects: null,
      scienceFlow: round2(1 + baseHdi * 2),
      buildings,
      hexIndices: [...hexIndices],
      capitalHexIdx: capHex,
      _lastPowerMw: round1(basePowerMw),
      _lastDemandMw: baseDemandMw,
    };
  }

  for (const iso of allIsos) {
    if (provinces[iso].ownerIso3 === iso && provinces[iso].hexIndices.length > 0) {
      nations[iso] = createNationState(iso, countries[iso], countries[iso]?.doctrine_id, provinces[iso].capitalHexIdx);
    }
  }

  const chokepoints = {};
  for (const cp of worldState?.chokepoints ?? []) {
    const cpId = cp.id ?? cp.name;
    const hexIdx = resolveHexIdx(worldState, cp.hex_id);
    const primaryController = (cp.controllers ?? []).find((c) => nations[c]) ?? cp.controllers?.[0] ?? null;
    const state = {
      id: cpId,
      name: cp.name,
      label: cp.label ?? cp.name,
      hexId: hexIdx,
      controllers: [...(cp.controllers ?? [])],
      controllerIso3: primaryController,
      blockaded: false,
      blockadedBy: null,
      tollBase: Number(cp.toll_base ?? 20),
      tollActive: true,
      tollRevenueB: round3((Number(cp.toll_base ?? 20) / 35) * 0.14),
    };
    chokepoints[cp.name] = state;
    chokepoints[cpId] = state;
  }

  const simState = {
    tickWeek: 0,
    speed: opts.speed ?? 1,
    tickAccumulator: 0,
    playerIso3: resolvedPlayer,
    originalPlayerIso3: resolvedPlayer,
    commanderName:
      typeof opts.commanderName === "string" && opts.commanderName.trim()
        ? opts.commanderName.trim().slice(0, 80)
        : "Commander",
    liveCrisisShocks: Boolean(opts.liveCrisisShocks),
    provinces,
    nations,
    unions: nations, // alias for world.js fallback compatibility
    builtByHex,
    contestedHexes: new Set(),
    warDamageByHex: {},
    diplomacy: {},
    chokepoints,
    units: [],
    nextUnitSeq: 1,
    activeHazards: [],
    newsFeed: [],
    pendingCrises: [],
    resolvedCrises: [],
    seenEventHashes: new Set(),
    crisisCooldowns: {},
    secessionEvents: [],
    peacefulUnions: 0,
    history: [],
    outcome: null,
    sandboxMode: false,
    bordersDirty: false,
    liveOverlay: null,
    weatherByIso3: {},
    fxRates: { base: "USD", rates: {} },
    initialFxRates: {},
    historySeries: [],
    lastBudget: {
      revenueB: 0,
      baseTaxB: 0,
      buildingB: 0,
      pestelB: 0,
      powerExportB: 0,
      tollB: 0,
      upkeepB: 0,
      warBurnB: 0,
      netB: 0,
      gdpFlowWk: 0,
      scienceWk: 0,
    },
    warStats: {},
    metrics: {
      playerInitialGdpB: round2((countries[resolvedPlayer]?.total_gdp ?? 20e9) / 1e9),
      playerBaseHdi: Number(countries[resolvedPlayer]?.base_hdi ?? 0.65),
      gridProvinceWeeks: 0,
      brownoutProvinceWeeks: 0,
      warsDeclared: 0,
      warCaptures: 0,
    },
  };

  for (const iso of allIsos) {
    buildDiplomacyRow(simState, iso, countries, allIsos);
  }

  // Initial sync of live weather/FX/hazards: seed active PESTEL signals without mutating Treasury;
  // only queue initial crisis decision popups when explicitly requested (e.g. campaign start in UI).
  if (liveOverlay) {
    const savedShockFlag = simState.liveCrisisShocks;
    simState.liveCrisisShocks = false;
    ingestLiveOverlay(simState, worldState, liveOverlay, {
      queueInitialCrises: Boolean(opts.queueInitialCrises),
      seedPestelEvents: true,
    });
    simState.liveCrisisShocks = savedShockFlag;
  }

  // Initial power, chokepoint, PESTEL, and baseline budget snapshot
  cacheChokepointDependents(simState, worldState);
  updatePowerGrids(simState, worldState, false);
  updateChokepoints(simState, worldState, false);
  for (const prov of Object.values(simState.provinces)) {
    syncProvinceEconomyMetrics(simState, worldState, prov);
  }
  recordPlayerEconomySnapshot(simState, worldState, false);

  return simState;
}

function getWeatherSolarWindMultiplier(liveW, hex) {
  if (!liveW) return 1.0;
  // Open-Meteo solar_kw can be 0.0 at night; keep realistic daytime solar park floor >= 0.85x
  const liveSolar = Number(liveW.solar_kw ?? 0.5);
  const solarRatio = clamp(0.88 + liveSolar * 0.35, 0.85, 1.25);
  const hexWind = Math.max(2.0, Number(hex?.wind_ms ?? 4.5));
  const liveWind = Number(liveW.wind_ms ?? hexWind);
  const windRatio = clamp(0.85 + (liveWind / hexWind) * 0.22, 0.85, 1.25);
  return clamp(solarRatio * 0.65 + windRatio * 0.35, 0.85, 1.25);
}

function hasUnlock(nation, powerId) {
  return Boolean(nation?.unlockedPowers?.includes(powerId));
}

function updatePowerGrids(simState, worldState, recordStats = true) {
  const topo = getTopology(worldState);
  const hexes = worldState?.hexes ?? [];
  const countries = worldState?.countries ?? {};

  // Step 1: Compute local generation & demand per province
  for (const prov of Object.values(simState.provinces)) {
    const ownerNation = simState.nations[prov.ownerIso3];
    const gridBlitzMult = hasUnlock(ownerNation, "grid_blitz") ? 1.25 : 1.0;
    const liveW = simState.weatherByIso3?.[prov.iso3];
    const renewShare = clamp(Number(countries[prov.iso3]?.indicators?.["EG.FEC.RNEW.ZS"]?.value ?? 18) / 100, 0.05, 0.75);

    let builtGenMw = 0;
    let builtDemandMw = 0;
    let interconnectorCount = 0;
    let damagedHexCount = 0;

    for (const idx of prov.hexIndices) {
      const h = hexes[idx];
      const blds = simState.builtByHex[idx] ?? [];
      if ((simState.warDamageByHex[idx] ?? 0) > 0) damagedHexCount++;

      for (const kind of blds) {
        const spec = STRUCTURE_CATALOG[kind];
        if (!spec) continue;
        if (kind === "interconnector") interconnectorCount += 1;
        if (kind === "solar_wind") {
          const hexSolar = Number(h?.solar_kw ?? 5.5);
          const hexWind = Number(h?.wind_ms ?? 4.5);
          const siteQuality = clamp((hexSolar / 5.5) * 0.7 + (hexWind / 5.0) * 0.3, 0.75, 1.35);
          const weatherMult = getWeatherSolarWindMultiplier(liveW, h);
          builtGenMw += spec.powerMw * siteQuality * weatherMult * gridBlitzMult;
        } else {
          builtGenMw += spec.powerMw * gridBlitzMult;
        }
        builtDemandMw += spec.demandDeltaMw;
      }
    }

    // Apply subtle renewable weather modulation + built interconnector grid-loss optimization (+3.5% per tie up to +14%)
    const baseWeatherMult = liveW ? 1 + renewShare * (getWeatherSolarWindMultiplier(liveW, hexes[prov.capitalHexIdx]) - 1) * 0.25 : 1.0;
    const climateLoadMult = liveW
      ? (liveW.temp_c >= 38 ? 1.07 : liveW.temp_c <= -4 ? 1.06 : (liveW.temp_c >= 16 && liveW.temp_c <= 26 ? 0.97 : 1.0))
      : 1.0;
    const warDmgFrac = prov.hexIndices.length > 0 ? damagedHexCount / prov.hexIndices.length : 0;
    const infraIntegrity = clamp(1 - warDmgFrac * 0.35, 0.55, 1.0);
    const interconnectorEffMult = 1 + Math.min(0.14, interconnectorCount * 0.035);
    const baseEffMult = Math.max(0.1, baseWeatherMult * infraIntegrity * interconnectorEffMult);

    // Respect manual test/external overrides on powerMw / demandMw
    if (prov._lastPowerMw !== undefined && Math.abs(prov.powerMw - prov._lastPowerMw) > 1e-4) {
      const delta = prov.powerMw - prov._lastPowerMw;
      prov.basePowerMw = Math.max(0, prov.basePowerMw + delta / baseEffMult);
    }
    if (prov._lastDemandMw !== undefined && Math.abs(prov.demandMw - prov._lastDemandMw) > 1e-4) {
      const delta = prov.demandMw - prov._lastDemandMw;
      prov.baseDemandMw = Math.max(10, prov.baseDemandMw + delta / climateLoadMult);
    }

    const localGen = round1(prov.basePowerMw * baseEffMult + builtGenMw);
    const localDemand = round1(prov.baseDemandMw * climateLoadMult + builtDemandMw);

    prov.localGeneratedMw = localGen;
    prov.demandMw = localDemand;
    prov.transferredMw = 0;
    prov.exportedMw = 0;
    prov.soldForeignMw = 0;
    prov.powerExportRevB = 0;
    prov._interconnectorCount = interconnectorCount;
  }

  // Step 2A: Priority internal transfers between directly connected provinces of the SAME sovereign
  const provList = Object.values(simState.provinces);
  const getNeighborProvIsos = (prov, actorIso) => {
    const neighborIsos = new Set();
    for (const peer of topo?.landAdjProvs.get(prov.iso3) ?? []) {
      neighborIsos.add(peer);
    }
    for (const edge of topo?.seaAdjProvs.get(prov.iso3) ?? []) {
      if (canChokepointPass(simState, edge.chokepoint, actorIso)) {
        neighborIsos.add(edge.peer);
      }
    }
    return neighborIsos;
  };

  for (const provB of provList) {
    const deficit = provB.demandMw - provB.localGeneratedMw;
    if (deficit <= 0) continue;

    const ownerIso = provB.ownerIso3;
    const ownerNation = simState.nations[ownerIso];
    const pactMult = hasUnlock(ownerNation, "interconnector_pact") ? 1.5 : 1.0;
    const maxCapB = Math.max(0, provB.interconnectorCapMW * pactMult);
    if (maxCapB <= 0) continue;

    const neighborIsos = getNeighborProvIsos(provB, ownerIso);
    let needed = Math.min(deficit, maxCapB);
    for (const peerIso of neighborIsos) {
      if (needed <= 0) break;
      const provA = simState.provinces[peerIso];
      if (!provA || provA.ownerIso3 !== ownerIso) continue;
      const availSurplus = provA.localGeneratedMw - provA.exportedMw - provA.demandMw;
      if (availSurplus <= 0) continue;
      const transfer = round1(Math.min(needed, availSurplus));
      if (transfer > 0) {
        provA.exportedMw = round1(provA.exportedMw + transfer);
        provB.transferredMw = round1(provB.transferredMw + transfer);
        needed = round1(needed - transfer);
      }
    }
  }

  // Step 2B: Cross-border commercial electricity sales between non-hostile interconnected sovereigns
  for (const provA of provList) {
    const exporterNat = simState.nations[provA.ownerIso3];
    const availSurplus = provA.localGeneratedMw - provA.exportedMw - provA.demandMw;
    if (availSurplus <= 25) continue;

    const pactMult = hasUnlock(exporterNat, "interconnector_pact") ? 1.5 : 1.0;
    const maxExportCap = Math.max(0, provA.interconnectorCapMW * pactMult - provA.exportedMw);
    if (maxExportCap <= 0) continue;

    const neighborIsos = getNeighborProvIsos(provA, provA.ownerIso3);
    for (const peerIso of neighborIsos) {
      const remSurplus = provA.localGeneratedMw - provA.exportedMw - provA.demandMw;
      if (remSurplus <= 10 || provA.exportedMw >= provA.interconnectorCapMW * pactMult) break;

      const provB = simState.provinces[peerIso];
      if (!provB || provB.ownerIso3 === provA.ownerIso3) continue;
      if (isAtWar(simState, provA.ownerIso3, provB.ownerIso3)) continue;

      const buyerDeficit = provB.demandMw - (provB.localGeneratedMw + provB.transferredMw);
      if (buyerDeficit <= 10) continue;

      const rel = simState.diplomacy?.[provA.ownerIso3]?.[provB.ownerIso3];
      const pactAllows = rel && ["trade", "alliance", "confederation"].includes(rel.pact);
      const gridBuilt = (provA._interconnectorCount ?? 0) > 0 || (provB._interconnectorCount ?? 0) > 0 || hasUnlock(exporterNat, "interconnector_pact");
      if (!gridBuilt && !pactAllows) continue;

      const buyerCapRemaining = Math.max(0, provB.interconnectorCapMW - provB.transferredMw);
      const capBound = Math.min(provA.interconnectorCapMW * pactMult - provA.exportedMw, buyerCapRemaining);
      const saleMw = round1(Math.min(remSurplus * 0.8, buyerDeficit, capBound));
      if (saleMw > 0) {
        provA.exportedMw = round1(provA.exportedMw + saleMw);
        provA.soldForeignMw = round1((provA.soldForeignMw ?? 0) + saleMw);
        provB.transferredMw = round1(provB.transferredMw + saleMw);
      }
    }
  }

  // Step 3: Finalize powerMw, brownout flags, and export earnings
  for (const prov of provList) {
    const soldMw = prov.soldForeignMw ?? 0;
    const docMult = simState.nations[prov.ownerIso3]?.doctrineId === "gulf_energy" ? 1.25 : 1.0;
    prov.powerExportRevB = round3((soldMw / 1000) * 0.24 * docMult);
    prov.powerMw = round1(Math.max(0, prov.localGeneratedMw + prov.transferredMw - prov.exportedMw));
    prov.brownout = prov.powerMw + 1e-4 < prov.demandMw;
    prov._lastPowerMw = prov.powerMw;
    prov._lastDemandMw = prov.demandMw;

    if (recordStats && prov.ownerIso3 === simState.playerIso3) {
      simState.metrics.gridProvinceWeeks += 1;
      if (prov.brownout) simState.metrics.brownoutProvinceWeeks += 1;
    }
  }
}

function updateChokepoints(simState, worldState, applyShocks = true) {
  const topo = worldState ? cacheChokepointDependents(simState, worldState) : null;
  const chokepointDependents = topo?.chokepointDependents ?? SIM_CHOKEPOINT_DEPS.get(simState);
  const penaltyAccum = new Map();
  const fxAccum = new Map();

  const seenCp = new Set();
  for (const cp of Object.values(simState.chokepoints)) {
    if (seenCp.has(cp)) continue;
    seenCp.add(cp);

    // Update current controller based on ownership of controller provinces
    for (const cIso of cp.controllers) {
      const owner = simState.provinces[cIso]?.ownerIso3;
      if (owner && simState.nations[owner]) {
        cp.controllerIso3 = owner;
        break;
      }
    }

    if (cp.blockaded) {
      cp.tollActive = false;
      cp.tollRevenueB = 0;
      const dependents = chokepointDependents?.get(cp.name) ?? new Set();
      for (const depOrig of dependents) {
        const depOwner = simState.provinces[depOrig]?.ownerIso3 ?? depOrig;
        if (!simState.nations[depOwner]) continue;
        // Dependent nations (especially non-blockading or trade-reliant states) take trade & FX stress
        const mult = depOwner === cp.blockadedBy ? 0.45 : 1.0;
        penaltyAccum.set(depOwner, (penaltyAccum.get(depOwner) ?? 0) + 16 * mult);
        fxAccum.set(depOwner, (fxAccum.get(depOwner) ?? 0) + 2.8 * mult);
      }
    } else {
      cp.tollActive = true;
      const ownerNat = simState.nations[cp.controllerIso3];
      const docBonus = ownerNat?.doctrineId === "nile_levant" || ownerNat?.doctrineId === "horn_indian_ocean" ? 1.15 : 1.0;
      cp.tollRevenueB = round3((cp.tollBase / 35) * 0.14 * docBonus);
      if (applyShocks && ownerNat) {
        ownerNat.treasuryB = round4(ownerNat.treasuryB + cp.tollRevenueB);
      }
    }
  }

  for (const [iso, nat] of Object.entries(simState.nations)) {
    const sanctionCount = Object.values(simState.nations).filter((n) => n.sanctionsAgainst.includes(iso)).length;
    const warPenalty = nat.atWarWith.length * 6;
    const blockadePenalty = penaltyAccum.get(iso) ?? 0;
    const sanctionPenalty = Math.min(45, sanctionCount * 4.5);
    nat.tradePenaltyPct = round1(clamp(blockadePenalty + sanctionPenalty + warPenalty, 0, 75));

    if (applyShocks) {
      const fxShieldMult = hasUnlock(nat, "fx_shield") ? 0.5 : 1.0;
      const fxAdd = (fxAccum.get(iso) ?? 0) * fxShieldMult;
      if (fxAdd > 0) {
        nat.fxStress = round1(clamp(nat.fxStress + fxAdd, 0, 100));
        nat.inflationPct = round2(clamp(nat.inflationPct + fxAdd * 0.15, 0.5, 120));
      }
    }
  }
}

function relocateOrPruneUnitsAfterSecession(simState, worldState, secededIso, secededHexSet) {
  const hexes = worldState?.hexes ?? [];
  const kept = [];

  for (const u of simState.units) {
    if (!simState.nations[u.ownerIso3]) continue;
    if (!secededHexSet.has(u.hexIdx)) {
      kept.push(u);
      continue;
    }

    // Unit belonged to former occupier standing inside newly seceded province -> displace to nearest friendly hex
    if (u.ownerIso3 !== secededIso) {
      let bestHex = -1;
      let bestDist = Infinity;
      for (let i = 0; i < hexes.length; i++) {
        if (hexes[i].water) continue;
        if (worldState.ownerByHex[i] === u.ownerIso3) {
          const d = worldState.grid.distance(u.hexIdx, i);
          if (d < bestDist) {
            bestDist = d;
            bestHex = i;
          }
        }
      }
      if (bestHex >= 0) {
        u.hexIdx = bestHex;
        u.targetHexIdx = bestHex;
        u.progress = 0;
        u.pathQueue = [];
        kept.push(u);
      }
      // If no friendly hex remains, unit is cleanly disbanded (zero orphans)
    }
  }
  simState.units = kept;
}

function reinstateSecededProvince(simState, worldState, prov) {
  const prevOwner = prov.ownerIso3;
  const iso = prov.iso3;
  const countries = worldState?.countries ?? {};
  const secededSet = new Set(prov.hexIndices);

  for (const idx of prov.hexIndices) {
    worldState.ownerByHex[idx] = iso;
    simState.contestedHexes.delete(idx);
    // Sync builtByHex cleanly with province buildings
    if (!prov.buildings[idx]) prov.buildings[idx] = [];
    simState.builtByHex[idx] = prov.buildings[idx];
  }

  prov.ownerIso3 = iso;
  prov.integrationStage = "sovereign";
  prov.stability = 54;
  prov.legitimacy = 55;
  prov.resistance = 12;
  prov.insurrectionTicks = 0;

  let forceBonus = 0;
  for (const idx of prov.hexIndices) {
    for (const kind of simState.builtByHex[idx] ?? []) {
      forceBonus += STRUCTURE_CATALOG[kind]?.forceCapDelta ?? 0;
    }
  }
  simState.nations[iso] = createNationState(iso, countries[iso], countries[iso]?.doctrine_id, prov.capitalHexIdx, forceBonus);

  // Restore diplomatic rows and enact brief post-secession ceasefire so state stabilizes cleanly
  const allIsos = getAllProvinceIsos(simState);
  buildDiplomacyRow(simState, iso, countries, allIsos);
  for (const other of allIsos) {
    if (other === iso) continue;
    if (!simState.diplomacy[other]) simState.diplomacy[other] = {};
    if (!simState.diplomacy[other][iso]) {
      simState.diplomacy[other][iso] = { affinity: 44, pact: "none", ceasefireWeeks: 0, warExhaustion: 0 };
    }
  }
  if (prevOwner && simState.diplomacy[iso]?.[prevOwner]) {
    simState.diplomacy[iso][prevOwner] = { affinity: 18, pact: "ceasefire", ceasefireWeeks: 8, warExhaustion: 0 };
    simState.diplomacy[prevOwner][iso] = { affinity: 18, pact: "ceasefire", ceasefireWeeks: 8, warExhaustion: 0 };
    if (simState.nations[prevOwner]) {
      simState.nations[prevOwner].atWarWith = simState.nations[prevOwner].atWarWith.filter((w) => w !== iso);
    }
  }

  relocateOrPruneUnitsAfterSecession(simState, worldState, iso, secededSet);

  simState.secessionEvents.push({
    tickWeek: simState.tickWeek,
    iso3: iso,
    fromOwner: prevOwner,
    hexCount: prov.hexIndices.length,
  });
  simState.history.push({
    tickWeek: simState.tickWeek,
    type: "secession",
    iso3: iso,
    fromOwner: prevOwner,
    summary: `${countries[iso]?.name ?? iso} seceded from ${prevOwner} and reinstated sovereignty.`,
  });

  worldState?.recolorWorld?.(worldState.ownerByHex);
  simState.bordersDirty = true;
}

export function classifyPestelFactor(category, title = "", topic = "", source = "") {
  const txt = `${title ?? ""} ${topic ?? ""} ${source ?? ""}`.toLowerCase();
  if (category === "conflict") return { key: "P", name: "Political" };
  if (category === "economic_fx") return { key: "E", name: "Economic" };
  if (category === "humanitarian") return { key: "S", name: "Social" };
  if (category === "energy_grid") return { key: "T", name: "Technological" };
  if (category === "earthquake" || category === "wildfire_drought" || category === "flood_storm") {
    return { key: "Env", name: "Environmental" };
  }
  if (/(treaty|pact|alliance|ceasefire|peace|diplomat|election|summit|سلام|اتفاق|تحالف)/i.test(txt)) {
    return { key: "P", name: "Political" };
  }
  if (/(law|tariff|regulation|customs|canal|strait|compliance|قانون|رسوم|جمارك)/i.test(txt)) {
    return { key: "L", name: "Legal" };
  }
  if (/(solar|wind|renewable|ai|tech|digital|semiconductor|grid|chip|reactor|طاقة شمسية|تكنولوجيا|ذكاء)/i.test(txt)) {
    return { key: "T", name: "Technological" };
  }
  if (/(health|education|jobs|labor|housing|hospital|food|صحة|تعليم|وظائف)/i.test(txt)) {
    return { key: "S", name: "Social" };
  }
  return { key: "E", name: "Economic" };
}

function getNationTollMap(simState) {
  const tollsByIso = new Map();
  const seen = new Set();
  for (const cp of Object.values(simState?.chokepoints ?? {})) {
    if (!cp || seen.has(cp)) continue;
    seen.add(cp);
    if (!cp.blockaded && cp.tollActive !== false && cp.controllerIso3 && (cp.tollRevenueB ?? 0) > 0) {
      tollsByIso.set(cp.controllerIso3, (tollsByIso.get(cp.controllerIso3) ?? 0) + Number(cp.tollRevenueB ?? 0));
    }
  }
  return tollsByIso;
}

function computeProvinceEconomyMetrics(simState, worldState, prov) {
  const hexes = worldState?.hexes ?? [];
  const countries = getCountriesMap(worldState, null);
  const ownerNat = simState.nations?.[prov.ownerIso3];
  const isAnnexed = prov.ownerIso3 !== prov.iso3;
  const caps = evaluateCountryCapabilities(countries[prov.iso3]);

  let structPositiveBase = 0;
  let structPositiveIndustrial = 0;
  let structUpkeep = 0;
  let structScience = 0;
  let structGrowthBonus = 0;
  let structInflRelief = 0;
  let structFxRelief = 0;
  let desalCount = 0;
  let farmCount = 0;
  let portCount = 0;
  let techCount = 0;
  let jobInfraCount = 0;
  let riverSum = 0;

  for (const idx of prov.hexIndices ?? []) {
    const hx = hexes[idx];
    riverSum += hx?.river_rank ?? 0;
    for (const kind of simState.builtByHex?.[idx] ?? []) {
      const spec = STRUCTURE_CATALOG[kind];
      if (!spec) continue;
      const site = evaluateBuildSite(simState, worldState, prov.iso3, idx, kind);
      const tDelta = site.treasuryDelta ?? 0;
      if (tDelta < 0) {
        structUpkeep += tDelta;
      } else if (
        kind === "factory_zone" ||
        kind === "commercial_port" ||
        kind === "transport_hub" ||
        kind === "urban_district"
      ) {
        structPositiveIndustrial += tDelta;
      } else {
        structPositiveBase += tDelta;
      }
      structScience += site.scienceDelta;
      structGrowthBonus += site.gdpGrowthBonus ?? 0;
      structInflRelief += (spec.inflationRelief ?? 0) * site.mult;
      structFxRelief += site.fxRelief ?? 0;
      if (kind === "desalination") desalCount += site.mult >= 1.15 ? 1.25 : 0.9;
      if (kind === "irrigated_farm") {
        farmCount += site.mult >= 1.1 ? 1.2 : 0.85;
        jobInfraCount += 1;
      }
      if (kind === "commercial_port") {
        portCount += site.isCoastal ? 1.25 : 0.7;
        jobInfraCount += 1;
      }
      if (kind === "factory_zone") jobInfraCount += 1;
      if (kind === "tech_campus") techCount += 1;
    }
  }

  // Live Open-Meteo + real country capability effects
  const liveW = simState.weatherByIso3?.[prov.iso3];
  const effectTags = [];
  let liveWaterMod = 0;
  let liveStabMod = 0;
  let liveGdpWeatherMult = 1.0;
  let liveInflBias = 0;

  const gdpB = Math.max(1, (prov.gdp ?? 20e9) / 1e9);
  const ecoScale = clamp(Math.sqrt(gdpB / 40), 0.25, 2.8);

  let polWk = 0;
  let econWk = 0;
  let socWk = 0;
  let techWk = 0;
  let envWk = 0;
  let legalWk = 0;
  const drivers = { P: [], E: [], S: [], T: [], Env: [], L: [] };

  // Diplomatic Allies vs Active Wars (Political)
  const allyCount = Object.values(simState.diplomacy?.[prov.ownerIso3] ?? {}).filter(
    (rel) => rel && (rel.pact === "alliance" || rel.pact === "confederation" || rel.pact === "trade")
  ).length;
  if (allyCount > 0) {
    polWk += Math.min(0.06, allyCount * 0.015) * ecoScale;
    drivers.P.push(`${allyCount} Active Pacts`);
  }
  const warCount = ownerNat?.atWarWith?.length ?? 0;
  if (warCount > 0) {
    polWk -= 0.06 * warCount * ecoScale;
    drivers.P.push(`${warCount} Active War${warCount > 1 ? "s" : ""}`);
  }

  if (liveW) {
    const tempC = Number(liveW.temp_c ?? 24);
    const precipMm = Number(liveW.precip_mm ?? 0);
    const windMs = Number(liveW.wind_ms ?? 4);
    const solarKw = Number(liveW.solar_kw ?? 0.5);

    if (solarKw >= 0.68 || (windMs >= 6.0 && windMs <= 16.0)) {
      liveStabMod += 0.1;
      envWk += 0.03 * ecoScale;
      techWk += 0.02 * ecoScale;
      drivers.Env.push("Clean Energy Surge");
      if (caps.renewSharePct >= 15) liveInflBias -= 0.04;
      effectTags.push({ label: "Clean Energy Weather Surge", mood: "positive" });
    }
    if (tempC >= 14 && tempC <= 29 && precipMm >= 0.5 && precipMm <= 10.0) {
      liveWaterMod += 0.55;
      liveStabMod += 0.15;
      liveGdpWeatherMult += 0.03;
      liveInflBias -= 0.04;
      envWk += 0.05 * ecoScale;
      drivers.Env.push("Optimal Rain & Harvest");
      effectTags.push({ label: "Optimal Rain & Climate (+Agri/H2O)", mood: "positive" });
    } else if (tempC >= 38) {
      const stressFactor = caps.waterStressPct >= 80 ? 1.3 : 1.0;
      liveWaterMod -= 0.45 * stressFactor;
      liveStabMod -= 0.22 / caps.healthResilience;
      liveInflBias += 0.07;
      envWk -= 0.06 * stressFactor * ecoScale;
      drivers.Env.push(`Heatwave (${Math.round(tempC)}°C)`);
      effectTags.push({ label: "Heatwave Cooling & Drought Stress", mood: "negative" });
    }
    if (precipMm >= 14.0 || windMs >= 17.0) {
      liveWaterMod += 0.35;
      liveStabMod -= 0.24 / caps.healthResilience;
      liveGdpWeatherMult -= 0.03;
      envWk -= 0.07 * ecoScale;
      drivers.Env.push("Storm / Flood Disruption");
      effectTags.push({ label: "Severe Storm / Flood Disruption", mood: "negative" });
    }
  }

  if (caps.healthPct >= 6.5) {
    liveStabMod += 0.14;
    socWk += 0.04 * ecoScale;
    drivers.S.push(`Health ${caps.healthPct}% GDP`);
    effectTags.push({ label: "Strong Health Resilience", mood: "positive" });
  }
  if (caps.waterStressPct >= 100 && prov.waterScore < 42) {
    liveWaterMod -= 0.18;
    liveStabMod -= 0.1;
    envWk -= 0.03 * ecoScale;
    drivers.Env.push("Freshwater Stress");
    effectTags.push({ label: "Acute Freshwater Stress", mood: "negative" });
  }

  const fxDeltaPct = Number(ownerNat?.fxRateDeltaPct ?? 0);
  if (fxDeltaPct <= -1.0) {
    liveInflBias -= 0.06;
    econWk += 0.05 * ecoScale;
    drivers.E.push(`FX +${Math.abs(fxDeltaPct).toFixed(1)}% Stronger`);
    effectTags.push({ label: "Appreciating FX Lowers Import CPI", mood: "positive" });
  } else if (fxDeltaPct >= 3.0) {
    liveInflBias += 0.08;
    econWk -= 0.07 * ecoScale;
    drivers.E.push(`FX -${fxDeltaPct.toFixed(1)}% Slide`);
    effectTags.push({ label: "FX Depreciation Import Inflation", mood: "negative" });
  }

  if (caps.unempPct >= 14 && jobInfraCount === 0 && (prov.brownout || warCount > 0)) {
    liveStabMod -= 0.14;
    socWk -= 0.05 * ecoScale;
    drivers.S.push(`Job Strain (${caps.unempPct}% Unemp)`);
    effectTags.push({ label: "Youth Unemployment Tension", mood: "negative" });
  } else if (caps.unempPct >= 8 && jobInfraCount > 0) {
    liveStabMod += 0.12;
    socWk += 0.04 * ecoScale;
    drivers.S.push("Job Creation Dividend");
    effectTags.push({ label: "Job Creation Dividend", mood: "positive" });
  }

  if (caps.techReadiness >= 1.15 || techCount > 0) {
    techWk += (caps.techReadiness >= 1.15 ? 0.03 : 0.015) * ecoScale;
    drivers.T.push(`Tech ${caps.techReadiness}x`);
  }
  if (prov.brownout) {
    techWk -= 0.04 * ecoScale;
    drivers.T.push("Grid Brownout Loss");
  }

  const sanctionsCnt = ownerNat?.sanctionsAgainst?.length ?? 0;
  const tradePenalty = Number(ownerNat?.tradePenaltyPct ?? 0);
  if (tradePenalty >= 10 || sanctionsCnt > 0 || (isAnnexed && prov.resistance >= 45)) {
    legalWk -= 0.05 * ecoScale;
    drivers.L.push(tradePenalty >= 10 ? `Trade Friction -${Math.round(tradePenalty)}%` : "Regulatory/Sanctions Drag");
  } else if ((prov.legitimacy ?? 0) >= 72) {
    legalWk += 0.03 * ecoScale;
    drivers.L.push("Institutional Rule Stability");
  }

  // Live RSS News, USGS Earthquakes & NASA EONET Hazards mapped onto P-E-S-T-Env-L
  const pestelEvents = prov.pestelEvents ?? [];
  for (const ev of pestelEvents) {
    const sign = ev.polarity === "positive" ? 1 : -1;
    const sevWeight = clamp(Number(ev.severity ?? 2) * 0.028, 0.035, 0.14);
    const delta = sign * sevWeight * ecoScale;
    const k = ev.pestelKey ?? "E";
    if (k === "P") polWk += delta;
    else if (k === "E") econWk += delta;
    else if (k === "S") socWk += delta;
    else if (k === "T") techWk += delta;
    else if (k === "Env") envWk += delta;
    else if (k === "L") legalWk += delta;
    if (drivers[k] && drivers[k].length < 2) {
      drivers[k].push(`${sign > 0 ? "+" : "-"}${ev.source ?? "Live"}: ${String(ev.title ?? "").slice(0, 28)}`);
    }
  }

  const rawFactors = [
    { key: "P", name: "Political", treasuryWk: round3(polWk), driver: drivers.P[0] ?? "Stable Governance" },
    { key: "E", name: "Economic", treasuryWk: round3(econWk), driver: drivers.E[0] ?? `Trade ${caps.tradePct}% GDP` },
    { key: "S", name: "Social", treasuryWk: round3(socWk), driver: drivers.S[0] ?? "Steady Social Baseline" },
    { key: "T", name: "Technological", treasuryWk: round3(techWk), driver: drivers.T[0] ?? `Tech Readiness ${caps.techReadiness}x` },
    { key: "Env", name: "Environmental", treasuryWk: round3(envWk), driver: drivers.Env[0] ?? "Nominal Climate" },
    { key: "L", name: "Legal", treasuryWk: round3(legalWk), driver: drivers.L[0] ?? "Standard Treaties" },
  ].map((f) => ({
    ...f,
    mood: f.treasuryWk > 0.005 ? "positive" : f.treasuryWk < -0.005 ? "negative" : "neutral",
  }));

  const rawPestelSum = rawFactors.reduce((s, f) => s + f.treasuryWk, 0);
  const pestelTreasuryWk = round3(clamp(rawPestelSum, -0.95 * ecoScale, 0.95 * ecoScale));
  if (Math.abs(pestelTreasuryWk) >= 0.02) {
    effectTags.push({
      label: `PESTEL Live ${pestelTreasuryWk >= 0 ? "+" : "-"}$${Math.abs(pestelTreasuryWk).toFixed(2)}B/wk`,
      mood: pestelTreasuryWk >= 0 ? "positive" : "negative",
    });
  }

  const posCount = effectTags.filter((t) => t.mood === "positive").length;
  const negCount = effectTags.filter((t) => t.mood === "negative").length;
  const pestel = {
    factors: rawFactors,
    treasuryWk: pestelTreasuryWk,
    mood: pestelTreasuryWk > 0.01 ? "positive" : pestelTreasuryWk < -0.01 ? "negative" : "neutral",
    activeEventCount: pestelEvents.length,
  };
  const liveEffects = {
    mood: posCount > negCount ? "positive" : negCount > posCount ? "negative" : "neutral",
    tags: effectTags.slice(0, 5),
    caps,
    pestel,
  };

  // Direct fiscal yields & upkeep from built infrastructure (brownout throttles positive industry heavily)
  const effectivePositiveStruct = prov.brownout
    ? structPositiveBase * 0.6 + structPositiveIndustrial * 0.25
    : structPositiveBase + structPositiveIndustrial;
  const structFiscalWk = round3(effectivePositiveStruct + structUpkeep);

  const powerRev = prov.powerExportRevB ?? 0;
  const tradePenaltyFactor = clamp(1 - tradePenalty / 140, 0.4, 1.0);
  const tradeOpennessScale = 0.85 + (caps.tradeMultiplier - 0.78) * 0.28;
  let baseGdpFlow = ((prov.gdp / 1e9) / 52) * tradePenaltyFactor * tradeOpennessScale * liveGdpWeatherMult;
  if (prov.brownout) baseGdpFlow *= 0.5;
  if (isAnnexed && prov.integrationStage === "occupied") baseGdpFlow *= 0.72;

  const gdpFlow = round3(baseGdpFlow + Math.max(0, structFiscalWk) * 0.35 + powerRev * 1.25);
  const baseTaxRev = baseGdpFlow * 0.14;
  const scienceFlow = round2(
    (1.0 + prov.baseHdi * 2.0 * (0.85 + caps.techReadiness * 0.15) + structScience) *
      (prov.waterScore >= 40 ? 1.0 : 0.85) *
      (prov.brownout ? 0.5 : 1.0)
  );

  return {
    caps,
    structFiscalWk,
    pestel,
    liveEffects,
    baseGdpFlow,
    gdpFlow,
    baseTaxRev,
    powerRev,
    scienceFlow,
    structScience,
    structGrowthBonus,
    structInflRelief,
    structFxRelief,
    desalCount,
    farmCount,
    portCount,
    riverSum,
    liveWaterMod,
    liveStabMod,
    liveGdpWeatherMult,
    liveInflBias,
  };
}

function syncProvinceEconomyMetrics(simState, worldState, prov) {
  if (!prov) return null;
  const m = computeProvinceEconomyMetrics(simState, worldState, prov);
  prov.structFiscalWk = m.structFiscalWk;
  prov.pestel = m.pestel;
  prov.liveEffects = m.liveEffects;
  prov.gdpFlow = m.gdpFlow;
  prov.scienceFlow = m.scienceFlow;
  return m;
}

function updateProvincesAndEconomy(simState, worldState) {
  const countries = worldState?.countries ?? {};
  const nationBaseTax = new Map();
  const nationBuildingFiscal = new Map();
  const nationPestelFiscal = new Map();
  const nationWeeklyPowerExports = new Map();
  const nationWeeklyScience = new Map();
  const nationPortCount = new Map();
  const nationInflRelief = new Map();
  const nationClimateInflDelta = new Map();
  const nationFxStressRelief = new Map();
  const tollsByIso = getNationTollMap(simState);

  for (const prov of Object.values(simState.provinces)) {
    const ownerNat = simState.nations[prov.ownerIso3];
    const isAnnexed = prov.ownerIso3 !== prov.iso3;
    const m = computeProvinceEconomyMetrics(simState, worldState, prov);

    prov.structFiscalWk = m.structFiscalWk;
    prov.pestel = m.pestel;
    prov.liveEffects = m.liveEffects;

    const waterDrift =
      m.desalCount * 0.9 +
      m.farmCount * 0.45 +
      (m.riverSum > 0 ? 0.15 : 0) +
      m.liveWaterMod -
      (prov.brownout ? 0.4 : 0);
    prov.waterScore = round1(clamp(prov.waterScore + waterDrift * 0.5, 5, 100));

    // Decay transient PESTEL news/hazard shock TTLs each week
    if (Array.isArray(prov.pestelEvents) && prov.pestelEvents.length > 0) {
      prov.pestelEvents = prov.pestelEvents
        .map((ev) => ({ ...ev, ttlWeeks: (ev.ttlWeeks ?? 6) - 1 }))
        .filter((ev) => ev.ttlWeeks > 0);
    }

    // Localized brownout degrades legitimacy & stability
    if (prov.brownout) {
      prov.legitimacy = round1(clamp(prov.legitimacy - 1.5, 0, 100));
      prov.stability = round1(clamp(prov.stability - 1.1 + Math.min(0, m.liveStabMod), 0, 100));
      if (isAnnexed) prov.resistance = round1(clamp(prov.resistance + 1.5, 0, 100));
    } else {
      const stabRecovery = (prov.waterScore >= 45 ? 0.32 : 0.05) + m.liveStabMod;
      prov.stability = round1(clamp(prov.stability + stabRecovery, 0, 100));
      if (prov.legitimacy > 0) {
        prov.legitimacy = round1(clamp(prov.legitimacy + 0.25 + (m.liveStabMod > 0 ? 0.08 : 0), 0, 100));
      }
      if (isAnnexed && prov.integrationStage === "full_union") {
        prov.resistance = round1(clamp(prov.resistance - 0.8, 0, 100));
      }
    }

    if (hasUnlock(ownerNat, "humanitarian_airlift")) {
      prov.stability = round1(clamp(prov.stability + 1.2, 0, 100));
      prov.resistance = round1(clamp(prov.resistance - 3.0, 0, 100));
    }
    if (hasUnlock(ownerNat, "union_charter")) {
      prov.legitimacy = round1(clamp(prov.legitimacy + 2.0, 0, 100));
    }

    if (!prov.brownout && prov.stability >= 50) {
      const peaceScale = !ownerNat || ownerNat.atWarWith.length === 0 ? 1.0 : 0.25;
      const exportBonus = Math.min(0.0008, m.powerRev * 0.002);
      const weatherGrowth = m.liveGdpWeatherMult > 1 ? 0.00015 : m.liveGdpWeatherMult < 1 ? -0.0001 : 0;
      const growthRate = Math.max(
        0,
        (0.0005 + m.structScience * 0.00018 + m.structGrowthBonus + exportBonus + weatherGrowth) * peaceScale
      );
      prov.gdp = Math.round(prov.gdp * (1 + growthRate));
    }

    if (isAnnexed && prov.integrationStage === "occupied" && prov.stability < 45) {
      prov.resistance = round1(clamp(prov.resistance + 1.0, 0, 100));
    }

    prov.gdpFlow = m.gdpFlow;
    prov.scienceFlow = m.scienceFlow;

    if (prov.ownerIso3 && simState.nations[prov.ownerIso3]) {
      const ow = prov.ownerIso3;
      nationBaseTax.set(ow, (nationBaseTax.get(ow) ?? 0) + m.baseTaxRev);
      nationBuildingFiscal.set(ow, (nationBuildingFiscal.get(ow) ?? 0) + m.structFiscalWk);
      nationPestelFiscal.set(ow, (nationPestelFiscal.get(ow) ?? 0) + m.pestel.treasuryWk);
      nationWeeklyPowerExports.set(ow, (nationWeeklyPowerExports.get(ow) ?? 0) + m.powerRev);
      nationWeeklyScience.set(ow, (nationWeeklyScience.get(ow) ?? 0) + m.scienceFlow);
      nationPortCount.set(ow, (nationPortCount.get(ow) ?? 0) + m.portCount);
      nationInflRelief.set(ow, (nationInflRelief.get(ow) ?? 0) + m.structInflRelief);
      nationClimateInflDelta.set(ow, (nationClimateInflDelta.get(ow) ?? 0) + m.liveInflBias);
      nationFxStressRelief.set(ow, (nationFxStressRelief.get(ow) ?? 0) + m.structFxRelief);
    }

    if (isAnnexed && prov.resistance >= 75 && (prov.stability < 20 || prov.legitimacy < 20)) {
      reinstateSecededProvince(simState, worldState, prov);
    }
  }

  // Update sovereign nation treasuries, upkeep, war costs, FX, and Command Points
  const unitCounts = new Map();
  for (const u of simState.units) {
    unitCounts.set(u.ownerIso3, (unitCounts.get(u.ownerIso3) ?? 0) + (UNIT_CATALOG[u.type]?.supplyConsumption ?? 1));
  }

  const nationNetDeltas = new Map();
  for (const [iso, nat] of Object.entries(simState.nations)) {
    const baseTax = nationBaseTax.get(iso) ?? 0.05;
    const buildingNet = nationBuildingFiscal.get(iso) ?? 0;
    const pestelNet = nationPestelFiscal.get(iso) ?? 0;
    const powerExpRev = nationWeeklyPowerExports.get(iso) ?? 0;
    const tollB = tollsByIso.get(iso) ?? 0; // already credited in updateChokepoints(..., true)
    const sci = nationWeeklyScience.get(iso) ?? 1.5;
    const ports = nationPortCount.get(iso) ?? 0;
    const farmInflRelief = nationInflRelief.get(iso) ?? 0;
    const climateInfl = clamp(nationClimateInflDelta.get(iso) ?? 0, -0.25, 0.25);
    const builtFxRel = nationFxStressRelief.get(iso) ?? 0;
    const upkeep = (unitCounts.get(iso) ?? 0) * 0.06;
    const warBurn = nat.atWarWith.length * 0.35;

    const flowExcludingToll = baseTax + buildingNet + pestelNet + powerExpRev - upkeep - warBurn;
    const maxDeficit = Math.max(0.5, nat.treasuryB * 0.15);
    const appliedDelta = round4(Math.max(-maxDeficit, flowExcludingToll));
    nationNetDeltas.set(iso, round4(appliedDelta + tollB));
    nat.treasuryB = round4(Math.max(0, nat.treasuryB + appliedDelta));

    if (ports > 0) {
      nat.tradePenaltyPct = round1(Math.max(0, (nat.tradePenaltyPct ?? 0) - ports * 5));
    }

    const fxShieldMult = hasUnlock(nat, "fx_shield") ? 0.5 : 1.0;
    const exportFxRelief = Math.min(1.5, powerExpRev * 2.2) + Math.min(1.5, ports * 0.35 + builtFxRel * 0.15);
    if (nat.atWarWith.length > 0) {
      nat.fxStress = round1(clamp(nat.fxStress + 1.4 * fxShieldMult - exportFxRelief * 0.4, 0, 100));
      nat.inflationPct = round2(clamp(nat.inflationPct + Math.max(0.05, 0.35 * fxShieldMult - farmInflRelief * 0.5 + Math.max(0, climateInfl)), 0.5, 120));
    } else {
      nat.fxStress = round1(clamp(nat.fxStress - 0.65 - exportFxRelief, 0, 100));
      const inflFloor = Math.max(0.5, nat.initialInflationPct - Math.min(4.0, farmInflRelief * 6));
      const nextInfl = nat.inflationPct - 0.18 - farmInflRelief * 0.5 + climateInfl;
      nat.inflationPct = round2(clamp(Math.max(inflFloor, nextInfl), 0.5, 120));
    }

    nat.scienceProgress = round2(nat.scienceProgress + sci);
    while (nat.scienceProgress >= 14) {
      nat.scienceProgress = round2(nat.scienceProgress - 14);
      nat.commandPoints += 1;
    }

    if (iso === simState.playerIso3) {
      const grossRev = baseTax + Math.max(0, buildingNet) + Math.max(0, pestelNet) + powerExpRev + tollB;
      simState.lastBudget = {
        revenueB: round3(grossRev),
        baseTaxB: round3(baseTax),
        buildingB: round3(buildingNet),
        pestelB: round3(pestelNet),
        powerExportB: round3(powerExpRev),
        tollB: round3(tollB),
        upkeepB: round3(upkeep),
        warBurnB: round3(warBurn),
        netB: round3(flowExcludingToll + tollB),
        gdpFlowWk: round2(baseTax / 0.14),
        scienceWk: round2(sci),
      };
    }

    void countries;
  }

  updateDynamicFxRates(simState, worldState, nationWeeklyPowerExports, nationNetDeltas);
  recordPlayerEconomySnapshot(simState, worldState, true);
}

function updateDynamicFxRates(simState, worldState, nationWeeklyPowerExports = null, nationNetDeltas = null) {
  const countries = worldState?.countries ?? {};
  const rates = simState.fxRates?.rates;
  if (!rates || typeof rates !== "object") return;
  if (!simState.initialFxRates) simState.initialFxRates = {};

  const ownedGdpBByOwner = new Map();
  const powerRevByOwner = new Map();
  for (const p of Object.values(simState.provinces)) {
    const ow = p.ownerIso3;
    if (!ow) continue;
    ownedGdpBByOwner.set(ow, (ownedGdpBByOwner.get(ow) ?? 0) + (p.gdp ?? 0) / 1e9);
    if (!nationWeeklyPowerExports) {
      powerRevByOwner.set(ow, (powerRevByOwner.get(ow) ?? 0) + (p.powerExportRevB ?? 0));
    }
  }

  const currencyGroups = new Map();
  for (const [iso, nat] of Object.entries(simState.nations)) {
    const prov = simState.provinces[iso];
    if (!prov || prov.ownerIso3 !== iso) continue;
    const currency = countries[iso]?.currency ?? "USD";
    if (!currencyGroups.has(currency)) currencyGroups.set(currency, []);
    currencyGroups.get(currency).push({ iso, nat, prov });
  }

  for (const [currency, entries] of currencyGroups.entries()) {
    const curRate = Number(rates[currency]);
    if (!Number.isFinite(curRate) || curRate <= 0) continue;
    if (!simState.initialFxRates[currency]) {
      simState.initialFxRates[currency] = curRate;
    }
    const baseRate = simState.initialFxRates[currency];

    if (currency === "USD" || PEGGED_CURRENCIES.has(currency)) {
      for (const { nat } of entries) nat.fxRateDeltaPct = 0;
      continue;
    }

    let totalWeight = 0;
    let stressSum = 0;
    let inflDeltaSum = 0;
    let warSum = 0;
    let surplusPullSum = 0;

    for (const { iso, nat, prov } of entries) {
      const w = Math.max(1, ownedGdpBByOwner.get(iso) ?? (prov.gdp ?? 1e9) / 1e9);
      totalWeight += w;
      stressSum += (nat.fxStress ?? 0) * w;
      inflDeltaSum += ((nat.inflationPct ?? 4) - (nat.initialInflationPct ?? 4)) * w;
      warSum += (nat.atWarWith?.length ?? 0) * w;

      const powerRev = nationWeeklyPowerExports?.get(iso) ?? powerRevByOwner.get(iso) ?? 0;
      const netDelta = nationNetDeltas?.get(iso) ?? (iso === simState.playerIso3 ? (simState.lastBudget?.netB ?? 0) : 0.15);
      const pull = clamp((netDelta + powerRev * 3.5) / Math.max(2, w * 0.015), -0.4, 2.5);
      surplusPullSum += pull * w;
    }

    const avgStress = stressSum / Math.max(1, totalWeight);
    const avgInflDelta = inflDeltaSum / Math.max(1, totalWeight);
    const avgWars = warSum / Math.max(1, totalWeight);
    const avgPull = surplusPullSum / Math.max(1, totalWeight);

    const inflPush = clamp(avgInflDelta * 0.0007, -0.004, 0.014);
    const stressPush = (avgStress / 100) * 0.0028 + avgWars * 0.003;
    const exportAppreciation = avgPull * 0.0018;
    const weeklyFrac = clamp(inflPush + stressPush - exportAppreciation, -0.012, 0.025);

    const nextRate = clamp(
      Number((curRate * (1 + weeklyFrac)).toFixed(4)),
      baseRate * 0.45,
      baseRate * 4.5
    );
    rates[currency] = nextRate;

    const pctFromBase = round2(((nextRate - baseRate) / baseRate) * 100);
    for (const { nat } of entries) {
      nat.fxRateDeltaPct = pctFromBase;
    }
  }
}

function recordPlayerEconomySnapshot(simState, worldState, appendPoint = true) {
  const playerIso = simState.playerIso3;
  const nat = simState.nations[playerIso];
  if (!nat) return;
  const ownedProvs = Object.values(simState.provinces ?? {}).filter((p) => p.ownerIso3 === playerIso);
  let totalGdp = 0;
  let totalGdpFlow = 0;
  let totalSciFlow = 0;
  let totalPowerExportB = 0;
  let totalBaseTaxB = 0;
  let totalBuildingB = 0;
  let totalPestelB = 0;
  let surplusMw = 0;
  let legitSum = 0;
  for (const p of ownedProvs) {
    totalGdp += p.gdp ?? 0;
    totalGdpFlow += p.gdpFlow ?? 0;
    totalSciFlow += p.scienceFlow ?? 0;
    totalPowerExportB += p.powerExportRevB ?? 0;
    surplusMw += (p.powerMw ?? 0) - (p.demandMw ?? 0);
    legitSum += p.legitimacy ?? 0;
    if (!appendPoint && worldState) {
      const pm = syncProvinceEconomyMetrics(simState, worldState, p);
      if (pm) {
        totalBaseTaxB += pm.baseTaxRev;
        totalBuildingB += pm.structFiscalWk;
        totalPestelB += pm.pestel.treasuryWk;
      }
    }
  }
  const avgLegit = ownedProvs.length ? legitSum / ownedProvs.length : 0;

  if (!appendPoint) {
    let unitSupplyCount = 0;
    for (const u of simState.units ?? []) {
      if (u.ownerIso3 === playerIso) unitSupplyCount += UNIT_CATALOG[u.type]?.supplyConsumption ?? 1;
    }
    const tollsByIso = getNationTollMap(simState);
    const tollB = tollsByIso.get(playerIso) ?? 0;
    if (!worldState) {
      totalBaseTaxB = totalGdpFlow * 0.14;
      totalBuildingB = ownedProvs.reduce((s, p) => s + (p.structFiscalWk ?? 0), 0);
      totalPestelB = ownedProvs.reduce((s, p) => s + (p.pestel?.treasuryWk ?? 0), 0);
    }
    const upkeep = unitSupplyCount * 0.06;
    const warBurn = nat.atWarWith.length * 0.35;
    const grossRev = totalBaseTaxB + Math.max(0, totalBuildingB) + Math.max(0, totalPestelB) + totalPowerExportB + tollB;
    simState.lastBudget = {
      revenueB: round3(grossRev),
      baseTaxB: round3(totalBaseTaxB),
      buildingB: round3(totalBuildingB),
      pestelB: round3(totalPestelB),
      powerExportB: round3(totalPowerExportB),
      tollB: round3(tollB),
      upkeepB: round3(upkeep),
      warBurnB: round3(warBurn),
      netB: round3(totalBaseTaxB + totalBuildingB + totalPestelB + totalPowerExportB + tollB - upkeep - warBurn),
      gdpFlowWk: round2(totalGdpFlow),
      scienceWk: round2(totalSciFlow),
    };
  }

  if (!Array.isArray(simState.historySeries)) simState.historySeries = [];
  const lastIdx = simState.historySeries.length - 1;
  if (lastIdx >= 0 && simState.historySeries[lastIdx]?.tickWeek === simState.tickWeek) {
    if (!appendPoint) {
      simState.historySeries[lastIdx] = {
        ...simState.historySeries[lastIdx],
        treasuryB: nat.treasuryB,
        netB: simState.lastBudget?.netB ?? 0,
        gdpB: round2(totalGdp / 1e9),
        powerSurplusMw: round1(surplusMw),
        avgLegit: round1(avgLegit),
        fxStress: nat.fxStress,
      };
    }
    return;
  }

  simState.historySeries.push({
    tickWeek: simState.tickWeek,
    treasuryB: nat.treasuryB,
    netB: simState.lastBudget?.netB ?? 0,
    gdpB: round2(totalGdp / 1e9),
    powerSurplusMw: round1(surplusMw),
    avgLegit: round1(avgLegit),
    fxStress: nat.fxStress,
  });
  if (simState.historySeries.length > 40) {
    simState.historySeries.shift();
  }
}

function updateUnitSupply(simState, worldState) {
  if (simState.units.length === 0) return;

  const topo = getTopology(worldState);
  const hexes = worldState?.hexes ?? [];
  const grid = worldState?.grid;

  const unitsByOwner = new Map();
  for (const u of simState.units) {
    if (!unitsByOwner.has(u.ownerIso3)) unitsByOwner.set(u.ownerIso3, []);
    unitsByOwner.get(u.ownerIso3).push(u);
  }

  for (const [iso, units] of unitsByOwner.entries()) {
    const domesticHexCount = simState.provinces[iso]?.hexIndices?.length ?? 0;
    const visited = new Map(); // hexIdx -> hop distance
    const queue = [];

    for (let i = 0; i < hexes.length; i++) {
      if (hexes[i].water) continue;
      if (worldState.ownerByHex[i] !== iso) continue;
      const blds = simState.builtByHex[i] ?? [];
      const isSource =
        Boolean(hexes[i].city_id) ||
        Boolean(worldState.citiesByHex?.has(i)) ||
        blds.includes("depot_port") ||
        blds.includes("command_hq");
      if (isSource) {
        visited.set(i, 0);
        queue.push(i);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const dCur = visited.get(cur);
      if (dCur >= 26) continue;

      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(cur, d);
        if (nb < 0 || visited.has(nb) || hexes[nb].water) continue;
        const nbOwner = worldState.ownerByHex[nb];
        if (nbOwner === iso || isFriendlyPact(simState, iso, nbOwner)) {
          visited.set(nb, dCur + 1);
          queue.push(nb);
        }
      }

      // Sea-lane supply transfer from friendly ports/cities/coastal hubs
      const lanes = topo?.seaLanesByHex.get(cur) ?? [];
      for (const lane of lanes) {
        if (!canChokepointPass(simState, lane.chokepoint, iso)) continue;
        const toOwner = worldState.ownerByHex[lane.toIdx];
        if (!visited.has(lane.toIdx) && (toOwner === iso || isFriendlyPact(simState, iso, toOwner))) {
          visited.set(lane.toIdx, dCur + 1);
          queue.push(lane.toIdx);
        }
      }

      // Domestic archipelago ferrying (e.g., Indonesia/India islands) when large homeland is undisturbed
      if (domesticHexCount >= 8) {
        const curOrig = hexes[cur]?.original_iso3 ?? worldState.ownerByHex[cur];
        if (curOrig === iso && worldState.ownerByHex[cur] === iso) {
          const ring2 = grid.ring(cur, 2);
          for (const nb of ring2) {
            if (visited.has(nb) || hexes[nb].water) continue;
            const nbOrig = hexes[nb]?.original_iso3 ?? worldState.ownerByHex[nb];
            if (nbOrig === iso && worldState.ownerByHex[nb] === iso) {
              visited.set(nb, dCur + 2);
              queue.push(nb);
            }
          }
        }
      }
    }

    for (const u of units) {
      let ok = visited.has(u.hexIdx);
      if (!ok && u.type === "air_wing") {
        // Air wings can ferry supplies within 2 hexes of a friendly supply network
        for (const sHex of visited.keys()) {
          if (grid.distance(u.hexIdx, sHex) <= 2) {
            ok = true;
            break;
          }
        }
      }
      u.supplied = ok;
      if (ok) {
        const provOrig = hexes[u.hexIdx]?.original_iso3 ?? worldState.ownerByHex[u.hexIdx];
        const brownout = simState.provinces[provOrig]?.brownout;
        u.readiness = round3(clamp(u.readiness + (brownout ? 0.04 : 0.09), 0.05, 1.0));
        u.hp = round1(clamp(u.hp + 3, 1, 100));
      } else {
        u.readiness = round3(clamp(u.readiness - 0.14, 0.05, 1.0));
        if (u.readiness < 0.25) {
          u.hp = round1(Math.max(10, u.hp - 4));
        }
      }
    }
  }
}

function getEdgePassability(simState, worldState, unitOwner, unitType, curIdx, nextIdx, laneChokepoint = null) {
  const hexes = worldState.hexes;
  const nh = hexes[nextIdx];
  if (!nh) return { ok: false, reason: "Invalid hex" };

  // Chokepoint blockade check on explicit sea-lane OR chokepoint water hex
  if (laneChokepoint && !canChokepointPass(simState, laneChokepoint, unitOwner)) {
    return { ok: false, reason: `Route blocked by maritime chokepoint blockade (${laneChokepoint})` };
  }
  if (typeof nh.strategic_tag === "string" && nh.strategic_tag.startsWith("chokepoint:")) {
    const cpName = nh.strategic_tag.slice("chokepoint:".length);
    if (!canChokepointPass(simState, cpName, unitOwner)) {
      return { ok: false, reason: `Route blocked by maritime chokepoint blockade (${cpName})` };
    }
  }

  if (nh.water) {
    if (unitType === "naval_amphib" || unitType === "air_wing") {
      return { ok: true, cost: 1.0 };
    }
    return { ok: false, reason: "Ground units require Naval Amphibious or sea-lane transit" };
  }

  const nextOwner = worldState.ownerByHex[nextIdx];
  const allowed = !nextOwner || nextOwner === unitOwner || isFriendlyPact(simState, unitOwner, nextOwner) || isAtWar(simState, unitOwner, nextOwner);
  if (!allowed) {
    return { ok: false, reason: `Cannot enter neutral territory (${nextOwner})` };
  }

  if (unitType === "air_wing") {
    return { ok: true, cost: 1.0 };
  }

  const biomeMult = BIOME_MOVE_MULT[nh.biome] ?? 1.0;
  const elevPenalty = (nh.elev_m ?? 0) >= 1600 ? 1.45 : (nh.elev_m ?? 0) >= 900 ? 1.2 : 1.0;
  const riverPenalty = (nh.river_rank ?? 0) > 0 && !hexes[curIdx]?.water ? 1.22 : 1.0;
  return { ok: true, cost: (1 / Math.max(0.4, biomeMult)) * elevPenalty * riverPenalty };
}

function findUnitPath(simState, worldState, unit, startIdx, goalIdx) {
  const hexes = worldState.hexes;
  const grid = worldState.grid;
  const topo = getTopology(worldState);
  if (startIdx === goalIdx) return { ok: true, path: [] };

  const dist = new Map([[startIdx, 0]]);
  const prev = new Map();
  const pq = [[0, 0, startIdx]];
  let blockedReason = null;

  while (pq.length > 0) {
    // Simple min-pop by f = g + h
    let bestPos = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i][0] < pq[bestPos][0]) bestPos = i;
    }
    const [, gCur, cur] = pq.splice(bestPos, 1)[0];
    if (cur === goalIdx) {
      const path = [];
      let trace = goalIdx;
      while (trace !== startIdx) {
        path.push(trace);
        trace = prev.get(trace);
      }
      path.reverse();
      return { ok: true, path };
    }
    if (gCur > (dist.get(cur) ?? Infinity)) continue;

    // 1. Axial neighbors
    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(cur, d);
      if (nb < 0) continue;
      const check = getEdgePassability(simState, worldState, unit.ownerIso3, unit.type, cur, nb, null);
      if (!check.ok) {
        if (check.reason?.includes("blockade")) blockedReason = check.reason;
        continue;
      }
      const nd = gCur + check.cost;
      if (nd < (dist.get(nb) ?? Infinity)) {
        dist.set(nb, nd);
        prev.set(nb, cur);
        const hEst = grid.distance(nb, goalIdx) * 0.8;
        pq.push([nd + hEst, nd, nb]);
      }
    }

    // 2. Navigable sea-lanes (available to naval_amphib and air_wing)
    if (unit.type === "naval_amphib" || unit.type === "air_wing") {
      for (const lane of topo?.seaLanesByHex.get(cur) ?? []) {
        const check = getEdgePassability(simState, worldState, unit.ownerIso3, unit.type, cur, lane.toIdx, lane.chokepoint);
        if (!check.ok) {
          if (check.reason?.includes("blockade")) blockedReason = check.reason;
          continue;
        }
        const nd = gCur + 1.1;
        if (nd < (dist.get(lane.toIdx) ?? Infinity)) {
          dist.set(lane.toIdx, nd);
          prev.set(lane.toIdx, cur);
          pq.push([nd + grid.distance(lane.toIdx, goalIdx) * 0.5, nd, lane.toIdx]);
        }
      }
    }
  }

  return {
    ok: false,
    reason: blockedReason ?? `No passable route from hex ${startIdx} to ${goalIdx}`,
  };
}

function absorbSovereignState(simState, worldState, absorbedIso, newOwnerIso, { stage = "occupied", peaceMode = false } = {}) {
  // 1. Flip every hex directly owned by absorbedIso (including captured border hexes)
  const ownerByHex = worldState?.ownerByHex;
  if (Array.isArray(ownerByHex)) {
    for (let idx = 0; idx < ownerByHex.length; idx++) {
      if (ownerByHex[idx] === absorbedIso) {
        ownerByHex[idx] = newOwnerIso;
        simState.contestedHexes.delete(idx);
      }
    }
  }

  // 2. Transfer ALL provinces currently owned by absorbedIso (primary and previously annexed)
  for (const prov of Object.values(simState.provinces)) {
    if (prov.iso3 !== absorbedIso && prov.ownerIso3 !== absorbedIso) continue;
    for (const idx of prov.hexIndices) {
      if (ownerByHex) ownerByHex[idx] = newOwnerIso;
      simState.contestedHexes.delete(idx);
    }
    prov.ownerIso3 = newOwnerIso;
    if (peaceMode) {
      prov.integrationStage = prov.iso3 === absorbedIso || prov.integrationStage !== "occupied" ? stage : "occupied";
      prov.resistance = Math.min(prov.resistance, 5);
      prov.stability = Math.max(prov.stability, stage === "stabilization" ? 62 : 76);
      prov.legitimacy = Math.max(prov.legitimacy, stage === "stabilization" ? 64 : 76);
    } else {
      prov.integrationStage = "occupied";
      prov.stability = 34;
      prov.legitimacy = 32;
      prov.resistance = 42;
    }
  }

  // 3. Clear all war links, sanctions, and active pacts pointing to absorbedIso across all nations
  for (const nat of Object.values(simState.nations)) {
    if (nat.iso3 === absorbedIso) continue;
    nat.atWarWith = nat.atWarWith.filter((w) => w !== absorbedIso);
    nat.sanctionsAgainst = nat.sanctionsAgainst.filter((s) => s !== absorbedIso);
  }
  for (const [isoA, row] of Object.entries(simState.diplomacy)) {
    if (isoA === absorbedIso) {
      for (const rel of Object.values(row)) {
        if (rel.pact !== "none") {
          rel.pact = "none";
          rel.ceasefireWeeks = 0;
        }
      }
    } else if (row[absorbedIso] && row[absorbedIso].pact !== "none") {
      row[absorbedIso].pact = "none";
      row[absorbedIso].ceasefireWeeks = 0;
    }
  }

  delete simState.nations[absorbedIso];

  // 4. Transfer units on peaceful merger, or disband defeated units on capitulation
  if (peaceMode) {
    for (const u of simState.units) {
      if (u.ownerIso3 === absorbedIso) {
        u.ownerIso3 = newOwnerIso;
        u.pathQueue = [];
        u.targetHexIdx = u.hexIdx;
        u.progress = 0;
      }
    }
  } else {
    simState.units = simState.units.filter((u) => u.ownerIso3 !== absorbedIso);
  }

  worldState?.recolorWorld?.(worldState.ownerByHex);
  simState.bordersDirty = true;
}

function handleTotalCapitulation(simState, worldState, loserIso, winnerIso) {
  const countries = worldState?.countries ?? {};
  const prov = simState.provinces[loserIso];
  if (!prov) return;

  if (simState.nations[winnerIso]) {
    simState.nations[winnerIso].warAnnexations += 1;
  }

  absorbSovereignState(simState, worldState, loserIso, winnerIso, { stage: "occupied", peaceMode: false });

  simState.history.push({
    tickWeek: simState.tickWeek,
    type: "capitulation",
    iso3: loserIso,
    winnerIso3: winnerIso,
    summary: `${countries[loserIso]?.name ?? loserIso} capitulated to ${countries[winnerIso]?.name ?? winnerIso}.`,
  });
}

function ensureWarStatsEntry(simState, enemyIso) {
  if (!simState.warStats) simState.warStats = {};
  if (!simState.warStats[enemyIso]) {
    simState.warStats[enemyIso] = {
      battlesWon: 0,
      battlesLost: 0,
      hexesCaptured: 0,
      hexesLost: 0,
      lastBattle: null,
    };
  }
  return simState.warStats[enemyIso];
}

function computeHexCombatBreakdown(simState, worldState, attacker, targetHexIdx) {
  const hexes = worldState?.hexes ?? [];
  const targetHex = hexes[targetHexIdx];
  const defenderIso = worldState?.ownerByHex?.[targetHexIdx] ?? null;
  const attackerNat = simState.nations[attacker.ownerIso3];

  const attSpec = UNIT_CATALOG[attacker.type] ?? UNIT_CATALOG.infantry;
  const precMult = hasUnlock(attackerNat, "precision_deterrence") ? 1.3 : 1.0;
  const attPower = attSpec.strength * (0.25 + 0.75 * (attacker.readiness ?? 1)) * ((attacker.hp ?? 100) / 100) * precMult;

  const defenders = simState.units.filter((u) => u.hexIdx === targetHexIdx && u.ownerIso3 === defenderIso);
  let defUnitPower = 0;
  for (const d of defenders) {
    const ds = UNIT_CATALOG[d.type] ?? UNIT_CATALOG.infantry;
    defUnitPower += ds.strength * (0.25 + 0.75 * (d.readiness ?? 1)) * ((d.hp ?? 100) / 100);
  }
  const blds = simState.builtByHex[targetHexIdx] ?? [];
  const isCap = targetHex?.strategic_tag === "capital";
  const isCity = Boolean(targetHex?.city_id) || Boolean(worldState?.citiesByHex?.has(targetHexIdx));
  const terrainHigh = targetHex?.biome === "alpine" || targetHex?.biome === "highland";
  const riverCross = (targetHex?.river_rank ?? 0) > 0;
  const terrainDefMult = (terrainHigh ? 1.3 : 1.0) * (riverCross ? 1.18 : 1.0);
  const garrisonPower =
    (11 + (isCity ? 8 : 0) + (isCap ? 10 : 0) + (blds.includes("command_hq") ? 10 : 0)) * terrainDefMult;
  const totalDefPower = defUnitPower + garrisonPower;
  const ratio = attPower / Math.max(1, totalDefPower);
  const attLoss = clamp(Math.round(16 / Math.max(0.5, ratio)), 5, 32);
  const defLoss = clamp(Math.round(22 * ratio), 8, 45);

  return {
    targetHex,
    defenderIso,
    attackerNat,
    defenders,
    attPower: round1(attPower),
    defUnitPower: round1(defUnitPower),
    garrisonPower: round1(garrisonPower),
    totalDefPower: round1(totalDefPower),
    ratio: round2(ratio),
    attLoss,
    defLoss,
    modifiers: { terrainHigh, riverCross, isCity, isCap, hasHq: blds.includes("command_hq"), precMult },
  };
}

/**
 * Predict combat odds before attacking/routing onto a hostile hex (HOI4 / Civ VI style).
 * @param {object} simState
 * @param {object} worldState
 * @param {object} attacker
 * @param {number} targetHexIdx
 * @returns {object|null}
 */
export function estimateCombatForecast(simState, worldState, attacker, targetHexIdx) {
  if (!simState || !worldState || !attacker || targetHexIdx < 0) return null;
  const ownerIso = worldState.ownerByHex?.[targetHexIdx];
  if (!ownerIso || ownerIso === attacker.ownerIso3 || !isAtWar(simState, attacker.ownerIso3, ownerIso)) {
    return null;
  }
  const c = computeHexCombatBreakdown(simState, worldState, attacker, targetHexIdx);
  const willClearDefenders = c.defenders.every((d) => d.hp - c.defLoss <= 0);
  const willCapture = c.ratio >= 0.85 && willClearDefenders;
  let verdict = "CONTESTED";
  if (c.ratio >= 1.35 && willClearDefenders) verdict = "DECISIVE WIN";
  else if (willCapture || c.ratio >= 1.05) verdict = "FAVORABLE";
  else if (c.ratio < 0.72) verdict = "UNFAVORABLE";

  const tags = [];
  if (c.modifiers.terrainHigh) tags.push("Highland/Alpine +30% Def");
  if (c.modifiers.riverCross) tags.push("River Crossing +18% Def");
  if (c.modifiers.isCap) tags.push("National Capital +10 Gar");
  else if (c.modifiers.isCity) tags.push("City Garrison +8");
  if (c.modifiers.hasHq) tags.push("Command HQ +10");
  if (c.defenders.length > 0) tags.push(`${c.defenders.length} Enemy Force${c.defenders.length > 1 ? "s" : ""}`);

  return {
    defenderIso: c.defenderIso,
    attPower: c.attPower,
    defPower: c.totalDefPower,
    ratio: c.ratio,
    estAttLossPct: c.attLoss,
    estDefLossPct: c.defLoss,
    willCapture,
    verdict,
    modifiers: tags,
  };
}

function resolveHexCombat(simState, worldState, attacker, targetHexIdx) {
  const {
    targetHex,
    defenderIso,
    attackerNat,
    defenders,
    ratio,
    attLoss,
    defLoss,
  } = computeHexCombatBreakdown(simState, worldState, attacker, targetHexIdx);

  simState.contestedHexes.add(attacker.hexIdx);
  simState.contestedHexes.add(targetHexIdx);

  // Apply realistic 25-45% infrastructure damage to contested hex (clamped cumulatively per battle)
  const dmgReduction = hasUnlock(attackerNat, "precision_deterrence") ? 0.6 : 1.0;
  const prevDmg = simState.warDamageByHex[targetHexIdx] ?? 0;
  if (prevDmg < 0.25) {
    const desiredTotalDmg = clamp(0.32 * dmgReduction + 0.06, 0.25, 0.45);
    if (targetHex && typeof targetHex.infra_score === "number") {
      const origScore = targetHex.infra_score / (1 - prevDmg || 1);
      targetHex.infra_score = round1(Math.max(5, origScore * (1 - desiredTotalDmg)));
    }
    simState.warDamageByHex[targetHexIdx] = desiredTotalDmg;

    // Degrade local province stability & power slightly from infrastructure destruction
    const origProv = simState.provinces[targetHex?.original_iso3 ?? defenderIso];
    if (origProv) {
      origProv.stability = round1(clamp(origProv.stability - 4, 0, 100));
      origProv.basePowerMw = round1(Math.max(50, origProv.basePowerMw * 0.96));
    }
  }

  // Mutual unit attrition
  attacker.hp = round1(Math.max(1, attacker.hp - attLoss));
  attacker.readiness = round3(clamp(attacker.readiness - 0.08, 0.05, 1.0));

  for (const d of defenders) {
    d.hp = round1(d.hp - defLoss);
    d.readiness = round3(clamp(d.readiness - 0.12, 0.05, 1.0));
  }
  simState.units = simState.units.filter((u) => u.hp > 0);

  const playerIso = simState.playerIso3;
  const isPlayerInvolved = attacker.ownerIso3 === playerIso || defenderIso === playerIso;
  const enemyIso = attacker.ownerIso3 === playerIso ? defenderIso : attacker.ownerIso3;

  const remainingDefenders = simState.units.some((u) => u.hexIdx === targetHexIdx && u.ownerIso3 === defenderIso);
  if (ratio >= 0.85 && !remainingDefenders) {
    // Capture hex!
    worldState.ownerByHex[targetHexIdx] = attacker.ownerIso3;
    attacker.hexIdx = targetHexIdx;
    attacker.progress = 0;
    attacker.pathQueue.shift();
    attacker.targetHexIdx = attacker.pathQueue[0] ?? targetHexIdx;

    simState.metrics.warCaptures += 1;
    if (isPlayerInvolved && enemyIso) {
      const ws = ensureWarStatsEntry(simState, enemyIso);
      if (attacker.ownerIso3 === playerIso) {
        ws.battlesWon += 1;
        ws.hexesCaptured += 1;
        ws.lastBattle = `Wk ${simState.tickWeek}: Captured Hex #${targetHex?.id ?? targetHexIdx} (Ratio ${ratio.toFixed(2)}x)`;
      } else {
        ws.battlesLost += 1;
        ws.hexesLost += 1;
        ws.lastBattle = `Wk ${simState.tickWeek}: Lost Hex #${targetHex?.id ?? targetHexIdx} to ${enemyIso}`;
      }
    }
    if (attackerNat) {
      const fxShieldMult = hasUnlock(attackerNat, "fx_shield") ? 0.5 : 1.0;
      attackerNat.fxStress = round1(clamp(attackerNat.fxStress + 3.5 * fxShieldMult, 0, 100));
      attackerNat.inflationPct = round2(clamp(attackerNat.inflationPct + 0.8 * fxShieldMult, 0.5, 120));
    }
    const origProv = simState.provinces[targetHex?.original_iso3 ?? defenderIso];
    if (origProv) {
      origProv.resistance = round1(clamp(origProv.resistance + 12, 0, 100));
    }

    worldState?.recolorWorld?.(worldState.ownerByHex);
    simState.bordersDirty = true;

    // Check total capitulation for defenderIso
    if (defenderIso && simState.provinces[defenderIso]) {
      const defProv = simState.provinces[defenderIso];
      let remainingCount = 0;
      for (const idx of defProv.hexIndices) {
        if (worldState.ownerByHex[idx] === defenderIso) remainingCount++;
      }
      const capFell = worldState.ownerByHex[defProv.capitalHexIdx] !== defenderIso;
      if (remainingCount === 0 || (capFell && remainingCount <= Math.floor(defProv.hexIndices.length * 0.2))) {
        handleTotalCapitulation(simState, worldState, defenderIso, attacker.ownerIso3);
      }
    }
  } else {
    attacker.progress = 0.65; // Stalled in frontline battle
    if (isPlayerInvolved && enemyIso) {
      const ws = ensureWarStatsEntry(simState, enemyIso);
      if (defenderIso === playerIso) {
        ws.battlesWon += 1;
        ws.lastBattle = `Wk ${simState.tickWeek}: Held Hex #${targetHex?.id ?? targetHexIdx} against ${enemyIso}`;
      } else {
        ws.battlesLost += 1;
        ws.lastBattle = `Wk ${simState.tickWeek}: Repelled at Hex #${targetHex?.id ?? targetHexIdx} (Ratio ${ratio.toFixed(2)}x)`;
      }
    }
  }
}

function updateUnitsAndCombat(simState, worldState) {
  const hexes = worldState?.hexes ?? [];
  const topo = getTopology(worldState);
  simState.contestedHexes.clear();

  for (const u of [...simState.units]) {
    if (!simState.units.includes(u)) continue; // may have been destroyed during same tick
    if (!Array.isArray(u.pathQueue) || u.pathQueue.length === 0) {
      u.targetHexIdx = u.hexIdx;
      u.progress = 0;
      continue;
    }

    const nextIdx = u.pathQueue[0];
    u.targetHexIdx = nextIdx;
    const nh = hexes[nextIdx];
    if (!nh) {
      u.pathQueue = [];
      u.progress = 0;
      continue;
    }

    // Re-validate chokepoint or ceasefire/peace state mid-transit
    const laneHit = (topo?.seaLanesByHex.get(u.hexIdx) ?? []).find((l) => l.toIdx === nextIdx);
    if (laneHit?.chokepoint && !canChokepointPass(simState, laneHit.chokepoint, u.ownerIso3)) {
      u.pathQueue = [];
      u.targetHexIdx = u.hexIdx;
      u.progress = 0;
      continue;
    }
    if (typeof nh.strategic_tag === "string" && nh.strategic_tag.startsWith("chokepoint:")) {
      const cpName = nh.strategic_tag.slice("chokepoint:".length);
      if (!canChokepointPass(simState, cpName, u.ownerIso3)) {
        u.pathQueue = [];
        u.targetHexIdx = u.hexIdx;
        u.progress = 0;
        continue;
      }
    }
    const nextOwner = worldState.ownerByHex[nextIdx];
    if (!nh.water && nextOwner && nextOwner !== u.ownerIso3 && !isFriendlyPact(simState, u.ownerIso3, nextOwner) && !isAtWar(simState, u.ownerIso3, nextOwner)) {
      u.pathQueue = [];
      u.targetHexIdx = u.hexIdx;
      u.progress = 0;
      continue;
    }

    const spec = UNIT_CATALOG[u.type] ?? UNIT_CATALOG.infantry;
    let speed = spec.speed;

    if (u.type !== "air_wing" && !nh.water) {
      let biomeMult = BIOME_MOVE_MULT[nh.biome] ?? 1.0;
      if (u.type === "armor" && (nh.biome === "alpine" || nh.biome === "tropical_rainforest")) {
        biomeMult *= 0.8;
      }
      const elevMult = (nh.elev_m ?? 0) >= 1600 ? 0.68 : (nh.elev_m ?? 0) >= 900 ? 0.84 : 1.0;
      const riverMult = (nh.river_rank ?? 0) > 0 && !hexes[u.hexIdx]?.water ? 0.82 : 1.0;
      const destOrigIso = nh.original_iso3 ?? nextOwner;
      const destProv = destOrigIso ? simState.provinces?.[destOrigIso] : null;
      let transportHubs = 0;
      if (destProv && (!nextOwner || nextOwner === u.ownerIso3 || isFriendlyPact(simState, u.ownerIso3, nextOwner))) {
        for (const hi of destProv.hexIndices ?? []) {
          for (const k of simState.builtByHex[hi] ?? []) {
            if (k === "transport_hub") transportHubs += 1;
          }
        }
      }
      const corridorMult = 1 + Math.min(0.54, transportHubs * 0.18);
      speed *= biomeMult * elevMult * riverMult * corridorMult;
    }

    // Live Open-Meteo weather speed & attrition modifier
    const origIso = nh.original_iso3 ?? nextOwner ?? hexes[u.hexIdx]?.original_iso3;
    const liveW = simState.weatherByIso3?.[origIso];
    const tempC = liveW?.temp_c ?? nh.temp_c ?? 22;
    const precipMm = liveW?.precip_mm ?? 0;
    if (tempC >= 40) {
      speed *= 0.85;
      u.hp = round1(Math.max(10, u.hp - 2.5));
    }
    if (precipMm >= 12) {
      speed *= 0.8;
      u.hp = round1(Math.max(10, u.hp - 1.5));
    }

    if (!u.supplied) speed *= 0.5;

    u.progress = round3((u.progress ?? 0) + clamp(speed, 0.2, 2.5));
    if (u.progress >= 1.0) {
      if (!nh.water && nextOwner && nextOwner !== u.ownerIso3 && isAtWar(simState, u.ownerIso3, nextOwner)) {
        resolveHexCombat(simState, worldState, u, nextIdx);
      } else {
        u.hexIdx = nextIdx;
        u.progress = 0;
        u.pathQueue.shift();
        u.targetHexIdx = u.pathQueue[0] ?? nextIdx;
      }
    }
  }
}

function updateAIAndDiplomacy(simState, worldState) {
  const nationsList = Object.values(simState.nations);
  const topo = getTopology(worldState);

  // 1. Ceasefire countdown & symmetric affinity drift
  for (const [isoA, row] of Object.entries(simState.diplomacy)) {
    const natA = simState.nations[isoA];
    for (const [isoB, rel] of Object.entries(row)) {
      if (rel.pact === "ceasefire" && rel.ceasefireWeeks > 0) {
        rel.ceasefireWeeks -= 1;
        if (rel.ceasefireWeeks <= 0) {
          rel.pact = "none";
        }
      }
      if (rel.pact === "war") {
        rel.warExhaustion = round1(rel.warExhaustion + 1.5);
      }
      if (isoA < isoB) {
        const natB = simState.nations[isoB];
        let delta = 0;
        if (rel.pact === "trade") delta += 0.5;
        else if (rel.pact === "confederation") delta += 0.8;
        else if (rel.pact === "war") delta -= 2.0;
        const eitherInterconnectPact = hasUnlock(natA, "interconnector_pact") || hasUnlock(natB, "interconnector_pact");
        if (eitherInterconnectPact && (topo?.landAdjProvs.get(isoA)?.has(isoB) || rel.pact === "trade")) {
          delta += 1.5;
        }
        if (delta !== 0) adjustSymmetricAffinity(simState, isoA, isoB, delta);
      }
    }
  }

  // 2. Multilateral sanctions coalitions against active aggressors
  const activeAggressors = nationsList.filter((n) => n.atWarWith.length > 0 || n.warAnnexations > 0);
  for (const aggr of activeAggressors) {
    for (const nat of nationsList) {
      if (nat.iso3 === aggr.iso3 || aggr.atWarWith.includes(nat.iso3)) continue;
      const rel = simState.diplomacy[nat.iso3]?.[aggr.iso3];
      const isAllyOfAggressor = rel && (rel.pact === "alliance" || rel.pact === "confederation" || rel.affinity >= 78);
      if (!isAllyOfAggressor && !nat.sanctionsAgainst.includes(aggr.iso3)) {
        if ((rel?.affinity ?? 50) < 62 || nat.doctrineId !== aggr.doctrineId) {
          nat.sanctionsAgainst.push(aggr.iso3);
        }
      }
    }
  }

  // 3. Staggered 89-nation AI infrastructure & defense decisions
  const phase = simState.tickWeek % 4;
  for (let i = 0; i < nationsList.length; i++) {
    const nat = nationsList[i];
    if (nat.iso3 === simState.playerIso3) continue;
    if (i % 4 !== phase) continue;

    const prov = simState.provinces[nat.iso3];
    if (!prov || prov.hexIndices.length === 0) continue;

    // AI invests in local power / water when stressed and treasury allows
    if (prov.brownout && nat.treasuryB >= STRUCTURE_CATALOG.solar_wind.costB + 0.5) {
      const targetHex = prov.hexIndices.find((idx) => worldState.ownerByHex[idx] === nat.iso3) ?? -1;
      if (targetHex >= 0) {
        buildStructureInternal(simState, worldState, nat.iso3, targetHex, "solar_wind");
      }
    } else if (prov.waterScore < 42 && nat.treasuryB >= STRUCTURE_CATALOG.desalination.costB + 0.8) {
      const targetHex = prov.hexIndices.find((idx) => worldState.ownerByHex[idx] === nat.iso3) ?? -1;
      if (targetHex >= 0) {
        buildStructureInternal(simState, worldState, nat.iso3, targetHex, "desalination");
      }
    }

    // If AI is at war, deploy defensive/counter-offensive force and advance idle units
    if (nat.atWarWith.length > 0) {
      const myUnits = simState.units.filter((u) => u.ownerIso3 === nat.iso3);
      if (myUnits.length < Math.min(3, nat.forceCap) && nat.treasuryB >= UNIT_CATALOG.infantry.costB + 0.4) {
        const spawnHex = prov.capitalHexIdx >= 0 && worldState.ownerByHex[prov.capitalHexIdx] === nat.iso3
          ? prov.capitalHexIdx
          : prov.hexIndices.find((idx) => worldState.ownerByHex[idx] === nat.iso3);
        if (spawnHex !== undefined && spawnHex >= 0) {
          deployTaskForce(simState, worldState, spawnHex, "infantry", { ownerIso3: nat.iso3 });
        }
      }
      for (const u of myUnits) {
        if (u.pathQueue.length === 0 && u.readiness >= 0.45) {
          for (let d = 0; d < 6; d++) {
            const nb = worldState.grid.neighbour(u.hexIdx, d);
            if (nb >= 0 && !worldState.hexes[nb].water && nat.atWarWith.includes(worldState.ownerByHex[nb])) {
              orderMoveUnit(simState, worldState, u.id, nb);
              break;
            }
          }
        }
      }
    }
  }
}

function checkVictoryDefeat(simState, worldState) {
  if (simState.outcome && simState.outcome.sandboxContinued) return;

  const playerIso = simState.playerIso3;
  const origIso = simState.originalPlayerIso3;
  const origProv = simState.provinces[origIso];
  const playerNat = simState.nations[playerIso];

  // Defeat checks
  const capHex = origProv?.capitalHexIdx ?? -1;
  const capLost = capHex >= 0 && worldState?.ownerByHex?.[capHex] !== playerIso;
  let playerHexCount = 0;
  const ownedProvs = [];
  for (const prov of Object.values(simState.provinces)) {
    if (prov.ownerIso3 === playerIso) ownedProvs.push(prov);
    for (const idx of prov.hexIndices) {
      if (worldState?.ownerByHex?.[idx] === playerIso) playerHexCount++;
    }
  }

  const playerLegitimacy = origProv?.legitimacy ?? 0;
  if (capLost || playerHexCount === 0 || !playerNat || playerLegitimacy <= 0) {
    simState.outcome = {
      status: "defeat",
      reason: capLost
        ? "Your original national capital has fallen."
        : "National public legitimacy collapsed to 0%.",
      tickWeek: simState.tickWeek,
      sandboxContinued: false,
    };
    return;
  }

  if (simState.outcome) return;

  // Victory checks
  const totalLandHexes = (worldState?.hexes ?? []).filter((h) => !h.water && h.original_iso3).length || 1;
  const allPowered = ownedProvs.length > 0 && ownedProvs.every((p) => !p.brownout && p.waterScore >= 55);
  const avgLegit = ownedProvs.reduce((s, p) => s + p.legitimacy, 0) / Math.max(1, ownedProvs.length);
  const gdpGrowth = (ownedProvs.reduce((s, p) => s + p.gdp, 0) / 1e9) / Math.max(0.1, simState.metrics.playerInitialGdpB) - 1;

  if (ownedProvs.length >= 5 && avgLegit >= 60) {
    simState.outcome = {
      status: "victory",
      milestone: "Regional Federation",
      reason: `Unified ${ownedProvs.length} constituent provinces under sovereign constitutional legitimacy (${Math.round(avgLegit)}%).`,
      tickWeek: simState.tickWeek,
      sandboxContinued: false,
    };
  } else if (simState.tickWeek >= 52 && allPowered && avgLegit >= 80 && gdpGrowth >= 0.15) {
    simState.outcome = {
      status: "victory",
      milestone: "Grid & HDI Mastery",
      reason: "Achieved sustained 100% grid reliability, water security, and prosperity growth.",
      tickWeek: simState.tickWeek,
      sandboxContinued: false,
    };
  } else if ((ownedProvs.length >= 5 && playerHexCount / totalLandHexes >= 0.35) || ownedProvs.length >= 12) {
    simState.outcome = {
      status: "victory",
      milestone: "Strategic Hegemony",
      reason: "Established commanding continental and maritime strategic leadership.",
      tickWeek: simState.tickWeek,
      sandboxContinued: false,
    };
  }
}

function advanceOneWeek(simState, worldState) {
  simState.tickWeek += 1;
  updatePowerGrids(simState, worldState, true);
  updateChokepoints(simState, worldState, true);
  updateUnitSupply(simState, worldState);
  updateUnitsAndCombat(simState, worldState);
  updateProvincesAndEconomy(simState, worldState);
  updateAIAndDiplomacy(simState, worldState);
  checkVictoryDefeat(simState, worldState);
}

/**
 * Advance simulation by dtSeconds scaled by simState.speed (0 = paused; 1x/2x/4x).
 */
export function stepSimulation(simState, worldState, dtSeconds = 1.0) {
  if (!simState || simState.speed === 0) return simState;
  if (simState.outcome && !simState.outcome.sandboxContinued) return simState;

  const dt = Math.max(0, Number(dtSeconds) || 0);
  simState.tickAccumulator += dt * simState.speed;

  let steps = 0;
  const maxStepsPerCall = 52;
  while (simState.tickAccumulator >= 1.0 - 1e-9 && steps < maxStepsPerCall) {
    simState.tickAccumulator = Math.max(0, simState.tickAccumulator - 1.0);
    advanceOneWeek(simState, worldState);
    steps++;
    if (simState.outcome && !simState.outcome.sandboxContinued) {
      simState.tickAccumulator = 0;
      break;
    }
  }
  return simState;
}

function buildStructureInternal(simState, worldState, actorIso, hexIdx, kind) {
  const spec = STRUCTURE_CATALOG[kind];
  if (!spec) return { ok: false, reason: `Unknown structure kind: ${kind}` };

  const nation = simState.nations[actorIso];
  if (!nation) return { ok: false, reason: `Nation ${actorIso} is not sovereign` };
  if (hexIdx < 0 || hexIdx >= (worldState?.hexes?.length ?? 0)) {
    return { ok: false, reason: `Invalid hex index: ${hexIdx}` };
  }

  const hex = worldState.hexes[hexIdx];
  if (hex.water) return { ok: false, reason: "Cannot construct land structure on water hex" };
  if (worldState.ownerByHex[hexIdx] !== actorIso) {
    return { ok: false, reason: `Hex ${hexIdx} is owned by ${worldState.ownerByHex[hexIdx]}, not ${actorIso}` };
  }
  if (nation.treasuryB < spec.costB) {
    return { ok: false, reason: `Insufficient Treasury ($${nation.treasuryB.toFixed(2)}B < $${spec.costB.toFixed(2)}B)` };
  }

  nation.treasuryB = round4(nation.treasuryB - spec.costB);
  if (!simState.builtByHex[hexIdx]) simState.builtByHex[hexIdx] = [];
  simState.builtByHex[hexIdx].push(kind);

  const site = evaluateBuildSite(simState, worldState, actorIso, hexIdx, kind);
  const origIso = hex.original_iso3 ?? actorIso;
  const prov = simState.provinces[origIso];
  if (prov) {
    prov.buildings[hexIdx] = simState.builtByHex[hexIdx];
    if (site.capitalBoostB) {
      prov.gdp = Math.round((prov.gdp ?? 0) + site.capitalBoostB * 1e9);
    }
    if (site.popBoost) {
      prov.pop = Math.round((prov.pop ?? 0) + site.popBoost);
    }
    if (site.legitimacyBoost) {
      prov.legitimacy = round1(clamp(prov.legitimacy + site.legitimacyBoost, 0, 100));
    }
    if (spec.interconnectorMw > 0) {
      prov.interconnectorCapMW = round1(prov.interconnectorCapMW + spec.interconnectorMw);
      // Boost affinity symmetrically with adjacent/sea-linked neighbors when building cross-border grid ties
      const topo = getTopology(worldState);
      for (const peer of topo?.landAdjProvs.get(origIso) ?? []) {
        adjustSymmetricAffinity(simState, actorIso, peer, 8);
      }
      for (const edge of topo?.seaAdjProvs.get(origIso) ?? []) {
        adjustSymmetricAffinity(simState, actorIso, edge.peer, 6);
      }
    }
    if (site.waterDelta !== 0) {
      prov.waterScore = round1(clamp(prov.waterScore + site.waterDelta, 0, 100));
    }
  }

  if (site.fxRelief) {
    nation.fxStress = round1(clamp(nation.fxStress - site.fxRelief, 0, 100));
  }
  if (site.forceCapDelta > 0) {
    nation.forceCap += site.forceCapDelta;
  }
  if (typeof hex.infra_score === "number") {
    hex.infra_score = round1(clamp(hex.infra_score + spec.infraBoost, 0, 100));
  }

  // Recompute grid transfers, power exports, PESTEL, and weekly provincial cashflow immediately on build
  updatePowerGrids(simState, worldState, false);
  if (prov) {
    syncProvinceEconomyMetrics(simState, worldState, prov);
  }
  if (actorIso === simState.playerIso3) {
    recordPlayerEconomySnapshot(simState, worldState, false);
  }
  simState.bordersDirty = true;

  return {
    ok: true,
    kind,
    name: spec.name,
    hexIdx,
    siteMult: site.mult,
    siteTag: site.tag,
    treasuryDelta: site.treasuryDelta ?? 0,
    capitalBoostB: site.capitalBoostB ?? 0,
    powerMw: prov?.powerMw ?? 0,
    demandMw: prov?.demandMw ?? 0,
    brownout: Boolean(prov?.brownout),
    soldForeignMw: prov?.soldForeignMw ?? 0,
    powerExportRevB: prov?.powerExportRevB ?? 0,
    gdpB: round2((prov?.gdp ?? 0) / 1e9),
    netB: simState.lastBudget?.netB ?? 0,
  };
}

/**
 * Construct a structure on an owned hex.
 */
export function buildStructure(simState, worldState, hexIdx, kind) {
  return buildStructureInternal(simState, worldState, simState.playerIso3, hexIdx, kind);
}

/**
 * Deploy a military Task Force onto an owned hex.
 */
export function deployTaskForce(simState, worldState, hexIdx, unitType, options = {}) {
  const spec = UNIT_CATALOG[unitType];
  if (!spec) return { ok: false, reason: `Unknown unit type: ${unitType}` };

  const ownerIso = options.ownerIso3 ?? simState.playerIso3;
  const nation = simState.nations[ownerIso];
  if (!nation) return { ok: false, reason: `Nation ${ownerIso} is not sovereign` };
  if (hexIdx < 0 || hexIdx >= (worldState?.hexes?.length ?? 0)) {
    return { ok: false, reason: `Invalid hex index: ${hexIdx}` };
  }

  const hex = worldState.hexes[hexIdx];
  if (hex.water) return { ok: false, reason: "Task forces must deploy on an owned land/port hex" };
  if (worldState.ownerByHex[hexIdx] !== ownerIso) {
    return { ok: false, reason: `Hex ${hexIdx} is not controlled by ${ownerIso}` };
  }

  const activeCount = simState.units.filter((u) => u.ownerIso3 === ownerIso).length;
  if (activeCount >= nation.forceCap) {
    return { ok: false, reason: `Force cap reached (${activeCount}/${nation.forceCap}); build Command HQ or Depot` };
  }
  if (nation.treasuryB < spec.costB) {
    return { ok: false, reason: `Insufficient Treasury ($${nation.treasuryB.toFixed(2)}B < $${spec.costB.toFixed(2)}B)` };
  }

  nation.treasuryB = round4(nation.treasuryB - spec.costB);
  const unit = {
    id: `tf_${ownerIso}_${simState.nextUnitSeq++}`,
    ownerIso3: ownerIso,
    type: unitType,
    hexIdx,
    targetHexIdx: hexIdx,
    progress: 0,
    readiness: 1.0,
    hp: 100,
    supplied: true,
    pathQueue: [],
  };
  simState.units.push(unit);
  return { ok: true, unit };
}

/**
 * Order a deployed unit to route hex-by-hex toward targetHexIdx.
 */
export function orderMoveUnit(simState, worldState, unitId, targetHexIdx) {
  const unit = simState.units.find((u) => u.id === unitId);
  if (!unit) return { ok: false, reason: `Unit ${unitId} not found` };
  if (targetHexIdx < 0 || targetHexIdx >= (worldState?.hexes?.length ?? 0)) {
    return { ok: false, reason: `Invalid target hex ${targetHexIdx}` };
  }
  if (unit.hexIdx === targetHexIdx) {
    unit.pathQueue = [];
    unit.targetHexIdx = targetHexIdx;
    unit.progress = 0;
    return { ok: true, path: [] };
  }

  const route = findUnitPath(simState, worldState, unit, unit.hexIdx, targetHexIdx);
  if (!route.ok) return { ok: false, reason: route.reason };

  unit.pathQueue = route.path;
  unit.targetHexIdx = route.path[0] ?? unit.hexIdx;
  unit.progress = 0;
  return { ok: true, path: route.path };
}

function transferProvincePeacefully(simState, worldState, targetIso, buyerIso, stage) {
  const prov = simState.provinces[targetIso];
  if (!prov) return null;

  const buyerNat = simState.nations[buyerIso];
  const targetNat = simState.nations[targetIso];
  const targetMw = round1(prov.localGeneratedMw ?? prov.powerMw ?? 0);
  const treasuryGainB = buyerNat && targetNat ? round2(targetNat.treasuryB * 0.6) : 0;
  const fxRelief = buyerNat && targetNat ? 6 : 0;

  if (buyerNat && targetNat) {
    buyerNat.treasuryB = round2(buyerNat.treasuryB + treasuryGainB);
    buyerNat.forceCap += Math.max(1, Math.floor(targetNat.forceCap * 0.5));
    buyerNat.commandPoints += 1;
    buyerNat.fxStress = round1(clamp(buyerNat.fxStress - fxRelief, 0, 100));
    buyerNat.inflationPct = round2(clamp(buyerNat.inflationPct - 0.6, 0.5, 120));
  }

  // Single-market GDP integration bonus (+6% on joined province) and pooled high-capacity grid corridor
  const baseGdp = prov.gdp ?? 0;
  const synergyGdp = Math.round(baseGdp * 0.06);
  prov.gdp = baseGdp + synergyGdp;
  prov.interconnectorCapMW = round1(Math.max(prov.interconnectorCapMW ?? 0, 600));

  absorbSovereignState(simState, worldState, targetIso, buyerIso, { stage, peaceMode: true });
  simState.peacefulUnions += 1;

  if (simState.provinces[buyerIso]) {
    simState.provinces[buyerIso].legitimacy = round1(clamp(simState.provinces[buyerIso].legitimacy + 6, 0, 100));
  }

  updatePowerGrids(simState, worldState, false);
  updateDynamicFxRates(simState, worldState);
  if (buyerIso === simState.playerIso3) {
    recordPlayerEconomySnapshot(simState, worldState, false);
  }

  const unionGains = {
    treasuryGainB,
    addedGdpB: round2((prov.gdp ?? 0) / 1e9),
    synergyGdpB: round2(synergyGdp / 1e9),
    addedPopM: round2((prov.pop ?? 0) / 1e6),
    addedMw: Math.round(targetMw),
    fxRelief,
  };

  simState.history.push({
    tickWeek: simState.tickWeek,
    type: stage,
    iso3: targetIso,
    byIso3: buyerIso,
    summary: `${targetIso} joined ${buyerIso} via ${stage} (+$${unionGains.addedGdpB}B GDP, +$${treasuryGainB}B Treasury, +${unionGains.addedMw} MW pooled, 0% damage).`,
  });

  return unionGains;
}

/**
 * Execute one of the 4 unification / conflict pathways against targetIso3:
 * "referendum" | "confederation" | "stabilize" | "war" | "ceasefire"
 */
export function attemptUnification(simState, worldState, targetIso3, path) {
  const playerIso = simState.playerIso3;
  if (!targetIso3 || targetIso3 === playerIso) {
    return { ok: false, reason: "Invalid target country" };
  }

  const targetProv = simState.provinces[targetIso3];
  const playerProv = simState.provinces[playerIso];
  const playerNat = simState.nations[playerIso];
  const targetNat = simState.nations[targetIso3];

  if (!targetProv || !playerProv || !playerNat) {
    return { ok: false, reason: "Unknown province or sovereign state" };
  }

  const rel = simState.diplomacy[playerIso]?.[targetIso3];
  const revRel = simState.diplomacy[targetIso3]?.[playerIso];
  if (!rel || !revRel) return { ok: false, reason: "No diplomatic channel" };

  const affDiscount = hasUnlock(playerNat, "union_charter") ? 15 : 0;

  if (path === "referendum") {
    if (!targetNat || targetProv.ownerIso3 !== targetIso3) {
      return { ok: false, reason: `${targetIso3} is no longer independent` };
    }
    if (rel.pact === "war") return { ok: false, reason: "Cannot hold Popular Referendum while at war" };
    const reqAff = 70 - affDiscount;
    const reqLegit = 55;
    if (rel.affinity < reqAff || playerProv.legitimacy < reqLegit) {
      return {
        ok: false,
        reason: `Requires Affinity >= ${reqAff}% (currently ${Math.round(rel.affinity)}%) and Legitimacy >= ${reqLegit}%`,
      };
    }
    rel.pact = "alliance";
    revRel.pact = "alliance";
    const unionGains = transferProvincePeacefully(simState, worldState, targetIso3, playerIso, "full_union");
    return { ok: true, stage: "full_union", damagePct: 0, unionGains };
  }

  if (path === "confederation") {
    if (!targetNat || targetProv.ownerIso3 !== targetIso3) {
      return { ok: false, reason: `${targetIso3} is no longer independent` };
    }
    if (rel.pact === "war") return { ok: false, reason: "Cannot confederate while at war" };

    // Check if player or target has built an interconnector
    const hasInterconnector =
      playerProv.hexIndices.some((idx) => (simState.builtByHex[idx] ?? []).includes("interconnector")) ||
      targetProv.hexIndices.some((idx) => (simState.builtByHex[idx] ?? []).includes("interconnector"));

    if (rel.pact === "none" || rel.pact === "ceasefire") {
      const req = 40 - affDiscount;
      if (rel.affinity < req) {
        return { ok: false, reason: `Requires Affinity >= ${req}% for Trade Pact` };
      }
      rel.pact = "trade";
      revRel.pact = "trade";
      rel.ceasefireWeeks = 0;
      revRel.ceasefireWeeks = 0;
      rel.affinity = round1(clamp(rel.affinity + 10, 0, 100));
      revRel.affinity = rel.affinity;
      updatePowerGrids(simState, worldState, false);
      return { ok: true, stage: "trade" };
    }

    if (rel.pact === "trade" || rel.pact === "alliance") {
      const req = (hasInterconnector ? 48 : 58) - affDiscount;
      if (rel.affinity < req) {
        return { ok: false, reason: `Requires Affinity >= ${req}% (or Grid Interconnector) for Confederation` };
      }
      rel.pact = "confederation";
      revRel.pact = "confederation";
      targetProv.integrationStage = "confederation";
      rel.affinity = round1(clamp(rel.affinity + 12, 0, 100));
      revRel.affinity = rel.affinity;
      updatePowerGrids(simState, worldState, false);
      return { ok: true, stage: "confederation" };
    }

    if (rel.pact === "confederation") {
      const req = (hasInterconnector ? 64 : 74) - affDiscount;
      if (rel.affinity < req) {
        return { ok: false, reason: `Requires Affinity >= ${req}% to finalize Full Union` };
      }
      const unionGains = transferProvincePeacefully(simState, worldState, targetIso3, playerIso, "full_union");
      return { ok: true, stage: "full_union", damagePct: 0, unionGains };
    }
  }

  if (path === "stabilize") {
    if (!targetNat || targetProv.ownerIso3 !== targetIso3) {
      return { ok: false, reason: `${targetIso3} is no longer independent` };
    }
    const airliftBonus = hasUnlock(playerNat, "humanitarian_airlift") ? 15 : 0;
    const isFragile =
      targetProv.stability < 50 + airliftBonus ||
      targetProv.brownout ||
      targetProv.waterScore < 45 ||
      simState.activeHazards.some((hz) => hz.iso3 === targetIso3);
    if (!isFragile) {
      return { ok: false, reason: `${targetIso3} is stable and does not qualify for Crisis Stabilization` };
    }
    const aidCostB = round2(clamp((targetProv.gdp / 1e9) * 0.03, 0.5, 4.0));
    if (playerNat.treasuryB < aidCostB) {
      return { ok: false, reason: `Insufficient Treasury ($${aidCostB}B needed for stabilization package)` };
    }

    playerNat.treasuryB = round2(playerNat.treasuryB - aidCostB);
    targetProv.stability = round1(clamp(targetProv.stability + 22, 0, 100));
    targetProv.legitimacy = round1(clamp(targetProv.legitimacy + 16, 0, 100));
    targetProv.resistance = round1(clamp(targetProv.resistance - 20, 0, 100));
    rel.affinity = round1(clamp(rel.affinity + 18, 0, 100));
    revRel.affinity = rel.affinity;

    if (rel.affinity >= 62 || targetProv.stability - 22 < 38) {
      rel.pact = "confederation";
      revRel.pact = "confederation";
      const unionGains = transferProvincePeacefully(simState, worldState, targetIso3, playerIso, "stabilization");
      return { ok: true, stage: "stabilization", damagePct: 0, unionGains };
    }
    rel.pact = "alliance";
    revRel.pact = "alliance";
    return { ok: true, stage: "aid_compact" };
  }

  if (path === "war") {
    if (!targetNat || targetProv.ownerIso3 !== targetIso3) {
      return { ok: false, reason: `${targetIso3} cannot be targeted directly` };
    }
    if (rel.pact === "war") return { ok: false, reason: `Already at war with ${targetIso3}` };

    rel.pact = "war";
    revRel.pact = "war";
    rel.ceasefireWeeks = 0;
    revRel.ceasefireWeeks = 0;
    rel.affinity = 0;
    revRel.affinity = 0;

    if (!playerNat.atWarWith.includes(targetIso3)) playerNat.atWarWith.push(targetIso3);
    if (!targetNat.atWarWith.includes(playerIso)) targetNat.atWarWith.push(playerIso);

    const fxShieldMult = hasUnlock(playerNat, "fx_shield") ? 0.5 : 1.0;
    playerNat.fxStress = round1(clamp(playerNat.fxStress + 8 * fxShieldMult, 0, 100));
    playerNat.inflationPct = round2(clamp(playerNat.inflationPct + 1.6 * fxShieldMult, 0.5, 120));
    playerProv.legitimacy = round1(clamp(playerProv.legitimacy - 6, 0, 100));
    simState.metrics.warsDeclared += 1;

    // Regional diplomatic backlash & immediate sanctions coalitions (symmetric affinity)
    for (const nat of Object.values(simState.nations)) {
      if (nat.iso3 === playerIso || nat.iso3 === targetIso3) continue;
      if (simState.diplomacy[nat.iso3]?.[playerIso]) {
        adjustSymmetricAffinity(simState, nat.iso3, playerIso, -12);
        const affAfter = simState.diplomacy[nat.iso3][playerIso].affinity;
        if (affAfter < 65 && !nat.sanctionsAgainst.includes(playerIso)) {
          nat.sanctionsAgainst.push(playerIso);
        }
      }
    }
    updateChokepoints(simState, worldState, false);

    simState.history.push({
      tickWeek: simState.tickWeek,
      type: "war",
      iso3: targetIso3,
      byIso3: playerIso,
      summary: `${playerIso} declared military campaign against ${targetIso3}.`,
    });
    return { ok: true, stage: "war" };
  }

  if (path === "ceasefire") {
    if (rel.pact !== "war" && !playerNat.atWarWith.includes(targetIso3)) {
      return { ok: false, reason: `Not currently at war with ${targetIso3}` };
    }
    rel.pact = "ceasefire";
    revRel.pact = "ceasefire";
    rel.ceasefireWeeks = 12;
    revRel.ceasefireWeeks = 12;

    playerNat.atWarWith = playerNat.atWarWith.filter((w) => w !== targetIso3);
    if (targetNat) targetNat.atWarWith = targetNat.atWarWith.filter((w) => w !== playerIso);

    // Halt active combat queues targeting each other's hexes while preserving partial border gains
    for (const u of simState.units) {
      if ((u.ownerIso3 === playerIso || u.ownerIso3 === targetIso3) && u.pathQueue.length > 0) {
        const dest = u.pathQueue[u.pathQueue.length - 1];
        const destOwner = worldState?.ownerByHex?.[dest];
        if (destOwner === playerIso || destOwner === targetIso3) {
          u.pathQueue = [];
          u.targetHexIdx = u.hexIdx;
          u.progress = 0;
        }
      }
    }
    simState.contestedHexes.clear();
    updateChokepoints(simState, worldState, false);

    simState.history.push({
      tickWeek: simState.tickWeek,
      type: "ceasefire",
      iso3: targetIso3,
      byIso3: playerIso,
      summary: `Negotiated 12-week ceasefire between ${playerIso} and ${targetIso3}, preserving frontline borders.`,
    });
    return { ok: true, stage: "ceasefire" };
  }

  return { ok: false, reason: `Unknown unification path: ${path}` };
}

/**
 * Return true if `actorIso3` holds sovereign/littoral control of `cp` or has a ready naval_amphib unit nearby.
 */
export function canControlChokepoint(simState, worldState, cp, actorIso3) {
  if (!cp || !actorIso3) return false;
  if (cp.controllerIso3 === actorIso3) return true;
  if (
    (cp.controllers ?? []).some((cIso) =>
      simState?.provinces?.[cIso] ? simState.provinces[cIso].ownerIso3 === actorIso3 : cIso === actorIso3
    )
  ) {
    return true;
  }

  const grid = worldState?.grid;
  const cpIdx = cp.hexId ?? -1;
  if (worldState && cpIdx >= 0) {
    if (worldState.ownerByHex?.[cpIdx] === actorIso3) return true;
    for (let d = 0; d < 6; d++) {
      const nb = grid?.neighbour?.(cpIdx, d) ?? -1;
      if (nb >= 0 && !worldState.hexes?.[nb]?.water && worldState.ownerByHex?.[nb] === actorIso3) {
        return true;
      }
    }
  }

  const endpointHexesAdjacent = new Set();
  if (grid && cpIdx >= 0 && Array.isArray(worldState?.seaLanes)) {
    for (const lane of worldState.seaLanes) {
      if (lane.chokepoint !== cp.name) continue;
      const fromIdx = resolveHexIdx(worldState, lane.from_hex);
      const toIdx = resolveHexIdx(worldState, lane.to_hex);
      if (fromIdx >= 0 && grid.distance(fromIdx, cpIdx) <= 2) endpointHexesAdjacent.add(fromIdx);
      if (toIdx >= 0 && grid.distance(toIdx, cpIdx) <= 2) endpointHexesAdjacent.add(toIdx);
    }
  }

  for (const u of simState?.units ?? []) {
    if (u.ownerIso3 !== actorIso3 || u.type !== "naval_amphib" || (u.hp ?? 0) <= 10) continue;
    if (cpIdx >= 0 && u.hexIdx === cpIdx) return true;
    if (grid && cpIdx >= 0 && u.hexIdx >= 0 && grid.distance(u.hexIdx, cpIdx) <= 2) return true;
    if (endpointHexesAdjacent.has(u.hexIdx)) return true;
  }
  return false;
}

/**
 * Toggle maritime blockade on one of the 8 strategic chokepoints.
 */
export function setChokepointBlockade(simState, chokepointId, active, actorIso3 = null, worldState = null) {
  const cp =
    simState.chokepoints?.[chokepointId] ??
    Object.values(simState.chokepoints ?? {}).find(
      (c) => c.name?.toLowerCase() === String(chokepointId).toLowerCase() || c.id === chokepointId
    );
  if (!cp) return { ok: false, reason: `Unknown chokepoint: ${chokepointId}` };

  const actor = actorIso3 ?? simState.playerIso3;
  const wantBlockade = Boolean(active);
  const canLiftOwn = !wantBlockade && cp.blockaded && cp.blockadedBy === actor;
  if (!canLiftOwn && !canControlChokepoint(simState, worldState, cp, actor)) {
    return { ok: false, reason: "Requires chokepoint control or a Naval Amphibious unit nearby." };
  }

  cp.blockaded = wantBlockade;
  if (cp.blockaded) {
    cp.blockadedBy = actor;
    cp.tollActive = false;
    cp.tollRevenueB = 0;
  } else {
    cp.blockadedBy = null;
    cp.tollActive = true;
    cp.tollRevenueB = round3((cp.tollBase / 35) * 0.14);
  }
  updateChokepoints(simState, worldState, false);
  return { ok: true, chokepoint: cp };
}

/**
 * Unlock a 3-tier General Doctrine Promotion using Command Points.
 */
export function unlockPromotion(simState, powerId) {
  const spec = PROMOTION_CATALOG[powerId];
  if (!spec) return { ok: false, reason: `Unknown promotion: ${powerId}` };

  const nation = simState.nations[simState.playerIso3];
  if (!nation) return { ok: false, reason: "Player nation not sovereign" };
  if (nation.unlockedPowers.includes(powerId)) {
    return { ok: false, reason: `${spec.name} already unlocked` };
  }

  if (spec.tier > 1) {
    const hasPrevTier = nation.unlockedPowers.some((id) => PROMOTION_CATALOG[id]?.tier === spec.tier - 1);
    if (!hasPrevTier) {
      return { ok: false, reason: `Requires at least one Tier ${spec.tier - 1} promotion first` };
    }
  }

  if (nation.commandPoints < spec.costCp) {
    return { ok: false, reason: `Requires ${spec.costCp} Command Points (have ${nation.commandPoints})` };
  }

  nation.commandPoints -= spec.costCp;
  nation.unlockedPowers.push(powerId);
  return { ok: true, powerId, tier: spec.tier };
}

/**
 * Resolve a queued Crisis or Opportunity Decision Card with policy option `choiceIdx`.
 */
export function resolveCrisis(simState, crisisId, choiceIdx = 0, worldState = null) {
  const idx = simState.pendingCrises.findIndex((c) => c.id === crisisId);
  if (idx < 0) return { ok: false, summary: `Crisis ${crisisId} not found` };

  const crisis = simState.pendingCrises[idx];
  const choice = crisis.choices[choiceIdx] ?? crisis.choices[0];
  if (!choice) return { ok: false, summary: "Invalid crisis choice" };

  const targetIso = crisis.iso3 ?? simState.playerIso3;
  const prov = simState.provinces[targetIso];
  const playerNat = simState.nations[simState.playerIso3];
  const ownerNat = simState.nations[prov?.ownerIso3 ?? targetIso] ?? playerNat;

  if (choice.costB && playerNat && playerNat.treasuryB < choice.costB) {
    return { ok: false, summary: `Insufficient Treasury ($${choice.costB}B needed)` };
  }
  if (choice.costB && playerNat) {
    playerNat.treasuryB = round4(playerNat.treasuryB - choice.costB);
  }
  if (choice.treasuryDelta && playerNat) {
    playerNat.treasuryB = round4(Math.max(0, playerNat.treasuryB + choice.treasuryDelta));
  }
  if (prov) {
    prov.stability = round1(clamp(prov.stability + (choice.stabilityDelta ?? 0), 0, 100));
    prov.legitimacy = round1(clamp(prov.legitimacy + (choice.legitimacyDelta ?? 0), 0, 100));
    prov.waterScore = round1(clamp(prov.waterScore + (choice.waterDelta ?? 0), 0, 100));
    if (choice.gdpBoostB) {
      prov.gdp = Math.round((prov.gdp ?? 0) + choice.gdpBoostB * 1e9);
    }
    if ((choice.costB > 0 || crisis.polarity === "positive") && Array.isArray(prov.pestelEvents)) {
      prov.pestelEvents = prov.pestelEvents.filter(
        (ev) => ev.hash !== crisis.idHash && ev.category !== crisis.category
      );
    }
    if (choice.powerMwDelta) {
      prov.basePowerMw = round1(Math.max(100, (prov.basePowerMw ?? 0) + choice.powerMwDelta));
    }
    if (choice.infraRepair && worldState?.hexes) {
      for (const hIdx of prov.hexIndices ?? []) {
        if ((simState.warDamageByHex?.[hIdx] ?? 0) > 0) {
          simState.warDamageByHex[hIdx] = round2(Math.max(0, simState.warDamageByHex[hIdx] - 0.15));
        }
        if (typeof worldState.hexes[hIdx]?.infra_score === "number") {
          worldState.hexes[hIdx].infra_score = round1(clamp(worldState.hexes[hIdx].infra_score + 4, 0, 100));
        }
      }
    }
  }
  if (ownerNat) {
    if (choice.fxDelta) {
      ownerNat.fxStress = round1(clamp(ownerNat.fxStress + choice.fxDelta, 0, 100));
    }
    if (choice.inflationDelta) {
      ownerNat.inflationPct = round2(clamp(ownerNat.inflationPct + choice.inflationDelta, 0.5, 120));
    }
  }
  if (choice.scienceDelta && playerNat) {
    playerNat.scienceProgress = round2((playerNat.scienceProgress ?? 0) + choice.scienceDelta);
    while (playerNat.scienceProgress >= 14) {
      playerNat.scienceProgress = round2(playerNat.scienceProgress - 14);
      playerNat.commandPoints += 1;
    }
  }
  if (choice.readinessDelta) {
    for (const u of simState.units ?? []) {
      if (u.ownerIso3 === simState.playerIso3) {
        u.readiness = round2(clamp((u.readiness ?? 1) + choice.readinessDelta, 0.2, 1.0));
      }
    }
  }
  if (choice.affinityDelta && targetIso !== simState.playerIso3) {
    adjustSymmetricAffinity(simState, simState.playerIso3, targetIso, choice.affinityDelta);
  }

  if (worldState && (choice.powerMwDelta || choice.infraRepair || choice.gdpBoostB)) {
    updatePowerGrids(simState, worldState, false);
  }
  if (prov && worldState) {
    syncProvinceEconomyMetrics(simState, worldState, prov);
  }
  if (targetIso === simState.playerIso3 || prov?.ownerIso3 === simState.playerIso3) {
    recordPlayerEconomySnapshot(simState, worldState, false);
  }

  simState.pendingCrises.splice(idx, 1);
  simState.resolvedCrises.push({
    id: crisis.id,
    title: crisis.title,
    category: crisis.category,
    choiceLabel: choice.label,
    tickWeek: simState.tickWeek,
  });
  simState.history.push({
    tickWeek: simState.tickWeek,
    type: crisis.polarity === "positive" ? "opportunity_realized" : "crisis_resolved",
    iso3: targetIso,
    summary: `${crisis.title}: ${choice.label}`,
  });

  return { ok: true, summary: `${choice.label} executed for ${targetIso}` };
}

function classifyLiveEvent(title, topic, source, severity) {
  const txt = `${title ?? ""} ${topic ?? ""} ${source ?? ""}`.toLowerCase();
  const hasNegative =
    /(airstrike|attack|clash|war|strike|missile|sanction|flood|earthquake|quake|wildfire|fire|volcan|eruption|storm|cyclone|typhoon|hurricane|drought|heatwave|blackout|outage|shortage|tension|crisis|recession|inflation|collapse|debt|deficit|غارة|حرب|هجوم|اشتباك|زلزال|فيضان|حريق|اعصار|عاصفة|انقطاع|تضخم|ازمة|عقوبات|عجز)/i.test(
      txt
    );
  const hasPositive =
    /(deal|agreement|pact|solar|wind|renewable|corridor|invest|record output|launches|opens|expansion|surplus|growth|ceasefire|peace|cooperation|اتفاق|استثمار|طاقة شمسية|افتتاح|توسع|فائض|نمو|سلام|تعاون|توقيع)/i.test(
      txt
    );

  if (!hasNegative && hasPositive) {
    return { category: "opportunity", label: "STRATEGIC OPPORTUNITY", polarity: "positive" };
  }
  if (
    String(source ?? "").toUpperCase() === "USGS" ||
    /(earthquake|quake|seismic|volcan|eruption|tremor|زلزال|بركان)/i.test(txt)
  ) {
    return { category: "earthquake", label: "SEISMIC / EARTHQUAKE", polarity: "negative" };
  }
  if (/(wildfire|fire|drought|heatwave|heat wave|حريق|جفاف|حرارة)/i.test(txt)) {
    return { category: "wildfire_drought", label: "WILDFIRE / DROUGHT", polarity: "negative" };
  }
  if (/(flood|storm|cyclone|typhoon|hurricane|monsoon|tsunami|فيضان|اعصار|عاصفة)/i.test(txt)) {
    return { category: "flood_storm", label: "FLOOD / SEVERE STORM", polarity: "negative" };
  }
  if (/(war|airstrike|clash|strike|military|missile|rebel|insurg|border|sanction|غارة|حرب|هجوم|اشتباك|قصف|عقوبات)/i.test(txt)) {
    return { category: "conflict", label: "SECURITY / CONFLICT", polarity: "negative" };
  }
  if (/(fx|currency|inflation|bank|debt|tariff|budget|recession|market|trade|تضخم|عملة|بنك|ديون|رسوم|اقتصاد)/i.test(txt)) {
    return { category: "economic_fx", label: "MACRO / FX SHOCK", polarity: "negative" };
  }
  if (/(grid|power|blackout|outage|electricity|fuel|gas|oil|energy|solar|reactor|كهرباء|طاقة|وقود|غاز|انقطاع)/i.test(txt)) {
    return { category: "energy_grid", label: "ENERGY / GRID ALERT", polarity: "negative" };
  }
  if (Number(severity ?? 1) <= 1.5 && hasPositive) {
    return { category: "opportunity", label: "STRATEGIC OPPORTUNITY", polarity: "positive" };
  }
  return { category: "humanitarian", label: "CIVIL RESILIENCE", polarity: "negative" };
}

function formatEffectPreview(choice) {
  const tags = [];
  if (choice.treasuryDelta) tags.push(`${choice.treasuryDelta > 0 ? "+" : ""}$${Math.abs(choice.treasuryDelta).toFixed(2)}B Treasury`);
  if (choice.stabilityDelta) tags.push(`${choice.stabilityDelta > 0 ? "+" : ""}${choice.stabilityDelta}% Stab`);
  if (choice.legitimacyDelta) tags.push(`${choice.legitimacyDelta > 0 ? "+" : ""}${choice.legitimacyDelta}% Legit`);
  if (choice.waterDelta) tags.push(`${choice.waterDelta > 0 ? "+" : ""}${choice.waterDelta}% H2O`);
  if (choice.fxDelta) tags.push(`${choice.fxDelta > 0 ? "+" : ""}${choice.fxDelta}% FX Stress`);
  if (choice.inflationDelta) tags.push(`${choice.inflationDelta > 0 ? "+" : ""}${choice.inflationDelta}% CPI`);
  if (choice.gdpBoostB) tags.push(`+$${choice.gdpBoostB}B GDP`);
  if (choice.powerMwDelta) tags.push(`+${choice.powerMwDelta} MW`);
  if (choice.scienceDelta) tags.push(`+${choice.scienceDelta} Sci`);
  if (choice.readinessDelta) tags.push(`+${Math.round(choice.readinessDelta * 100)}% Readiness`);
  if (choice.infraRepair) tags.push("Repairs Hex Infra");
  if (choice.affinityDelta) tags.push(`${choice.affinityDelta > 0 ? "+" : ""}${choice.affinityDelta}% Affinity`);
  return tags.join(" · ");
}

function makeCrisisCard(simState, worldState, idHash, title, iso3, source, topic, severity, url = null) {
  const prov = simState.provinces[iso3];
  const isPlayer = prov?.ownerIso3 === simState.playerIso3 || iso3 === simState.playerIso3;
  const countries = getCountriesMap(worldState, null);
  const country = countries?.[iso3] ?? {};
  const caps = evaluateCountryCapabilities(country);
  const coastal = prov?.capitalHexIdx >= 0 ? isHexCoastal(worldState, prov.capitalHexIdx) : false;
  const gdpB = Math.max(5, (prov?.gdp ?? 20e9) / 1e9);
  const scaleCost = (base) => round2(clamp(base * Math.pow(gdpB / 120, 0.35), 0.15, 2.2));

  const cls = classifyLiveEvent(title, topic, source, severity);
  const pestelTag = classifyPestelFactor(cls.category, title, topic, source);
  const sevScale = clamp(Number(severity ?? 2) / 3, 0.85, 1.5);
  let diagnostic = "";
  let choices = [];

  if (cls.category === "opportunity") {
    const partnerCost = scaleCost(0.45);
    const dealGdp = round2(clamp(gdpB * 0.018, 1.2, 14.0));
    const treasGain = round2(clamp(dealGdp * 0.25, 0.3, 2.5));
    if (isPlayer) {
      diagnostic = `Live ${pestelTag.name} PESTEL opportunity for ${country.name ?? iso3} (Trade openness ${caps.tradePct}% · Tech readiness ${caps.techReadiness}x). Co-financing yields immediate Treasury dividend & GDP growth.`;
      choices = [
        {
          label: "Sovereign Co-Investment & Export Fast-Track",
          costB: partnerCost,
          treasuryDelta: round2(partnerCost + treasGain),
          gdpBoostB: dealGdp,
          scienceDelta: 3.5,
          stabilityDelta: 3,
          legitimacyDelta: 3,
          fxDelta: -3,
        },
        {
          label: "Private-Sector Tax Incentive Package",
          costB: 0,
          treasuryDelta: round2(treasGain * 0.45),
          gdpBoostB: round2(dealGdp * 0.45),
          scienceDelta: 1.5,
          stabilityDelta: 1,
          legitimacyDelta: 2,
        },
      ];
    } else {
      diagnostic = `${country.name ?? iso3} recorded a ${pestelTag.name} breakthrough. Participating bilaterally builds regional trust and shared trade dividends.`;
      choices = [
        {
          label: "Joint Venture & Grid/Trade Corridor MoU",
          costB: scaleCost(0.3),
          treasuryDelta: round2(clamp(gdpB * 0.004, 0.2, 1.2)),
          gdpBoostB: round2(clamp(gdpB * 0.01, 0.8, 5.0)),
          affinityDelta: 12,
          scienceDelta: 2,
          stabilityDelta: 3,
        },
        {
          label: "Send Official Congratulatory Delegation",
          costB: 0,
          affinityDelta: 4,
          stabilityDelta: 1,
        },
      ];
    }
  } else if (isPlayer) {
    if (cls.category === "earthquake") {
      const usarCost = scaleCost(0.55 * sevScale * (2.05 - caps.healthResilience));
      const gridSafeCost = scaleCost(0.32 * sevScale);
      diagnostic = `Seismic disruption detected (${Number(severity ?? 5).toFixed(1)} M). Health spend (${caps.healthPct}% GDP) shapes emergency response capacity; rapid retrofit protects grids and transport arteries.`;
      choices = [
        {
          label: "Deploy USAR Rescue & Seismic Grid Retrofit",
          costB: usarCost,
          stabilityDelta: 8,
          legitimacyDelta: 5,
          infraRepair: true,
        },
        {
          label: "Activate Civil Defense & Emergency Hospitals",
          costB: gridSafeCost,
          stabilityDelta: 5,
          legitimacyDelta: 4,
          fxDelta: -1,
        },
        {
          label: "Issue Evacuation & Aftershock Watch Only",
          costB: 0,
          stabilityDelta: -4,
          legitimacyDelta: -3,
        },
      ];
    } else if (cls.category === "wildfire_drought") {
      const aerialCost = scaleCost(0.42);
      const waterDivertCost = scaleCost(coastal ? 0.34 : 0.45);
      diagnostic = `Heat/wildfire pressure hits freshwater balance (Country H2O stress: ${caps.waterStressPct}% · Arable: ${caps.arablePct}%). ${coastal ? "Coastal RO reserves can buffer agricultural pumps." : "Inland reservoir & aerial suppression recommended."}`;
      choices = [
        {
          label: "Aerial Water-Bombing & Firebreak Containment",
          costB: aerialCost,
          stabilityDelta: 7,
          legitimacyDelta: 4,
          waterDelta: 5,
        },
        {
          label: coastal ? "Boost Coastal Desalination & Aquifer Release" : "Divert River Aqueducts & Shield Farms",
          costB: waterDivertCost,
          stabilityDelta: 4,
          waterDelta: coastal ? 10 : 7,
          inflationDelta: -0.25,
        },
        {
          label: "Ration Rural Irrigation Pumps (No Spend)",
          costB: 0,
          stabilityDelta: -3,
          waterDelta: -4,
          legitimacyDelta: -2,
        },
      ];
    } else if (cls.category === "flood_storm") {
      const barrierCost = scaleCost(0.45);
      const captureCost = scaleCost(0.3);
      diagnostic = `Heavy storm/flooding threatens ${coastal ? "coastal ports and urban drainage" : "inland transport basins"}. Capturing runoff can recharge low reservoirs.`;
      choices = [
        {
          label: "Mobilize Flood Barriers & Port Pumping Crews",
          costB: barrierCost,
          stabilityDelta: 8,
          legitimacyDelta: 4,
          waterDelta: 4,
          infraRepair: true,
        },
        {
          label: "Divert Storm Surge into Strategic Reservoirs",
          costB: captureCost,
          stabilityDelta: 4,
          waterDelta: 11,
          inflationDelta: -0.15,
        },
        {
          label: "Issue Shelter-in-Place Bulletins Only",
          costB: 0,
          stabilityDelta: -3,
          legitimacyDelta: -2,
          waterDelta: 1,
        },
      ];
    } else if (cls.category === "conflict") {
      const defCost = scaleCost(0.58);
      const envoyCost = scaleCost(0.24);
      diagnostic = `Escalation impacts risk premia and border security (Defense baseline: ${caps.milPct}% GDP). Choose military hardening or diplomatic de-escalation.`;
      choices = [
        {
          label: "Harden Border Air Defense & Civil Shelters",
          costB: defCost,
          stabilityDelta: 6,
          legitimacyDelta: 4,
          readinessDelta: 0.1,
        },
        {
          label: "De-Escalation Envoy & Sovereign FX Buffer",
          costB: envoyCost,
          stabilityDelta: 4,
          fxDelta: -4,
          inflationDelta: -0.2,
        },
        {
          label: "Maintain Standard Security Alert (No Spend)",
          costB: 0,
          stabilityDelta: -3,
          fxDelta: 3,
        },
      ];
    } else if (cls.category === "economic_fx") {
      const fxCost = scaleCost(0.48);
      const foodCost = scaleCost(0.32);
      diagnostic = `Macro/currency turbulence targets price stability (Trade openness: ${caps.tradePct}% · CPI: ${round1(simState.nations[iso3]?.inflationPct ?? caps.inflationPct)}%).`;
      choices = [
        {
          label: "Central Bank FX Buffer & Export Credit Window",
          costB: fxCost,
          fxDelta: -8,
          inflationDelta: -1.4,
          stabilityDelta: 3,
        },
        {
          label: "Targeted Essential Food & Freight Subsidy",
          costB: foodCost,
          inflationDelta: -1.9,
          legitimacyDelta: 6,
          stabilityDelta: 4,
        },
        {
          label: "Free-Float Market Adjustment (No Spend)",
          costB: 0,
          fxDelta: 4,
          inflationDelta: 0.5,
          legitimacyDelta: -3,
        },
      ];
    } else if (cls.category === "energy_grid") {
      const turbineCost = scaleCost(0.5);
      const smartDiscount = caps.internetPct >= 65 || caps.renewSharePct >= 25 ? 0.72 : 1.0;
      const smartCost = round2(scaleCost(0.35) * smartDiscount);
      diagnostic = `Power grid stress threatens output (Elec access: ${caps.elecAccessPct}% · Net literacy/digital: ${caps.internetPct}%). ${smartDiscount < 1 ? "High digital readiness lowers Smart-Grid dispatch costs by 28%." : ""}`;
      choices = [
        {
          label: "Dispatch Mobile Peaker Turbines (+400 MW Grid)",
          costB: turbineCost,
          powerMwDelta: 400,
          stabilityDelta: 6,
          legitimacyDelta: 4,
        },
        {
          label: "Smart-Grid Peak Shifting & Renewable Dispatch (+240 MW)",
          costB: smartCost,
          powerMwDelta: 240,
          stabilityDelta: 5,
          scienceDelta: 2.5,
        },
        {
          label: "Scheduled Industrial Load Shedding",
          costB: 0,
          stabilityDelta: -4,
          legitimacyDelta: -3,
        },
      ];
    } else {
      diagnostic = `Civil pressure reported in ${country.name ?? iso3}. Health (${caps.healthPct}% GDP) and reserve depth govern recovery speed.`;
      choices = [
        {
          label: "Deploy National Relief & Infrastructure Fund",
          costB: scaleCost(0.38),
          stabilityDelta: 7,
          legitimacyDelta: 5,
        },
        {
          label: "Economic Reserve Stabilization Buffer",
          costB: scaleCost(0.28),
          stabilityDelta: 3,
          fxDelta: -4,
        },
        {
          label: "Municipal Containment Advisory",
          costB: 0,
          stabilityDelta: -2,
          legitimacyDelta: -2,
        },
      ];
    }
  } else {
    const aidCost = scaleCost(0.3);
    if (cls.category === "earthquake" || cls.category === "flood_storm" || cls.category === "wildfire_drought") {
      diagnostic = `Disaster in ${country.name ?? iso3} (${cls.label}). Dispatching specialized disaster aid boosts popular union affinity sharply.`;
      choices = [
        {
          label:
            cls.category === "earthquake"
              ? "Air-Lift Heavy USAR Teams & Field Hospital"
              : cls.category === "wildfire_drought"
                ? "Dispatch Firefighting Planes & Water Tankers"
                : "Send Flood Rescue Engineers & Relief Cargo",
          costB: aidCost,
          stabilityDelta: 8,
          waterDelta: cls.category === "wildfire_drought" ? 6 : 2,
          affinityDelta: 13,
        },
        {
          label: "Deliver Emergency Food & Medical Kits",
          costB: round2(aidCost * 0.55),
          stabilityDelta: 4,
          affinityDelta: 7,
        },
        {
          label: "Issue Official Condolences Only",
          costB: 0,
          affinityDelta: 2,
        },
      ];
    } else if (cls.category === "energy_grid" || cls.category === "economic_fx") {
      diagnostic = `${country.name ?? iso3} faces acute ${cls.category === "energy_grid" ? "energy" : "macro FX"} pressure. Emergency swaps build durable economic influence.`;
      choices = [
        {
          label: cls.category === "energy_grid" ? "Extend Emergency Grid/Fuel Swap Line" : "Extend Bilateral Currency Swap Line",
          costB: aidCost,
          stabilityDelta: 6,
          fxDelta: cls.category === "economic_fx" ? -6 : -2,
          powerMwDelta: cls.category === "energy_grid" ? 200 : 0,
          affinityDelta: 12,
        },
        {
          label: "Issue Technical Stabilization Advisory",
          costB: 0,
          affinityDelta: 3,
        },
      ];
    } else {
      diagnostic = `Security/diplomatic strain in ${country.name ?? iso3}. Humanitarian corridors build soft-power legitimacy across borders.`;
      choices = [
        {
          label: "Sponsor Ceasefire Envoy & Relief Corridor",
          costB: aidCost,
          stabilityDelta: 7,
          affinityDelta: 11,
        },
        {
          label: "Issue Diplomatic Briefing Only",
          costB: 0,
          affinityDelta: 2,
        },
      ];
    }
  }

  return {
    id: `crisis_${idHash}`,
    idHash,
    title,
    iso3,
    source,
    topic,
    severity,
    url,
    category: cls.category,
    categoryLabel: `[${pestelTag.key}] ${cls.label}`,
    pestelKey: pestelTag.key,
    pestelName: pestelTag.name,
    polarity: cls.polarity,
    diagnostic,
    tickWeek: simState.tickWeek,
    choices: choices.map((ch) => ({
      ...ch,
      effectSummary: ch.effectSummary ?? formatEffectPreview(ch),
    })),
  };
}

/**
 * Ingest live telemetry overlay safely without mutating Treasury, builtByHex, or borders.
 * Applies positive and negative climate/FX/news effects, deduplicates by id_hash/id, and sets cooldowns.
 */
export function ingestLiveOverlay(simState, worldState, overlay, opts = {}) {
  if (!overlay) return simState;
  const queueCrises = opts.queueInitialCrises !== false;
  const countries = getCountriesMap(worldState, null);

  worldState?.updateLiveOverlay?.(overlay);
  simState.liveOverlay = overlay;
  if (overlay.weather_by_iso3) {
    simState.weatherByIso3 = { ...overlay.weather_by_iso3 };
  }
  if (overlay.fx_rates) {
    const incomingRates = overlay.fx_rates.rates ?? {};
    const hadRates = simState.fxRates?.rates && Object.keys(simState.fxRates.rates).length > 0;
    if (!simState.initialFxRates) simState.initialFxRates = {};
    if (!hadRates) {
      simState.fxRates = {
        base: overlay.fx_rates.base ?? "USD",
        updated_at: overlay.fx_rates.updated_at ?? overlay.synced_at ?? null,
        rates: { ...incomingRates },
      };
      for (const [cur, val] of Object.entries(incomingRates)) {
        if (Number.isFinite(Number(val)) && Number(val) > 0) {
          simState.initialFxRates[cur] = Number(val);
        }
      }
    } else {
      simState.fxRates.updated_at = overlay.fx_rates.updated_at ?? overlay.synced_at ?? simState.fxRates.updated_at;
      const fxShiftByCurrency = new Map();
      for (const [cur, val] of Object.entries(incomingRates)) {
        const numVal = Number(val);
        if (!Number.isFinite(numVal) || numVal <= 0) continue;
        const oldInit = simState.initialFxRates[cur];
        const oldCur = simState.fxRates.rates[cur];
        if (oldInit && oldInit > 0) {
          fxShiftByCurrency.set(cur, (numVal - oldInit) / oldInit);
        }
        const driftRatio = oldInit && oldCur ? oldCur / oldInit : 1.0;
        simState.initialFxRates[cur] = numVal;
        simState.fxRates.rates[cur] = Number((numVal * driftRatio).toFixed(4));
      }
      // Reflect real-world FX strengthening (-) or depreciation (+) on nation FX stress without touching Treasury directly
      if (fxShiftByCurrency.size > 0) {
        for (const [iso, nat] of Object.entries(simState.nations)) {
          const cur = countries[iso]?.currency ?? "USD";
          if (cur === "USD" || PEGGED_CURRENCIES.has(cur)) continue;
          const shift = fxShiftByCurrency.get(cur) ?? 0;
          if (Math.abs(shift) >= 0.005) {
            nat.fxRateDeltaPct = round2(clamp((nat.fxRateDeltaPct ?? 0) + shift * 100, -35, 120));
          }
          if (queueCrises && shift >= 0.015) {
            nat.fxStress = round1(clamp(nat.fxStress + 1.5, 0, 100));
          } else if (queueCrises && shift <= -0.015) {
            nat.fxStress = round1(clamp(nat.fxStress - 1.5, 0, 100));
          }
        }
      }
    }
  }

  // Replace current visual hazards snapshot cleanly (never duplicates on re-sync)
  simState.activeHazards = (overlay.hazards ?? []).map((hz) => ({
    id: hz.id ?? hz.id_hash ?? `${hz.source}:${hz.title}`,
    title: hz.title,
    lat: hz.lat,
    lon: hz.lon,
    iso3: hz.matched_iso3 ?? hz.iso3 ?? null,
    source: hz.source ?? "Hazard",
    magnitude: hz.magnitude ?? hz.severity ?? 4.5,
    severity: hz.magnitude ?? hz.severity ?? 4.5,
    url: hz.url ?? null,
  }));

  simState.newsFeed = (overlay.news ?? []).slice(0, 60);

  const candidates = [];
  for (const hz of overlay.hazards ?? []) {
    const hash = String(hz.id_hash ?? hz.id ?? `${hz.source}:${hz.title}`);
    const iso = hz.matched_iso3 ?? hz.iso3 ?? null;
    const mag = Number(hz.magnitude ?? hz.severity ?? 4.5);
    if (iso && simState.provinces[iso] && (mag >= 4.8 || hz.source === "EONET")) {
      candidates.push({ hash, title: hz.title, iso3: iso, source: hz.source ?? "USGS/EONET", topic: hz.category ?? "hazard", severity: mag, url: hz.url ?? null });
    }
  }
  for (const item of overlay.news ?? []) {
    const hash = String(item.id_hash ?? item.id ?? `${item.outlet}:${item.title}`);
    const sev = Number(item.severity ?? 1);
    const matched = Array.isArray(item.matched_iso3) ? item.matched_iso3 : (item.matched_iso3 ? [item.matched_iso3] : []);
    const iso = matched.includes(simState.playerIso3) ? simState.playerIso3 : matched.find((x) => simState.provinces[x]);
    if (!iso) continue;
    const cls = classifyLiveEvent(item.title, item.topic, item.outlet, sev);
    if (sev >= 2 || cls.polarity === "positive") {
      candidates.push({ hash, title: item.title, iso3: iso, source: item.outlet ?? "RSS", topic: item.topic ?? "news", severity: sev, url: item.url ?? null });
    }
  }

  // Record active PESTEL live event drivers per province without directly mutating Treasury in ingestLiveOverlay
  const shouldSeedPestel = opts.seedPestelEvents !== false;
  if (shouldSeedPestel) {
    for (const ev of candidates) {
      const prov = simState.provinces[ev.iso3];
      if (!prov) continue;
      if (!Array.isArray(prov.pestelEvents)) prov.pestelEvents = [];
      if (!Array.isArray(prov._seenPestelHashes)) prov._seenPestelHashes = [];
      if (prov._seenPestelHashes.includes(ev.hash)) continue;
      prov._seenPestelHashes.push(ev.hash);
      if (prov._seenPestelHashes.length > 60) prov._seenPestelHashes.shift();
      const cls = classifyLiveEvent(ev.title, ev.topic, ev.source, ev.severity);
      const pestelTag = classifyPestelFactor(cls.category, ev.title, ev.topic, ev.source);
      prov.pestelEvents.push({
        hash: ev.hash,
        title: ev.title,
        source: ev.source,
        category: cls.category,
        polarity: cls.polarity,
        pestelKey: pestelTag.key,
        pestelName: pestelTag.name,
        severity: ev.severity,
        ttlWeeks: 8,
      });
      if (prov.pestelEvents.length > 6) {
        prov.pestelEvents.shift();
      }
    }
  }

  if (!queueCrises) {
    if (simState.provinces[simState.playerIso3] && worldState) {
      syncProvinceEconomyMetrics(simState, worldState, simState.provinces[simState.playerIso3]);
      recordPlayerEconomySnapshot(simState, worldState, false);
    }
    return simState;
  }

  // Prioritize player & direct neighbor events before distant global hazards so crisis queue stays relevant
  const playerIso = simState.playerIso3;
  const topo = worldState ? getTopology(worldState) : null;
  const neighborSet = new Set(topo?.landAdjProvs?.get(playerIso) ?? []);
  for (const edge of topo?.seaAdjProvs?.get(playerIso) ?? []) neighborSet.add(edge.peer);
  const rankCand = (ev) => (ev.iso3 === playerIso ? 0 : neighborSet.has(ev.iso3) ? 1 : 2);
  candidates.sort((a, b) => rankCand(a) - rankCand(b) || (b.severity ?? 0) - (a.severity ?? 0));

  for (const ev of candidates) {
    if (simState.seenEventHashes.has(ev.hash)) continue;
    simState.seenEventHashes.add(ev.hash);

    const cooldownUntil = simState.crisisCooldowns[ev.iso3] ?? -1;
    if (simState.tickWeek < cooldownUntil) continue;

    simState.crisisCooldowns[ev.iso3] = simState.tickWeek + 4;
    const card = makeCrisisCard(simState, worldState, ev.hash, ev.title, ev.iso3, ev.source, ev.topic, ev.severity, ev.url);
    if (simState.pendingCrises.length < 8) {
      simState.pendingCrises.push(card);
    }

    // Apply bounded positive or negative real-time event shock
    if (simState.liveCrisisShocks) {
      const prov = simState.provinces[ev.iso3];
      if (prov) {
        const delta = card.polarity === "positive" ? 1.5 : -2.0;
        prov.stability = round1(clamp(prov.stability + delta, 0, 100));
      }
    }
  }

  if (worldState) {
    for (const ev of candidates) {
      const p = simState.provinces[ev.iso3];
      if (p) syncProvinceEconomyMetrics(simState, worldState, p);
    }
    recordPlayerEconomySnapshot(simState, worldState, false);
  }

  return simState;
}

/**
 * Continue playing in Endless Sandbox after Victory or Defeat banner.
 */
export function continueSandbox(simState) {
  if (simState.outcome) {
    simState.outcome.sandboxContinued = true;
    if (simState.outcome.status === "defeat") {
      const origProv = simState.provinces[simState.originalPlayerIso3];
      if (origProv && origProv.legitimacy <= 0) origProv.legitimacy = 15;
    }
  }
  simState.sandboxMode = true;
  return simState;
}

/**
 * Compute Leadership Debrief Scorecard across fiscal, power grid, diplomatic, and HDI metrics.
 */
export function computeLeadershipScorecard(simState) {
  const playerIso = simState.playerIso3;
  const playerNat = simState.nations[playerIso];
  const ownedProvs = Object.values(simState.provinces).filter((p) => p.ownerIso3 === playerIso);

  const totalGdpB = ownedProvs.reduce((s, p) => s + p.gdp, 0) / 1e9;
  const initGdpB = Math.max(0.1, simState.metrics.playerInitialGdpB);
  const gdpGrowthPct = round1(((totalGdpB - initGdpB) / initGdpB) * 100);

  const totalGridWeeks = Math.max(1, simState.metrics.gridProvinceWeeks);
  const gridUptimePct = round1(
    simState.metrics.gridProvinceWeeks === 0
      ? (ownedProvs.some((p) => p.brownout) ? 50 : 100)
      : ((totalGridWeeks - simState.metrics.brownoutProvinceWeeks) / totalGridWeeks) * 100
  );

  const peacefulUnions = simState.peacefulUnions ?? 0;
  const warAnnexations = playerNat?.warAnnexations ?? 0;

  const avgStab = ownedProvs.reduce((s, p) => s + p.stability, 0) / Math.max(1, ownedProvs.length);
  const avgWater = ownedProvs.reduce((s, p) => s + p.waterScore, 0) / Math.max(1, ownedProvs.length);
  const avgLegit = ownedProvs.reduce((s, p) => s + p.legitimacy, 0) / Math.max(1, ownedProvs.length);
  const hdiDelta = round3(
    clamp(((avgStab - 65) * 0.0012 + (avgWater - 50) * 0.0008 + (gridUptimePct - 85) * 0.001) - warAnnexations * 0.015, -0.25, 0.25)
  );

  const fxStress = playerNat?.fxStress ?? 40;
  const infExcess = playerNat ? Math.max(0, playerNat.inflationPct - playerNat.initialInflationPct) : 10;
  const fxStability = round1(clamp(100 - fxStress * 1.3 - infExcess * 2.5, 0, 100));

  const score =
    gridUptimePct * 0.26 +
    fxStability * 0.22 +
    avgLegit * 0.22 +
    clamp(50 + gdpGrowthPct * 0.5, 0, 100) * 0.15 +
    clamp(peacefulUnions * 18, 0, 100) * 0.15 -
    warAnnexations * 8 -
    (simState.secessionEvents?.length ?? 0) * 10;

  let overallGrade = "C";
  if (simState.outcome?.status === "defeat" && !simState.outcome.sandboxContinued) overallGrade = "F";
  else if (score >= 88) overallGrade = "S";
  else if (score >= 76) overallGrade = "A";
  else if (score >= 62) overallGrade = "B";
  else if (score >= 48) overallGrade = "C";
  else overallGrade = "D";

  const lessonsLearned = [];
  if (gridUptimePct < 90) {
    lessonsLearned.push("Provincial power deficits halted local GDP/science yields; expand interconnectors alongside generation.");
  } else {
    lessonsLearned.push("Sustained provincial power surplus preserved economic growth and public legitimacy.");
  }
  if (peacefulUnions > warAnnexations) {
    lessonsLearned.push("Peaceful referendums and confederations scaled union territory with 0% infrastructure loss.");
  }
  if (simState.metrics.warsDeclared > 0 || warAnnexations > 0) {
    lessonsLearned.push("Military campaigns triggered 25-45% hex damage, FX/inflation spikes, and multilateral sanctions.");
  }
  if ((simState.secessionEvents?.length ?? 0) > 0) {
    lessonsLearned.push("Neglected annexed provinces with low stability and high resistance seceded back to sovereign rule.");
  }
  if (fxStability < 70) {
    lessonsLearned.push("Chokepoint disruptions and war spending pressured currency stability; consider FX Liquidity Shield.");
  }

  return {
    overallGrade,
    gdpGrowthPct,
    gridUptimePct,
    peacefulUnions,
    warAnnexations,
    hdiDelta,
    fxStability,
    lessonsLearned,
  };
}

/**
 * Serialize simState + ownerByHex into a plain JSON-safe snapshot for localStorage.
 */
export function exportSaveState(simState, worldState = null) {
  const dedupChokepoints = {};
  const seen = new Set();
  for (const cp of Object.values(simState.chokepoints ?? {})) {
    if (seen.has(cp)) continue;
    seen.add(cp);
    dedupChokepoints[cp.name] = { ...cp };
  }

  return {
    version: 1,
    tickWeek: simState.tickWeek,
    speed: simState.speed,
    tickAccumulator: simState.tickAccumulator,
    playerIso3: simState.playerIso3,
    originalPlayerIso3: simState.originalPlayerIso3,
    commanderName: simState.commanderName ?? "Commander",
    liveCrisisShocks: simState.liveCrisisShocks,
    provinces: structuredClone(simState.provinces),
    nations: structuredClone(simState.nations),
    builtByHex: structuredClone(simState.builtByHex),
    contestedHexes: [...simState.contestedHexes],
    warDamageByHex: { ...simState.warDamageByHex },
    diplomacy: structuredClone(simState.diplomacy),
    chokepoints: dedupChokepoints,
    units: structuredClone(simState.units),
    nextUnitSeq: simState.nextUnitSeq,
    activeHazards: structuredClone(simState.activeHazards),
    newsFeed: structuredClone(simState.newsFeed),
    pendingCrises: structuredClone(simState.pendingCrises),
    resolvedCrises: structuredClone(simState.resolvedCrises),
    seenEventHashes: [...simState.seenEventHashes],
    crisisCooldowns: { ...simState.crisisCooldowns },
    secessionEvents: structuredClone(simState.secessionEvents),
    peacefulUnions: simState.peacefulUnions,
    history: structuredClone(simState.history),
    outcome: structuredClone(simState.outcome),
    sandboxMode: simState.sandboxMode,
    weatherByIso3: structuredClone(simState.weatherByIso3),
    fxRates: structuredClone(simState.fxRates),
    initialFxRates: structuredClone(simState.initialFxRates ?? {}),
    historySeries: structuredClone(simState.historySeries ?? []),
    lastBudget: structuredClone(simState.lastBudget ?? {}),
    warStats: structuredClone(simState.warStats ?? {}),
    metrics: structuredClone(simState.metrics),
    ownerByHex: worldState?.ownerByHex ? [...worldState.ownerByHex] : null,
  };
}

/**
 * Hydrate a saved snapshot back into a live simState and synchronize worldState ownership & borders.
 */
export function hydrateSaveState(raw, worldState) {
  const data = typeof raw === "string" ? JSON.parse(raw) : raw;
  const provinces = structuredClone(data.provinces ?? {});
  const nations = structuredClone(data.nations ?? {});
  const builtByHex = structuredClone(data.builtByHex ?? {});

  for (const prov of Object.values(provinces)) {
    if (!Array.isArray(prov.pestelEvents)) prov.pestelEvents = [];
    if (!Array.isArray(prov._seenPestelHashes)) prov._seenPestelHashes = [];
    for (const idx of prov.hexIndices ?? []) {
      if (!builtByHex[idx]) builtByHex[idx] = [];
      prov.buildings[idx] = builtByHex[idx];
      if (!data.ownerByHex && worldState?.ownerByHex && !worldState.hexes[idx]?.water) {
        worldState.ownerByHex[idx] = prov.ownerIso3;
      }
    }
  }

  if (Array.isArray(data.ownerByHex) && worldState?.ownerByHex) {
    const len = Math.min(data.ownerByHex.length, worldState.ownerByHex.length);
    for (let i = 0; i < len; i++) {
      worldState.ownerByHex[i] = data.ownerByHex[i];
    }
  }
  worldState?.recolorWorld?.(worldState.ownerByHex);

  const chokepoints = {};
  for (const cp of Object.values(data.chokepoints ?? {})) {
    const copy = { ...cp };
    chokepoints[copy.name] = copy;
    if (copy.id) chokepoints[copy.id] = copy;
  }

  const hydrated = {
    tickWeek: data.tickWeek ?? 0,
    speed: data.speed ?? 1,
    tickAccumulator: data.tickAccumulator ?? 0,
    playerIso3: data.playerIso3 ?? "EGY",
    originalPlayerIso3: data.originalPlayerIso3 ?? data.playerIso3 ?? "EGY",
    commanderName:
      typeof data.commanderName === "string" && data.commanderName.trim()
        ? data.commanderName.trim().slice(0, 80)
        : "Commander",
    liveCrisisShocks: Boolean(data.liveCrisisShocks ?? true),
    provinces,
    nations,
    unions: nations,
    builtByHex,
    contestedHexes: new Set(data.contestedHexes ?? []),
    warDamageByHex: { ...(data.warDamageByHex ?? {}) },
    diplomacy: structuredClone(data.diplomacy ?? {}),
    chokepoints,
    units: structuredClone(data.units ?? []),
    nextUnitSeq: data.nextUnitSeq ?? 1,
    activeHazards: structuredClone(data.activeHazards ?? []),
    newsFeed: structuredClone(data.newsFeed ?? []),
    pendingCrises: structuredClone(data.pendingCrises ?? []),
    resolvedCrises: structuredClone(data.resolvedCrises ?? []),
    seenEventHashes: new Set(data.seenEventHashes ?? []),
    crisisCooldowns: { ...(data.crisisCooldowns ?? {}) },
    secessionEvents: structuredClone(data.secessionEvents ?? []),
    peacefulUnions: data.peacefulUnions ?? 0,
    history: structuredClone(data.history ?? []),
    outcome: structuredClone(data.outcome ?? null),
    sandboxMode: Boolean(data.sandboxMode),
    bordersDirty: true,
    liveOverlay: worldState?.liveOverlay ?? null,
    weatherByIso3: structuredClone(data.weatherByIso3 ?? {}),
    fxRates: structuredClone(data.fxRates ?? { base: "USD", rates: {} }),
    initialFxRates: structuredClone(data.initialFxRates ?? {}),
    historySeries: structuredClone(data.historySeries ?? []),
    lastBudget: structuredClone(
      data.lastBudget ?? {
        revenueB: 0,
        baseTaxB: 0,
        buildingB: 0,
        pestelB: 0,
        powerExportB: 0,
        tollB: 0,
        upkeepB: 0,
        warBurnB: 0,
        netB: 0,
        gdpFlowWk: 0,
        scienceWk: 0,
      }
    ),
    warStats: structuredClone(data.warStats ?? {}),
    metrics: structuredClone(data.metrics ?? {
      playerInitialGdpB: 20,
      playerBaseHdi: 0.65,
      gridProvinceWeeks: 0,
      brownoutProvinceWeeks: 0,
      warsDeclared: 0,
      warCaptures: 0,
    }),
  };
  cacheChokepointDependents(hydrated, worldState);
  if (!Array.isArray(hydrated.historySeries) || hydrated.historySeries.length === 0) {
    recordPlayerEconomySnapshot(hydrated, worldState, false);
  }
  return hydrated;
}

/**
 * Compute detailed War Room status & symmetrical Warscore (-100 to +100)
 * for every active war of the player (Victoria 3 / HOI4 style).
 * @param {object} simState
 * @param {object} worldState
 * @param {string|null} [enemyIso3=null]
 * @returns {Array<object>}
 */
export function computeWarStatus(simState, worldState, enemyIso3 = null) {
  if (!simState || !worldState) return [];
  const playerIso = simState.playerIso3;
  const playerNat = simState.nations?.[playerIso];
  const origIso = simState.originalPlayerIso3 ?? playerIso;
  if (!playerNat) return [];

  const targets = enemyIso3
    ? (playerNat.atWarWith?.includes(enemyIso3) ? [enemyIso3] : [])
    : [...(playerNat.atWarWith ?? [])];

  const playerOrigProv = simState.provinces?.[origIso];
  const playerTotalHomeland = Math.max(1, playerOrigProv?.hexIndices?.length ?? 1);
  let playerHeldHomeland = 0;
  for (const idx of playerOrigProv?.hexIndices ?? []) {
    if (worldState.ownerByHex?.[idx] === playerIso) playerHeldHomeland += 1;
  }
  const playerHomelandPct = Math.round((playerHeldHomeland / playerTotalHomeland) * 100);
  const playerUnitsList = (simState.units ?? []).filter((u) => u.ownerIso3 === playerIso);
  let playerPower = 0;
  for (const u of playerUnitsList) {
    const spec = UNIT_CATALOG[u.type] ?? UNIT_CATALOG.infantry;
    playerPower += spec.strength * (0.25 + 0.75 * (u.readiness ?? 1)) * ((u.hp ?? 100) / 100);
  }

  return targets.map((enemy) => {
    const eProv = simState.provinces?.[enemy];
    const eCountry = worldState.countries?.[enemy];
    const eInitHexes = Math.max(1, eProv?.hexIndices?.length ?? 1);
    let eOwned = 0;
    for (const idx of eProv?.hexIndices ?? []) {
      if (worldState.ownerByHex?.[idx] === enemy) eOwned += 1;
    }
    const enemyHexLossPct = ((eInitHexes - eOwned) / eInitHexes) * 100;
    const capHex = eProv?.capitalHexIdx ?? -1;
    const enemyCapControlled = capHex >= 0 ? worldState.ownerByHex?.[capHex] === enemy : true;
    const enemyUnitsList = (simState.units ?? []).filter((u) => u.ownerIso3 === enemy);
    let enemyPower = 0;
    for (const u of enemyUnitsList) {
      const spec = UNIT_CATALOG[u.type] ?? UNIT_CATALOG.infantry;
      enemyPower += spec.strength * (0.25 + 0.75 * (u.readiness ?? 1)) * ((u.hp ?? 100) / 100);
    }

    const ws = simState.warStats?.[enemy] ?? {};
    const rel = simState.diplomacy?.[playerIso]?.[enemy];
    const powerEdge = ((playerPower - enemyPower) / Math.max(10, playerPower + enemyPower)) * 25;
    const battleEdge = clamp(((ws.battlesWon ?? 0) - (ws.battlesLost ?? 0)) * 4, -20, 20);
    const capBonus = !enemyCapControlled ? 28 : 0;
    const homelandPenalty = ((100 - playerHomelandPct) * 0.75);
    const rawScore = enemyHexLossPct * 0.75 + capBonus + powerEdge + battleEdge - homelandPenalty;
    const warScorePct = Math.round(clamp(rawScore, -100, 100));

    let verdict = "STALEMATE";
    if (warScorePct >= 45) verdict = "DECISIVE ADVANTAGE";
    else if (warScorePct >= 12) verdict = "ADVANCING";
    else if (warScorePct <= -15) verdict = "LOSING GROUND";

    return {
      enemyIso3: enemy,
      enemyName: eCountry?.name ?? enemy,
      warScorePct,
      verdict,
      enemyHexesOwned: eOwned,
      enemyHexesInitial: eInitHexes,
      enemyCapControlled,
      capitulationHexTarget: Math.floor(eInitHexes * 0.2),
      playerHomelandHeldPct: playerHomelandPct,
      playerUnitsCount: playerUnitsList.length,
      enemyUnitsCount: enemyUnitsList.length,
      playerPower: round1(playerPower),
      enemyPower: round1(enemyPower),
      battlesWon: ws.battlesWon ?? 0,
      battlesLost: ws.battlesLost ?? 0,
      hexesCaptured: ws.hexesCaptured ?? 0,
      hexesLost: ws.hexesLost ?? 0,
      lastBattle: ws.lastBattle ?? null,
      warExhaustion: round1(rel?.warExhaustion ?? 0),
      warBurnWk: 0.35,
    };
  });
}

/**
 * Compute unified executive status for Topbar deltas, Victoria 3-style Alert Pills,
 * Economic Pulse sparklines, and Victory Progress bars.
 * @param {object} simState
 * @param {object} worldState
 * @returns {object}
 */
export function computeExecutiveStatus(simState, worldState) {
  if (!simState) return null;
  const playerIso = simState.playerIso3;
  const playerNat = simState.nations?.[playerIso];
  const ownedProvs = Object.values(simState.provinces ?? {}).filter((p) => p.ownerIso3 === playerIso);
  const scorecard = computeLeadershipScorecard(simState);
  const wars = worldState ? computeWarStatus(simState, worldState) : [];
  const budget = simState.lastBudget ?? {
    revenueB: 0,
    baseTaxB: 0,
    buildingB: 0,
    pestelB: 0,
    powerExportB: 0,
    tollB: 0,
    upkeepB: 0,
    warBurnB: 0,
    netB: 0,
    gdpFlowWk: 0,
    scienceWk: 0,
  };
  const pestel = simState.provinces?.[playerIso]?.pestel ?? null;

  const totalLandHexes = (worldState?.hexes ?? []).filter((h) => !h.water && h.original_iso3).length || 1;
  let playerHexCount = 0;
  for (const prov of Object.values(simState.provinces ?? {})) {
    for (const idx of prov.hexIndices ?? []) {
      if (worldState?.ownerByHex?.[idx] === playerIso) playerHexCount += 1;
    }
  }
  const avgLegit = ownedProvs.length
    ? ownedProvs.reduce((s, p) => s + (p.legitimacy ?? 0), 0) / ownedProvs.length
    : 0;
  const allPowered = ownedProvs.length > 0 && ownedProvs.every((p) => !p.brownout && p.waterScore >= 55);
  const landSharePct = round1((playerHexCount / totalLandHexes) * 100);

  const milestones = [
    {
      id: "federation",
      title: "Regional Federation",
      targetLabel: "5+ Provinces & ≥60% Legitimacy",
      currentLabel: `${ownedProvs.length}/5 prov · ${Math.round(avgLegit)}%/60% legit`,
      progressPct: Math.min(100, Math.round(Math.min(1, ownedProvs.length / 5) * 65 + Math.min(1, avgLegit / 60) * 35)),
    },
    {
      id: "mastery",
      title: "Grid & HDI Mastery",
      targetLabel: "Wk 52+ · Full Surplus · +15% GDP · ≥80% Legit",
      currentLabel: `Wk ${simState.tickWeek}/52 · ${allPowered ? "Grid OK" : "Fix Grid/H2O"} · ${scorecard.gdpGrowthPct >= 0 ? "+" : ""}${scorecard.gdpGrowthPct}%/15%`,
      progressPct: Math.min(
        100,
        Math.round(
          Math.min(1, simState.tickWeek / 52) * 35 +
            (allPowered ? 25 : 5) +
            Math.min(1, Math.max(0, scorecard.gdpGrowthPct / 15)) * 20 +
            Math.min(1, avgLegit / 80) * 20
        )
      ),
    },
    {
      id: "hegemony",
      title: "Strategic Hegemony",
      targetLabel: "12+ Provinces or 35%+ Continental Land",
      currentLabel: `${ownedProvs.length}/12 prov · ${landSharePct}%/35% land`,
      progressPct: Math.min(100, Math.round(Math.max(ownedProvs.length / 12, landSharePct / 35) * 100)),
    },
  ];

  // Actionable Executive Alert Pills (Victoria 3 / Stellaris Outliner pattern)
  const alerts = [];
  for (const w of wars) {
    alerts.push({
      id: `war_${w.enemyIso3}`,
      level: w.warScorePct < 0 ? "danger" : "warn",
      icon: "⚔",
      label: `War: ${w.enemyIso3} (${w.warScorePct >= 0 ? "+" : ""}${w.warScorePct}%)`,
      sublabel: `${w.verdict} · -${w.warBurnWk}B/wk burn`,
      action: "open_diplomacy",
      targetIso3: w.enemyIso3,
    });
  }

  for (const prov of ownedProvs) {
    if (prov.brownout) {
      alerts.push({
        id: `brownout_${prov.iso3}`,
        level: "danger",
        icon: "⚡",
        label: `Brownout: ${prov.iso3}`,
        sublabel: "GDP & Science -50% — Build Power/Interconnector",
        action: "focus_hex",
        hexIdx: prov.capitalHexIdx,
      });
    }
    if (prov.ownerIso3 !== prov.iso3 && prov.resistance >= 50) {
      alerts.push({
        id: `resist_${prov.iso3}`,
        level: "warn",
        icon: "🏴",
        label: `Unrest: ${prov.iso3} (${Math.round(prov.resistance)}%)`,
        sublabel: "Risk of secession below 20% stability",
        action: "focus_hex",
        hexIdx: prov.capitalHexIdx,
      });
    } else if (prov.waterScore < 35) {
      alerts.push({
        id: `water_${prov.iso3}`,
        level: "warn",
        icon: "💧",
        label: `Water Deficit: ${prov.iso3} (${Math.round(prov.waterScore)}%)`,
        sublabel: "Build Desalination to protect growth",
        action: "focus_hex",
        hexIdx: prov.capitalHexIdx,
      });
    }
  }

  if ((simState.pendingCrises?.length ?? 0) > 0) {
    alerts.push({
      id: "pending_crises",
      level: "warn",
      icon: "⚠",
      label: `${simState.pendingCrises.length} Crisis Briefing${simState.pendingCrises.length > 1 ? "s" : ""}`,
      sublabel: "Decide response to protect stability",
      action: "open_crisis",
    });
  }

  // Check if any peaceful referendum candidate is ready right now
  const charterDisc = hasUnlock(playerNat, "union_charter") ? 15 : 0;
  const refThreshold = 70 - charterDisc;
  const playerLegit = simState.provinces?.[playerIso]?.legitimacy ?? 0;
  if (playerLegit >= 55 && playerNat) {
    const readyNeighbor = Object.entries(simState.diplomacy?.[playerIso] ?? {})
      .filter(([iso, rel]) => iso !== playerIso && simState.nations[iso] && rel.pact !== "war" && (rel.affinity ?? 0) >= refThreshold)
      .sort((a, b) => (b[1].affinity ?? 0) - (a[1].affinity ?? 0))[0];
    if (readyNeighbor) {
      alerts.push({
        id: `ref_ready_${readyNeighbor[0]}`,
        level: "ok",
        icon: "🕊",
        label: `Referendum Ready: ${readyNeighbor[0]}`,
        sublabel: `Affinity ${Math.round(readyNeighbor[1].affinity)}% — Peaceful Union`,
        action: "open_diplomacy",
        targetIso3: readyNeighbor[0],
      });
    }
  }

  if ((playerNat?.commandPoints ?? 0) >= 1) {
    alerts.push({
      id: "cp_ready",
      level: "info",
      icon: "★",
      label: `${playerNat.commandPoints} CP Promotion Ready`,
      sublabel: "Unlock Doctrine tier above map",
      action: "open_briefing",
    });
  }

  return {
    budget,
    pestel,
    historySeries: simState.historySeries ?? [],
    scorecard,
    wars,
    milestones,
    alerts: alerts.slice(0, 5),
  };
}
