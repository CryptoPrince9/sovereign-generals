/**
 * Dynamic world state, NW hill-shading, greedy border graph coloring,
 * and 12-lens cartographic color engine.
 * Pure ES module with zero DOM/window dependencies.
 */

import { makeGrid } from "./hex.js";

export const LENSES = Object.freeze([
  {
    id: "political",
    label: "Political Union",
    unit: "Territory",
    minLabel: "Sovereign",
    maxLabel: "Union",
    sourceNote: "Natural Earth 50m + Sovereign Simulation",
  },
  {
    id: "terrain",
    label: "Terrain & Elevation",
    unit: "m",
    minLabel: "0 m",
    maxLabel: "4000+ m",
    sourceNote: "Open-Meteo Elevation DEM + Natural Earth Rivers",
  },
  {
    id: "gdp",
    label: "GDP & Treasury",
    unit: "$B",
    minLabel: "Low",
    maxLabel: "High",
    sourceNote: "World Bank NY.GDP.MKTP.CD & NY.GDP.PCAP.CD",
  },
  {
    id: "population",
    label: "Population",
    unit: "M",
    minLabel: "Sparse",
    maxLabel: "Dense",
    sourceNote: "World Bank SP.POP.TOTL + Natural Earth Places",
  },
  {
    id: "power",
    label: "Power Grid",
    unit: "MW",
    minLabel: "Brownout",
    maxLabel: "Surplus",
    sourceNote: "World Bank EG.ELC.ACCS.ZS + Open-Meteo Solar/Wind",
  },
  {
    id: "water",
    label: "Water & Food",
    unit: "idx",
    minLabel: "Stressed",
    maxLabel: "Secure",
    sourceNote: "World Bank ER.H2O.FWST.ZS + AG.LND.ARBL.ZS",
  },
  {
    id: "military",
    label: "Military & Straits",
    unit: "idx",
    minLabel: "Quiet",
    maxLabel: "Frontline",
    sourceNote: "World Bank MS.MIL.XPND.GD.ZS + Active Units",
  },
  {
    id: "union_affinity",
    label: "Union Affinity",
    unit: "%",
    minLabel: "Hostile",
    maxLabel: "Union Ready",
    sourceNote: "Comparative GDP/HDI/Grid + Diplomatic Posture",
  },
  {
    id: "weather",
    label: "Live Weather",
    unit: "°C",
    minLabel: "Cool",
    maxLabel: "Extreme",
    sourceNote: "Open-Meteo Live Forecast",
  },
  {
    id: "hazards",
    label: "Hazards & News",
    unit: "idx",
    minLabel: "Calm",
    maxLabel: "Crisis",
    sourceNote: "NASA EONET + USGS + 11 EN/AR RSS Outlets",
  },
  {
    id: "infra",
    label: "Infrastructure",
    unit: "idx",
    minLabel: "Fragile",
    maxLabel: "Modern",
    sourceNote: "Hex Infra + Interconnectors + Supply Depots",
  },
  {
    id: "hdi",
    label: "HDI & Stability",
    unit: "HDI",
    minLabel: "Fragile",
    maxLabel: "High HDI",
    sourceNote: "Derived HDI + Provincial Stability",
  },
]);

export const LENS_MAP = Object.freeze(Object.fromEntries(LENSES.map((l) => [l.id, l])));

// 16 distinct cartographic polity colors (high contrast on dark ocean slate)
const POLITY_PALETTE = [
  "#c97b4b",
  "#5c9e6e",
  "#d4a64a",
  "#8a6bb8",
  "#4d9aa8",
  "#c85d63",
  "#7fa64e",
  "#b8749c",
  "#6a82c4",
  "#b58b4e",
  "#4ea68c",
  "#c47451",
  "#91944b",
  "#7772b8",
  "#c26c84",
  "#669c54",
];

const OCEAN_BASE = "#0d2236";
const OCEAN_CHOKEPOINT = "#184266";
const OCEAN_SEALANE = "#13324f";

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hexToRgb(hex) {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  const toByte = (x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function lerpColor(hexA, hexB, t) {
  const k = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k);
}

function rampColor(stops, t) {
  const k = clamp(t, 0, 1);
  if (k <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    if (k <= t1) {
      const [t0, c0] = stops[i - 1];
      const span = t1 - t0 || 1;
      return lerpColor(c0, c1, (k - t0) / span);
    }
  }
  return stops[stops.length - 1][1];
}

export function shadeHexColor(hexColor, shadeK) {
  const [r, g, b] = hexToRgb(hexColor);
  return rgbToHex(r * shadeK, g * shadeK, b * shadeK);
}

function hslToHex(hDeg, sPct, lPct) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = sPct / 100;
  const l = lPct / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Compute NW hill-shading factor per hex (1.0 for ocean/flat, ~0.72..1.26 for slopes).
 */
function computeShadeK(grid, hexes) {
  const shadeK = new Float32Array(hexes.length);
  const landElev = (idx, fallback) => {
    if (idx < 0) return fallback;
    const nh = hexes[idx];
    return nh.water ? fallback : (nh.elev_m ?? fallback);
  };

  for (let i = 0; i < hexes.length; i++) {
    const h = hexes[i];
    if (h.water) {
      shadeK[i] = 1.0;
      continue;
    }
    const selfE = h.elev_m ?? 0;
    const eE = landElev(grid.neighbour(i, 0), selfE);
    const eNE = landElev(grid.neighbour(i, 1), selfE);
    const eNW = landElev(grid.neighbour(i, 2), selfE);
    const eW = landElev(grid.neighbour(i, 3), selfE);
    const eSW = landElev(grid.neighbour(i, 4), selfE);
    const eSE = landElev(grid.neighbour(i, 5), selfE);

    // NW illumination: higher to SE/E and lower to NW/W means slope faces NW light.
    const grad = (eSE - eNW) * 1.0 + (eE - eW) * 0.7 + (eSW - eNE) * 0.25;
    const raw = 1.0 + Math.tanh(grad / 1100.0) * 0.24;
    shadeK[i] = clamp(raw, 0.72, 1.26);
  }
  return shadeK;
}

/**
 * Prepare world state, static indices, NW hill-shading, greedy border colors,
 * and the 12-lens color evaluator.
 */
export function prepareWorld(hexWorld, countriesData, citiesData, liveOverlay) {
  const hexes = hexWorld?.hexes ?? [];
  const grid = makeGrid(hexWorld?.grid ?? {}, hexes);
  const countries = countriesData?.countries ?? countriesData ?? {};
  const doctrines = countriesData?.doctrines ?? {};
  const cities = citiesData?.cities ?? [];
  const seaLanes = hexWorld?.sea_lanes ?? [];
  const chokepoints = hexWorld?.chokepoints ?? [];

  const citiesById = new Map();
  const citiesByHex = new Map();
  for (const c of cities) {
    citiesById.set(c.id, c);
    const hid = c.hex_id;
    if (hid !== undefined && hid !== null) {
      let arr = citiesByHex.get(hid);
      if (!arr) {
        arr = [];
        citiesByHex.set(hid, arr);
      }
      arr.push(c);
    }
  }
  for (const arr of citiesByHex.values()) {
    arr.sort((a, b) => Number(Boolean(b.is_capital)) - Number(Boolean(a.is_capital)) || (b.pop || 0) - (a.pop || 0));
  }

  const seaLaneHexSet = new Set();
  for (const lane of seaLanes) {
    if (lane.from_hex !== undefined) seaLaneHexSet.add(lane.from_hex);
    if (lane.to_hex !== undefined) seaLaneHexSet.add(lane.to_hex);
  }

  const ownerByHex = hexes.map((h) => h.owner_iso3 ?? null);
  const originalByHex = hexes.map((h) => h.original_iso3 ?? h.owner_iso3 ?? null);
  const shadeK = computeShadeK(grid, hexes);
  const stateColor = new Map();

  // Live telemetry indices (updated via updateLiveOverlay)
  const weatherByIso3 = new Map();
  const hazardHeatByIso3 = new Map();
  const newsHeatByIso3 = new Map();
  let currentOverlay = null;

  function updateLiveOverlay(overlay) {
    currentOverlay = overlay ?? null;
    weatherByIso3.clear();
    hazardHeatByIso3.clear();
    newsHeatByIso3.clear();

    if (!currentOverlay) return;

    const wMap = currentOverlay.weather_by_iso3 ?? {};
    for (const [iso, w] of Object.entries(wMap)) {
      weatherByIso3.set(iso, w);
    }

    for (const hz of currentOverlay.hazards ?? []) {
      const iso = hz.matched_iso3;
      if (!iso) continue;
      const mag = Number(hz.magnitude ?? 4.5);
      const weight = clamp((mag - 2.5) * 0.25, 0.25, 1.0);
      hazardHeatByIso3.set(iso, Math.max(hazardHeatByIso3.get(iso) ?? 0, weight));
    }

    for (const item of currentOverlay.news ?? []) {
      const sev = clamp(Number(item.severity ?? 1) * 0.14, 0.08, 0.45);
      for (const iso of item.matched_iso3 ?? []) {
        newsHeatByIso3.set(iso, Math.min(1.0, (newsHeatByIso3.get(iso) ?? 0) + sev));
      }
    }
  }

  function recolorWorld(newOwnerByHex) {
    if (Array.isArray(newOwnerByHex)) {
      const len = Math.min(newOwnerByHex.length, ownerByHex.length);
      for (let i = 0; i < len; i++) {
        ownerByHex[i] = newOwnerByHex[i] ?? null;
      }
    }

    stateColor.clear();
    const hardAdj = new Map();
    const softAdj = new Map();

    const ensureNode = (iso) => {
      if (!hardAdj.has(iso)) hardAdj.set(iso, new Set());
      if (!softAdj.has(iso)) softAdj.set(iso, new Set());
    };

    for (let i = 0; i < hexes.length; i++) {
      if (hexes[i].water) continue;
      const iso = ownerByHex[i];
      if (!iso) continue;
      ensureNode(iso);
      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        if (nb < 0 || hexes[nb].water) continue;
        const nbIso = ownerByHex[nb];
        if (nbIso && nbIso !== iso) {
          ensureNode(nbIso);
          hardAdj.get(iso).add(nbIso);
          hardAdj.get(nbIso).add(iso);
        }
      }
    }

    // Add sea-lane maritime neighbors as soft adjacency constraints
    for (const lane of seaLanes) {
      const a = lane.from_hex !== undefined ? ownerByHex[lane.from_hex] : lane.from_iso3;
      const b = lane.to_hex !== undefined ? ownerByHex[lane.to_hex] : lane.to_iso3;
      if (a && b && a !== b && hardAdj.has(a) && hardAdj.has(b)) {
        softAdj.get(a).add(b);
        softAdj.get(b).add(a);
      }
    }

    const order = [...hardAdj.keys()].sort((a, b) => {
      const diff = hardAdj.get(b).size - hardAdj.get(a).size;
      return diff !== 0 ? diff : a.localeCompare(b);
    });

    for (const iso of order) {
      const forbidden = new Set();
      for (const nb of hardAdj.get(iso)) {
        const c = stateColor.get(nb);
        if (c) forbidden.add(c);
      }
      const softAvoid = new Set();
      for (const nb of softAdj.get(iso)) {
        const c = stateColor.get(nb);
        if (c) softAvoid.add(c);
      }

      const start = hashStr(iso) % POLITY_PALETTE.length;
      let chosen = null;

      // Pass 1: avoid both land neighbors and sea-lane neighbors
      for (let offset = 0; offset < POLITY_PALETTE.length; offset++) {
        const cand = POLITY_PALETTE[(start + offset) % POLITY_PALETTE.length];
        if (!forbidden.has(cand) && !softAvoid.has(cand)) {
          chosen = cand;
          break;
        }
      }
      // Pass 2: avoid land neighbors strictly
      if (!chosen) {
        for (let offset = 0; offset < POLITY_PALETTE.length; offset++) {
          const cand = POLITY_PALETTE[(start + offset) % POLITY_PALETTE.length];
          if (!forbidden.has(cand)) {
            chosen = cand;
            break;
          }
        }
      }
      // Pass 3: deterministic HSL fallback if degree >= 16
      if (!chosen) {
        let hue = hashStr(iso) % 360;
        for (let step = 0; step < 36; step++) {
          const cand = hslToHex((hue + step * 37) % 360, 54, 52);
          if (!forbidden.has(cand)) {
            chosen = cand;
            break;
          }
        }
        chosen = chosen ?? "#8892a0";
      }
      stateColor.set(iso, chosen);
    }
  }

  function getProvince(simState, origIso, ownerIso) {
    if (!simState) return null;
    return simState.provinces?.[origIso] ?? simState.unions?.[ownerIso] ?? null;
  }

  function computeWaterColor(lensId, h, hexIdx, simState) {
    const tag = h.strategic_tag;
    const isChoke = typeof tag === "string" && tag.startsWith("chokepoint:");
    if (lensId === "military" && isChoke) {
      const cpName = tag.slice("chokepoint:".length);
      const cpState = simState?.chokepoints?.[cpName];
      if (cpState?.blockaded) return "#dc2626";
      return "#d4a024";
    }
    if (lensId === "weather") {
      const tNorm = clamp(((h.temp_c ?? 18) + 5) / 45, 0, 1);
      return rampColor([[0, "#0c2b4a"], [0.5, "#113c5c"], [1, "#1b4f6e"]], tNorm);
    }
    if (lensId === "hazards" && currentOverlay) {
      let localRisk = 0;
      for (const hz of currentOverlay.hazards ?? []) {
        if (hz.lat !== undefined && hz.lon !== undefined) {
          const d = Math.hypot(hz.lat - h.lat, hz.lon - h.lon);
          if (d < 3.5) localRisk = Math.max(localRisk, 1 - d / 3.5);
        }
      }
      if (localRisk > 0.15) return lerpColor(OCEAN_BASE, "#ef4444", localRisk * 0.75);
    }
    if (lensId === "infra" && (seaLaneHexSet.has(hexIdx) || isChoke)) {
      return isChoke ? OCEAN_CHOKEPOINT : OCEAN_SEALANE;
    }
    if (isChoke) return OCEAN_CHOKEPOINT;
    return OCEAN_BASE;
  }

  function computeLensColor(lensId, hexIdx, simState = null) {
    if (hexIdx < 0 || hexIdx >= hexes.length) return OCEAN_BASE;
    const h = hexes[hexIdx];
    const owner = ownerByHex[hexIdx];
    const orig = originalByHex[hexIdx] ?? owner;
    const geoIso = orig ?? owner;

    if (h.water || !owner) {
      return computeWaterColor(lensId, h, hexIdx, simState);
    }

    const country = countries[owner] ?? countries[orig] ?? null;
    const provCountry = countries[geoIso] ?? country;
    const prov = getProvince(simState, orig, owner);
    const k = shadeK[hexIdx] ?? 1.0;

    switch (lensId) {
      case "political": {
        let base = stateColor.get(owner) ?? "#6b7280";
        if (simState?.contestedHexes?.has?.(hexIdx)) {
          base = lerpColor(base, "#f59e0b", 0.35);
        }
        return shadeHexColor(base, 0.86 + (k - 1.0) * 0.45);
      }

      case "terrain": {
        const elev = h.elev_m ?? 0;
        let base = rampColor(
          [
            [0.0, "#4b7f52"],
            [0.12, "#87a35c"],
            [0.32, "#b59b65"],
            [0.62, "#8c6954"],
            [1.0, "#dce3ea"],
          ],
          clamp(elev / 3800, 0, 1)
        );
        if ((h.river_rank ?? 0) > 0) {
          base = lerpColor(base, "#38bdf8", clamp(0.18 + h.river_rank * 0.08, 0.2, 0.5));
        }
        return shadeHexColor(base, k);
      }

      case "gdp": {
        const gdp =
          prov?.gdp ??
          provCountry?.total_gdp ??
          provCountry?.indicators?.["NY.GDP.MKTP.CD"]?.value ??
          2e9;
        const gdpPcap = provCountry?.indicators?.["NY.GDP.PCAP.CD"]?.value ?? 1500;
        const logTotal = clamp((Math.log10(Math.max(1e8, gdp)) - 8.5) / 3.8, 0, 1);
        const logPcap = clamp((Math.log10(Math.max(300, gdpPcap)) - 2.6) / 2.2, 0, 1);
        const t = logTotal * 0.65 + logPcap * 0.35;
        return rampColor(
          [
            [0.0, "#1e3a5f"],
            [0.45, "#0d9488"],
            [0.8, "#84cc16"],
            [1.0, "#facc15"],
          ],
          t
        );
      }

      case "population": {
        const pop =
          prov?.pop ??
          provCountry?.total_pop ??
          provCountry?.indicators?.["SP.POP.TOTL"]?.value ??
          1e6;
        const cityArr = citiesByHex.get(hexIdx);
        const cityBoost = cityArr ? clamp(Math.log10(Math.max(1e4, cityArr[0].pop || 5e4)) / 10, 0.15, 0.4) : 0;
        const t = clamp((Math.log10(Math.max(5e4, pop)) - 5.0) / 4.2 + cityBoost, 0, 1);
        return rampColor(
          [
            [0.0, "#1e293b"],
            [0.35, "#4338ca"],
            [0.7, "#f59e0b"],
            [1.0, "#ef4444"],
          ],
          t
        );
      }

      case "power": {
        let t;
        if (prov && typeof prov.powerMw === "number" && typeof prov.demandMw === "number") {
          const margin = (prov.powerMw - prov.demandMw) / Math.max(1, prov.demandMw);
          t = clamp((margin + 0.35) / 0.75, 0, 1);
        } else {
          const access = provCountry?.indicators?.["EG.ELC.ACCS.ZS"]?.value ?? 65;
          const renew = clamp(((h.solar_kw ?? 5) - 3.5) / 4.0 + (h.wind_ms ?? 4) / 16, 0, 1);
          t = clamp((access / 100) * 0.7 + renew * 0.3, 0, 1);
        }
        return rampColor(
          [
            [0.0, "#b91c1c"],
            [0.42, "#f59e0b"],
            [0.7, "#10b981"],
            [1.0, "#38bdf8"],
          ],
          t
        );
      }

      case "water": {
        const baseScore = prov?.waterScore ?? provCountry?.base_water_score ?? 50;
        const riverBonus = (h.river_rank ?? 0) * 7;
        const agriBonus = ((h.agri_score ?? 25) - 25) * 0.25;
        const t = clamp((baseScore + riverBonus + agriBonus) / 100, 0, 1);
        return rampColor(
          [
            [0.0, "#9a3412"],
            [0.35, "#d97706"],
            [0.65, "#65a30d"],
            [1.0, "#0284c7"],
          ],
          t
        );
      }

      case "military": {
        const milPct = country?.indicators?.["MS.MIL.XPND.GD.ZS"]?.value ?? 1.8;
        let t = clamp(milPct / 6.0, 0.05, 0.55);
        if (simState?.contestedHexes?.has?.(hexIdx)) t = 0.95;
        const hasUnit = simState?.units?.some?.((u) => u.hexIdx === hexIdx);
        if (hasUnit) t = Math.max(t, 0.8);
        const built = simState?.builtByHex?.[hexIdx];
        if (Array.isArray(built) && built.includes("command_hq")) t = Math.max(t, 0.7);
        return rampColor(
          [
            [0.0, "#1e293b"],
            [0.45, "#475569"],
            [0.75, "#f97316"],
            [1.0, "#ef4444"],
          ],
          t
        );
      }

      case "union_affinity": {
        const player = simState?.playerIso3 ?? null;
        if (player && owner === player) return "#eab308";
        let aff = null;
        if (player && simState?.diplomacy?.[player]?.[owner]?.affinity !== undefined) {
          aff = simState.diplomacy[player][owner].affinity;
        } else if (player && countries[player] && country) {
          aff = countries[player].doctrine_id === country.doctrine_id ? 62 : 42;
        } else {
          aff = 50;
        }
        return rampColor(
          [
            [0.0, "#991b1b"],
            [0.45, "#64748b"],
            [0.75, "#22c55e"],
            [1.0, "#10b981"],
          ],
          clamp(aff / 100, 0, 1)
        );
      }

      case "weather": {
        const liveW = weatherByIso3.get(geoIso);
        const tempC = liveW?.temp_c ?? h.temp_c ?? 22;
        const t = clamp((tempC - 2) / 42, 0, 1);
        return rampColor(
          [
            [0.0, "#38bdf8"],
            [0.38, "#34d399"],
            [0.7, "#f59e0b"],
            [1.0, "#dc2626"],
          ],
          t
        );
      }

      case "hazards": {
        let risk = Math.max(
          hazardHeatByIso3.get(geoIso) ?? 0,
          (newsHeatByIso3.get(geoIso) ?? 0) * 0.7
        );
        if (currentOverlay?.hazards) {
          for (const hz of currentOverlay.hazards) {
            if (hz.lat !== undefined && hz.lon !== undefined) {
              const d = Math.hypot(hz.lat - h.lat, hz.lon - h.lon);
              if (d < 3.0) risk = Math.max(risk, 1 - d / 3.0);
            }
          }
        }
        if (prov && typeof prov.resistance === "number") {
          risk = Math.max(risk, clamp(prov.resistance / 100, 0, 1) * 0.85);
        }
        return rampColor(
          [
            [0.0, "#1e293b"],
            [0.35, "#a16207"],
            [0.7, "#ea580c"],
            [1.0, "#ef4444"],
          ],
          clamp(risk, 0, 1)
        );
      }

      case "infra": {
        const builtCount = Array.isArray(simState?.builtByHex?.[hexIdx])
          ? simState.builtByHex[hexIdx].length
          : 0;
        const score = (h.infra_score ?? 40) + builtCount * 15;
        return rampColor(
          [
            [0.0, "#334155"],
            [0.45, "#2563eb"],
            [0.8, "#0ea5e9"],
            [1.0, "#38bdf8"],
          ],
          clamp(score / 100, 0, 1)
        );
      }

      case "hdi": {
        let hdiVal = provCountry?.base_hdi ?? 0.6;
        if (prov && typeof prov.stability === "number") {
          hdiVal = clamp(hdiVal * (0.65 + (prov.stability / 100) * 0.45), 0.2, 0.98);
        }
        const t = clamp((hdiVal - 0.35) / 0.55, 0, 1);
        return rampColor(
          [
            [0.0, "#b91c1c"],
            [0.45, "#eab308"],
            [0.8, "#22c55e"],
            [1.0, "#10b981"],
          ],
          t
        );
      }

      default:
        return stateColor.get(owner) ?? "#6b7280";
    }
  }

  updateLiveOverlay(liveOverlay);
  recolorWorld();

  return {
    grid,
    lon0: grid.lon0,
    hexes,
    countries,
    doctrines,
    cities,
    citiesById,
    citiesByHex,
    seaLanes,
    chokepoints,
    shadeK,
    ownerByHex,
    originalByHex,
    stateColor,
    get liveOverlay() {
      return currentOverlay;
    },
    recolorWorld,
    computeLensColor,
    updateLiveOverlay,
  };
}
