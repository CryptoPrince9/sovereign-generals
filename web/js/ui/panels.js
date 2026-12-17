/**
 * Command HUD, Country Launcher, Inspector Sidebar, Diplomacy Drawer,
 * Live Wire Ticker, Crisis Briefing Modal, Lens Dock & Minimap.
 */

import { LENSES, LENS_MAP } from "../world.js";
import { equalEarthKm, SATELLITE_BOUNDS_KM } from "../render/map.js";
import {
  STRUCTURE_CATALOG,
  UNIT_CATALOG,
  PROMOTION_CATALOG,
  evaluateBuildSite,
  evaluateCountryCapabilities,
  canControlChokepoint,
  estimateCombatForecast,
  computeExecutiveStatus,
} from "../sim/engine.js";

/**
 * Render an inline dependency-free SVG sparkline from numeric series values.
 * @param {number[]} values
 * @param {object} [opts]
 * @returns {string}
 */
export function buildSparklineSvg(values, { width = 160, height = 34, stroke = "#34d399" } = {}) {
  const nums = (Array.isArray(values) ? values : []).map(Number).filter(Number.isFinite);
  if (nums.length < 2) {
    return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" aria-hidden="true"><line x1="2" y1="${height / 2}" x2="${width - 2}" y2="${height / 2}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.5"/></svg>`;
  }
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const span = Math.max(1e-6, hi - lo);
  const pad = 3;
  const pts = nums
    .map((v, i) => {
      const x = pad + (i / (nums.length - 1)) * (width - pad * 2);
      const y = height - pad - ((v - lo) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const lastPt = pts.split(" ").pop().split(",");
  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" aria-hidden="true">
      <polyline fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" />
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="2.6" fill="${stroke}" />
    </svg>
  `;
}

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escape untrusted text for safe HTML interpolation.
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Validate external URLs strictly to http: or https: protocols.
 * Rejects javascript:, data:, vbscript:, file:, and malformed URLs.
 * @param {unknown} rawUrl
 * @returns {string|null}
 */
export function safeHttpUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function fmtCompactMoneyB(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "--";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(2)}T`;
  return `${sign}$${abs.toFixed(2)}B`;
}

function fmtMw(val) {
  const n = Math.round(Number(val ?? 0));
  if (!Number.isFinite(n)) return "--";
  if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function computeFeedStatusBadge(liveOverlay) {
  const fs = liveOverlay?.feed_status;
  if (!fs || typeof fs !== "object") {
    return { label: "CACHED", cls: "tag-cached" };
  }
  const entries = Object.values(fs);
  if (entries.length === 0) return { label: "CACHED", cls: "tag-cached" };
  const okCount = entries.filter((e) => e && e.ok).length;
  if (okCount === entries.length) return { label: "LIVE", cls: "tag-live" };
  if (okCount > 0) return { label: "PARTIAL", cls: "tag-warn" };
  return { label: "CACHED", cls: "tag-cached" };
}

function computeLensGradient(lensId) {
  switch (lensId) {
    case "political":
      return "linear-gradient(90deg, #c97b4b, #5c9e6e, #4d9aa8, #d4a64a)";
    case "terrain":
      return "linear-gradient(90deg, #4b7f52, #87a35c, #b59b65, #8c6954, #dce3ea)";
    case "gdp":
      return "linear-gradient(90deg, #1e3a5f, #0d9488, #84cc16, #facc15)";
    case "population":
      return "linear-gradient(90deg, #1e293b, #4338ca, #f59e0b, #ef4444)";
    case "power":
      return "linear-gradient(90deg, #b91c1c, #f59e0b, #10b981, #38bdf8)";
    case "water":
      return "linear-gradient(90deg, #9a3412, #d97706, #65a30d, #0284c7)";
    case "military":
      return "linear-gradient(90deg, #1e293b, #475569, #f97316, #ef4444)";
    case "union_affinity":
      return "linear-gradient(90deg, #991b1b, #64748b, #22c55e, #10b981)";
    case "weather":
      return "linear-gradient(90deg, #38bdf8, #34d399, #f59e0b, #dc2626)";
    case "hazards":
      return "linear-gradient(90deg, #1e293b, #a16207, #ea580c, #ef4444)";
    case "infra":
      return "linear-gradient(90deg, #334155, #2563eb, #0ea5e9, #38bdf8)";
    case "hdi":
      return "linear-gradient(90deg, #b91c1c, #eab308, #22c55e, #10b981)";
    default:
      return "linear-gradient(90deg, #334155, #38bdf8)";
  }
}

/**
 * Initialize all Command HUD panels, inspector tabs, launcher, live wire, and minimap.
 * @param {object} app
 */
export function initPanels(app) {
  const el = {
    hudCountryIso: document.getElementById("hud-country-iso"),
    hudCountryName: document.getElementById("hud-country-name"),
    hudWeek: document.getElementById("hud-week"),
    hudSyncBadge: document.getElementById("hud-sync-badge"),
    hudTreasury: document.getElementById("hud-treasury"),
    hudTreasuryDelta: document.getElementById("hud-treasury-delta"),
    hudPowerChip: document.getElementById("hud-power-chip"),
    hudPower: document.getElementById("hud-power"),
    hudPowerBadge: document.getElementById("hud-power-badge"),
    hudWater: document.getElementById("hud-water"),
    hudLegitimacy: document.getElementById("hud-legitimacy"),
    hudScience: document.getElementById("hud-science"),
    hudForces: document.getElementById("hud-forces"),
    hudFx: document.getElementById("hud-fx"),
    hudGradeChip: document.getElementById("hud-grade-chip"),
    hudGrade: document.getElementById("hud-grade"),
    hudWarChip: document.getElementById("hud-war-chip"),
    hudWarBadge: document.getElementById("hud-war-badge"),
    execAlertsBar: document.getElementById("exec-alerts-bar"),
    btnOpenLauncher: document.getElementById("btn-open-launcher"),
    btnSyncLive: document.getElementById("btn-sync-live"),
    btnAlmanac: document.getElementById("btn-almanac"),
    btnDebrief: document.getElementById("btn-debrief"),
    btnSatellite: document.getElementById("btn-satellite"),
    btnRoutes: document.getElementById("btn-routes"),
    btnMute: document.getElementById("btn-mute"),
    speedButtons: [...document.querySelectorAll(".btn-speed")],
    promoCpBadge: document.getElementById("promo-cp-badge"),
    promotionsTiers: document.getElementById("promotions-tiers"),
    btnOpenCrises: document.getElementById("btn-open-crises"),
    crisisQueueCount: document.getElementById("crisis-queue-count"),
    moveModeBanner: document.getElementById("move-mode-banner"),
    moveModeText: document.getElementById("move-mode-text"),
    btnCancelMove: document.getElementById("btn-cancel-move"),
    liveWire: document.getElementById("live-wire"),
    liveWireCount: document.getElementById("live-wire-count"),
    liveWireFilter: document.getElementById("live-wire-filter"),
    liveWireToggle: document.getElementById("live-wire-toggle"),
    liveWireList: document.getElementById("live-wire-list"),
    minimap: document.getElementById("minimap"),
    btnZoomIn: document.getElementById("btn-zoom-in"),
    btnZoomOut: document.getElementById("btn-zoom-out"),
    btnFitCountry: document.getElementById("btn-fit-country"),
    btnFitTheatre: document.getElementById("btn-fit-theatre"),
    lensButtons: document.getElementById("lens-buttons"),
    lensLegend: document.getElementById("lens-legend"),
    mapTooltip: document.getElementById("map-tooltip"),
    sidebarTabs: [...document.querySelectorAll(".sidebar-tab")],
    tabPanels: [...document.querySelectorAll(".tab-panel")],
    inspectorProvinceCard: document.getElementById("inspector-province-card"),
    inspectorHexCard: document.getElementById("inspector-hex-card"),
    inspectorHubsCard: document.getElementById("inspector-hubs-card"),
    inspectorBuildCard: document.getElementById("inspector-build-card"),
    inspectorForcesCard: document.getElementById("inspector-forces-card"),
    briefingEconomyCard: document.getElementById("briefing-economy-card"),
    briefingLeadershipCard: document.getElementById("briefing-leadership-card"),
    briefingAlertsCard: document.getElementById("briefing-alerts-card"),
    diploWarRoomCard: document.getElementById("diplo-war-room-card"),
    diploTargetSelect: document.getElementById("diplo-target-select"),
    diploTargetCard: document.getElementById("diplo-target-card"),
    diploPathsCard: document.getElementById("diplo-paths-card"),
    chokepointsCard: document.getElementById("chokepoints-card"),
    pendingCrisesCard: document.getElementById("pending-crises-card"),
    activeHazardsCard: document.getElementById("active-hazards-card"),
    campaignHistoryCard: document.getElementById("campaign-history-card"),
    toastStack: document.getElementById("toast-stack"),
    launcherModal: document.getElementById("launcher-modal"),
    btnCloseLauncher: document.getElementById("btn-close-launcher"),
    launcherResumeSlot: document.getElementById("launcher-resume-slot"),
    launcherPlayerName: document.getElementById("launcher-player-name"),
    launcherSearch: document.getElementById("launcher-search"),
    launcherDoctrineFilter: document.getElementById("launcher-doctrine-filter"),
    launcherShocksToggle: document.getElementById("launcher-shocks-toggle"),
    launcherCountryGrid: document.getElementById("launcher-country-grid"),
    crisisModal: document.getElementById("crisis-modal"),
    crisisModalTitle: document.getElementById("crisis-modal-title"),
    btnCloseCrisis: document.getElementById("btn-close-crisis"),
    crisisModalBody: document.getElementById("crisis-modal-body"),
  };

  let activeSidebarTab = "inspector";
  let activeCrisisId = null;
  let minimapDragging = false;
  let minimapCacheCanvas = null;
  let minimapCacheKey = "";

  function setMemoizedHtml(node, key, sig, buildHtml) {
    if (!node) return;
    if (node.dataset[key] === sig) return;
    node.dataset[key] = sig;
    node.innerHTML = buildHtml();
  }

  function showToast(message, variant = "info", durationMs = 4200) {
    if (!el.toastStack) return;
    const node = document.createElement("div");
    node.className = `toast ${variant}`;
    node.textContent = String(message ?? "");
    el.toastStack.appendChild(node);
    setTimeout(() => {
      node.remove();
    }, durationMs);
  }

  function setSidebarTab(tabName) {
    activeSidebarTab = tabName;
    for (const btn of el.sidebarTabs) {
      const isMatch = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", isMatch ? "true" : "false");
    }
    for (const panel of el.tabPanels) {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    }
    renderSidebar();
  }

  function populateLauncherDoctrines() {
    if (!el.launcherDoctrineFilter) return;
    const doctrines = app.countriesData?.doctrines ?? {};
    const options = [`<option value="all">All ${Object.keys(doctrines).length} Regional Doctrines</option>`];
    for (const [id, doc] of Object.entries(doctrines)) {
      options.push(`<option value="${esc(id)}">${esc(doc.name)} (${doc.members?.length ?? 0})</option>`);
    }
    el.launcherDoctrineFilter.innerHTML = options.join("");
  }

  function renderLauncher() {
    if (!el.launcherCountryGrid) return;
    if (el.launcherPlayerName && document.activeElement !== el.launcherPlayerName) {
      el.launcherPlayerName.value = app.playerName ?? "Commander";
    }
    const countries = Object.values(app.countriesData?.countries ?? {});
    const doctrines = app.countriesData?.doctrines ?? {};
    const query = (el.launcherSearch?.value ?? "").trim().toLowerCase();
    const docFilter = el.launcherDoctrineFilter?.value ?? "all";

    const savedSummary = app.getSavedSummary?.();
    if (el.launcherResumeSlot) {
      if (savedSummary) {
        el.launcherResumeSlot.classList.remove("hidden");
        el.launcherResumeSlot.innerHTML = `
          <div>
            <strong>Saved Campaign Available:</strong>
            <span class="iso-pill">${esc(savedSummary.playerIso3)}</span>
            ${esc(savedSummary.countryName)} &mdash;
            <span class="mono">Wk ${savedSummary.tickWeek}</span>,
            Treasury <span class="mono">${fmtCompactMoneyB(savedSummary.treasuryB)}</span>,
            Provinces <span class="mono">${savedSummary.ownedProvinces}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button id="btn-resume-save" class="btn btn-gold" type="button">Resume Autosave</button>
            <button id="btn-discard-save" class="btn btn-xs btn-danger" type="button">Discard</button>
          </div>
        `;
        document.getElementById("btn-resume-save")?.addEventListener("click", () => {
          app.audio?.playClick();
          app.resumeSavedCampaign();
        });
        document.getElementById("btn-discard-save")?.addEventListener("click", () => {
          app.audio?.playClick();
          app.discardSavedCampaign();
          renderLauncher();
        });
      } else {
        el.launcherResumeSlot.classList.add("hidden");
        el.launcherResumeSlot.innerHTML = "";
      }
    }

    if (el.btnCloseLauncher) {
      el.btnCloseLauncher.classList.toggle("hidden", !app.simState);
    }

    const filtered = countries
      .filter((c) => {
        if (docFilter !== "all" && c.doctrine_id !== docFilter) return false;
        if (!query) return true;
        const hubsText = (c.hubs ?? []).map((h) => h[0]).join(" ").toLowerCase();
        return (
          c.name.toLowerCase().includes(query) ||
          (c.ar_name ?? "").toLowerCase().includes(query) ||
          c.iso3.toLowerCase().includes(query) ||
          (c.capital ?? "").toLowerCase().includes(query) ||
          (c.region ?? "").toLowerCase().includes(query) ||
          hubsText.includes(query)
        );
      })
      .sort((a, b) => (b.total_gdp ?? 0) - (a.total_gdp ?? 0));

    el.launcherCountryGrid.innerHTML = filtered
      .map((c) => {
        const docName = doctrines[c.doctrine_id]?.name ?? c.doctrine_id;
        const gdpB = (Number(c.total_gdp ?? 0) / 1e9).toFixed(1);
        const popM = (Number(c.total_pop ?? 0) / 1e6).toFixed(1);
        const hdi = Number(c.base_hdi ?? 0).toFixed(3);
        return `
          <button class="country-card" type="button" data-launch-iso="${esc(c.iso3)}">
            <div class="country-card-top">
              <div>
                <span class="iso-pill">${esc(c.iso3)}</span>
                <strong>${esc(c.name)}</strong>
              </div>
              <span class="country-ar" dir="rtl">${esc(c.ar_name ?? "")}</span>
            </div>
            <div class="muted" style="font-size:11px;">${esc(c.capital)} &middot; ${esc(docName)}</div>
            <div class="kv-grid" style="margin-top:2px;">
              <div class="kv-box"><span class="kv-label">GDP / Pop</span><span class="kv-val mono">$${gdpB}B / ${popM}M</span></div>
              <div class="kv-box"><span class="kv-label">Power / HDI</span><span class="kv-val mono">${fmtMw(c.base_power_mw)} MW / ${hdi}</span></div>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function openLauncher() {
    if (!el.launcherModal) return;
    renderLauncher();
    el.launcherModal.classList.remove("hidden");
  }

  function closeLauncher() {
    if (!el.launcherModal || !app.simState) return;
    el.launcherModal.classList.add("hidden");
  }

  function renderTopbar() {
    const sim = app.simState;
    const world = app.worldState;
    const syncBadge = computeFeedStatusBadge(app.liveOverlay ?? world?.liveOverlay);
    if (el.hudSyncBadge) {
      el.hudSyncBadge.textContent = syncBadge.label;
      el.hudSyncBadge.className = `prov-badge ${syncBadge.cls}`;
      el.hudSyncBadge.title = `Live sync timestamp: ${app.liveOverlay?.synced_at ?? "cached"}`;
    }

    if (el.btnSatellite) {
      el.btnSatellite.classList.toggle("active", Boolean(app.showSatellite));
    }
    if (el.btnRoutes) {
      el.btnRoutes.classList.toggle("active", Boolean(app.showRoutes));
    }
    if (el.btnMute) {
      const muted = Boolean(app.audio?.muted);
      el.btnMute.textContent = muted ? "🔇" : "🔊";
      el.btnMute.title = muted ? "Unmute SFX (M)" : "Mute SFX (M)";
    }

    if (!sim) {
      if (el.hudCountryIso) el.hudCountryIso.textContent = "---";
      if (el.hudCountryName) el.hudCountryName.textContent = "Select Country";
      if (el.hudWeek) el.hudWeek.textContent = "Wk 0";
      return;
    }

    const playerIso = sim.playerIso3;
    const c = world?.countries?.[playerIso];
    const nat = sim.nations?.[playerIso];
    const ownedProvs = Object.values(sim.provinces ?? {}).filter((p) => p.ownerIso3 === playerIso);

    const totalPowerMw = ownedProvs.reduce((s, p) => s + (p.powerMw ?? 0), 0);
    const totalDemandMw = ownedProvs.reduce((s, p) => s + (p.demandMw ?? 0), 0);
    const anyBrownout = ownedProvs.some((p) => p.brownout);
    const avgWater = ownedProvs.length
      ? ownedProvs.reduce((s, p) => s + (p.waterScore ?? 0), 0) / ownedProvs.length
      : 0;
    const avgLegit = ownedProvs.length
      ? ownedProvs.reduce((s, p) => s + (p.legitimacy ?? 0), 0) / ownedProvs.length
      : 0;
    const playerUnits = (sim.units ?? []).filter((u) => u.ownerIso3 === playerIso).length;

    const currency = c?.currency ?? "USD";
    const fxRate = sim.fxRates?.rates?.[currency];
    const fxDeltaPct = Number(nat?.fxRateDeltaPct ?? 0);
    const fxDeltaStr = fxDeltaPct === 0 ? "" : ` (${fxDeltaPct > 0 ? "+" : ""}${fxDeltaPct.toFixed(1)}%)`;
    const fxText = fxRate
      ? `${(nat?.fxStress ?? 0).toFixed(0)}% · ${Number(fxRate).toFixed(2)} ${currency}${fxDeltaStr}`
      : `${(nat?.fxStress ?? 0).toFixed(0)}%`;

    if (el.hudCountryIso) el.hudCountryIso.textContent = playerIso;
    if (el.hudCountryName) el.hudCountryName.textContent = c?.name ?? playerIso;
    if (el.hudWeek) {
      const stateSuffix = sim.outcome && !sim.outcome.sandboxContinued ? " · ENDED" : sim.speed === 0 ? " · PAUSED" : "";
      el.hudWeek.textContent = `Wk ${sim.tickWeek}${stateSuffix}`;
    }
    if (el.hudTreasury) el.hudTreasury.textContent = fmtCompactMoneyB(nat?.treasuryB ?? 0);

    const exec = computeExecutiveStatus(sim, world);
    const bgt = exec?.budget ?? {};
    const netB = Number(bgt.netB ?? 0);
    if (el.hudTreasuryDelta) {
      const netStr = `${netB >= 0 ? "+" : ""}${netB.toFixed(2)}/wk`;
      el.hudTreasuryDelta.textContent = sim.speed === 0 ? `❚❚ ${netStr}` : netStr;
      el.hudTreasuryDelta.className = `status-pill ${sim.speed === 0 ? "warn" : netB >= 0 ? "ok" : "danger"}`;
      const fmtS = (v) => `${Number(v ?? 0) >= 0 ? "+" : "-"}$${Math.abs(Number(v ?? 0)).toFixed(2)}B`;
      el.hudTreasuryDelta.title =
        `Base Tax ${fmtS(bgt.baseTaxB)} · Built ${fmtS(bgt.buildingB)} · PESTEL ${fmtS(bgt.pestelB)} · ` +
        `PwrExp ${fmtS(bgt.powerExportB)} · Tolls ${fmtS(bgt.tollB)} · Upkeep/War -$${(Number(bgt.upkeepB ?? 0) + Number(bgt.warBurnB ?? 0)).toFixed(2)}B`;
    }
    if (el.hudGrade && exec?.scorecard) {
      const g = exec.scorecard.overallGrade;
      el.hudGrade.textContent = g;
      el.hudGrade.className = `status-pill ${g === "S" || g === "A" || g === "B" ? "ok" : "danger"}`;
    }
    if (el.hudWarChip && el.hudWarBadge) {
      const wars = exec?.wars ?? [];
      if (wars.length > 0) {
        const primary = wars[0];
        el.hudWarChip.classList.remove("hidden");
        el.hudWarBadge.textContent = `${wars.length} · ${primary.warScorePct >= 0 ? "+" : ""}${primary.warScorePct}%`;
        el.hudWarBadge.className = `status-pill ${primary.warScorePct >= 10 ? "ok" : "danger"}`;
      } else {
        el.hudWarChip.classList.add("hidden");
      }
    }
    if (el.hudPower) el.hudPower.textContent = `${fmtMw(totalPowerMw)}/${fmtMw(totalDemandMw)} MW`;
    if (el.hudPowerChip) el.hudPowerChip.classList.toggle("warning", anyBrownout);
    if (el.hudPowerBadge) {
      el.hudPowerBadge.textContent = anyBrownout ? "BROWNOUT" : "OK";
      el.hudPowerBadge.className = `status-pill ${anyBrownout ? "danger" : "ok"}`;
    }
    if (el.hudWater) el.hudWater.textContent = `${avgWater.toFixed(0)}%`;
    if (el.hudLegitimacy) el.hudLegitimacy.textContent = `${avgLegit.toFixed(0)}%`;
    if (el.hudScience) el.hudScience.textContent = `${Math.floor(nat?.scienceProgress ?? 0)}/14 · ${nat?.commandPoints ?? 0} CP`;
    if (el.hudForces) el.hudForces.textContent = `${playerUnits}/${nat?.forceCap ?? 0}`;
    if (el.hudFx) el.hudFx.textContent = fxText;

    for (const btn of el.speedButtons) {
      const spd = Number(btn.dataset.speed);
      btn.classList.toggle("active", spd === sim.speed);
    }

    if (el.moveModeBanner) {
      el.moveModeBanner.classList.toggle("hidden", !app.uiState.moveTargetMode);
    }
  }

  function renderPromotions() {
    const sim = app.simState;
    if (!el.promotionsTiers || !sim) return;
    const nat = sim.nations?.[sim.playerIso3];
    const cp = nat?.commandPoints ?? 0;
    const unlocked = new Set(nat?.unlockedPowers ?? []);

    if (el.promoCpBadge) el.promoCpBadge.textContent = `${cp} CP`;

    const hasTier = (t) => [...unlocked].some((id) => PROMOTION_CATALOG[id]?.tier === t);

    el.promotionsTiers.innerHTML = Object.values(PROMOTION_CATALOG)
      .map((p) => {
        const isUnlocked = unlocked.has(p.id);
        const tierOk = p.tier === 1 || hasTier(p.tier - 1);
        const canBuy = !isUnlocked && tierOk && cp >= p.costCp;
        const cls = isUnlocked ? "promo-btn unlocked" : canBuy ? "promo-btn available" : "promo-btn";
        return `
          <button
            class="${cls}"
            type="button"
            data-promo-id="${esc(p.id)}"
            ${isUnlocked || !canBuy ? "disabled" : ""}
            title="Tier ${p.tier} (${p.costCp} CP): ${esc(p.description)}"
          >
            T${p.tier} ${esc(p.name)} ${isUnlocked ? "✓" : `(${p.costCp}CP)`}
          </button>
        `;
      })
      .join("");

    const count = sim.pendingCrises?.length ?? 0;
    if (el.btnOpenCrises && el.crisisQueueCount) {
      el.crisisQueueCount.textContent = String(count);
      el.btnOpenCrises.classList.toggle("hidden", count === 0);
    }
  }

  function renderLiveWire() {
    if (!el.liveWireList) return;
    const sim = app.simState;
    const overlay = sim?.liveOverlay ?? app.liveOverlay ?? {};
    const filter = el.liveWireFilter?.value ?? "all";
    const playerIso = sim?.playerIso3 ?? null;

    const newsItems = (sim?.newsFeed ?? overlay.news ?? []).map((n) => ({
      kind: "news",
      title: n.title ?? "Dispatch",
      source: n.outlet ?? "Wire",
      lang: n.lang ?? "en",
      url: n.url ?? null,
      isoList: Array.isArray(n.matched_iso3) ? n.matched_iso3 : (n.matched_iso3 ? [n.matched_iso3] : []),
      severity: Number(n.severity ?? 1),
      time: n.published ?? "",
    }));

    const hazardItems = (sim?.activeHazards ?? overlay.hazards ?? []).map((hz) => ({
      kind: "hazard",
      title: hz.title ?? "Hazard Event",
      source: hz.source ?? "USGS/EONET",
      lang: "en",
      url: hz.url ?? null,
      isoList: hz.iso3 || hz.matched_iso3 ? [hz.iso3 ?? hz.matched_iso3] : [],
      severity: Number(hz.magnitude ?? hz.severity ?? 4.5),
      time: hz.timestamp ?? "",
    }));

    const combined = [...hazardItems, ...newsItems].filter((item) => {
      if (filter === "hazards") return item.kind === "hazard";
      if (filter === "ar") return item.lang === "ar";
      if (filter === "player") return playerIso && item.isoList.includes(playerIso);
      return true;
    });

    if (el.liveWireCount) el.liveWireCount.textContent = String(combined.length);

    if (combined.length === 0) {
      el.liveWireList.innerHTML = `<div class="muted" style="font-size:11px;padding:6px;">No live wire items match filter "${esc(filter)}".</div>`;
      return;
    }

    el.liveWireList.innerHTML = combined
      .slice(0, 40)
      .map((item) => {
        const href = safeHttpUrl(item.url);
        const isRtl = item.lang === "ar";
        const tags = item.isoList.slice(0, 3).map((i) => `<span class="iso-pill">${esc(i)}</span>`).join(" ");
        const titleNode = href
          ? `<a class="lw-title" href="${esc(href)}" target="_blank" rel="noopener noreferrer" ${isRtl ? 'dir="rtl"' : ""}>${esc(item.title)}</a>`
          : `<span class="lw-title" ${isRtl ? 'dir="rtl"' : ""}>${esc(item.title)}</span>`;
        return `
          <article class="lw-item ${item.kind === "hazard" ? "hazard" : ""}">
            <div class="lw-meta">
              <span><strong>${esc(item.source)}</strong> ${tags}</span>
              <span class="mono">${item.kind === "hazard" ? `M/S ${item.severity.toFixed(1)}` : item.lang.toUpperCase()}</span>
            </div>
            ${titleNode}
          </article>
        `;
      })
      .join("");
  }

  function renderLensDock() {
    if (!el.lensButtons || !el.lensLegend) return;
    const currentLens = app.uiState.lensId;
    el.lensButtons.innerHTML = LENSES.map((lens) => {
      const active = lens.id === currentLens;
      return `<button class="lens-btn ${active ? "active" : ""}" type="button" data-lens-id="${esc(lens.id)}" role="tab" aria-selected="${active ? "true" : "false"}">${esc(lens.label)}</button>`;
    }).join("");

    const spec = LENS_MAP[currentLens] ?? LENSES[0];
    el.lensLegend.innerHTML = `
      <span>${esc(spec.minLabel)}</span>
      <span class="legend-bar" style="background:${computeLensGradient(spec.id)};"></span>
      <span>${esc(spec.maxLabel)} (${esc(spec.unit)})</span>
      <span class="muted">&middot; ${esc(spec.sourceNote)}</span>
    `;
  }

  function getInspectedHexAndCountry() {
    const world = app.worldState;
    const sim = app.simState;
    const idx = app.uiState.selectedHexIdx;
    const hex = typeof idx === "number" && world?.hexes?.[idx] ? world.hexes[idx] : null;
    const ownerIso = hex && !hex.water ? (world.ownerByHex[idx] ?? null) : null;
    const origIso = hex && !hex.water ? (world.originalByHex?.[idx] ?? ownerIso) : null;
    const activeIso = origIso ?? ownerIso ?? sim?.playerIso3 ?? null;
    return { idx, hex, ownerIso, origIso, activeIso };
  }

  function renderInspectorTab() {
    const sim = app.simState;
    const world = app.worldState;
    if (!sim || !world) return;

    const { idx, hex, ownerIso, origIso, activeIso } = getInspectedHexAndCountry();
    const prov = activeIso ? sim.provinces?.[activeIso] : null;
    const country = activeIso ? world.countries?.[activeIso] : null;
    const ownerCountry = ownerIso ? world.countries?.[ownerIso] : null;

    // 1. Province Card
    if (el.inspectorProvinceCard) {
      if (!prov) {
        el.inspectorProvinceCard.innerHTML = `<h3>Province Ledger</h3><p class="muted">Click any land hex to inspect localized power grids, water security, and public legitimacy.</p>`;
      } else {
        const isAnnexed = prov.ownerIso3 !== prov.iso3;
        const secessionRisk = isAnnexed && prov.resistance >= 55 ? "HIGH" : isAnnexed && prov.resistance >= 30 ? "MODERATE" : "LOW";
        const powerPct = Math.min(100, Math.round((prov.powerMw / Math.max(1, prov.demandMw)) * 100));
        el.inspectorProvinceCard.innerHTML = `
          <div class="card-head">
            <h3>${esc(country?.name ?? prov.iso3)} <span class="iso-pill">${esc(prov.iso3)}</span></h3>
            <span class="country-ar" dir="rtl">${esc(country?.ar_name ?? "")}</span>
          </div>
          <div class="muted" style="font-size:11px;margin-bottom:6px;">
            Sovereign: <strong>${esc(ownerCountry?.name ?? prov.ownerIso3)} (${esc(prov.ownerIso3)})</strong> &middot;
            Stage: <span class="prov-badge tag-curated">${esc(prov.integrationStage)}</span>
            ${prov.brownout ? `<span class="prov-badge tag-fail">BROWNOUT</span>` : `<span class="prov-badge tag-live">GRID OK</span>`}
          </div>
          <div class="meter ${prov.brownout ? "warn" : ""}" title="Power Supply / Demand">
            <span style="width:${powerPct}%"></span>
          </div>
          <div class="kv-grid">
            <div class="kv-box"><span class="kv-label">Local Power / Demand</span><span class="kv-val mono">${fmtMw(prov.localGeneratedMw)} / ${fmtMw(prov.demandMw)} MW</span></div>
            <div class="kv-box"><span class="kv-label">Interconnector Flow</span><span class="kv-val mono">+${fmtMw(prov.transferredMw)} / -${fmtMw(prov.exportedMw)} (Cap ${fmtMw(prov.interconnectorCapMW)})</span></div>
            <div class="kv-box"><span class="kv-label">Power Export Sales</span><span class="kv-val mono" style="color:${(prov.powerExportRevB ?? 0) > 0 ? "var(--emerald)" : "var(--text-primary)"};">${fmtMw(prov.soldForeignMw ?? 0)} MW · +${fmtCompactMoneyB(prov.powerExportRevB ?? 0)}/wk</span></div>
            <div class="kv-box"><span class="kv-label">Water / Stability</span><span class="kv-val mono">${prov.waterScore.toFixed(0)}% / ${prov.stability.toFixed(0)}%</span></div>
            <div class="kv-box"><span class="kv-label">Legitimacy / Resist</span><span class="kv-val mono">${prov.legitimacy.toFixed(0)}% / ${prov.resistance.toFixed(0)}% (${secessionRisk})</span></div>
            <div class="kv-box"><span class="kv-label">Weekly GDP Flow</span><span class="kv-val mono">${fmtCompactMoneyB(prov.gdpFlow)}/wk</span></div>
            <div class="kv-box"><span class="kv-label">Weekly Science</span><span class="kv-val mono">+${prov.scienceFlow.toFixed(1)}/wk</span></div>
          </div>
          ${(() => {
            const caps = prov.liveEffects?.caps ?? evaluateCountryCapabilities(country);
            const tags = prov.liveEffects?.tags ?? [];
            const pestel = prov.pestel;
            const bldWk = Number(prov.structFiscalWk ?? 0);
            const tagBadges = tags.length
              ? tags.map((t) => `<span class="prov-badge ${t.mood === "positive" ? "tag-live" : "tag-warn"}" style="font-size:10px;">${t.mood === "positive" ? "▲" : "▼"} ${esc(t.label)}</span>`).join(" ")
              : `<span class="prov-badge tag-curated" style="font-size:10px;">Balanced Live Baseline</span>`;
            const pestelRow = pestel?.factors
              ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px;">
                  ${pestel.factors
                    .map((f) => {
                      const cls = f.mood === "positive" ? "tag-live" : f.mood === "negative" ? "tag-warn" : "tag-cached";
                      const sign = f.treasuryWk >= 0 ? "+" : "-";
                      return `<span class="prov-badge ${cls}" style="font-size:9.5px;" title="${esc(f.name)}: ${esc(f.driver)} (${sign}$${Math.abs(f.treasuryWk).toFixed(2)}B/wk)">${esc(f.key)} ${sign}$${Math.abs(f.treasuryWk).toFixed(2)}B</span>`;
                    })
                    .join("")}
                </div>`
              : "";
            return `
              <div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border-subtle);font-size:10.5px;">
                <div class="muted" style="margin-bottom:4px;">
                  <strong>Capabilities:</strong> Agri ${caps.arablePct}% · Trade ${caps.tradePct}% · Tech ${caps.techReadiness}x · H2O Stress ${caps.waterStressPct}%
                  &middot; <strong>Built:</strong> ${bldWk >= 0 ? "+" : "-"}$${Math.abs(bldWk).toFixed(2)}B/wk
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:4px;">${tagBadges}</div>
                ${pestelRow}
              </div>
            `;
          })()}
        `;
      }
    }

    // 2. Hex Card
    if (el.inspectorHexCard) {
      if (!hex) {
        el.inspectorHexCard.innerHTML = `<h3>Hex Telemetry</h3><p class="muted">Select a hex on the tactical map.</p>`;
      } else {
        const cities = world.citiesByHex?.get(idx) ?? [];
        const cityNames = cities.map((c) => `${c.name}${c.is_capital ? " ★" : ""}`).join(", ");
        const built = sim.builtByHex?.[idx] ?? [];
        const liveW = activeIso ? sim.weatherByIso3?.[activeIso] : null;
        const tempDisplay = liveW?.temp_c !== undefined ? `${liveW.temp_c.toFixed(1)}°C (Live)` : `${(hex.temp_c ?? 0).toFixed(1)}°C`;
        const dmgPct = Math.round((sim.warDamageByHex?.[idx] ?? 0) * 100);
        el.inspectorHexCard.innerHTML = `
          <div class="card-head">
            <h3>Hex #${hex.id} (${hex.q}, ${hex.r})</h3>
            <span class="muted mono">${hex.lat?.toFixed(2)}°, ${hex.lon?.toFixed(2)}°</span>
          </div>
          ${cityNames ? `<div style="margin-bottom:6px;font-size:11.5px;"><strong>Settlements:</strong> ${esc(cityNames)}</div>` : ""}
          ${hex.strategic_tag ? `<div style="margin-bottom:6px;font-size:11px;"><span class="prov-badge tag-curated">${esc(hex.strategic_tag)}</span></div>` : ""}
          <div class="kv-grid">
            <div class="kv-box"><span class="kv-label">Biome / Elev</span><span class="kv-val">${esc(hex.biome)} · ${Math.round(hex.elev_m ?? 0)}m</span></div>
            <div class="kv-box"><span class="kv-label">River / Temp</span><span class="kv-val mono">Rank ${hex.river_rank ?? 0} · ${esc(tempDisplay)}</span></div>
            <div class="kv-box"><span class="kv-label">Solar / Wind</span><span class="kv-val mono">${(hex.solar_kw ?? 0).toFixed(1)} kW · ${(hex.wind_ms ?? 0).toFixed(1)} m/s</span></div>
            <div class="kv-box"><span class="kv-label">Infra / Agri</span><span class="kv-val mono">${Math.round(hex.infra_score ?? 0)} / ${Math.round(hex.agri_score ?? 0)}${dmgPct ? ` (-${dmgPct}% war)` : ""}</span></div>
          </div>
          <div style="margin-top:6px;font-size:11px;" class="muted">
            <strong>Built:</strong> ${built.length ? built.map((b) => esc(STRUCTURE_CATALOG[b]?.name ?? b)).join(", ") : "None"}
          </div>
        `;
      }
    }

    // 3. Regional Hubs Card (memoized by active country so weekly ticks never detach clicks)
    if (el.inspectorHubsCard) {
      const hubs = country?.hubs ?? [];
      const hubsSig = `${activeIso ?? "none"}:${hubs.length}`;
      setMemoizedHtml(el.inspectorHubsCard, "hubsSig", hubsSig, () => {
        if (!country || hubs.length === 0) {
          return `<h3>Regional Hubs</h3><p class="muted">No subnational hubs listed.</p>`;
        }
        return `
          <h3>${esc(country.name)} Hubs</h3>
          <div class="hub-list">
            ${hubs
              .map(([name, lat, lon], i) => `
                <button class="hub-pill" type="button" data-hub-lat="${Number(lat)}" data-hub-lon="${Number(lon)}" data-hub-iso="${esc(country.iso3)}" data-hub-name="${esc(name)}">
                  <span><strong>${esc(name)}</strong> ${i === 0 ? '<span class="iso-pill">CAP</span>' : ""}</span>
                  <span class="muted mono">${Number(lat).toFixed(2)}°, ${Number(lon).toFixed(2)}°</span>
                </button>
              `)
              .join("")}
          </div>
        `;
      });
    }

    // 4. Build Menu (memoized by hex/ownership/affordability/live-weather so ticks never detach mid-click)
    if (el.inspectorBuildCard) {
      const canBuildOnHex = Boolean(hex && !hex.water && ownerIso === sim.playerIso3);
      const nat = sim.nations?.[sim.playerIso3];
      const affordMask = Object.values(STRUCTURE_CATALOG)
        .map((s) => ((nat?.treasuryB ?? 0) >= s.costB ? "1" : "0"))
        .join("");
      const powerHeadroomMw = Math.round((prov?.powerMw ?? 0) - (prov?.demandMw ?? 0));
      const brownoutBucket = Math.floor(powerHeadroomMw / 50);
      const wxKey = app.liveOverlay?.synced_at ?? "0";
      const buildSig = `${sim.playerIso3}:${hex?.id ?? "none"}:${canBuildOnHex ? "1" : "0"}:${affordMask}:${brownoutBucket}:${wxKey}`;
      if (el.inspectorBuildCard.dataset.buildSig !== buildSig) {
        el.inspectorBuildCard.dataset.buildSig = buildSig;
        el.inspectorBuildCard.innerHTML = `
        <div class="card-head">
          <h3>Construct Infrastructure</h3>
          <span class="muted" style="font-size:10.5px;">${canBuildOnHex ? `Target: Hex #${hex.id} (${powerHeadroomMw >= 0 ? `+${powerHeadroomMw}` : powerHeadroomMw} MW margin)` : "Select owned land hex"}</span>
        </div>
        <div class="build-grid">
          ${Object.values(STRUCTURE_CATALOG)
            .map((s) => {
              const afford = (nat?.treasuryB ?? 0) >= s.costB;
              const disabled = !canBuildOnHex || !afford;
              const site = evaluateBuildSite(sim, world, sim.playerIso3, hex?.id, s.id);
              const tripsBrownout = canBuildOnHex && s.demandDeltaMw > 0 && powerHeadroomMw - s.demandDeltaMw < 0;
              const parts = [];
              if (site.capitalBoostB) parts.push(`+$${site.capitalBoostB}B GDP`);
              if (site.treasuryDelta) {
                parts.push(
                  site.treasuryDelta > 0
                    ? `+$${site.treasuryDelta.toFixed(2)}B/wk`
                    : `-$${Math.abs(site.treasuryDelta).toFixed(2)}B/wk upkeep`
                );
              }
              if (site.powerMw) parts.push(`+${site.powerMw} MW`);
              if (s.interconnectorMw) parts.push(`+${s.interconnectorMw} MW Grid Tie`);
              if (s.demandDeltaMw) parts.push(`-${s.demandDeltaMw} MW`);
              if (site.waterDelta > 0) parts.push(`+${site.waterDelta}% H2O`);
              if (site.popBoost) parts.push(`+${Math.round(site.popBoost / 1000)}K Pop`);
              if (site.scienceDelta >= 0.8) parts.push(`+${site.scienceDelta} Sci/wk`);
              if (site.forceCapDelta) parts.push(`+${site.forceCapDelta} Force Cap`);
              const effect = parts.slice(0, 3).join(" · ");
              return `
                <div class="action-row">
                  <div class="action-info">
                    <div class="action-title">${esc(s.name)} <span class="mono" style="color:var(--gold)">$${s.costB}B</span> <span class="prov-badge tag-${esc(site.tier)}" style="font-size:9.5px;">${site.mult.toFixed(2)}x ${esc(site.tag)}</span>${tripsBrownout ? ` <span class="prov-badge tag-fail" style="font-size:9px;">⚡ Brownout Risk</span>` : ""}</div>
                    <div class="action-sub">${esc(effect)} &middot; ${esc(s.description)}</div>
                  </div>
                  <button class="btn btn-xs btn-gold" type="button" data-build-kind="${esc(s.id)}" ${disabled ? "disabled" : ""}>Build</button>
                </div>
              `;
            })
            .join("")}
        </div>
      `;
      }
    }

    // 5. Forces & Deployment (memoized by hex/ownership/affordability/unit positions so clicks never drop mid-tick)
    if (el.inspectorForcesCard) {
      const canDeploy = Boolean(hex && !hex.water && ownerIso === sim.playerIso3);
      const nat = sim.nations?.[sim.playerIso3];
      const playerUnits = (sim.units ?? []).filter((u) => u.ownerIso3 === sim.playerIso3);
      const atCap = playerUnits.length >= (nat?.forceCap ?? 0);
      const uAfford = Object.values(UNIT_CATALOG).map((u) => ((nat?.treasuryB ?? 0) >= u.costB ? "1" : "0")).join("");
      const uState = playerUnits
        .map((u) => `${u.id}:${u.hexIdx}:${Math.round(u.hp)}:${Math.round(u.readiness * 10)}:${u.supplied ? 1 : 0}:${u.pathQueue?.length ?? 0}`)
        .join("|");
      const forcesSig = `${sim.playerIso3}:${hex?.id ?? "none"}:${canDeploy ? 1 : 0}:${atCap ? 1 : 0}:${uAfford}:${app.uiState.selectedUnitId ?? ""}:${uState}`;

      setMemoizedHtml(el.inspectorForcesCard, "forcesSig", forcesSig, () => `
        <div class="card-head">
          <h3>Task Forces (${playerUnits.length}/${nat?.forceCap ?? 0})</h3>
          <span class="muted" style="font-size:10.5px;">${canDeploy ? `Deploy @ #${hex.id}` : "Select owned hex"}</span>
        </div>
        <div class="build-grid" style="margin-bottom:8px;">
          ${Object.values(UNIT_CATALOG)
            .map((u) => {
              const afford = (nat?.treasuryB ?? 0) >= u.costB;
              const disabled = !canDeploy || !afford || atCap;
              return `
                <div class="action-row">
                  <div class="action-info">
                    <div class="action-title">${esc(u.name)} <span class="mono" style="color:var(--gold)">$${u.costB}B</span></div>
                    <div class="action-sub">STR ${u.strength} · SPD ${u.speed} · ${esc(u.domain)}</div>
                  </div>
                  <button class="btn btn-xs btn-accent" type="button" data-deploy-type="${esc(u.id)}" ${disabled ? "disabled" : ""}>Deploy</button>
                </div>
              `;
            })
            .join("")}
        </div>
        <div class="unit-list">
          ${
            playerUnits.length === 0
              ? `<div class="muted" style="font-size:11px;">No active task forces deployed.</div>`
              : playerUnits
                  .map((u) => {
                    const spec = UNIT_CATALOG[u.type] ?? { name: u.type };
                    const selected = app.uiState.selectedUnitId === u.id;
                    const moving = u.pathQueue?.length > 0;
                    return `
                      <div class="action-row" style="${selected ? "border-color:var(--gold);" : ""}">
                        <div class="action-info">
                          <div class="action-title">${esc(spec.name)} <span class="mono muted">#${u.hexIdx}</span></div>
                          <div class="action-sub">
                            HP ${Math.round(u.hp)}% · Ready ${Math.round(u.readiness * 100)}% ·
                            <span class="${u.supplied ? "prov-badge tag-live" : "prov-badge tag-fail"}">${u.supplied ? "SUPPLIED" : "UNSUPPLIED"}</span>
                            ${moving ? `<span class="prov-badge tag-curated">MOVING (${u.pathQueue.length})</span>` : ""}
                          </div>
                        </div>
                        <div style="display:flex;gap:4px;">
                          <button class="btn btn-xs" type="button" data-focus-unit="${esc(u.id)}">Locate</button>
                          <button class="btn btn-xs btn-gold" type="button" data-move-unit="${esc(u.id)}">Move</button>
                        </div>
                      </div>
                    `;
                  })
                  .join("")
          }
        </div>
      `);
    }
  }

  function renderExecAlerts() {
    if (!el.execAlertsBar) return;
    const sim = app.simState;
    const world = app.worldState;
    if (!sim || !world) {
      el.execAlertsBar.classList.add("hidden");
      el.execAlertsBar.innerHTML = "";
      return;
    }
    const exec = computeExecutiveStatus(sim, world);
    const alerts = exec?.alerts ?? [];
    if (alerts.length === 0) {
      el.execAlertsBar.classList.add("hidden");
      el.execAlertsBar.innerHTML = "";
      return;
    }
    el.execAlertsBar.classList.remove("hidden");
    el.execAlertsBar.innerHTML = alerts
      .map(
        (al) => `
        <button
          class="alert-pill ${esc(al.level)}"
          type="button"
          data-alert-action="${esc(al.action)}"
          ${typeof al.hexIdx === "number" ? `data-alert-hex="${al.hexIdx}"` : ""}
          ${al.targetIso3 ? `data-alert-iso="${esc(al.targetIso3)}"` : ""}
          title="${esc(al.sublabel)}"
        >
          <span>${esc(al.icon)}</span>
          <span>${esc(al.label)}</span>
        </button>
      `
      )
      .join("");
  }

  function renderBriefingTab() {
    const sim = app.simState;
    const world = app.worldState;
    if (!sim || !world) return;
    const exec = computeExecutiveStatus(sim, world);
    const b = exec.budget;
    const sc = exec.scorecard;
    const series = exec.historySeries;

    if (el.briefingEconomyCard) {
      const gdpSeries = series.map((pt) => pt.gdpB);
      const netSeries = series.map((pt) => pt.netB);
      const economyVerdict =
        b.netB > 0 && sc.gdpGrowthPct >= 0
          ? `<span class="prov-badge tag-live">EXPANDING (+${sc.gdpGrowthPct}% GDP)</span>`
          : b.netB < 0
            ? `<span class="prov-badge tag-fail">FISCAL DEFICIT</span>`
            : `<span class="prov-badge tag-curated">STEADY BASELINE</span>`;
      const fmtSignedB = (v) => `${Number(v ?? 0) >= 0 ? "+" : "-"}$${Math.abs(Number(v ?? 0)).toFixed(2)}B/wk`;
      const bldB = Number(b.buildingB ?? 0);
      const pesB = Number(b.pestelB ?? 0);
      const pestelFactors = exec.pestel?.factors ?? [];
      el.briefingEconomyCard.innerHTML = `
        <div class="card-head">
          <h3>National Economic Pulse</h3>
          ${economyVerdict}
        </div>
        <div class="kv-grid">
          <div class="kv-box"><span class="kv-label">Base GDP Tax &amp; Tolls</span><span class="kv-val mono" style="color:var(--emerald);">+${fmtCompactMoneyB((b.baseTaxB ?? b.revenueB ?? 0) + (b.tollB ?? 0))}${b.powerExportB > 0 ? ` (+${fmtCompactMoneyB(b.powerExportB)} pwr)` : ""}</span></div>
          <div class="kv-box"><span class="kv-label">Built Infrastructure Net</span><span class="kv-val mono" style="color:${bldB >= 0 ? "var(--emerald)" : "var(--amber)"};">${fmtSignedB(bldB)}</span></div>
          <div class="kv-box"><span class="kv-label">PESTEL Live Events Net</span><span class="kv-val mono" style="color:${pesB >= 0 ? "var(--emerald)" : "var(--danger)"};">${fmtSignedB(pesB)}</span></div>
          <div class="kv-box"><span class="kv-label">Force Upkeep &amp; War Burn</span><span class="kv-val mono" style="color:${b.upkeepB + b.warBurnB > 0 ? "var(--amber)" : "var(--text-primary)"};">-${fmtCompactMoneyB(b.upkeepB + b.warBurnB)}</span></div>
          <div class="kv-box"><span class="kv-label">Net Weekly Cashflow</span><span class="kv-val mono" style="color:${b.netB >= 0 ? "var(--emerald)" : "var(--danger)"};">${b.netB >= 0 ? "+" : ""}${b.netB.toFixed(2)}B/wk</span></div>
          <div class="kv-box"><span class="kv-label">GDP Output &amp; Science</span><span class="kv-val mono">${fmtCompactMoneyB(b.gdpFlowWk)}/wk · +${Number(b.scienceWk ?? 0).toFixed(1)} Sci</span></div>
          ${(() => {
            const nat = sim.nations?.[sim.playerIso3];
            const cur = world.countries?.[sim.playerIso3]?.currency ?? "USD";
            const rate = sim.fxRates?.rates?.[cur];
            const dPct = Number(nat?.fxRateDeltaPct ?? 0);
            const rateText = rate ? `${Number(rate).toFixed(3)} ${cur}/USD` : `${cur}`;
            const dText = dPct === 0 ? "Stable" : `${dPct > 0 ? "+" : ""}${dPct.toFixed(2)}%`;
            const dCol = dPct > 0.5 ? "var(--danger)" : dPct < -0.2 ? "var(--emerald)" : "var(--text-primary)";
            return `
              <div class="kv-box"><span class="kv-label">Forex Rate (${esc(cur)})</span><span class="kv-val mono" style="color:${dCol};">${esc(rateText)} (${dText})</span></div>
              <div class="kv-box"><span class="kv-label">CPI Inflation</span><span class="kv-val mono">${Number(nat?.inflationPct ?? 0).toFixed(1)}%</span></div>
            `;
          })()}
        </div>
        ${
          pestelFactors.length
            ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;font-size:11px;">
                  <strong>6-Pillar Live PESTEL Fiscal Telemetry</strong>
                  <span class="mono" style="color:${pesB >= 0 ? "var(--emerald)" : "var(--danger)"};">${fmtSignedB(pesB)}</span>
                </div>
                <div class="kv-grid">
                  ${pestelFactors
                    .map(
                      (f) => `
                    <div class="kv-box">
                      <span class="kv-label">[${esc(f.key)}] ${esc(f.name)}</span>
                      <span class="kv-val mono" style="color:${f.mood === "positive" ? "var(--emerald)" : f.mood === "negative" ? "var(--danger)" : "var(--text-primary)"};">${f.treasuryWk >= 0 ? "+" : "-"}$${Math.abs(f.treasuryWk).toFixed(2)}B · <span class="muted">${esc(f.driver)}</span></span>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }
        <div class="sparkline-grid">
          <div class="sparkline-box">
            <div class="sparkline-head"><span>GDP Trend (${series.length}w)</span><strong class="mono">${sc.gdpGrowthPct >= 0 ? "+" : ""}${sc.gdpGrowthPct}%</strong></div>
            ${buildSparklineSvg(gdpSeries, { stroke: sc.gdpGrowthPct >= 0 ? "#34d399" : "#f87171" })}
          </div>
          <div class="sparkline-box">
            <div class="sparkline-head"><span>Net Cashflow (${series.length}w)</span><strong class="mono">${b.netB >= 0 ? "+" : ""}${b.netB.toFixed(2)}B</strong></div>
            ${buildSparklineSvg(netSeries, { stroke: b.netB >= 0 ? "#38bdf8" : "#f59e0b" })}
          </div>
        </div>
      `;
    }

    if (el.briefingLeadershipCard) {
      el.briefingLeadershipCard.innerHTML = `
        <div class="card-head">
          <h3>Leadership &amp; Victory Tracker</h3>
          <span class="prov-badge tag-curated">Grade ${esc(sc.overallGrade)}</span>
        </div>
        <div class="kv-grid" style="margin-bottom:8px;">
          <div class="kv-box"><span class="kv-label">Grid Reliability</span><span class="kv-val mono">${sc.gridUptimePct}%</span></div>
          <div class="kv-box"><span class="kv-label">HDI / FX Stability</span><span class="kv-val mono">${sc.hdiDelta >= 0 ? "+" : ""}${sc.hdiDelta} · ${sc.fxStability}/100</span></div>
        </div>
        <div class="build-grid">
          ${exec.milestones
            .map(
              (m) => `
            <div class="milestone-row">
              <div style="display:flex;justify-content:space-between;font-size:11px;">
                <strong>${esc(m.title)}</strong>
                <span class="mono" style="color:var(--gold);">${m.progressPct}%</span>
              </div>
              <div class="meter"><span style="width:${m.progressPct}%"></span></div>
              <div class="muted" style="font-size:10.5px;">${esc(m.currentLabel)} &middot; Goal: ${esc(m.targetLabel)}</div>
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    if (el.briefingAlertsCard) {
      el.briefingAlertsCard.innerHTML = `
        <h3>Executive Action Advisories (${exec.alerts.length})</h3>
        ${
          exec.alerts.length === 0
            ? `<p class="muted">All grids healthy, borders secure, and macro balances steady.</p>`
            : `<div class="build-grid">
                ${exec.alerts
                  .map(
                    (al) => `
                  <div class="action-row">
                    <div class="action-info">
                      <div class="action-title">${esc(al.icon)} ${esc(al.label)}</div>
                      <div class="action-sub">${esc(al.sublabel)}</div>
                    </div>
                    <button
                      class="btn btn-xs btn-gold"
                      type="button"
                      data-alert-action="${esc(al.action)}"
                      ${typeof al.hexIdx === "number" ? `data-alert-hex="${al.hexIdx}"` : ""}
                      ${al.targetIso3 ? `data-alert-iso="${esc(al.targetIso3)}"` : ""}
                    >Go</button>
                  </div>
                `
                  )
                  .join("")}
              </div>`
        }
      `;
    }
  }

  function renderDiplomacyTab() {
    const sim = app.simState;
    const world = app.worldState;
    if (!sim || !world) return;

    const playerIso = sim.playerIso3;
    if (el.diploWarRoomCard) {
      const exec = computeExecutiveStatus(sim, world);
      const wars = exec?.wars ?? [];
      if (wars.length === 0) {
        el.diploWarRoomCard.innerHTML = `
          <div class="card-head">
            <h3>War Room &amp; Deterrence</h3>
            <span class="prov-badge tag-live">PEACE DIVIDEND</span>
          </div>
          <p class="muted" style="margin:0;font-size:11.5px;">
            0 active wars ($0.00B war burn). Peaceful GDP compounding and citizen legitimacy recovery are active.
          </p>
        `;
      } else {
        el.diploWarRoomCard.innerHTML = `
          <div class="card-head">
            <h3>Active War Room (${wars.length})</h3>
            <span class="prov-badge tag-fail">WARTIME ECONOMY</span>
          </div>
          ${wars
            .map((w) => {
              const barPct = Math.abs(w.warScorePct) / 2;
              const barLeft = w.warScorePct >= 0 ? 50 : 50 - barPct;
              const barColor = w.warScorePct >= 0 ? "#10b981" : "#ef4444";
              const capHex = sim.provinces?.[w.enemyIso3]?.capitalHexIdx ?? -1;
              return `
                <div class="war-room-card">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong>vs ${esc(w.enemyName)} (${esc(w.enemyIso3)})</strong>
                    <span class="prov-badge ${w.warScorePct >= 10 ? "tag-live" : "tag-fail"}">${w.warScorePct >= 0 ? "+" : ""}${w.warScorePct}% · ${esc(w.verdict)}</span>
                  </div>
                  <div class="warscore-track" title="Warscore: Negative = Losing, Positive = Winning">
                    <div class="warscore-mid"></div>
                    <div class="warscore-bar" style="left:${barLeft}%;width:${barPct}%;background:${barColor};"></div>
                  </div>
                  <div class="kv-grid">
                    <div class="kv-box"><span class="kv-label">Enemy Hexes Left</span><span class="kv-val mono">${w.enemyHexesOwned}/${w.enemyHexesInitial} (Cap ≤${w.capitulationHexTarget})</span></div>
                    <div class="kv-box"><span class="kv-label">Enemy Capital</span><span class="kv-val mono" style="color:${w.enemyCapControlled ? "var(--amber)" : "var(--emerald)"};">${w.enemyCapControlled ? "HELD" : "CAPTURED!"}</span></div>
                    <div class="kv-box"><span class="kv-label">Field Power (You vs Foe)</span><span class="kv-val mono">${w.playerPower} vs ${w.enemyPower}</span></div>
                    <div class="kv-box"><span class="kv-label">Battles W/L · Exhaust</span><span class="kv-val mono">${w.battlesWon}W-${w.battlesLost}L · ${w.warExhaustion}%</span></div>
                  </div>
                  ${w.lastBattle ? `<div class="muted mono" style="font-size:10.5px;">${esc(w.lastBattle)}</div>` : ""}
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${capHex >= 0 ? `<button class="btn btn-xs btn-accent" type="button" data-focus-war-hex="${capHex}" data-war-enemy="${esc(w.enemyIso3)}">Locate Capital</button>` : ""}
                    <button class="btn btn-xs btn-gold" type="button" data-war-ceasefire="${esc(w.enemyIso3)}">Propose Ceasefire</button>
                  </div>
                </div>
              `;
            })
            .join("")}
        `;
      }
    }

    const otherSovereigns = Object.keys(sim.nations ?? {})
      .filter((iso) => iso !== playerIso)
      .sort((a, b) => (world.countries?.[a]?.name ?? a).localeCompare(world.countries?.[b]?.name ?? b));

    if (!app.uiState.diploTargetIso3 || !sim.provinces[app.uiState.diploTargetIso3] || app.uiState.diploTargetIso3 === playerIso) {
      app.uiState.diploTargetIso3 = otherSovereigns[0] ?? null;
    }

    if (el.diploTargetSelect) {
      el.diploTargetSelect.innerHTML = otherSovereigns
        .map((iso) => {
          const name = world.countries?.[iso]?.name ?? iso;
          const aff = Math.round(sim.diplomacy?.[playerIso]?.[iso]?.affinity ?? 50);
          return `<option value="${esc(iso)}" ${iso === app.uiState.diploTargetIso3 ? "selected" : ""}>${esc(name)} (${esc(iso)}) · ${aff}%</option>`;
        })
        .join("");
    }

    const targetIso = app.uiState.diploTargetIso3;
    const rel = targetIso ? sim.diplomacy?.[playerIso]?.[targetIso] : null;
    const targetProv = targetIso ? sim.provinces?.[targetIso] : null;
    const targetCountry = targetIso ? world.countries?.[targetIso] : null;
    const playerNat = sim.nations?.[playerIso];
    const playerProv = sim.provinces?.[playerIso];

    if (el.diploTargetCard) {
      if (!targetIso || !rel || !targetProv) {
        el.diploTargetCard.innerHTML = `<p class="muted">No other independent sovereign states remaining.</p>`;
      } else {
        const aff = Math.round(rel.affinity ?? 50);
        const docName = world.doctrines?.[targetCountry?.doctrine_id]?.name ?? targetCountry?.doctrine_id ?? "";
        el.diploTargetCard.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <div><strong>${esc(targetCountry?.name ?? targetIso)}</strong> <span class="iso-pill">${esc(targetIso)}</span></div>
            <span class="prov-badge ${rel.pact === "war" ? "tag-fail" : rel.pact === "confederation" || rel.pact === "alliance" ? "tag-live" : "tag-curated"}">${esc(rel.pact)}</span>
          </div>
          <div class="muted" style="font-size:11px;margin-bottom:6px;">${esc(docName)}</div>
          <div style="display:flex;justify-content:space-between;font-size:11px;">
            <span>Popular Union Affinity</span>
            <strong class="mono">${aff}%</strong>
          </div>
          <div class="meter ${aff < 35 ? "warn" : ""}"><span style="width:${aff}%"></span></div>
          <div class="kv-grid" style="margin-top:6px;">
            <div class="kv-box"><span class="kv-label">Target Stability</span><span class="kv-val mono">${targetProv.stability.toFixed(0)}%</span></div>
            <div class="kv-box"><span class="kv-label">Target Water / Power</span><span class="kv-val mono">${targetProv.waterScore.toFixed(0)}% / ${targetProv.brownout ? "BROWNOUT" : "OK"}</span></div>
          </div>
        `;
      }
    }

    if (el.diploPathsCard) {
      if (!targetIso || !rel || !targetProv) {
        setMemoizedHtml(el.diploPathsCard, "diploPathsSig", "none", () => `<h3>4-Path Statecraft</h3><p class="muted">Select a sovereign target above.</p>`);
      } else {
        const atWar = rel.pact === "war" || playerNat?.atWarWith?.includes(targetIso);
        const charterDisc = playerNat?.unlockedPowers?.includes("union_charter") ? 15 : 0;
        const confedLabel =
          rel.pact === "confederation"
            ? "Finalize Confederation Union"
            : rel.pact === "trade" || rel.pact === "alliance"
              ? "Form Confederation & Grid Compact"
              : "Sign Trade & Grid Compact";
        const dSig = `${playerIso}:${targetIso}:${rel.pact}:${atWar ? 1 : 0}:${Math.round(rel.affinity)}:${Math.round(playerProv?.legitimacy ?? 0)}:${charterDisc}`;

        setMemoizedHtml(el.diploPathsCard, "diploPathsSig", dSig, () => `
          <h3>4-Path Unification &amp; Conflict</h3>
          <div class="build-grid">
            <div class="action-row">
              <div class="action-info">
                <div class="action-title">1. Popular Union Referendum</div>
                <div class="action-sub">Needs Affinity &ge; ${70 - charterDisc}% &amp; Legitimacy &ge; 55% (Now ${Math.round(rel.affinity)}% / ${Math.round(playerProv?.legitimacy ?? 0)}%). 0% damage.</div>
              </div>
              <button class="btn btn-xs btn-gold" type="button" data-unify-path="referendum" ${atWar ? "disabled" : ""}>Referendum</button>
            </div>
            <div class="action-row">
              <div class="action-info">
                <div class="action-title">2. ${esc(confedLabel)}</div>
                <div class="action-sub">Stepwise Trade &rarr; Confederation &rarr; Full Union. Grid interconnectors lower threshold.</div>
              </div>
              <button class="btn btn-xs btn-accent" type="button" data-unify-path="confederation" ${atWar ? "disabled" : ""}>Compact</button>
            </div>
            <div class="action-row">
              <div class="action-info">
                <div class="action-title">3. Crisis Stabilization Mandate</div>
                <div class="action-sub">Aid brownout, water-stressed, hazard-hit, or low-stability neighbor.</div>
              </div>
              <button class="btn btn-xs btn-accent" type="button" data-unify-path="stabilize" ${atWar ? "disabled" : ""}>Stabilize</button>
            </div>
            <div class="action-row">
              <div class="action-info">
                <div class="action-title">4. ${atWar ? "Negotiate 12-Wk Ceasefire" : "Declare Military Campaign"}</div>
                <div class="action-sub">${atWar ? "Preserves current frontline borders and halts active combat." : "Triggers 25-45% hex damage, FX stress & multilateral sanctions."}</div>
              </div>
              <button class="btn btn-xs ${atWar ? "btn-gold" : "btn-danger"}" type="button" data-unify-path="${atWar ? "ceasefire" : "war"}">${atWar ? "Ceasefire" : "Declare War"}</button>
            </div>
          </div>
        `);
      }
    }

    if (el.chokepointsCard) {
      const seen = new Set();
      const cps = [];
      for (const cp of Object.values(sim.chokepoints ?? {})) {
        if (seen.has(cp)) continue;
        seen.add(cp);
        cps.push(cp);
      }
      const chokeSig = `${playerIso}:${cps.map((cp) => {
        const canToggle = (cp.blockaded && cp.blockadedBy === playerIso) || canControlChokepoint(sim, world, cp, playerIso);
        return `${cp.name}:${cp.controllerIso3 ?? ""}:${cp.blockaded ? 1 : 0}:${canToggle ? 1 : 0}:${(cp.tollRevenueB ?? 0).toFixed(2)}`;
      }).join("|")}`;

      setMemoizedHtml(el.chokepointsCard, "chokeSig", chokeSig, () => `
        <h3>Maritime Chokepoints (${cps.length} Gates)</h3>
        <div class="choke-list">
          ${cps
            .map((cp) => {
              const statusTag = cp.blockaded ? `<span class="prov-badge tag-fail">BLOCKADED</span>` : `<span class="prov-badge tag-live">OPEN TOLL</span>`;
              const canToggle =
                (cp.blockaded && cp.blockadedBy === playerIso) ||
                canControlChokepoint(sim, world, cp, playerIso);
              const btnTitle = canToggle
                ? (cp.blockaded ? "Lift maritime blockade" : "Impose maritime blockade")
                : "Requires littoral control or Naval Group nearby";
              return `
                <div class="action-row">
                  <div class="action-info">
                    <div class="action-title">${esc(cp.label ?? cp.name)} ${statusTag}</div>
                    <div class="action-sub">Ctrl: ${esc(cp.controllerIso3 ?? "--")} · Toll ${fmtCompactMoneyB(cp.tollRevenueB)}/wk</div>
                  </div>
                  <button class="btn btn-xs ${cp.blockaded ? "btn-gold" : "btn-danger"}" type="button" data-toggle-choke="${esc(cp.name)}" ${canToggle ? "" : "disabled"} title="${esc(btnTitle)}">
                    ${cp.blockaded ? "Lift" : "Blockade"}
                  </button>
                </div>
              `;
            })
            .join("")}
        </div>
      `);
    }
  }

  function renderCrisesTab() {
    const sim = app.simState;
    if (!sim) return;

    if (el.pendingCrisesCard) {
      const pending = sim.pendingCrises ?? [];
      const crisesSig = `${pending.length}:${pending.map((c) => c.id).join("|")}`;
      setMemoizedHtml(el.pendingCrisesCard, "crisesSig", crisesSig, () => `
        <h3>Pending Crisis Decisions (${pending.length})</h3>
        ${
          pending.length === 0
            ? `<p class="muted">No unresolved crisis cards queued.</p>`
            : `<div class="build-grid">
                ${pending
                  .map(
                    (c) => `
                  <div class="action-row">
                    <div class="action-info">
                      <div class="action-title"><span class="iso-pill">${esc(c.iso3)}</span> ${esc(c.title)}</div>
                      <div class="action-sub">${esc(c.source)} · ${esc(c.topic)} · Wk ${c.tickWeek}</div>
                    </div>
                    <button class="btn btn-xs btn-danger" type="button" data-open-crisis-id="${esc(c.id)}">Decide</button>
                  </div>
                `
                  )
                  .join("")}
              </div>`
        }
      `);
    }

    if (el.activeHazardsCard) {
      const hazards = sim.activeHazards ?? [];
      const hazardsSig = `${hazards.length}:${hazards.slice(0, 15).map((hz) => hz.id ?? hz.title).join("|")}`;
      setMemoizedHtml(el.activeHazardsCard, "hazardsSig", hazardsSig, () => `
        <h3>Live USGS &amp; EONET Hazards (${hazards.length})</h3>
        ${
          hazards.length === 0
            ? `<p class="muted">No active hazards reported in latest sync.</p>`
            : `<div class="build-grid">
                ${hazards
                  .slice(0, 15)
                  .map((hz) => {
                    const href = safeHttpUrl(hz.url);
                    return `
                      <div class="action-row">
                        <div class="action-info">
                          <div class="action-title">${hz.iso3 ? `<span class="iso-pill">${esc(hz.iso3)}</span>` : ""} ${esc(hz.title)}</div>
                          <div class="action-sub">${esc(hz.source)} · M/S ${Number(hz.magnitude ?? 0).toFixed(1)} ${href ? `· <a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);">Source</a>` : ""}</div>
                        </div>
                        ${typeof hz.lat === "number" && typeof hz.lon === "number" ? `<button class="btn btn-xs" type="button" data-pan-lat="${hz.lat}" data-pan-lon="${hz.lon}">Locate</button>` : ""}
                      </div>
                    `;
                  })
                  .join("")}
              </div>`
        }
      `);
    }

    if (el.campaignHistoryCard) {
      const hist = [...(sim.history ?? [])].reverse().slice(0, 25);
      el.campaignHistoryCard.innerHTML = `
        <h3>Campaign History Log</h3>
        ${
          hist.length === 0
            ? `<p class="muted">Events, unions, secessions, and resolved crises appear here.</p>`
            : `<div class="history-list">
                ${hist
                  .map(
                    (h) => `
                  <div class="kv-box">
                    <span class="kv-label mono">Wk ${h.tickWeek} · ${esc(h.type)}</span>
                    <span style="font-size:11.5px;">${esc(h.summary)}</span>
                  </div>
                `
                  )
                  .join("")}
              </div>`
        }
      `;
    }
  }

  function renderSidebar() {
    if (!app.simState) return;
    if (activeSidebarTab === "inspector") renderInspectorTab();
    else if (activeSidebarTab === "briefing") renderBriefingTab();
    else if (activeSidebarTab === "diplomacy") renderDiplomacyTab();
    else if (activeSidebarTab === "crises") renderCrisesTab();
  }

  function openCrisisModal(crisisId = null) {
    const sim = app.simState;
    if (!sim || !el.crisisModal || !el.crisisModalBody) return;
    const crisis = crisisId
      ? sim.pendingCrises.find((c) => c.id === crisisId)
      : sim.pendingCrises[0];
    if (!crisis) {
      closeCrisisModal();
      return;
    }
    activeCrisisId = crisis.id;
    if (el.crisisModalTitle) {
      el.crisisModalTitle.textContent = `${crisis.iso3 ?? ""} — ${crisis.title}`;
    }
    const safeLink = safeHttpUrl(crisis.url);
    const playerTreas = sim.nations?.[sim.playerIso3]?.treasuryB ?? 0;
    const badgeCls = crisis.polarity === "positive" ? "tag-live" : "tag-fail";
    el.crisisModalBody.innerHTML = `
      <div class="kv-grid">
        <div class="kv-box"><span class="kv-label">Category</span><span class="kv-val"><span class="prov-badge ${badgeCls}">${esc(crisis.categoryLabel ?? crisis.topic ?? "LIVE EVENT")}</span></span></div>
        <div class="kv-box"><span class="kv-label">Source / Severity</span><span class="kv-val">${esc(crisis.source)} · ${Number(crisis.severity ?? 1).toFixed(1)}</span></div>
      </div>
      ${crisis.diagnostic ? `<div class="muted" style="font-size:12px;margin:8px 0;padding:8px;border:1px solid var(--border-subtle);border-radius:6px;background:rgba(15,23,42,0.5);">${esc(crisis.diagnostic)}</div>` : ""}
      ${safeLink ? `<div style="margin-bottom:8px;"><a href="${esc(safeLink)}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);">Open Original Dispatch (${esc(safeLink)})</a></div>` : ""}
      <div class="build-grid">
        ${(crisis.choices ?? [])
          .map((ch, idx) => {
            const cantAfford = ch.costB && playerTreas < ch.costB;
            return `
              <button class="btn btn-gold" type="button" data-crisis-choice="${idx}" ${cantAfford ? "disabled" : ""} style="justify-content:space-between;align-items:center;padding:10px 12px;text-align:left;gap:10px;">
                <div style="display:flex;flex-direction:column;gap:2px;">
                  <strong>${esc(ch.label)}</strong>
                  ${ch.effectSummary ? `<span class="muted mono" style="font-size:10.5px;">${esc(ch.effectSummary)}</span>` : ""}
                </div>
                <span class="mono" style="white-space:nowrap;">${ch.costB ? `-$${ch.costB}B` : "Free"}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
    el.crisisModal.classList.remove("hidden");
  }

  function closeCrisisModal() {
    activeCrisisId = null;
    el.crisisModal?.classList.add("hidden");
  }

  function drawMinimap() {
    const canvas = el.minimap;
    const world = app.worldState;
    const cam = app.camera;
    const bounds = app.worldBounds;
    if (!canvas || !world?.hexes || !cam || !bounds) return;

    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanY = Math.max(1, bounds.maxY - bounds.minY);

    const showSat = Boolean(app.showSatellite && app.satelliteImage && Math.abs(world.lon0 ?? 0) < 0.5);
    const cacheKey = `${app.simState?.playerIso3 ?? "none"}:${app.simState?.tickWeek ?? 0}:${app.uiState.lensId}:${world.stateColor?.size ?? 0}:${showSat ? 1 : 0}`;
    if (!minimapCacheCanvas) {
      minimapCacheCanvas = document.createElement("canvas");
      minimapCacheCanvas.width = w;
      minimapCacheCanvas.height = h;
    }

    if (minimapCacheKey !== cacheKey || app.minimapDirty) {
      const mctx = minimapCacheCanvas.getContext("2d");
      mctx.fillStyle = "#081523";
      mctx.fillRect(0, 0, w, h);
      if (showSat) {
        const sx0 = ((SATELLITE_BOUNDS_KM.xMin - bounds.minX) / spanX) * w;
        const sx1 = ((SATELLITE_BOUNDS_KM.xMax - bounds.minX) / spanX) * w;
        const sy1 = ((bounds.maxY - SATELLITE_BOUNDS_KM.yMax) / spanY) * h;
        const sy0 = ((bounds.maxY - SATELLITE_BOUNDS_KM.yMin) / spanY) * h;
        mctx.save();
        mctx.globalAlpha = 0.85;
        mctx.drawImage(app.satelliteImage, sx0, sy1, sx1 - sx0, sy0 - sy1);
        mctx.restore();
      }
      const hexes = world.hexes;
      const lensId = app.uiState.lensId ?? "political";
      mctx.save();
      if (showSat) mctx.globalAlpha = 0.42;
      for (let i = 0; i < hexes.length; i += 2) {
        const hx = hexes[i];
        if (hx.water || !world.ownerByHex[i]) continue;
        const px = ((hx.x_km - bounds.minX) / spanX) * w;
        const py = ((bounds.maxY - hx.y_km) / spanY) * h;
        mctx.fillStyle = world.computeLensColor(lensId, i, app.simState);
        mctx.fillRect(px - 1, py - 1, 2.4, 2.4);
      }
      mctx.restore();
      minimapCacheKey = cacheKey;
      app.minimapDirty = false;
    }

    ctx.drawImage(minimapCacheCanvas, 0, 0);

    // Draw current camera viewport box
    const [vx0, vy1] = cam.screenToWorld(0, 0);
    const [vx1, vy0] = cam.screenToWorld(cam.width, cam.height);
    const rx = ((vx0 - bounds.minX) / spanX) * w;
    const ry = ((bounds.maxY - vy1) / spanY) * h;
    const rw = ((vx1 - vx0) / spanX) * w;
    const rh = ((vy1 - vy0) / spanY) * h;

    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rx, ry, Math.max(4, rw), Math.max(4, rh));
  }

  function updateTooltip(clientX, clientY, hexIdx) {
    if (!el.mapTooltip) return;
    const world = app.worldState;
    const sim = app.simState;
    if (hexIdx === null || hexIdx === undefined || hexIdx < 0 || !world?.hexes?.[hexIdx]) {
      el.mapTooltip.classList.add("hidden");
      return;
    }
    const h = world.hexes[hexIdx];
    const owner = world.ownerByHex[hexIdx];
    const orig = world.originalByHex?.[hexIdx] ?? owner;
    const country = owner ? world.countries?.[owner] : null;
    const prov = orig ? sim?.provinces?.[orig] : null;
    const cities = world.citiesByHex?.get(hexIdx);
    const cityTag = cities?.length ? `<div><strong>${esc(cities[0].name)}</strong>${cities[0].is_capital ? " ★" : ""}</div>` : "";
    const chTag = typeof h.strategic_tag === "string" && h.strategic_tag.startsWith("chokepoint:")
      ? `<div style="color:var(--gold);">Chokepoint: ${esc(h.strategic_tag.slice(11))}</div>`
      : "";

    const activeUnit = app.uiState.moveTargetMode && app.uiState.selectedUnitId
      ? sim?.units?.find((u) => u.id === app.uiState.selectedUnitId)
      : null;
    const combatForecast = activeUnit && !h.water
      ? estimateCombatForecast(sim, world, activeUnit, hexIdx)
      : null;
    const combatHtml = combatForecast
      ? `
        <div class="tooltip-combat">
          <strong style="color:${combatForecast.ratio >= 1.05 ? "#34d399" : combatForecast.ratio >= 0.85 ? "#fbbf24" : "#f87171"};">
            ⚔ Attack Odds: ${esc(combatForecast.verdict)} (${combatForecast.ratio.toFixed(2)}x)
          </strong>
          <div class="mono">Pwr ${combatForecast.attPower} vs Def ${combatForecast.defPower} · Est Loss -${combatForecast.estAttLossPct}% / -${combatForecast.estDefLossPct}%</div>
          ${combatForecast.modifiers.length ? `<div class="muted">${esc(combatForecast.modifiers.join(" · "))}</div>` : ""}
        </div>
      `
      : app.uiState.moveTargetMode && !h.water
        ? `<div class="tooltip-combat muted">Click to route Task Force here</div>`
        : "";

    el.mapTooltip.innerHTML = h.water
      ? `<div><strong>Maritime Hex #${h.id}</strong></div>${chTag}<div class="muted">${h.lat?.toFixed(2)}°, ${h.lon?.toFixed(2)}°</div>`
      : `
        <div><strong>${esc(country?.name ?? owner ?? "Unclaimed")}</strong> ${owner ? `<span class="iso-pill">${esc(owner)}</span>` : ""}</div>
        ${cityTag}
        <div class="muted">${esc(h.biome)} · ${Math.round(h.elev_m ?? 0)}m · Infra ${Math.round(h.infra_score ?? 0)}</div>
        ${prov ? `<div class="mono" style="font-size:10.5px;">Power ${fmtMw(prov.powerMw)}/${fmtMw(prov.demandMw)} MW · Water ${prov.waterScore.toFixed(0)}%</div>` : ""}
        ${combatHtml}
      `;

    const stageRect = el.mapTooltip.parentElement?.getBoundingClientRect();
    const lx = stageRect ? clientX - stageRect.left + 14 : clientX + 14;
    const ly = stageRect ? clientY - stageRect.top + 14 : clientY + 14;
    el.mapTooltip.style.left = `${Math.min(Math.max(8, lx), (stageRect?.width ?? 900) - 250)}px`;
    el.mapTooltip.style.top = `${Math.min(Math.max(8, ly), (stageRect?.height ?? 600) - 90)}px`;
    el.mapTooltip.classList.remove("hidden");
  }

  function panMinimapEvent(ev) {
    const canvas = el.minimap;
    const cam = app.camera;
    const bounds = app.worldBounds;
    if (!canvas || !cam || !bounds) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
    cam.x = bounds.minX + nx * (bounds.maxX - bounds.minX);
    cam.y = bounds.maxY - ny * (bounds.maxY - bounds.minY);
    cam._clampPosition?.();
    app.markStaticDirty?.();
    drawMinimap();
  }

  // Wire UI Events
  populateLauncherDoctrines();
  if (typeof window !== "undefined" && window.innerWidth <= 820 && el.liveWire) {
    el.liveWire.classList.add("collapsed");
    if (el.liveWireToggle) el.liveWireToggle.textContent = "▸";
  }

  document.getElementById("btn-launcher-export-save")?.addEventListener("click", () => {
    app.audio?.playClick();
    app.exportCampaignJson?.();
  });
  const importInput = document.getElementById("input-import-save");
  document.getElementById("btn-launcher-import-save")?.addEventListener("click", () => {
    app.audio?.playClick();
    importInput?.click();
  });
  importInput?.addEventListener("change", async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      app.importCampaignJson?.(txt);
    } finally {
      ev.target.value = "";
    }
  });

  el.btnOpenLauncher?.addEventListener("click", () => {
    app.audio?.playClick();
    openLauncher();
  });
  el.btnCloseLauncher?.addEventListener("click", () => {
    app.audio?.playClick();
    closeLauncher();
  });
  el.launcherPlayerName?.addEventListener("input", (ev) => {
    app.setPlayerName?.(ev.target.value);
  });
  el.launcherSearch?.addEventListener("input", renderLauncher);
  el.launcherDoctrineFilter?.addEventListener("change", renderLauncher);
  el.launcherShocksToggle?.addEventListener("change", (ev) => {
    app.liveCrisisShocks = Boolean(ev.target.checked);
    if (app.simState) app.simState.liveCrisisShocks = app.liveCrisisShocks;
  });
  el.launcherCountryGrid?.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-launch-iso]");
    if (!card) return;
    app.audio?.playClick();
    app.startNewCampaign(card.dataset.launchIso, {
      liveCrisisShocks: Boolean(el.launcherShocksToggle?.checked ?? true),
      playerName: el.launcherPlayerName?.value ?? app.playerName,
    });
  });

  el.speedButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      app.audio?.playClick();
      app.setSpeed(Number(btn.dataset.speed));
    });
  });

  el.btnSyncLive?.addEventListener("click", () => {
    app.audio?.playClick();
    app.syncLiveData();
  });

  el.btnSatellite?.addEventListener("click", () => {
    app.audio?.playClick();
    app.toggleSatellite();
  });

  el.btnRoutes?.addEventListener("click", () => {
    app.audio?.playClick();
    app.toggleRoutes();
  });

  el.btnMute?.addEventListener("click", () => {
    app.audio?.toggleMute();
    renderTopbar();
  });

  el.btnCancelMove?.addEventListener("click", () => {
    app.audio?.playClick();
    app.cancelMoveMode();
  });

  el.promotionsTiers?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-promo-id]");
    if (!btn || btn.disabled) return;
    app.handleUnlockPromotion(btn.dataset.promoId);
  });

  el.btnOpenCrises?.addEventListener("click", () => {
    app.audio?.playClick();
    openCrisisModal();
  });
  el.btnCloseCrisis?.addEventListener("click", () => {
    app.audio?.playClick();
    closeCrisisModal();
  });
  el.crisisModalBody?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-crisis-choice]");
    if (!btn || !activeCrisisId) return;
    app.handleResolveCrisis(activeCrisisId, Number(btn.dataset.crisisChoice));
  });

  el.liveWireFilter?.addEventListener("change", renderLiveWire);
  el.liveWireToggle?.addEventListener("click", () => {
    el.liveWire?.classList.toggle("collapsed");
    if (el.liveWireToggle) {
      el.liveWireToggle.textContent = el.liveWire?.classList.contains("collapsed") ? "▸" : "▾";
    }
  });

  el.lensButtons?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-lens-id]");
    if (!btn) return;
    app.audio?.playClick();
    app.setLens(btn.dataset.lensId);
  });

  el.sidebarTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      app.audio?.playClick();
      setSidebarTab(tab.dataset.tab);
    });
  });

  // Inspector delegated clicks
  document.getElementById("tab-inspector")?.addEventListener("click", (ev) => {
    const buildBtn = ev.target.closest("[data-build-kind]");
    if (buildBtn && !buildBtn.disabled) {
      app.handleBuildStructure(buildBtn.dataset.buildKind);
      return;
    }
    const deployBtn = ev.target.closest("[data-deploy-type]");
    if (deployBtn && !deployBtn.disabled) {
      app.handleDeployTaskForce(deployBtn.dataset.deployType);
      return;
    }
    const moveBtn = ev.target.closest("[data-move-unit]");
    if (moveBtn) {
      app.audio?.playClick();
      app.enterMoveMode(moveBtn.dataset.moveUnit);
      return;
    }
    const focusBtn = ev.target.closest("[data-focus-unit]");
    if (focusBtn) {
      app.audio?.playClick();
      app.focusUnit(focusBtn.dataset.focusUnit);
      return;
    }
    const hubBtn = ev.target.closest("[data-hub-lat]");
    if (hubBtn) {
      app.audio?.playClick();
      const lat = Number(hubBtn.dataset.hubLat);
      const lon = Number(hubBtn.dataset.hubLon);
      const preferIso = hubBtn.dataset.hubIso || app.uiState?.selectedIso3 || app.sim?.playerIso3 || null;
      const [xKm, yKm] = equalEarthKm(lat, lon, app.worldState?.lon0 ?? app.worldState?.grid?.lon0 ?? 0.0);
      app.panToWorld(xKm, yKm, { preferLand: true, preferIso });
    }
  });

  function handleAlertClick(ev) {
    const btn = ev.target.closest("[data-alert-action]");
    if (!btn) return;
    app.audio?.playClick();
    const act = btn.dataset.alertAction;
    if (act === "focus_hex" && btn.dataset.alertHex) {
      setSidebarTab("inspector");
      app.focusHex?.(Number(btn.dataset.alertHex));
    } else if (act === "open_diplomacy" && btn.dataset.alertIso) {
      app.uiState.diploTargetIso3 = btn.dataset.alertIso;
      setSidebarTab("diplomacy");
    } else if (act === "open_crisis") {
      openCrisisModal();
    } else if (act === "open_briefing") {
      setSidebarTab("briefing");
    }
  }

  el.hudGradeChip?.addEventListener("click", () => {
    app.audio?.playClick();
    setSidebarTab("briefing");
  });
  el.hudWarChip?.addEventListener("click", () => {
    app.audio?.playClick();
    const firstWar = computeExecutiveStatus(app.simState, app.worldState)?.wars?.[0];
    if (firstWar) app.uiState.diploTargetIso3 = firstWar.enemyIso3;
    setSidebarTab("diplomacy");
  });
  el.execAlertsBar?.addEventListener("click", handleAlertClick);
  el.briefingAlertsCard?.addEventListener("click", handleAlertClick);

  // Diplomacy delegated events
  el.diploTargetSelect?.addEventListener("change", (ev) => {
    app.uiState.diploTargetIso3 = ev.target.value;
    renderDiplomacyTab();
  });
  document.getElementById("tab-diplomacy")?.addEventListener("click", (ev) => {
    const warHexBtn = ev.target.closest("[data-focus-war-hex]");
    if (warHexBtn) {
      app.audio?.playClick();
      if (warHexBtn.dataset.warEnemy) app.uiState.diploTargetIso3 = warHexBtn.dataset.warEnemy;
      app.focusHex?.(Number(warHexBtn.dataset.focusWarHex));
      return;
    }
    const ceasefireBtn = ev.target.closest("[data-war-ceasefire]");
    if (ceasefireBtn) {
      app.handleUnification(ceasefireBtn.dataset.warCeasefire, "ceasefire");
      return;
    }
    const unifyBtn = ev.target.closest("[data-unify-path]");
    if (unifyBtn && !unifyBtn.disabled) {
      app.handleUnification(app.uiState.diploTargetIso3, unifyBtn.dataset.unifyPath);
      return;
    }
    const chokeBtn = ev.target.closest("[data-toggle-choke]");
    if (chokeBtn && !chokeBtn.disabled) {
      app.handleToggleChokepoint(chokeBtn.dataset.toggleChoke);
    }
  });

  // Crises tab delegated events
  document.getElementById("tab-crises")?.addEventListener("click", (ev) => {
    const openBtn = ev.target.closest("[data-open-crisis-id]");
    if (openBtn) {
      app.audio?.playClick();
      openCrisisModal(openBtn.dataset.openCrisisId);
      return;
    }
    const panBtn = ev.target.closest("[data-pan-lat]");
    if (panBtn) {
      app.audio?.playClick();
      const [xKm, yKm] = equalEarthKm(Number(panBtn.dataset.panLat), Number(panBtn.dataset.panLon), app.worldState?.lon0 ?? app.worldState?.grid?.lon0 ?? 0.0);
      app.panToWorld(xKm, yKm, true);
    }
  });

  // Minimap controls
  el.minimap?.addEventListener("pointerdown", (ev) => {
    minimapDragging = true;
    el.minimap.setPointerCapture?.(ev.pointerId);
    panMinimapEvent(ev);
  });
  el.minimap?.addEventListener("pointermove", (ev) => {
    if (minimapDragging) panMinimapEvent(ev);
  });
  el.minimap?.addEventListener("pointerup", () => {
    minimapDragging = false;
  });
  el.btnZoomIn?.addEventListener("click", () => {
    app.audio?.playClick();
    app.zoomCamera(1.35);
  });
  el.btnZoomOut?.addEventListener("click", () => {
    app.audio?.playClick();
    app.zoomCamera(1 / 1.35);
  });
  el.btnFitCountry?.addEventListener("click", () => {
    app.audio?.playClick();
    app.fitPlayerCountry();
  });
  el.btnFitTheatre?.addEventListener("click", () => {
    app.audio?.playClick();
    app.fitTheatre();
  });

  function renderAll() {
    renderTopbar();
    renderPromotions();
    renderExecAlerts();
    renderLiveWire();
    renderLensDock();
    renderSidebar();
    drawMinimap();
  }

  return {
    renderAll,
    renderTopbar,
    renderPromotions,
    renderLiveWire,
    renderLensDock,
    renderSidebar,
    renderLauncher,
    openLauncher,
    closeLauncher,
    openCrisisModal,
    closeCrisisModal,
    showToast,
    updateTooltip,
    drawMinimap,
    setSidebarTab,
  };
}
