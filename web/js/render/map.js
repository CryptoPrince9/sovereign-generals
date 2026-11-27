/**
 * Layered HTML5 2D Canvas Cartographic Renderer (static offscreen cache + animated overlay).
 * Pure ES module: never touches window or document at import or render time.
 */

import { hexCorners } from "../hex.js";

export const Z = Object.freeze({
  WATER: 10,
  LAND: 20,
  GRID: 30,
  GLYPHS: 40,
  RIVERS_BORDERS: 50,
  CITIES: 60,
  INFRA: 65,
  UNITS: 75,
  LABELS: 90,
});

const R_EARTH_KM = 6371.0088;
const EE_A1 = 1.340264;
const EE_A2 = -0.081106;
const EE_A3 = 0.000893;
const EE_A4 = 0.003796;
const EE_M = Math.sqrt(3) / 2;

export const SATELLITE_BOUNDS_KM = Object.freeze({
  xMin: -17243.963,
  xMax: 17243.963,
  yMin: -8392.930,
  yMax: 8392.930,
});

const STRUCTURE_STYLE = Object.freeze({
  solar_wind: { color: "#facc15", glyph: "☀", tag: "SOL" },
  power_plant: { color: "#f97316", glyph: "⚡", tag: "PWR" },
  interconnector: { color: "#22d3ee", glyph: "⇄", tag: "GRD" },
  factory_zone: { color: "#fb923c", glyph: "⚙", tag: "FAC" },
  commercial_port: { color: "#38bdf8", glyph: "⚓", tag: "PRT" },
  transport_hub: { color: "#eab308", glyph: "═", tag: "TRN" },
  urban_district: { color: "#f472b6", glyph: "⌂", tag: "CTY" },
  irrigated_farm: { color: "#4ade80", glyph: "❦", tag: "FRM" },
  desalination: { color: "#06b6d4", glyph: "💧", tag: "H2O" },
  depot_port: { color: "#a3e635", glyph: "▣", tag: "DEP" },
  tech_campus: { color: "#c084fc", glyph: "◈", tag: "SCI" },
  command_hq: { color: "#f43f5e", glyph: "★", tag: "HQ" },
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Project world km (East, North) to canvas CSS pixel coordinates for viewport `vp`.
 * @param {number} xKm
 * @param {number} yKm
 * @param {object} vp
 * @returns {[number, number]}
 */
export function worldToCanvas(xKm, yKm, vp) {
  return [(xKm - vp.x0) * vp.scale, (vp.y1 - yKm) * vp.scale];
}

/**
 * Project geographic (lat, lon) in degrees to Equal Earth (x_km, y_km).
 * Matches data_pipeline/projection.py so live USGS/EONET lat/lon events align with hexes.
 */
export function equalEarthKm(lat, lon, lon0 = 0.0) {
  const phi = (lat * Math.PI) / 180;
  const lam = ((lon - lon0) * Math.PI) / 180;
  const sinTheta = clamp(EE_M * Math.sin(phi), -1, 1);
  const theta = Math.asin(sinTheta);
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const poly = EE_A1 + EE_A2 * t2 + t6 * (EE_A3 + EE_A4 * t2);
  const dpoly = EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2);
  const xKm = (R_EARTH_KM * (2 * EE_M * lam * Math.cos(theta))) / (1.5 * dpoly);
  const yKm = R_EARTH_KM * theta * poly;
  return [xKm, yKm];
}

function buildCornerOffsets(radiusKm, scale) {
  // Negate Y offset so +yKm (North) points upward (-py on Canvas2D).
  return hexCorners(0, 0, radiusKm).map(([dx, dy]) => [dx * scale, -dy * scale]);
}

function collectVisibleIndices(hexes, vp, padKm) {
  const minX = vp.x0 - padKm;
  const maxX = vp.x1 + padKm;
  const minY = vp.y0 - padKm;
  const maxY = vp.y1 + padKm;
  const out = [];
  for (let i = 0; i < hexes.length; i++) {
    const h = hexes[i];
    if (h.x_km >= minX && h.x_km <= maxX && h.y_km >= minY && h.y_km <= maxY) {
      out.push(i);
    }
  }
  return out;
}

function traceHexPath(ctx, cx, cy, cornerOffsets) {
  ctx.moveTo(cx + cornerOffsets[0][0], cy + cornerOffsets[0][1]);
  for (let k = 1; k < 6; k++) {
    ctx.lineTo(cx + cornerOffsets[k][0], cy + cornerOffsets[k][1]);
  }
  ctx.closePath();
}

function traceEdgeSegment(ctx, cx, cy, cornerOffsets, dir) {
  const cA = cornerOffsets[(dir + 5) % 6];
  const cB = cornerOffsets[dir];
  ctx.moveTo(cx + cA[0], cy + cA[1]);
  ctx.lineTo(cx + cB[0], cy + cB[1]);
}

function applyDprTransform(ctx, vp) {
  const dpr = vp.dpr ?? 1;
  if (typeof ctx.setTransform === "function") {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  } else if (dpr !== 1 && typeof ctx.scale === "function") {
    ctx.scale(dpr, dpr);
  }
}

function drawSatelliteLayer(ctx, vp, satImg, alpha) {
  if (!satImg || (satImg.complete === false && !satImg.width)) return false;
  const [sx0, sy1] = worldToCanvas(SATELLITE_BOUNDS_KM.xMin, SATELLITE_BOUNDS_KM.yMax, vp);
  const [sx1, sy0] = worldToCanvas(SATELLITE_BOUNDS_KM.xMax, SATELLITE_BOUNDS_KM.yMin, vp);
  const drawW = sx1 - sx0;
  const drawH = sy0 - sy1;
  if (!(drawW > 0 && drawH > 0)) return false;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(satImg, sx0, sy1, drawW, drawH);
  ctx.restore();
  return true;
}

function isSatelliteActive(worldState, options) {
  return Boolean(
    options?.showSatellite &&
    options?.satelliteImage &&
    Math.abs(worldState?.lon0 ?? 0) < 0.5
  );
}

function drawWaterAndSeaLanes(ctx, vp, worldState, visibleIndices, cornerOffsets, options) {
  const cssW = vp.cssWidth ?? (vp.x1 - vp.x0) * vp.scale;
  const cssH = vp.cssHeight ?? (vp.y1 - vp.y0) * vp.scale;
  const { hexes, seaLanes, computeLensColor } = worldState;
  const lensId = options.lensId ?? "political";
  const satActive = isSatelliteActive(worldState, options);

  // 1. Ocean backdrop (with optional Equal Earth Blue Marble ocean bathymetry)
  ctx.fillStyle = satActive ? "#06111e" : "#0b1e30";
  ctx.fillRect(0, 0, cssW, cssH);
  if (satActive) {
    drawSatelliteLayer(ctx, vp, options.satelliteImage, 0.72);
  }

  // Shade special water hexes (chokepoints, weather, hazards, infra)
  ctx.save();
  if (satActive) ctx.globalAlpha = 0.48;
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    if (!h.water && worldState.ownerByHex[idx]) continue;
    const col = computeLensColor(lensId, idx, options.simState ?? null);
    if (col === "#0d2236") continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    ctx.fillStyle = col;
    ctx.beginPath();
    traceHexPath(ctx, cx, cy, cornerOffsets);
    ctx.fill();
  }
  ctx.restore();

  // 2. Navigable sea-lane dashed arcs
  if (options.showRoutes === false || !Array.isArray(seaLanes) || seaLanes.length === 0) return;

  const gridById = worldState.grid?.byId;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.30)";
  ctx.lineWidth = clamp(vp.scale * 16, 1.0, 2.2);
  ctx.setLineDash([6, 5]);

  for (const lane of seaLanes) {
    const fromIdx = gridById?.get(lane.from_hex) ?? lane.from_hex;
    const toIdx = gridById?.get(lane.to_hex) ?? lane.to_hex;
    const a = hexes[fromIdx];
    const b = hexes[toIdx];
    if (!a || !b) continue;
    if (
      Math.max(a.x_km, b.x_km) < vp.x0 - 400 ||
      Math.min(a.x_km, b.x_km) > vp.x1 + 400 ||
      Math.max(a.y_km, b.y_km) < vp.y0 - 400 ||
      Math.min(a.y_km, b.y_km) > vp.y1 + 400
    ) {
      continue;
    }
    const [ax, ay] = worldToCanvas(a.x_km, a.y_km, vp);
    const [bx, by] = worldToCanvas(b.x_km, b.y_km, vp);
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5 - Math.hypot(bx - ax, by - ay) * 0.08;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    if (typeof ctx.quadraticCurveTo === "function") {
      ctx.quadraticCurveTo(mx, my, bx, by);
    } else {
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.restore();
}

function drawLandFills(ctx, vp, worldState, simState, visibleIndices, cornerOffsets, options) {
  const { hexes, ownerByHex, computeLensColor } = worldState;
  const lensId = options.lensId ?? "political";
  const satActive = isSatelliteActive(worldState, options);

  if (satActive) {
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k < visibleIndices.length; k++) {
      const idx = visibleIndices[k];
      const h = hexes[idx];
      if (h.water || !ownerByHex[idx]) continue;
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      traceHexPath(ctx, cx, cy, cornerOffsets);
    }
    ctx.clip();
    drawSatelliteLayer(ctx, vp, options.satelliteImage, 0.96);
    ctx.globalAlpha = lensId === "political" ? 0.34 : 0.5;
    for (let k = 0; k < visibleIndices.length; k++) {
      const idx = visibleIndices[k];
      const h = hexes[idx];
      if (h.water || !ownerByHex[idx]) continue;
      const fill = computeLensColor(lensId, idx, simState);
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      ctx.fillStyle = fill;
      ctx.beginPath();
      traceHexPath(ctx, cx, cy, cornerOffsets);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    if (h.water || !ownerByHex[idx]) continue;
    const fill = computeLensColor(lensId, idx, simState);
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    ctx.fillStyle = fill;
    ctx.beginPath();
    traceHexPath(ctx, cx, cy, cornerOffsets);
    ctx.fill();
  }
}

function drawHexGrid(ctx, vp, worldState, visibleIndices, cornerOffsets, hexR) {
  if (hexR < 4.5) return;
  const { hexes, ownerByHex } = worldState;
  const alpha = clamp((hexR - 4.5) / 22, 0.03, 0.12);

  ctx.save();
  ctx.strokeStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    if (h.water || !ownerByHex[idx]) continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    traceHexPath(ctx, cx, cy, cornerOffsets);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBiomeGlyphs(ctx, vp, worldState, visibleIndices, hexR, satActive = false) {
  if (hexR < 10) return;
  const { hexes, ownerByHex } = worldState;
  const gSize = clamp(hexR * 0.28, 3, 9);

  ctx.save();
  ctx.lineWidth = clamp(hexR * 0.055, 0.8, 1.6);

  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    if (h.water || !ownerByHex[idx]) continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    const biome = h.biome ?? "";

    if (biome === "alpine" || biome === "highland" || (h.elev_m ?? 0) >= 1300) {
      ctx.strokeStyle = satActive ? "rgba(241, 245, 249, 0.24)" : "rgba(241, 245, 249, 0.32)";
      ctx.beginPath();
      ctx.moveTo(cx - gSize, cy + gSize * 0.55);
      ctx.lineTo(cx - gSize * 0.15, cy - gSize * 0.65);
      ctx.lineTo(cx + gSize * 0.45, cy + gSize * 0.3);
      ctx.lineTo(cx + gSize * 0.85, cy - gSize * 0.2);
      ctx.lineTo(cx + gSize * 1.25, cy + gSize * 0.55);
      ctx.stroke();
    } else if (satActive) {
      continue;
    } else if (biome === "arid_desert") {
      ctx.strokeStyle = "rgba(253, 224, 71, 0.22)";
      ctx.beginPath();
      ctx.moveTo(cx - gSize, cy + 1);
      if (typeof ctx.quadraticCurveTo === "function") {
        ctx.quadraticCurveTo(cx - gSize * 0.3, cy - gSize * 0.45, cx, cy);
        ctx.quadraticCurveTo(cx + gSize * 0.35, cy + gSize * 0.45, cx + gSize, cy - 1);
      } else {
        ctx.lineTo(cx + gSize, cy - 1);
      }
      ctx.stroke();
    } else if (biome === "tropical_rainforest" || biome === "savanna") {
      ctx.fillStyle = "rgba(22, 101, 52, 0.28)";
      ctx.beginPath();
      ctx.arc(cx - gSize * 0.35, cy, gSize * 0.34, 0, Math.PI * 2);
      ctx.arc(cx + gSize * 0.35, cy + gSize * 0.15, gSize * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (biome === "mediterranean" || biome === "temperate_grassland" || (h.agri_score ?? 0) >= 58) {
      ctx.strokeStyle = "rgba(190, 242, 100, 0.20)";
      ctx.beginPath();
      ctx.moveTo(cx - gSize * 0.7, cy - gSize * 0.25);
      ctx.lineTo(cx + gSize * 0.7, cy - gSize * 0.25);
      ctx.moveTo(cx - gSize * 0.6, cy + gSize * 0.25);
      ctx.lineTo(cx + gSize * 0.6, cy + gSize * 0.25);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawRiversAndBorders(ctx, vp, worldState, visibleIndices, cornerOffsets, hexR) {
  const { grid, hexes, ownerByHex, originalByHex } = worldState;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // 1. Rivers (river_rank > 0 blue segments)
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    if (h.water || (h.river_rank ?? 0) <= 0) continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    let linked = false;

    ctx.strokeStyle = "rgba(56, 189, 248, 0.78)";
    ctx.lineWidth = clamp(1.0 + h.river_rank * 0.55 + hexR * 0.04, 1.2, 4.2);

    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(idx, d);
      if (nb < 0) continue;
      const nh = hexes[nb];
      if ((nh.river_rank ?? 0) > 0 || nh.water) {
        if (nb > idx || nh.water) {
          const [nx, ny] = worldToCanvas(nh.x_km, nh.y_km, vp);
          const mx = (cx + nx) * 0.5 + (ny - cy) * 0.06;
          const my = (cy + ny) * 0.5 - (nx - cx) * 0.06;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          if (typeof ctx.quadraticCurveTo === "function") {
            ctx.quadraticCurveTo(mx, my, nx, ny);
          } else {
            ctx.lineTo(nx, ny);
          }
          ctx.stroke();
          linked = true;
        }
      }
    }

    if (!linked) {
      ctx.beginPath();
      ctx.moveTo(cx - hexR * 0.35, cy - hexR * 0.15);
      ctx.lineTo(cx + hexR * 0.35, cy + hexR * 0.15);
      ctx.stroke();
    }
  }

  // 2. Internal constituent provincial borders (dashed, subtle) where owner matches but original differs
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = "rgba(248, 250, 252, 0.44)";
  ctx.lineWidth = clamp(hexR * 0.06, 0.9, 1.7);
  ctx.beginPath();
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    const owner = ownerByHex[idx];
    if (h.water || !owner) continue;
    const orig = originalByHex?.[idx] ?? owner;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);

    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(idx, d);
      if (nb < 0 || nb <= idx) continue;
      const nh = hexes[nb];
      if (nh.water || ownerByHex[nb] !== owner) continue;
      const nbOrig = originalByHex?.[nb] ?? ownerByHex[nb];
      if (nbOrig !== orig) {
        traceEdgeSegment(ctx, cx, cy, cornerOffsets, d);
      }
    }
  }
  ctx.stroke();

  // 3. Coastlines & solid outer sovereign borders (reset dash first)
  ctx.setLineDash([]);

  // Coastlines (land bordering water or grid edge)
  ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
  ctx.lineWidth = clamp(hexR * 0.08, 1.0, 2.2);
  ctx.beginPath();
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    const owner = ownerByHex[idx];
    if (h.water || !owner) continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);

    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(idx, d);
      if (nb < 0 || hexes[nb].water || !ownerByHex[nb]) {
        traceEdgeSegment(ctx, cx, cy, cornerOffsets, d);
      }
    }
  }
  ctx.stroke();

  // International / Union outer borders between distinct sovereigns
  ctx.strokeStyle = "#090f18";
  ctx.lineWidth = clamp(hexR * 0.14, 1.6, 3.6);
  ctx.beginPath();
  for (let k = 0; k < visibleIndices.length; k++) {
    const idx = visibleIndices[k];
    const h = hexes[idx];
    const owner = ownerByHex[idx];
    if (h.water || !owner) continue;
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);

    for (let d = 0; d < 6; d++) {
      const nb = grid.neighbour(idx, d);
      if (nb < 0 || hexes[nb].water || !ownerByHex[nb]) continue;
      if (ownerByHex[nb] !== owner && idx < nb) {
        traceEdgeSegment(ctx, cx, cy, cornerOffsets, d);
      }
    }
  }
  ctx.stroke();

  // Crisp inner highlight on sovereign outer borders
  ctx.strokeStyle = "rgba(248, 250, 252, 0.55)";
  ctx.lineWidth = clamp(hexR * 0.055, 0.75, 1.4);
  ctx.stroke();

  ctx.restore();
}

function drawCities(ctx, vp, worldState, visibleIndices, hexR) {
  const { hexes, citiesByHex } = worldState;
  if (!citiesByHex || citiesByHex.size === 0) return;

  ctx.save();
  const visibleSet = new Set(visibleIndices);

  for (const [hexId, list] of citiesByHex.entries()) {
    const idx = worldState.grid?.byId?.get(hexId) ?? hexId;
    if (!visibleSet.has(idx) || !list || list.length === 0) continue;
    const h = hexes[idx];
    if (!h) continue;

    const city = list[0];
    const isCap = Boolean(city.is_capital);
    if (!isCap && hexR < 6.5 && (city.pop ?? 0) < 1200000) continue;

    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);

    if (isCap) {
      const r = clamp(hexR * 0.22, 3.2, 6.5);
      // Capital star / gold diamond plaque
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#0b111a";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.85, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.85, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      const r = clamp(hexR * 0.14, 2.2, 4.5);
      ctx.fillStyle = "#e2e8f0";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if ((isCap && hexR >= 6) || (!isCap && hexR >= 11)) {
      const fontSize = clamp(Math.round(hexR * 0.38), 9, 13);
      ctx.font = `${isCap ? "600 " : ""}${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.strokeStyle = "rgba(8, 13, 22, 0.9)";
      ctx.lineWidth = 2.6;
      ctx.strokeText(city.name, cx, cy + clamp(hexR * 0.24, 4, 8));
      ctx.fillStyle = isCap ? "#fef08a" : "#cbd5e1";
      ctx.fillText(city.name, cx, cy + clamp(hexR * 0.24, 4, 8));
    }
  }

  ctx.restore();
}

function collectBuildingsForHex(simState, worldState, idx) {
  if (!simState) return [];
  const items = [];
  const builtArr = simState.builtByHex?.[idx];
  if (Array.isArray(builtArr)) {
    for (const b of builtArr) {
      items.push(typeof b === "string" ? b : (b?.kind ?? b?.type));
    }
  }
  const orig = worldState.originalByHex?.[idx] ?? worldState.ownerByHex?.[idx];
  const provB = simState.provinces?.[orig]?.buildings?.[idx] ?? simState.buildings?.[idx];
  if (provB) {
    const arr = Array.isArray(provB) ? provB : [provB];
    for (const b of arr) {
      const k = typeof b === "string" ? b : (b?.kind ?? b?.type);
      if (k && !items.includes(k)) items.push(k);
    }
  }
  return items.filter(Boolean);
}

function drawInfraAndChokepoints(ctx, vp, worldState, simState, visibleIndices, hexR) {
  const { hexes, chokepoints, grid, ownerByHex, originalByHex } = worldState;
  const visibleSet = new Set(visibleIndices);

  ctx.save();

  // 1. Cross-border grid interconnectors
  if (simState) {
    const interconnectorHexes = [];
    for (let i = 0; i < hexes.length; i++) {
      const blds = collectBuildingsForHex(simState, worldState, i);
      if (blds.includes("interconnector")) interconnectorHexes.push(i);
    }

    if (interconnectorHexes.length > 0) {
      ctx.strokeStyle = "rgba(34, 211, 238, 0.72)";
      ctx.lineWidth = clamp(hexR * 0.1, 1.4, 3.0);
      ctx.setLineDash([4, 3]);
      for (const idx of interconnectorHexes) {
        const owner = ownerByHex[idx];
        const orig = originalByHex?.[idx] ?? owner;
        const [ax, ay] = worldToCanvas(hexes[idx].x_km, hexes[idx].y_km, vp);
        for (let d = 0; d < 6; d++) {
          const nb = grid.neighbour(idx, d);
          if (nb < 0 || hexes[nb].water) continue;
          const nbOrig = originalByHex?.[nb] ?? ownerByHex[nb];
          const nbHasGrid = collectBuildingsForHex(simState, worldState, nb).includes("interconnector");
          if (nbOrig !== orig || (nbHasGrid && nb > idx)) {
            if (!visibleSet.has(idx) && !visibleSet.has(nb)) continue;
            const [bx, by] = worldToCanvas(hexes[nb].x_km, hexes[nb].y_km, vp);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }
      ctx.setLineDash([]);
    }

    // 2. Built structures markers
    if (hexR >= 5) {
      for (let k = 0; k < visibleIndices.length; k++) {
        const idx = visibleIndices[k];
        const blds = collectBuildingsForHex(simState, worldState, idx);
        if (blds.length === 0) continue;
        const h = hexes[idx];
        const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
        const startX = cx - ((blds.length - 1) * 7) / 2;
        const yOff = cy - clamp(hexR * 0.34, 5, 11);

        for (let b = 0; b < blds.length; b++) {
          const st = STRUCTURE_STYLE[blds[b]] ?? { color: "#94a3b8", tag: "BLD" };
          const bx = startX + b * 7;
          ctx.fillStyle = st.color;
          ctx.strokeStyle = "#090f18";
          ctx.lineWidth = 1;
          ctx.fillRect(bx - 3, yOff - 3, 6, 6);
          ctx.strokeRect(bx - 3, yOff - 3, 6, 6);
        }
      }
    }
  }

  // 3. Maritime chokepoint static markers
  if (Array.isArray(chokepoints)) {
    for (const cp of chokepoints) {
      const idx = grid?.byId?.get(cp.hex_id) ?? cp.hex_id;
      const h = hexes[idx];
      if (!h || !visibleSet.has(idx)) continue;
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      const r = clamp(hexR * 0.25, 3.5, 8);

      ctx.strokeStyle = "#d4a024";
      ctx.fillStyle = "rgba(13, 34, 54, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (hexR >= 5) {
        ctx.font = `600 ${clamp(Math.round(hexR * 0.32), 9, 11)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.strokeStyle = "rgba(8, 13, 22, 0.9)";
        ctx.lineWidth = 2.5;
        ctx.strokeText(cp.name, cx, cy - r - 2);
        ctx.fillStyle = "#fde68a";
        ctx.fillText(cp.name, cx, cy - r - 2);
      }
    }
  }

  ctx.restore();
}

function drawSovereignLabels(ctx, vp, worldState, hexR) {
  const { hexes, ownerByHex, countries } = worldState;
  const accum = new Map();

  for (let i = 0; i < hexes.length; i++) {
    const h = hexes[i];
    const owner = ownerByHex[i];
    if (h.water || !owner) continue;
    let rec = accum.get(owner);
    if (!rec) {
      rec = { sx: 0, sy: 0, count: 0 };
      accum.set(owner, rec);
    }
    rec.sx += h.x_km;
    rec.sy += h.y_km;
    rec.count++;
  }

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const [iso3, rec] of accum.entries()) {
    if (rec.count === 0) continue;
    if (rec.count < 2 && hexR < 6) continue;
    const cxKm = rec.sx / rec.count;
    const cyKm = rec.sy / rec.count;
    if (cxKm < vp.x0 - 200 || cxKm > vp.x1 + 200 || cyKm < vp.y0 - 200 || cyKm > vp.y1 + 200) {
      continue;
    }
    const [cx, cy] = worldToCanvas(cxKm, cyKm, vp);
    const label = (countries?.[iso3]?.name ?? iso3).toUpperCase();
    const sizeBonus = clamp(Math.sqrt(rec.count) * 0.7, 0, 5);
    const fontSize = clamp(Math.round(9 + sizeBonus + hexR * 0.14), 10, 18);

    ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
    ctx.strokeStyle = "rgba(7, 11, 18, 0.88)";
    ctx.lineWidth = 3.2;
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
    ctx.fillText(label, cx, cy);
  }

  ctx.restore();
}

/**
 * Render static cartographic layers into the offscreen cache canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} vp Viewport `{ x0, y0, x1, y1, scale, dpr, cssWidth?, cssHeight? }`
 * @param {object} worldState Result of `prepareWorld`
 * @param {object|null} [simState=null]
 * @param {object} [options={}] `{ lensId, showRoutes }`
 */
export function drawStatic(ctx, vp, worldState, simState = null, options = {}) {
  if (!ctx || !vp || !worldState?.hexes) return;

  const radiusKm = worldState.grid?.radius ?? 55;
  const hexR = radiusKm * vp.scale;
  const cornerOffsets = buildCornerOffsets(radiusKm, vp.scale);
  const visibleIndices = collectVisibleIndices(worldState.hexes, vp, radiusKm * 1.5);

  ctx.save();
  applyDprTransform(ctx, vp);

  drawWaterAndSeaLanes(ctx, vp, worldState, visibleIndices, cornerOffsets, { ...options, simState });
  drawLandFills(ctx, vp, worldState, simState, visibleIndices, cornerOffsets, options);
  drawHexGrid(ctx, vp, worldState, visibleIndices, cornerOffsets, hexR);
  drawBiomeGlyphs(ctx, vp, worldState, visibleIndices, hexR, isSatelliteActive(worldState, options));
  drawRiversAndBorders(ctx, vp, worldState, visibleIndices, cornerOffsets, hexR);
  drawCities(ctx, vp, worldState, visibleIndices, hexR);
  drawInfraAndChokepoints(ctx, vp, worldState, simState, visibleIndices, hexR);
  drawSovereignLabels(ctx, vp, worldState, hexR);

  ctx.restore();
}

function drawUnitGlyph(ctx, type, cx, cy, r) {
  ctx.strokeStyle = "#f8fafc";
  ctx.fillStyle = "#f8fafc";
  ctx.lineWidth = 1.4;
  if (type === "armor") {
    ctx.beginPath();
    ctx.rect(cx - r * 0.48, cy - r * 0.28, r * 0.96, r * 0.56);
    ctx.stroke();
  } else if (type === "air_wing") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.52);
    ctx.lineTo(cx + r * 0.48, cy + r * 0.38);
    ctx.lineTo(cx, cy + r * 0.14);
    ctx.lineTo(cx - r * 0.48, cy + r * 0.38);
    ctx.closePath();
    ctx.fill();
  } else if (type === "naval_amphib") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.45);
    ctx.lineTo(cx, cy + r * 0.4);
    ctx.moveTo(cx - r * 0.4, cy + r * 0.15);
    ctx.lineTo(cx + r * 0.4, cy + r * 0.15);
    ctx.stroke();
  } else {
    // infantry crossed lines
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy - r * 0.38);
    ctx.lineTo(cx + r * 0.42, cy + r * 0.38);
    ctx.moveTo(cx + r * 0.42, cy - r * 0.38);
    ctx.lineTo(cx - r * 0.42, cy + r * 0.38);
    ctx.stroke();
  }
}

function resolveHazardWorldPos(hz, worldState) {
  if (typeof hz.x_km === "number" && typeof hz.y_km === "number") {
    return [hz.x_km, hz.y_km];
  }
  if (hz.hexIdx !== undefined && worldState.hexes[hz.hexIdx]) {
    const h = worldState.hexes[hz.hexIdx];
    return [h.x_km, h.y_km];
  }
  if (typeof hz.lat === "number" && typeof hz.lon === "number") {
    return equalEarthKm(hz.lat, hz.lon, worldState.lon0 ?? worldState.grid?.lon0 ?? 0.0);
  }
  return null;
}

/**
 * Render animated dynamic overlay layer (frontlines, task forces, chokepoint badges,
 * live hazards, and selection/hover outlines) every frame on top of the cached static blit.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} vp
 * @param {object} worldState
 * @param {object|null} [simState=null]
 * @param {object} [uiState={}]
 */
export function drawOverlay(ctx, vp, worldState, simState = null, uiState = {}) {
  if (!ctx || !vp || !worldState?.hexes) return;

  const { hexes, grid, ownerByHex, stateColor, chokepoints, liveOverlay } = worldState;
  const radiusKm = grid?.radius ?? 55;
  const hexR = radiusKm * vp.scale;
  const cornerOffsets = buildCornerOffsets(radiusKm, vp.scale);
  const nowMs = uiState?.nowMs ?? Date.now();
  const pulse = 0.5 + 0.5 * Math.sin(nowMs / 280);

  ctx.save();
  applyDprTransform(ctx, vp);

  // 1. Contested frontline glow
  const contested = simState?.contestedHexes;
  if (contested) {
    const indices = contested instanceof Set ? [...contested] : Array.isArray(contested) ? contested : [];
    for (const idx of indices) {
      const h = hexes[idx];
      if (!h) continue;
      if (h.x_km < vp.x0 - radiusKm || h.x_km > vp.x1 + radiusKm || h.y_km < vp.y0 - radiusKm || h.y_km > vp.y1 + radiusKm) {
        continue;
      }
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      ctx.strokeStyle = `rgba(249, 115, 22, ${(0.45 + pulse * 0.45).toFixed(3)})`;
      ctx.lineWidth = clamp(hexR * 0.16, 2.0, 4.5);
      ctx.beginPath();
      traceHexPath(ctx, cx, cy, cornerOffsets);
      ctx.stroke();
    }
  }

  // 2. Chokepoint status rings (open / toll / blockaded)
  if (Array.isArray(chokepoints)) {
    for (const cp of chokepoints) {
      const idx = grid?.byId?.get(cp.hex_id) ?? cp.hex_id;
      const h = hexes[idx];
      if (!h) continue;
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      const cpState = simState?.chokepoints?.[cp.name] ?? simState?.chokepoints?.[cp.id] ?? null;
      const isBlockaded = Boolean(cpState?.blockaded || cpState?.blockadedBy);
      const isToll = !isBlockaded && Boolean(cpState?.tollActive || (cpState?.tollRevenueB ?? 0) > 0);

      const ringR = clamp(hexR * 0.34, 6, 13) + (isBlockaded ? pulse * 3 : 0);
      ctx.strokeStyle = isBlockaded ? "#ef4444" : isToll ? "#f59e0b" : "#38bdf8";
      ctx.lineWidth = isBlockaded ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      if (isBlockaded) {
        ctx.beginPath();
        ctx.moveTo(cx - ringR * 0.5, cy - ringR * 0.5);
        ctx.lineTo(cx + ringR * 0.5, cy + ringR * 0.5);
        ctx.moveTo(cx + ringR * 0.5, cy - ringR * 0.5);
        ctx.lineTo(cx - ringR * 0.5, cy + ringR * 0.5);
        ctx.stroke();
      }
    }
  }

  // 3. Live NASA EONET / USGS hazard rings
  const hazards = [...(liveOverlay?.hazards ?? []), ...(simState?.activeHazards ?? [])];
  for (const hz of hazards) {
    const pos = resolveHazardWorldPos(hz, worldState);
    if (!pos) continue;
    const [hxKm, hyKm] = pos;
    if (hxKm < vp.x0 - 200 || hxKm > vp.x1 + 200 || hyKm < vp.y0 - 200 || hyKm > vp.y1 + 200) continue;
    const [cx, cy] = worldToCanvas(hxKm, hyKm, vp);
    const mag = Number(hz.magnitude ?? 4.5);
    const baseR = clamp(mag * 2.2 + hexR * 0.2, 7, 22);

    ctx.strokeStyle = `rgba(239, 68, 68, ${(0.5 + pulse * 0.45).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Tactical movement route arrows & Animated Task Force badges
  const units = simState?.units ?? [];
  const playerIso = simState?.playerIso3 ?? null;
  for (const u of units) {
    if (u.ownerIso3 !== playerIso && uiState?.selectedUnitId !== u.id) continue;
    if (!Array.isArray(u.pathQueue) || u.pathQueue.length === 0) continue;

    const finalIdx = u.pathQueue[u.pathQueue.length - 1];
    const finalOwner = ownerByHex[finalIdx];
    const isAttackRoute = Boolean(
      finalOwner &&
      finalOwner !== u.ownerIso3 &&
      simState?.nations?.[u.ownerIso3]?.atWarWith?.includes(finalOwner)
    );
    const strokeCol = isAttackRoute ? "rgba(249, 115, 22, 0.9)" : "rgba(56, 189, 248, 0.85)";
    const startH = hexes[u.hexIdx];
    if (!startH) continue;

    let prevPt = worldToCanvas(startH.x_km, startH.y_km, vp);
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = uiState?.selectedUnitId === u.id ? 2.6 : 1.7;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(prevPt[0], prevPt[1]);
    for (const qIdx of u.pathQueue) {
      const qh = hexes[qIdx];
      if (!qh) continue;
      const nextPt = worldToCanvas(qh.x_km, qh.y_km, vp);
      ctx.lineTo(nextPt[0], nextPt[1]);
      prevPt = nextPt;
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Destination beacon ring
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(prevPt[0], prevPt[1], clamp(hexR * 0.28, 5, 11), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const u of units) {
    const h = hexes[u.hexIdx];
    if (!h) continue;
    let uxKm = h.x_km;
    let uyKm = h.y_km;
    if (typeof u.progress === "number" && u.progress > 0 && u.targetHexIdx !== undefined && hexes[u.targetHexIdx]) {
      const th = hexes[u.targetHexIdx];
      const p = clamp(u.progress, 0, 1);
      uxKm += (th.x_km - uxKm) * p;
      uyKm += (th.y_km - uyKm) * p;
    }

    const [cx, cy] = worldToCanvas(uxKm, uyKm, vp);
    const r = clamp(hexR * 0.34, 7, 13);
    const isPlayer = simState?.playerIso3 && u.ownerIso3 === simState.playerIso3;
    const badgeColor = stateColor?.get(u.ownerIso3) ?? (isPlayer ? "#c9a45c" : "#64748b");

    // Unsupplied warning pulse ring
    if (u.supplied === false) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.55 + pulse * 0.45).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4 + pulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Badge disc
    ctx.fillStyle = badgeColor;
    ctx.strokeStyle = isPlayer ? "#fde047" : "#090f18";
    ctx.lineWidth = isPlayer ? 2.0 : 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Readiness ring arc
    const readiness = clamp(u.readiness ?? 1, 0, 1);
    ctx.strokeStyle = readiness >= 0.7 ? "#22c55e" : readiness >= 0.4 ? "#f59e0b" : "#ef4444";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * readiness);
    ctx.stroke();

    drawUnitGlyph(ctx, u.type ?? "infantry", cx, cy, r);

    if (uiState?.selectedUnitId && uiState.selectedUnitId === u.id) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 5. Selected country outline + Selected / Hovered hex highlight rings
  if (uiState?.selectedCountryIso3) {
    const selIso = uiState.selectedCountryIso3;
    ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    ctx.lineWidth = clamp(hexR * 0.12, 1.4, 2.8);
    ctx.beginPath();
    for (let i = 0; i < hexes.length; i++) {
      const h = hexes[i];
      if (h.water || ownerByHex[i] !== selIso) continue;
      if (h.x_km < vp.x0 - radiusKm || h.x_km > vp.x1 + radiusKm || h.y_km < vp.y0 - radiusKm || h.y_km > vp.y1 + radiusKm) {
        continue;
      }
      const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
      for (let d = 0; d < 6; d++) {
        const nb = grid.neighbour(i, d);
        if (nb < 0 || hexes[nb].water || ownerByHex[nb] !== selIso) {
          traceEdgeSegment(ctx, cx, cy, cornerOffsets, d);
        }
      }
    }
    ctx.stroke();
  }

  if (typeof uiState?.selectedHexIdx === "number" && hexes[uiState.selectedHexIdx]) {
    const h = hexes[uiState.selectedHexIdx];
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    traceHexPath(ctx, cx, cy, cornerOffsets);
    ctx.stroke();
  }

  if (
    typeof uiState?.hoveredHexIdx === "number" &&
    uiState.hoveredHexIdx !== uiState.selectedHexIdx &&
    hexes[uiState.hoveredHexIdx]
  ) {
    const h = hexes[uiState.hoveredHexIdx];
    const [cx, cy] = worldToCanvas(h.x_km, h.y_km, vp);
    ctx.strokeStyle = uiState.moveTargetMode ? "#f97316" : "#38bdf8";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    traceHexPath(ctx, cx, cy, cornerOffsets);
    ctx.stroke();
  }

  ctx.restore();
}
