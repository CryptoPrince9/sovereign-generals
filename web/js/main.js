/**
 * Sovereign Generals — Application Entrypoint
 * Bootstraps immutable baseline world data, offscreen static cache (CACHE_MARGIN=160),
 * pointer hex picking, keyboard shortcuts, localStorage autosave/resume, and simulation loop.
 */

import { pickNearestHex } from "./hex.js";
import { prepareWorld, LENSES } from "./world.js";
import { Camera } from "./camera.js";
import { drawStatic, drawOverlay } from "./render/map.js";
import {
  createSimulation,
  stepSimulation,
  buildStructure,
  deployTaskForce,
  orderMoveUnit,
  attemptUnification,
  setChokepointBlockade,
  unlockPromotion,
  resolveCrisis,
  ingestLiveOverlay,
  exportSaveState,
  hydrateSaveState,
} from "./sim/engine.js";
import { createAudioController } from "./audio.js";
import { syncLiveDataWithFallback } from "./live_sync_browser.js";
import { initPanels } from "./ui/panels.js";
import { initAlmanac } from "./ui/almanac.js";
import { initTutorial } from "./ui/tutorial.js";
import { initCertificate, loadStoredPlayerName, saveStoredPlayerName } from "./ui/certificate.js";
import { initFootnoteAds } from "./monetization.js";

const SAVE_STORAGE_KEY = "sovereign_generals_save_v1";
const SATELLITE_STORAGE_KEY = "sovereign_generals_satellite_v1";

function loadStoredSatellitePref() {
  try {
    const raw = localStorage.getItem(SATELLITE_STORAGE_KEY);
    if (raw === "0" || raw === "false") return false;
    return true;
  } catch {
    return true;
  }
}

function saveStoredSatellitePref(enabled) {
  try {
    localStorage.setItem(SATELLITE_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage restrictions.
  }
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

function computeWorldBoundsKm(hexWorld) {
  const hexes = hexWorld?.hexes ?? [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const h of hexes) {
    if (h.x_km < minX) minX = h.x_km;
    if (h.x_km > maxX) maxX = h.x_km;
    if (h.y_km < minY) minY = h.y_km;
    if (h.y_km > maxY) maxY = h.y_km;
  }
  const pad = (hexWorld?.grid?.radius_km ?? 55) * 2;
  if (!Number.isFinite(minX)) return { minX: -5000, maxX: 5000, minY: -4000, maxY: 4000 };
  return { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };
}

function cloneHexWorld(rawHexWorld) {
  return structuredClone(rawHexWorld);
}


async function bootstrap() {
  const bootOverlay = document.getElementById("boot-overlay");
  const bootStatus = document.getElementById("boot-status");
  const mapCanvas = document.getElementById("map-canvas");
  const mainCtx = mapCanvas.getContext("2d");

  const [rawHexWorld, countriesData, citiesData, almanacData, sourcesData, checkReport, liveOverlay] =
    await Promise.all([
      fetchJson("./data/hex_world.json"),
      fetchJson("./data/countries.json"),
      fetchJson("./data/cities.json"),
      fetchJson("./data/almanac.json"),
      fetchJson("./data/sources.json"),
      fetchJson("./data/check_report.json"),
      fetchJson("./data/live_overlay.json"),
    ]);

  if (bootStatus) bootStatus.textContent = "Initializing cartographic projection & tactical canvas...";

  const worldBounds = computeWorldBoundsKm(rawHexWorld);
  const rect = mapCanvas.getBoundingClientRect();
  const camera = new Camera({
    width: Math.max(320, rect.width || window.innerWidth - 380),
    height: Math.max(240, rect.height || window.innerHeight - 54),
    minZoom: 0.04,
    maxZoom: 2.6,
    boundsKm: worldBounds,
  });

  const audio = createAudioController();
  const dataStore = {
    almanac: almanacData,
    sources: sourcesData,
    checkReport,
    countriesData,
  };

  // Offscreen static map cache canvas
  const cacheCanvas = document.createElement("canvas");
  const cacheCtx = cacheCanvas.getContext("2d");
  let cacheVp = null;
  let staticDirty = true;
  let lastNonZeroSpeed = 1;
  let lastPlayerBrownout = false;

  const app = {
    rawHexWorld,
    countriesData,
    citiesData,
    liveOverlay,
    worldBounds,
    camera,
    audio,
    worldState: prepareWorld(cloneHexWorld(rawHexWorld), countriesData, citiesData, liveOverlay),
    simState: null,
    showRoutes: true,
    showSatellite: loadStoredSatellitePref(),
    satelliteImage: null,
    liveCrisisShocks: true,
    playerName: loadStoredPlayerName() || "Commander",
    minimapDirty: true,
    uiState: {
      lensId: "political",
      selectedHexIdx: null,
      hoveredHexIdx: null,
      selectedCountryIso3: null,
      selectedUnitId: null,
      moveTargetMode: false,
      diploTargetIso3: null,
    },
    panels: null,
    almanac: null,
    tutorial: null,
    certificate: null,

    setPlayerName(rawName) {
      const saved = saveStoredPlayerName(rawName);
      app.playerName = saved || "Commander";
      if (app.simState) {
        app.simState.commanderName = app.playerName;
      }
      return app.playerName;
    },

    markStaticDirty() {
      staticDirty = true;
      app.minimapDirty = true;
    },

    saveAutosave() {
      if (!app.simState) return;
      try {
        const snap = exportSaveState(app.simState, app.worldState);
        localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(snap));
      } catch {
        // Ignore quota / private browsing storage restrictions.
      }
    },

    getSavedSummary() {
      try {
        const raw = localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.playerIso3 || !parsed?.provinces) return null;
        const nat = parsed.nations?.[parsed.playerIso3];
        const ownedProvinces = Object.values(parsed.provinces).filter(
          (p) => p.ownerIso3 === parsed.playerIso3
        ).length;
        return {
          playerIso3: parsed.playerIso3,
          countryName: app.countriesData?.countries?.[parsed.playerIso3]?.name ?? parsed.playerIso3,
          tickWeek: parsed.tickWeek ?? 0,
          treasuryB: nat?.treasuryB ?? 0,
          ownedProvinces,
        };
      } catch {
        return null;
      }
    },

    discardSavedCampaign() {
      try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
      } catch {
        // Ignore.
      }
    },

    exportCampaignJson() {
      const targetSim = app.simState;
      let raw = null;
      if (targetSim) {
        raw = JSON.stringify(exportSaveState(targetSim, app.worldState), null, 2);
      } else {
        try {
          raw = localStorage.getItem(SAVE_STORAGE_KEY);
        } catch {
          raw = null;
        }
      }
      if (!raw) {
        app.panels?.showToast("Start or load a campaign first before exporting a save file.", "warn");
        return false;
      }
      const parsedIso = targetSim?.playerIso3 ?? "campaign";
      const parsedWk = targetSim?.tickWeek ?? 0;
      const blob = new Blob([raw], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sovereign-generals-${parsedIso}-wk${parsedWk}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      app.panels?.showToast(`Exported save (${parsedIso}, Wk ${parsedWk}).`, "ok");
      return true;
    },

    importCampaignJson(rawJson) {
      try {
        const parsed = typeof rawJson === "string" ? JSON.parse(rawJson) : rawJson;
        if (!parsed || typeof parsed !== "object" || !parsed.playerIso3 || !parsed.provinces) {
          throw new Error("Invalid Sovereign Generals save structure");
        }
        try {
          localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Proceed in memory even under blocked storage
        }
        app.worldState = prepareWorld(cloneHexWorld(rawHexWorld), app.countriesData, citiesData, app.liveOverlay);
        app.simState = hydrateSaveState(parsed, app.worldState);
        lastNonZeroSpeed = app.simState.speed > 0 ? app.simState.speed : 1;
        lastPlayerBrownout = false;
        const iso3 = app.simState.playerIso3;
        app.uiState.selectedCountryIso3 = iso3;
        app.uiState.selectedHexIdx = app.simState.provinces?.[iso3]?.capitalHexIdx ?? null;
        app.uiState.selectedUnitId = null;
        app.uiState.moveTargetMode = false;
        cacheVp = null;
        app.markStaticDirty();
        camera.fitCountry(app.worldState, iso3, 72);
        app.panels?.closeLauncher();
        app.panels?.renderAll();
        app.panels?.showToast(`Imported save: ${iso3} at Week ${app.simState.tickWeek}`, "ok");
        return true;
      } catch (err) {
        app.panels?.showToast(`Import failed: ${err.message}`, "danger");
        return false;
      }
    },

    startNewCampaign(iso3, opts = {}) {
      app.liveCrisisShocks = opts.liveCrisisShocks ?? app.liveCrisisShocks;
      if (typeof opts.playerName === "string") {
        app.setPlayerName(opts.playerName);
      }
      app.worldState = prepareWorld(cloneHexWorld(rawHexWorld), app.countriesData, citiesData, app.liveOverlay);
      app.simState = createSimulation(app.worldState, app.countriesData, app.liveOverlay, iso3, {
        liveCrisisShocks: app.liveCrisisShocks,
        queueInitialCrises: Boolean(app.liveCrisisShocks),
        commanderName: app.playerName,
        speed: 1,
      });
      lastNonZeroSpeed = 1;
      lastPlayerBrownout = false;
      const capHex = app.simState.provinces?.[iso3]?.capitalHexIdx ?? null;
      app.uiState.selectedCountryIso3 = iso3;
      app.uiState.selectedHexIdx = capHex;
      app.uiState.selectedUnitId = null;
      app.uiState.moveTargetMode = false;
      app.uiState.diploTargetIso3 = null;
      cacheVp = null;
      app.markStaticDirty();
      camera.fitCountry(app.worldState, iso3, 72);
      app.saveAutosave();
      app.panels?.closeLauncher();
      app.panels?.renderAll();
      app.panels?.showToast(
        `Command assumed: ${app.countriesData.countries?.[iso3]?.name ?? iso3} (${iso3})`,
        "ok"
      );
      if (!opts.skipAutoTutorial) {
        app.tutorial?.maybeAutoStartForNewPlayer();
      }
    },

    resumeSavedCampaign() {
      try {
        const raw = localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        app.worldState = prepareWorld(cloneHexWorld(rawHexWorld), app.countriesData, citiesData, app.liveOverlay);
        app.simState = hydrateSaveState(parsed, app.worldState);
        if (app.simState.commanderName && app.simState.commanderName !== "Commander") {
          app.playerName = app.simState.commanderName;
          saveStoredPlayerName(app.playerName);
        } else {
          app.simState.commanderName = app.playerName;
        }
        lastNonZeroSpeed = app.simState.speed > 0 ? app.simState.speed : 1;
        lastPlayerBrownout = false;
        const iso3 = app.simState.playerIso3;
        app.uiState.selectedCountryIso3 = iso3;
        app.uiState.selectedHexIdx = app.simState.provinces?.[iso3]?.capitalHexIdx ?? null;
        app.uiState.selectedUnitId = null;
        app.uiState.moveTargetMode = false;
        cacheVp = null;
        app.markStaticDirty();
        camera.fitCountry(app.worldState, iso3, 72);
        app.panels?.closeLauncher();
        app.panels?.renderAll();
        app.panels?.showToast(`Resumed ${iso3} campaign at Week ${app.simState.tickWeek}`, "ok");
      } catch (err) {
        app.panels?.showToast(`Failed to resume autosave: ${err.message}`, "danger");
      }
    },

    setSpeed(speed) {
      if (!app.simState) return;
      app.simState.speed = speed;
      if (speed > 0) lastNonZeroSpeed = speed;
      app.panels?.renderTopbar();
    },

    togglePause() {
      if (!app.simState) return;
      app.setSpeed(app.simState.speed === 0 ? lastNonZeroSpeed : 0);
    },

    setLens(lensId) {
      if (!LENSES.some((l) => l.id === lensId)) return;
      app.uiState.lensId = lensId;
      app.markStaticDirty();
      app.panels?.renderLensDock();
      app.panels?.drawMinimap();
    },

    toggleRoutes() {
      app.showRoutes = !app.showRoutes;
      app.markStaticDirty();
      app.panels?.renderTopbar();
    },

    toggleSatellite() {
      app.showSatellite = !app.showSatellite;
      saveStoredSatellitePref(app.showSatellite);
      app.markStaticDirty();
      app.panels?.renderTopbar();
      app.panels?.drawMinimap();
      app.panels?.showToast(app.showSatellite ? "Satellite Earth layer enabled" : "Satellite Earth layer hidden", "info");
    },

    zoomCamera(factor) {
      camera.zoomAt(factor, camera.width / 2, camera.height / 2);
      app.panels?.drawMinimap();
    },

    fitPlayerCountry() {
      const iso = app.simState?.playerIso3 ?? app.uiState.selectedCountryIso3;
      if (iso) {
        camera.fitCountry(app.worldState, iso, 72);
        app.panels?.drawMinimap();
      }
    },

    fitTheatre() {
      camera.fitBounds(worldBounds, 28);
      app.panels?.drawMinimap();
    },

    panToWorld(xKm, yKm, selectNearest = false) {
      camera.x = xKm;
      camera.y = yKm;
      if (camera.zoom < 0.28) camera.zoom = 0.28;
      camera._clampPosition();
      if (selectNearest) {
        const snapOpts = typeof selectNearest === "object" ? selectNearest : null;
        const hit = pickNearestHex(app.worldState, xKm, yKm, snapOpts);
        if (hit >= 0) selectHex(hit);
      }
      app.panels?.drawMinimap();
    },

    enterMoveMode(unitId) {
      app.uiState.selectedUnitId = unitId;
      app.uiState.moveTargetMode = true;
      mapCanvas.classList.add("move-target");
      app.panels?.renderTopbar();
      app.panels?.renderSidebar();
    },

    cancelMoveMode() {
      app.uiState.moveTargetMode = false;
      mapCanvas.classList.remove("move-target");
      app.panels?.renderTopbar();
    },

    focusUnit(unitId) {
      const u = app.simState?.units?.find((x) => x.id === unitId);
      if (!u) return;
      app.uiState.selectedUnitId = unitId;
      app.uiState.selectedHexIdx = u.hexIdx;
      const h = app.worldState.hexes[u.hexIdx];
      if (h) app.panToWorld(h.x_km, h.y_km, false);
      app.panels?.renderSidebar();
    },

    focusHex(hexIdx) {
      const h = app.worldState?.hexes?.[hexIdx];
      if (!h) return;
      selectHex(hexIdx);
      app.panToWorld(h.x_km, h.y_km, false);
    },

    handleBuildStructure(kind) {
      if (!app.simState || typeof app.uiState.selectedHexIdx !== "number") return;
      const res = buildStructure(app.simState, app.worldState, app.uiState.selectedHexIdx, kind);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
        return;
      }
      audio.playBuild();
      app.markStaticDirty();
      app.saveAutosave();
      app.panels?.renderAll();
      const siteStr = res.siteTag ? ` (${Number(res.siteMult ?? 1).toFixed(2)}x ${res.siteTag})` : "";
      const parts = [`${res.name || kind}${siteStr}`];
      if (res.treasuryDelta) {
        parts.push(`${res.treasuryDelta >= 0 ? "+" : "-"}$${Math.abs(res.treasuryDelta).toFixed(2)}B/wk`);
      }
      if (res.capitalBoostB > 0) parts.push(`+$${res.capitalBoostB.toFixed(1)}B GDP`);
      if (res.soldForeignMw > 0) parts.push(`Exports ${Math.round(res.soldForeignMw)} MW (+$${(res.powerExportRevB ?? 0).toFixed(2)}B/wk)`);
      else if (res.brownout) parts.push("Grid BROWNOUT");
      app.panels?.showToast(`Built ${parts.join(" · ")}`, "ok");
    },

    handleDeployTaskForce(unitType) {
      if (!app.simState || typeof app.uiState.selectedHexIdx !== "number") return;
      const res = deployTaskForce(app.simState, app.worldState, app.uiState.selectedHexIdx, unitType);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
        return;
      }
      audio.playBuild();
      app.uiState.selectedUnitId = res.unit.id;
      app.saveAutosave();
      app.panels?.renderAll();
      app.panels?.showToast(`Deployed ${unitType} Task Force`, "ok");
    },

    handleUnification(targetIso3, path) {
      if (!app.simState || !targetIso3) return;
      const res = attemptUnification(app.simState, app.worldState, targetIso3, path);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
        return;
      }
      if (path === "war") {
        audio.playAlert();
        app.panels?.showToast(`Military campaign declared against ${targetIso3}!`, "danger");
      } else if (res.stage === "full_union" || res.stage === "stabilization") {
        audio.playTriumph();
        const g = res.unionGains;
        const summary = g
          ? `${targetIso3} joined union! +$${g.treasuryGainB.toFixed(1)}B Treasury · +$${g.addedGdpB.toFixed(1)}B GDP · +${g.addedMw} MW pooled · -${g.fxRelief}% FX stress`
          : `${targetIso3} unified peacefully (${res.stage}, 0% damage)!`;
        app.panels?.showToast(summary, "ok", 5600);
      } else {
        audio.playBuild();
        app.panels?.showToast(`Statecraft executed with ${targetIso3}: ${res.stage}`, "ok");
      }
      app.markStaticDirty();
      app.saveAutosave();
      app.panels?.renderAll();
    },

    handleToggleChokepoint(cpName) {
      if (!app.simState) return;
      const cp = app.simState.chokepoints?.[cpName];
      if (!cp) return;
      const res = setChokepointBlockade(app.simState, cpName, !cp.blockaded, app.simState.playerIso3, app.worldState);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
        return;
      }
      audio.playClick();
      app.markStaticDirty();
      app.saveAutosave();
      app.panels?.renderAll();
      app.panels?.showToast(
        `${cp.label ?? cp.name} ${res.chokepoint.blockaded ? "BLOCKADED" : "REOPENED"}`,
        res.chokepoint.blockaded ? "warn" : "ok"
      );
    },

    handleUnlockPromotion(powerId) {
      if (!app.simState) return;
      const res = unlockPromotion(app.simState, powerId);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
        return;
      }
      audio.playTriumph();
      app.saveAutosave();
      app.panels?.renderAll();
      app.panels?.showToast(`Doctrine Promotion unlocked: ${powerId}`, "ok");
    },

    handleResolveCrisis(crisisId, choiceIdx) {
      if (!app.simState) return;
      const res = resolveCrisis(app.simState, crisisId, choiceIdx, app.worldState);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.summary, "warn");
        return;
      }
      audio.playBuild();
      app.markStaticDirty();
      app.saveAutosave();
      if (app.simState.pendingCrises.length > 0) {
        app.panels?.openCrisisModal();
      } else {
        app.panels?.closeCrisisModal();
      }
      app.panels?.renderAll();
      app.panels?.showToast(res.summary, "ok");
    },

    async syncLiveData() {
      const btn = document.getElementById("btn-sync-live");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Syncing...";
      }
      try {
        const payload = await syncLiveDataWithFallback({
          apiUrl: "./api/sync-live",
          baseOverlay: app.liveOverlay,
          countriesData: app.countriesData,
        });
        if (payload.overlay) {
          app.liveOverlay = payload.overlay;
          if (app.simState) {
            const beforeCrises = app.simState.pendingCrises.length;
            ingestLiveOverlay(app.simState, app.worldState, payload.overlay, { queueInitialCrises: true });
            if (app.simState.pendingCrises.length > beforeCrises) {
              audio.playAlert();
            }
          } else {
            app.worldState.updateLiveOverlay(payload.overlay);
          }
        }
        if (payload.check_report) {
          dataStore.checkReport = payload.check_report;
        }
        app.markStaticDirty();
        app.saveAutosave();
        app.panels?.renderAll();
        app.panels?.showToast(
          payload.mode === "backend"
            ? "Live Open-Meteo, FX, USGS, EONET & 11 RSS feeds synced."
            : "Static Web Sync: Live Open-Meteo, FX, USGS & EONET updated (scheduled RSS kept).",
          "ok"
        );
      } catch (err) {
        app.panels?.showToast(`Live sync failed: ${err.message}`, "danger");
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Sync Live";
        }
      }
    },

    async rebuildBaseline() {
      let rebuiltViaApi = false;
      try {
        const res = await fetch("./api/rebuild-baseline", { method: "POST" });
        if (res.ok) {
          await res.json();
          rebuiltViaApi = true;
        }
      } catch {
        // Static hosting has no local FastAPI rebuild endpoint; reload published data artifacts cleanly.
      }
      const [newAlmanac, newSources, newReport, newCountries] = await Promise.all([
        fetchJson("./data/almanac.json"),
        fetchJson("./data/sources.json"),
        fetchJson("./data/check_report.json"),
        fetchJson("./data/countries.json"),
      ]);
      dataStore.almanac = newAlmanac;
      dataStore.sources = newSources;
      dataStore.checkReport = newReport;
      dataStore.countriesData = newCountries;
      app.countriesData = newCountries;
      app.panels?.showToast(
        rebuiltViaApi
          ? `Baseline rebuilt (${newReport.status})`
          : `Static hosting: reloaded latest verified baseline (${newReport.status})`,
        "ok"
      );
    },
  };

  function selectHex(hexIdx) {
    app.uiState.selectedHexIdx = hexIdx;
    const h = app.worldState.hexes[hexIdx];
    const owner = h && !h.water ? (app.worldState.ownerByHex[hexIdx] ?? null) : null;
    app.uiState.selectedCountryIso3 = owner;

    const unitOnHex = app.simState?.units?.find(
      (u) => u.hexIdx === hexIdx && u.ownerIso3 === app.simState.playerIso3
    );
    if (unitOnHex) app.uiState.selectedUnitId = unitOnHex.id;

    if (owner && app.simState && owner !== app.simState.playerIso3 && app.simState.nations[owner]) {
      app.uiState.diploTargetIso3 = owner;
    }

    app.panels?.renderSidebar();
  }

  // Initialize UI modules & Footnote Ads
  app.panels = initPanels(app);
  app.almanac = initAlmanac(dataStore, app);
  app.tutorial = initTutorial(app);
  app.certificate = initCertificate(app);
  app.footnoteAds = initFootnoteAds(app);

  // Register Offline PWA Service Worker cleanly (no-op on file: or unsupported contexts)
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => null);
  }

  // Canvas resize management
  function syncCanvasSize() {
    const stage = document.getElementById("map-stage");
    const w = Math.max(300, Math.floor(stage?.clientWidth || window.innerWidth - 380));
    const h = Math.max(220, Math.floor(stage?.clientHeight || window.innerHeight - 54));
    const dpr = window.devicePixelRatio || 1;
    mapCanvas.width = Math.round(w * dpr);
    mapCanvas.height = Math.round(h * dpr);
    camera.resize(w, h);
    staticDirty = true;
  }

  syncCanvasSize();
  camera.fitBounds(worldBounds, 28);
  window.addEventListener("resize", syncCanvasSize);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(syncCanvasSize).observe(document.getElementById("map-stage"));
  }

  // Pointer Pan / Touch Pinch-Zoom / Hex Picking
  const activePointers = new Map();
  let dragging = false;
  let wasMultiTouch = false;
  let dragMovedPx = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let pinchLastDist = 0;

  function canvasClientToCss(ev) {
    const r = mapCanvas.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  }

  function getPinchStats() {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return null;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      cx: (pts[0].x + pts[1].x) / 2,
      cy: (pts[0].y + pts[1].y) / 2,
    };
  }

  mapCanvas.addEventListener("pointerdown", (ev) => {
    audio.unlock();
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    const [cx, cy] = canvasClientToCss(ev);
    activePointers.set(ev.pointerId, { x: cx, y: cy });
    mapCanvas.setPointerCapture?.(ev.pointerId);

    if (activePointers.size >= 2) {
      wasMultiTouch = true;
      dragging = false;
      pinchLastDist = getPinchStats()?.dist ?? 0;
      return;
    }

    wasMultiTouch = false;
    dragging = true;
    dragMovedPx = 0;
    lastPtrX = ev.clientX;
    lastPtrY = ev.clientY;
    mapCanvas.classList.add("panning");
  });

  mapCanvas.addEventListener("pointermove", (ev) => {
    const [cx, cy] = canvasClientToCss(ev);
    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: cx, y: cy });
    }

    if (activePointers.size >= 2) {
      const pinch = getPinchStats();
      if (pinch && pinchLastDist > 10 && pinch.dist > 10) {
        const factor = pinch.dist / pinchLastDist;
        if (Math.abs(factor - 1) > 0.004) {
          camera.zoomAt(factor, pinch.cx, pinch.cy);
          app.panels?.drawMinimap();
        }
      }
      pinchLastDist = pinch?.dist ?? pinchLastDist;
      return;
    }

    if (dragging) {
      const dx = ev.clientX - lastPtrX;
      const dy = ev.clientY - lastPtrY;
      dragMovedPx += Math.hypot(dx, dy);
      lastPtrX = ev.clientX;
      lastPtrY = ev.clientY;
      camera.panBy(dx, dy);
      app.panels?.drawMinimap();
      app.panels?.updateTooltip(ev.clientX, ev.clientY, null);
      return;
    }

    const [wx, wy] = camera.screenToWorld(cx, cy);
    const hit = pickNearestHex(app.worldState, wx, wy);
    app.uiState.hoveredHexIdx = hit >= 0 ? hit : null;
    app.panels?.updateTooltip(ev.clientX, ev.clientY, app.uiState.hoveredHexIdx);
  });

  function clearPointer(ev) {
    activePointers.delete(ev.pointerId);
    if (activePointers.size < 2) {
      pinchLastDist = 0;
    }
  }

  mapCanvas.addEventListener("pointercancel", (ev) => {
    clearPointer(ev);
    dragging = false;
    mapCanvas.classList.remove("panning");
  });

  mapCanvas.addEventListener("pointerup", (ev) => {
    clearPointer(ev);
    if (!dragging) return;
    dragging = false;
    mapCanvas.classList.remove("panning");
    if (wasMultiTouch || dragMovedPx >= 6) return;

    const [cx, cy] = canvasClientToCss(ev);
    const [wx, wy] = camera.screenToWorld(cx, cy);
    const hit = pickNearestHex(app.worldState, wx, wy);
    if (hit < 0) return;

    if (app.uiState.moveTargetMode && app.uiState.selectedUnitId && app.simState) {
      const res = orderMoveUnit(app.simState, app.worldState, app.uiState.selectedUnitId, hit);
      if (!res.ok) {
        audio.playAlert();
        app.panels?.showToast(res.reason, "warn");
      } else {
        audio.playClick();
        app.cancelMoveMode();
        app.saveAutosave();
        app.panels?.renderSidebar();
        app.panels?.showToast(`Task Force routed (${res.path.length} hexes).`, "ok");
      }
      return;
    }

    audio.playClick();
    selectHex(hit);
  });

  mapCanvas.addEventListener("pointerleave", () => {
    app.uiState.hoveredHexIdx = null;
    app.panels?.updateTooltip(0, 0, null);
  });

  mapCanvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const [cx, cy] = canvasClientToCss(ev);
      const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
      camera.zoomAt(factor, cx, cy);
      app.panels?.drawMinimap();
    },
    { passive: false }
  );

  // Keyboard shortcuts
  window.addEventListener("keydown", (ev) => {
    audio.unlock();
    const tag = document.activeElement?.tagName;
    const isInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

    if (ev.key === "Escape") {
      if (app.uiState.moveTargetMode) {
        app.cancelMoveMode();
        return;
      }
      const crisisOpen = !document.getElementById("crisis-modal")?.classList.contains("hidden");
      const certOpen = !document.getElementById("certificate-modal")?.classList.contains("hidden");
      const almanacOpen = !document.getElementById("almanac-modal")?.classList.contains("hidden");
      const debriefOpen = !document.getElementById("debrief-modal")?.classList.contains("hidden");
      const launcherOpen = !document.getElementById("launcher-modal")?.classList.contains("hidden");
      if (crisisOpen) app.panels?.closeCrisisModal();
      else if (certOpen) app.certificate?.close();
      else if (almanacOpen) app.almanac?.closeAlmanac();
      else if (debriefOpen) app.almanac?.closeDebrief();
      else if (launcherOpen && app.simState) app.panels?.closeLauncher();
      return;
    }

    if (ev.key === "/" && !isInput) {
      ev.preventDefault();
      app.panels?.openLauncher();
      setTimeout(() => document.getElementById("launcher-search")?.focus(), 20);
      return;
    }

    if (isInput) return;

    if (ev.code === "Space") {
      ev.preventDefault();
      app.togglePause();
    } else if (ev.key === "1") {
      app.setSpeed(1);
    } else if (ev.key === "2") {
      app.setSpeed(2);
    } else if (ev.key === "3" || ev.key === "4") {
      app.setSpeed(4);
    } else if (ev.key === "m" || ev.key === "M") {
      audio.toggleMute();
      app.panels?.renderTopbar();
    } else if (ev.key === "r" || ev.key === "R") {
      app.toggleRoutes();
    } else if (ev.key === "s" || ev.key === "S") {
      app.toggleSatellite();
    }
  });

  // Preload bundled Equal Earth NASA Blue Marble texture asynchronously (never blocks boot)
  if (typeof Image === "function") {
    const satImg = new Image();
    satImg.decoding = "async";
    satImg.onload = () => {
      app.satelliteImage = satImg;
      app.markStaticDirty();
      app.panels?.drawMinimap();
    };
    satImg.src = "./assets/earth_equal_earth.jpg";
  }

  window.addEventListener("beforeunload", () => {
    app.saveAutosave();
  });

  // Hide boot overlay, render initial theatre & open Country Launcher
  bootOverlay?.classList.add("hidden");
  app.panels.renderAll();
  app.panels.openLauncher();

  // Main Animation & Simulation Loop
  let lastFrameMs = performance.now();
  let lastRenderedWeek = -1;
  let lastOutcomeSeen = false;

  function frame(nowMs) {
    const dtSec = Math.min(0.25, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    const sim = app.simState;
    const launcherHidden = document.getElementById("launcher-modal")?.classList.contains("hidden");
    if (sim && launcherHidden) {
      stepSimulation(sim, app.worldState, dtSec);

      if (sim.tickWeek !== lastRenderedWeek) {
        lastRenderedWeek = sim.tickWeek;
        const playerProvs = Object.values(sim.provinces ?? {}).filter((p) => p.ownerIso3 === sim.playerIso3);
        const nowBrownout = playerProvs.some((p) => p.brownout);
        if (nowBrownout && !lastPlayerBrownout) {
          audio.playBrownout();
          app.panels.showToast("Provincial power brownout! GDP & Science yields halved.", "danger");
        }
        lastPlayerBrownout = nowBrownout;

        if (sim.outcome && !sim.outcome.sandboxContinued && !lastOutcomeSeen) {
          lastOutcomeSeen = true;
          if (sim.outcome.status === "victory") audio.playTriumph();
          else audio.playBrownout();
          app.almanac.openDebrief();
        } else if (sim.outcome?.sandboxContinued) {
          lastOutcomeSeen = true;
        }

        if (sim.tickWeek % 4 === 0) {
          app.saveAutosave();
        }
        app.panels.renderAll();
      }
    } else {
      lastRenderedWeek = sim?.tickWeek ?? -1;
      lastOutcomeSeen = Boolean(sim?.outcome && !sim.outcome.sandboxContinued);
    }

    // Offscreen static cache rebuild check (CACHE_MARGIN = 160)
    const dpr = window.devicePixelRatio || 1;
    if (staticDirty || sim?.bordersDirty || camera.needsCacheRebuild(cacheVp, dpr)) {
      cacheVp = camera.computeCacheViewport(dpr);
      const targetW = Math.max(1, Math.ceil(cacheVp.cssWidth * dpr));
      const targetH = Math.max(1, Math.ceil(cacheVp.cssHeight * dpr));
      if (cacheCanvas.width !== targetW || cacheCanvas.height !== targetH) {
        cacheCanvas.width = targetW;
        cacheCanvas.height = targetH;
      }
      drawStatic(cacheCtx, cacheVp, app.worldState, sim, {
        lensId: app.uiState.lensId,
        showRoutes: app.showRoutes,
        showSatellite: app.showSatellite,
        satelliteImage: app.satelliteImage,
      });
      staticDirty = false;
      if (sim) sim.bordersDirty = false;
    }

    // Blit offscreen static cache + draw live animated overlay
    mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mainCtx.clearRect(0, 0, camera.width, camera.height);
    if (cacheVp) {
      const [bx, by] = camera.worldToScreen(cacheVp.x0, cacheVp.y1);
      mainCtx.drawImage(cacheCanvas, bx, by, cacheVp.cssWidth, cacheVp.cssHeight);
    }
    const screenVp = camera.computeScreenViewport(dpr);
    drawOverlay(mainCtx, screenVp, app.worldState, sim, {
      ...app.uiState,
      nowMs,
    });

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  const bootStatus = document.getElementById("boot-status");
  if (bootStatus) {
    bootStatus.textContent = `Startup error: ${err.message}`;
    bootStatus.style.color = "#f87171";
  }
  console.error(err);
});
