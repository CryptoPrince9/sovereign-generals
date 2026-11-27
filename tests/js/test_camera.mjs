import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { prepareWorld, LENSES } from "../../web/js/world.js";
import { Camera, CACHE_MARGIN } from "../../web/js/camera.js";
import { Z, drawStatic, drawOverlay, equalEarthKm } from "../../web/js/render/map.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

function makeMockCtx() {
  const calls = [];
  const dashHistory = [];
  let lineDash = [];
  const record = (name, args) => {
    calls.push({ name, args });
  };
  return {
    calls,
    dashHistory,
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "12px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    shadowColor: "transparent",
    shadowBlur: 0,
    save() { record("save", []); },
    restore() { record("restore", []); },
    setTransform(...args) { record("setTransform", args); },
    scale(...args) { record("scale", args); },
    translate(...args) { record("translate", args); },
    beginPath() { record("beginPath", []); },
    closePath() { record("closePath", []); },
    moveTo(x, y) { record("moveTo", [x, y]); },
    lineTo(x, y) { record("lineTo", [x, y]); },
    quadraticCurveTo(cpx, cpy, x, y) { record("quadraticCurveTo", [cpx, cpy, x, y]); },
    arc(x, y, r, s, e, ccw) { record("arc", [x, y, r, s, e, ccw]); },
    rect(x, y, w, h) { record("rect", [x, y, w, h]); },
    fillRect(x, y, w, h) { record("fillRect", [x, y, w, h]); },
    strokeRect(x, y, w, h) { record("strokeRect", [x, y, w, h]); },
    fill() { record("fill", [this.fillStyle]); },
    stroke() { record("stroke", [this.strokeStyle]); },
    clip() { record("clip", []); },
    drawImage(img, x, y, w, h) { record("drawImage", [img, x, y, w, h]); },
    fillText(txt, x, y) { record("fillText", [txt, x, y]); },
    strokeText(txt, x, y) { record("strokeText", [txt, x, y]); },
    measureText(txt) { return { width: String(txt).length * 7 }; },
    setLineDash(arr) {
      lineDash = [...arr];
      dashHistory.push([...arr]);
      record("setLineDash", [lineDash]);
    },
    getLineDash() { return [...lineDash]; },
  };
}

function makeRenderFixture() {
  const R = 55.0;
  const W = Math.sqrt(3) * R;
  const H = 1.5 * R;
  // Build a small region:
  // EGY (0,0) & SDN (0,-1) unified under owner EGY (tests dashed internal border + solid outer union border!)
  // MAR (-1,1) & DZA (0,1) separate owners (tests solid international border)
  // LBY (1,0) alpine/highland with river
  // Suez water hex (1,1) with chokepoint
  // Ocean hex (2,0)
  const rawHexes = [
    { id: 0, q: 0, r: 0, owner_iso3: "EGY", original_iso3: "EGY", water: false, elev_m: 80, river_rank: 3, biome: "arid_desert", solar_kw: 6.5, wind_ms: 5.0, temp_c: 28, agri_score: 65, infra_score: 75, city_id: "EGY_001", strategic_tag: "capital" },
    { id: 1, q: 1, r: 0, owner_iso3: "LBY", original_iso3: "LBY", water: false, elev_m: 1650, river_rank: 0, biome: "alpine", solar_kw: 6.7, wind_ms: 6.2, temp_c: 21, agri_score: 20, infra_score: 58, city_id: null, strategic_tag: null },
    { id: 2, q: 0, r: -1, owner_iso3: "EGY", original_iso3: "SDN", water: false, elev_m: 410, river_rank: 2, biome: "savanna", solar_kw: 6.2, wind_ms: 4.1, temp_c: 32, agri_score: 52, infra_score: 42, city_id: "SDN_001", strategic_tag: "capital" },
    { id: 3, q: -1, r: 1, owner_iso3: "MAR", original_iso3: "MAR", water: false, elev_m: 720, river_rank: 0, biome: "mediterranean", solar_kw: 5.7, wind_ms: 5.9, temp_c: 22, agri_score: 68, infra_score: 74, city_id: "MAR_001", strategic_tag: "capital" },
    { id: 4, q: 0, r: 1, owner_iso3: "DZA", original_iso3: "DZA", water: false, elev_m: 920, river_rank: 0, biome: "tropical_rainforest", solar_kw: 6.0, wind_ms: 4.8, temp_c: 25, agri_score: 44, infra_score: 69, city_id: "DZA_001", strategic_tag: "capital" },
    { id: 5, q: 1, r: 1, owner_iso3: null, original_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 4.9, wind_ms: 7.5, temp_c: 21, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: "chokepoint:Suez" },
    { id: 6, q: 2, r: 0, owner_iso3: null, original_iso3: null, water: true, elev_m: 0, river_rank: 0, biome: "ocean", solar_kw: 4.8, wind_ms: 8.1, temp_c: 20, agri_score: 0, infra_score: 0, city_id: null, strategic_tag: null },
  ].map((h) => ({
    ...h,
    x_km: W * (h.q + h.r / 2),
    y_km: H * h.r,
    lat: 28 + h.r * 0.8,
    lon: 32 + h.q * 0.9,
  }));

  const hexWorld = {
    grid: { radius_km: R, lon0: 52.0, cols: 10, rows: 10 },
    hexes: rawHexes,
    sea_lanes: [
      { from_iso3: "EGY", to_iso3: "MAR", from_hex: 0, to_hex: 3, chokepoint: "Suez", distance_km: 2400 },
    ],
    chokepoints: [
      { name: "Suez", label: "Suez Canal", lat: 28.8, lon: 32.9, controllers: ["EGY"], toll_base: 35, hex_id: 5 },
    ],
  };

  const countriesData = {
    countries: {
      EGY: { iso3: "EGY", name: "Egypt", doctrine_id: "nile_levant", total_gdp: 365e9, total_pop: 118e6, base_hdi: 0.79 },
      SDN: { iso3: "SDN", name: "Sudan", doctrine_id: "nile_levant", total_gdp: 32e9, total_pop: 49e6, base_hdi: 0.51 },
      MAR: { iso3: "MAR", name: "Morocco", doctrine_id: "maghreb_sahara", total_gdp: 152e9, total_pop: 38e6, base_hdi: 0.71 },
      DZA: { iso3: "DZA", name: "Algeria", doctrine_id: "maghreb_sahara", total_gdp: 247e9, total_pop: 46e6, base_hdi: 0.75 },
      LBY: { iso3: "LBY", name: "Libya", doctrine_id: "maghreb_sahara", total_gdp: 45e9, total_pop: 7e6, base_hdi: 0.72 },
    },
    doctrines: {},
  };

  const citiesData = {
    cities: [
      { id: "EGY_001", name: "Cairo", country_iso3: "EGY", lat: 28.0, lon: 32.0, pop: 11893000, is_capital: true, hex_id: 0 },
      { id: "SDN_001", name: "Khartoum", country_iso3: "SDN", lat: 27.2, lon: 32.0, pop: 5500000, is_capital: false, hex_id: 2 },
      { id: "MAR_001", name: "Laayoune", country_iso3: "MAR", lat: 28.8, lon: 31.1, pop: 250000, is_capital: false, hex_id: 3 },
      { id: "DZA_001", name: "Algiers", country_iso3: "DZA", lat: 28.8, lon: 32.0, pop: 3200000, is_capital: true, hex_id: 4 },
    ],
  };

  const liveOverlay = {
    weather_by_iso3: {
      EGY: { temp_c: 29, wind_ms: 5.0 },
      SDN: { temp_c: 35, wind_ms: 3.5 },
    },
    hazards: [
      { id: "hz1", source: "USGS", title: "M 5.2 Red Sea Quake", category: "Earthquake", lat: 28.8, lon: 32.9, magnitude: 5.2, matched_iso3: "EGY" },
    ],
    news: [],
  };

  const worldState = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);

  const simState = {
    playerIso3: "EGY",
    provinces: {
      EGY: {
        iso3: "EGY",
        ownerIso3: "EGY",
        buildings: {
          0: { kind: "solar_wind", hexIdx: 0 },
        },
      },
      SDN: {
        iso3: "SDN",
        ownerIso3: "EGY",
        buildings: {
          2: { kind: "interconnector", hexIdx: 2 },
        },
      },
    },
    builtByHex: {
      0: ["solar_wind", "interconnector"],
      2: ["interconnector", "desalination"],
      3: ["command_hq"],
    },
    contestedHexes: new Set([1, 2]),
    chokepoints: {
      Suez: { id: "Suez", name: "Suez", hexId: 5, controllerIso3: "EGY", blockadedBy: "EGY", blockaded: true, tollRevenueB: 1.2 },
    },
    units: [
      { id: "u1", ownerIso3: "EGY", type: "infantry", hexIdx: 0, targetHexIdx: 0, readiness: 0.92, hp: 100, supplied: true },
      { id: "u2", ownerIso3: "EGY", type: "armor", hexIdx: 2, targetHexIdx: 1, readiness: 0.45, hp: 70, supplied: false },
      { id: "u3", ownerIso3: "MAR", type: "air_wing", hexIdx: 3, targetHexIdx: 3, readiness: 1.0, hp: 100, supplied: true },
      { id: "u4", ownerIso3: "EGY", type: "naval_amphib", hexIdx: 5, targetHexIdx: 5, readiness: 0.8, hp: 85, supplied: true },
    ],
  };

  return { worldState, simState };
}

test("Camera worldToScreen/screenToWorld roundtrip enforces north-up Y inversion", () => {
  assert.equal(CACHE_MARGIN, 160);

  const cam = new Camera({ width: 1200, height: 800, minZoom: 0.03, maxZoom: 3.0, x: 100, y: -50, zoom: 0.5 });

  // Camera center maps to exact screen center
  const [cx, cy] = cam.worldToScreen(100, -50);
  assert.ok(Math.abs(cx - 600) < 1e-9);
  assert.ok(Math.abs(cy - 400) < 1e-9);

  // North-up Y inversion: yKm > camY maps to screenY < height/2
  const [nx, ny] = cam.worldToScreen(100, 150);
  assert.ok(ny < 400, `Expected yKm=150 > camY=-50 to map above screen center (<400), got ${ny}`);
  assert.ok(Math.abs(ny - (400 - 200 * 0.5)) < 1e-9);

  // South: yKm < camY maps to screenY > height/2
  const [, sy] = cam.worldToScreen(100, -250);
  assert.ok(sy > 400);

  // Roundtrip across multiple points
  const samples = [
    [-1234.5, 2468.25],
    [0, 0],
    [450.75, -890.125],
  ];
  for (const [wx, wy] of samples) {
    const [px, py] = cam.worldToScreen(wx, wy);
    const [rwX, rwY] = cam.screenToWorld(px, py);
    assert.ok(Math.abs(rwX - wx) < 1e-9, `X roundtrip mismatch: ${rwX} vs ${wx}`);
    assert.ok(Math.abs(rwY - wy) < 1e-9, `Y roundtrip mismatch: ${rwY} vs ${wy}`);
  }
});

test("Camera panBy shifts projected coordinates accurately and zoomAt preserves focal world point", () => {
  const cam = new Camera({ width: 1000, height: 600, minZoom: 0.04, maxZoom: 4.0, x: 0, y: 0, zoom: 0.25 });

  const [beforeX, beforeY] = cam.worldToScreen(200, 100);
  cam.panBy(80, -45);
  const [afterX, afterY] = cam.worldToScreen(200, 100);
  assert.ok(Math.abs((afterX - beforeX) - 80) < 1e-9);
  assert.ok(Math.abs((afterY - beforeY) - (-45)) < 1e-9);

  // zoomAt around off-center cursor (730, 215)
  const cursorX = 730;
  const cursorY = 215;
  const [focalBeforeX, focalBeforeY] = cam.screenToWorld(cursorX, cursorY);

  cam.zoomAt(2.2, cursorX, cursorY);
  assert.ok(Math.abs(cam.zoom - 0.55) < 1e-9);

  const [focalAfterX, focalAfterY] = cam.screenToWorld(cursorX, cursorY);
  assert.ok(Math.abs(focalAfterX - focalBeforeX) < 1e-9, `Focal X drifted: ${focalAfterX} vs ${focalBeforeX}`);
  assert.ok(Math.abs(focalAfterY - focalBeforeY) < 1e-9, `Focal Y drifted: ${focalAfterY} vs ${focalBeforeY}`);

  // Clamp zoom at maxZoom & minZoom while preserving focal point
  cam.zoomAt(100, cursorX, cursorY);
  assert.equal(cam.zoom, 4.0);
  const [clampedX, clampedY] = cam.screenToWorld(cursorX, cursorY);
  assert.ok(Math.abs(clampedX - focalBeforeX) < 1e-9);
  assert.ok(Math.abs(clampedY - focalBeforeY) < 1e-9);
});

test("Camera fitBounds and fitCountry center target geometry within viewport", () => {
  const { worldState } = makeRenderFixture();
  const cam = new Camera({ width: 1200, height: 800, minZoom: 0.02, maxZoom: 4.0 });

  cam.fitBounds({ minX: -500, maxX: 500, minY: -200, maxY: 200 }, 50);
  assert.ok(Math.abs(cam.x - 0) < 1e-9);
  assert.ok(Math.abs(cam.y - 0) < 1e-9);
  // Available width 1100 / span 1000 = 1.1; available height 700 / span 400 = 1.75 -> 1.1
  assert.ok(Math.abs(cam.zoom - 1.1) < 1e-9);

  const ok = cam.fitCountry(worldState, "EGY", 40);
  assert.equal(ok, true);
  // Both EGY hexes (0 and 2) should project inside viewport with padding
  for (const idx of [0, 2]) {
    const h = worldState.hexes[idx];
    const [sx, sy] = cam.worldToScreen(h.x_km, h.y_km);
    assert.ok(sx >= 40 && sx <= 1160, `EGY hex ${idx} sx=${sx} out of padded bounds`);
    assert.ok(sy >= 40 && sy <= 760, `EGY hex ${idx} sy=${sy} out of padded bounds`);
  }

  assert.equal(cam.fitCountry(worldState, "ZZZ"), false);
});

test("Camera needsCacheRebuild honors CACHE_MARGIN = 160 px buffer and zoom changes", () => {
  const cam = new Camera({ width: 1000, height: 700, minZoom: 0.03, maxZoom: 3.0, x: 50, y: 50, zoom: 0.5 });
  const cacheVp = cam.computeCacheViewport(2);

  assert.equal(cacheVp.dpr, 2);
  assert.equal(cacheVp.scale, 0.5);
  assert.equal(cam.needsCacheRebuild(cacheVp), false);

  // Pan inside 160px margin -> still no rebuild
  cam.panBy(120, -140);
  assert.equal(cam.needsCacheRebuild(cacheVp), false);

  // Pan further beyond 160px margin on X -> requires rebuild
  cam.panBy(50, 0); // total dx = 170 > 160
  assert.equal(cam.needsCacheRebuild(cacheVp), true);

  // Rebuild and verify Y margin boundary
  const cacheVp2 = cam.computeCacheViewport(1);
  cam.panBy(0, 159);
  assert.equal(cam.needsCacheRebuild(cacheVp2), false);
  cam.panBy(0, 5); // total dy = 164 > 160
  assert.equal(cam.needsCacheRebuild(cacheVp2), true);

  // Zoom always triggers rebuild
  const cacheVp3 = cam.computeCacheViewport(1);
  cam.zoomAt(1.15, 500, 350);
  assert.equal(cam.needsCacheRebuild(cacheVp3), true);
});

test("drawStatic and drawOverlay render all layers cleanly onto mock Canvas2D context without DOM", () => {
  assert.deepEqual(Z, {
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

  const { worldState, simState } = makeRenderFixture();
  const cam = new Camera({ width: 1000, height: 700, minZoom: 0.03, maxZoom: 3.0 });
  cam.fitBounds({ minX: -250, maxX: 300, minY: -200, maxY: 200 }, 40);

  const vp = cam.computeCacheViewport(1);
  const ctxStatic = makeMockCtx();

  // Exercise drawStatic across multiple zoom levels & lenses
  for (const lens of LENSES) {
    drawStatic(ctxStatic, vp, worldState, simState, { lensId: lens.id, showRoutes: true });
  }

  assert.ok(ctxStatic.calls.length > 50, "Expected substantial Canvas2D drawing activity in drawStatic");
  assert.ok(ctxStatic.calls.some((c) => c.name === "fillRect"), "Expected ocean backdrop fillRect");
  assert.ok(ctxStatic.calls.some((c) => c.name === "fill"), "Expected hex fills");
  assert.ok(ctxStatic.calls.some((c) => c.name === "stroke"), "Expected borders/grid/rivers strokes");
  assert.ok(ctxStatic.calls.some((c) => c.name === "fillText"), "Expected city & sovereign centroid labels");
  // Verify dashed lines used (for sea lanes & internal provincial borders) AND reset to solid []
  assert.ok(ctxStatic.dashHistory.some((d) => d.length > 0), "Expected dashed strokes for internal borders / sea lanes");
  assert.deepEqual(ctxStatic.getLineDash(), [], "Expected line dash reset to solid []");

  const screenVp = cam.computeScreenViewport(1);
  const ctxOverlay = makeMockCtx();
  drawOverlay(ctxOverlay, screenVp, worldState, simState, {
    hoveredHexIdx: 1,
    selectedHexIdx: 0,
    selectedCountryIso3: "EGY",
    selectedUnitId: "u2",
    nowMs: 12345,
  });

  assert.ok(ctxOverlay.calls.length > 20, "Expected Canvas2D drawing activity in drawOverlay");
  assert.ok(ctxOverlay.calls.some((c) => c.name === "arc"), "Expected unit/chokepoint/hazard rings via arc()");
  assert.ok(ctxOverlay.calls.some((c) => c.name === "stroke"), "Expected frontline/highlight/ring strokes");
});

test("equalEarthKm aligns with hex_world.json and full 197-country render runs cleanly", () => {
  const hexWorld = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hex_world.json"), "utf8"));
  const countriesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/countries.json"), "utf8"));
  const citiesData = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cities.json"), "utf8"));
  const liveOverlay = JSON.parse(fs.readFileSync(path.join(ROOT, "data/live_overlay.json"), "utf8"));

  const ws = prepareWorld(hexWorld, countriesData, citiesData, liveOverlay);

  // Verify Equal Earth forward projection matches stored hex_world.json coordinates
  const sampleHex = ws.hexes[ws.citiesById.get("EGY_001").hex_id];
  const [pxKm, pyKm] = equalEarthKm(sampleHex.lat, sampleHex.lon, hexWorld.grid.lon0 ?? 52.0);
  assert.ok(Math.hypot(pxKm - sampleHex.x_km, pyKm - sampleHex.y_km) < 1e-2);

  const cam = new Camera({ width: 1280, height: 720, minZoom: 0.03, maxZoom: 3.0 });
  assert.equal(cam.fitCountry(ws, "EGY", 60), true);

  const cacheVp = cam.computeCacheViewport(1);
  const ctxStatic = makeMockCtx();
  drawStatic(ctxStatic, cacheVp, ws, null, { lensId: "political", showRoutes: true });
  assert.ok(ctxStatic.calls.length > 100);

  const screenVp = cam.computeScreenViewport(1);
  const ctxOverlay = makeMockCtx();
  drawOverlay(ctxOverlay, screenVp, ws, null, { selectedCountryIso3: "EGY", nowMs: 5000 });
  assert.ok(ctxOverlay.calls.length > 10);
});

test("drawOverlay renders chokepoint rings as open (#38bdf8), toll (#f59e0b), and blockaded (#ef4444) even when cp.toll_base > 0", () => {
  const { worldState } = makeRenderFixture();
  // Ensure static chokepoint has toll_base > 0
  assert.ok(worldState.chokepoints[0].toll_base > 0);

  const cam = new Camera({ width: 1000, height: 700, minZoom: 0.03, maxZoom: 3.0 });
  cam.fitBounds({ minX: -250, maxX: 300, minY: -200, maxY: 200 }, 40);
  const screenVp = cam.computeScreenViewport(1);

  const strokeColorsOf = (sim) => {
    const ctx = makeMockCtx();
    drawOverlay(ctx, screenVp, worldState, sim, { nowMs: 1000 });
    return ctx.calls.filter((c) => c.name === "stroke").map((c) => c.args[0]);
  };

  // 1. simState === null -> open (#38bdf8), NOT toll (#f59e0b)
  const openNull = strokeColorsOf(null);
  assert.ok(openNull.includes("#38bdf8"), `Expected #38bdf8 open ring when simState is null, got ${openNull}`);
  assert.ok(!openNull.includes("#f59e0b"), "Expected no toll ring when simState is null");

  // 2. tollActive: false & tollRevenueB: 0 -> open (#38bdf8)
  const openExplicit = strokeColorsOf({
    chokepoints: { Suez: { id: "Suez", name: "Suez", tollActive: false, tollRevenueB: 0, blockadedBy: null } },
  });
  assert.ok(openExplicit.includes("#38bdf8"));
  assert.ok(!openExplicit.includes("#f59e0b"));

  // 3a. tollActive: true -> toll (#f59e0b)
  const tollActive = strokeColorsOf({
    chokepoints: { Suez: { id: "Suez", name: "Suez", tollActive: true, tollRevenueB: 0, blockadedBy: null } },
  });
  assert.ok(tollActive.includes("#f59e0b"));
  assert.ok(!tollActive.includes("#38bdf8"));

  // 3b. tollRevenueB > 0 -> toll (#f59e0b)
  const tollRev = strokeColorsOf({
    chokepoints: { Suez: { id: "Suez", name: "Suez", tollActive: false, tollRevenueB: 0.4, blockadedBy: null } },
  });
  assert.ok(tollRev.includes("#f59e0b"));

  // 4. blockadedBy set -> blockaded (#ef4444)
  const blockaded = strokeColorsOf({
    chokepoints: { Suez: { id: "Suez", name: "Suez", tollActive: true, tollRevenueB: 1.0, blockadedBy: "EGY" } },
  });
  assert.ok(blockaded.includes("#ef4444"));
  assert.ok(!blockaded.includes("#f59e0b"));
  assert.ok(!blockaded.includes("#38bdf8"));
});

test("drawStatic renders Equal Earth Blue Marble satellite backdrop with clipped translucent land lenses when enabled", () => {
  const { worldState } = makeRenderFixture();
  worldState.lon0 = 0.0; // Global Equal Earth projection

  const cam = new Camera({ width: 1000, height: 700, minZoom: 0.03, maxZoom: 3.0 });
  cam.fitBounds({ minX: -250, maxX: 300, minY: -200, maxY: 200 }, 40);
  const cacheVp = cam.computeCacheViewport(1);

  const satImgMock = { complete: true, width: 2880, height: 1402 };
  const ctxSat = makeMockCtx();
  drawStatic(ctxSat, cacheVp, worldState, null, {
    lensId: "political",
    showRoutes: true,
    showSatellite: true,
    satelliteImage: satImgMock,
  });

  const satDraws = ctxSat.calls.filter((c) => c.name === "drawImage");
  assert.equal(satDraws.length, 2, "Expected 1 ocean bathymetry drawImage + 1 clipped land satellite drawImage");
  assert.ok(ctxSat.calls.some((c) => c.name === "clip"), "Expected hex land mask clip() before land satellite blit");

  const ctxVec = makeMockCtx();
  drawStatic(ctxVec, cacheVp, worldState, null, {
    lensId: "political",
    showRoutes: true,
    showSatellite: false,
    satelliteImage: satImgMock,
  });
  assert.equal(ctxVec.calls.filter((c) => c.name === "drawImage").length, 0, "Disabled satellite must draw 0 satellite rasters");
  assert.ok(fs.existsSync(path.join(ROOT, "web/assets/earth_equal_earth.jpg")), "Bundled Equal Earth satellite asset must exist");
});

test("equalEarthKm defaults to lon0=0.0 and prepareWorld propagates grid lon0 for hub panning", async () => {
  const { equalEarthKm } = await import("../../web/js/render/map.js");
  const { makeGrid } = await import("../../web/js/hex.js");
  const { prepareWorld } = await import("../../web/js/world.js");

  // Alexandria (31.20°N, 29.92°E) with global Equal Earth lon0=0.0 sits around +2800 km East, not -2000 km Atlantic
  const [xDefault, yDefault] = equalEarthKm(31.2, 29.92);
  const [xZero, yZero] = equalEarthKm(31.2, 29.92, 0.0);
  assert.equal(xDefault, xZero);
  assert.equal(yDefault, yZero);
  assert.ok(xDefault > 2600 && xDefault < 2950, `Expected Alexandria x_km around +2780 km under lon0=0, got ${xDefault}`);
  assert.ok(yDefault > 3600 && yDefault < 3950, `Expected Alexandria y_km around +3770 km, got ${yDefault}`);

  const gridDefault = makeGrid({ radius_km: 55.0 }, []);
  assert.equal(gridDefault.lon0, 0.0);

  const worldGlobal = prepareWorld(
    { grid: { radius_km: 55.0, lon0: 0.0 }, hexes: [] },
    { countries: {}, doctrines: {} },
    { cities: [] },
    null
  );
  assert.equal(worldGlobal.lon0, 0.0);
  assert.equal(worldGlobal.grid.lon0, 0.0);

  // Verify coastal hub coordinates (e.g. Alexandria 31.20°N, 29.92°E) snap to Egyptian land hex, not offshore ocean
  const { pickNearestHex } = await import("../../web/js/hex.js");
  const hexWorld = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hex_world.json"), "utf8"));
  const countries = JSON.parse(fs.readFileSync(path.join(ROOT, "data/countries.json"), "utf8"));
  const cities = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cities.json"), "utf8"));
  const realWorld = prepareWorld(hexWorld, countries, cities, null);
  const alexIdx = pickNearestHex(realWorld, xZero, yZero, { preferLand: true, preferIso: "EGY" });
  assert.ok(alexIdx >= 0, "Alexandria should snap to a valid land hex");
  assert.equal(realWorld.hexes[alexIdx].water, false, "Alexandria hub snap must not select an ocean hex");
  assert.equal(realWorld.hexes[alexIdx].owner_iso3, "EGY", "Alexandria hub snap must select an Egyptian land hex");
});
