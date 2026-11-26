/**
 * Victory Leadership Certificate Generator, SVG Renderer & Export Modal.
 * Computes verified leadership qualities and competencies learned directly from
 * live simulation telemetry and campaign metrics upon victory.
 */

import { esc } from "./panels.js";
import { computeLeadershipScorecard } from "../sim/engine.js";

export const PLAYER_NAME_STORAGE_KEY = "sovereign_generals_player_name_v1";

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(text, maxChars = 84, maxLines = 4) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

/**
 * Load stored commander name safely.
 * @param {Storage|object|null} storage
 * @returns {string}
 */
export function loadStoredPlayerName(storage = null) {
  try {
    const store = storage ?? globalThis.localStorage;
    return (store?.getItem?.(PLAYER_NAME_STORAGE_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

/**
 * Persist commander name safely.
 * @param {string} name
 * @param {Storage|object|null} storage
 * @returns {string}
 */
export function saveStoredPlayerName(name, storage = null) {
  const cleaned = String(name ?? "").trim().slice(0, 80);
  try {
    const store = storage ?? globalThis.localStorage;
    if (store?.setItem) {
      store.setItem(PLAYER_NAME_STORAGE_KEY, cleaned);
    }
  } catch {
    // Ignore storage quota / privacy errors.
  }
  return cleaned;
}

function countBuiltStructures(simState) {
  const counts = {};
  for (const arr of Object.values(simState?.builtByHex ?? {})) {
    if (!Array.isArray(arr)) continue;
    for (const kind of arr) {
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Derive empirical leadership qualities and competencies learned from actual campaign telemetry.
 * Zero invented metrics: every badge cites exact campaign behavior & scorecard outcomes.
 * @param {object} params
 * @returns {Array<{id: string, title: string, mastery: string, metric: string, summary: string}>}
 */
export function deriveLeadershipCompetencies({ simState, scorecard }) {
  const playerIso = simState?.playerIso3 ?? "EGY";
  const nat = simState?.nations?.[playerIso];
  const ownedProvs = Object.values(simState?.provinces ?? {}).filter((p) => p.ownerIso3 === playerIso);
  const built = countBuiltStructures(simState);
  const powerBuilds = (built.solar_wind ?? 0) + (built.power_plant ?? 0) + (built.interconnector ?? 0);
  const hdiBuilds = (built.desalination ?? 0) + (built.tech_campus ?? 0);
  const depotBuilds = built.depot_port ?? 0;
  const resolvedCount = (simState?.resolvedCrises ?? []).length;
  const promoCount = (nat?.unlockedPowers ?? []).length;
  const avgWater = ownedProvs.length
    ? Math.round(ownedProvs.reduce((s, p) => s + (p.waterScore ?? 0), 0) / ownedProvs.length)
    : 50;
  const avgLegit = ownedProvs.length
    ? Math.round(ownedProvs.reduce((s, p) => s + (p.legitimacy ?? 0), 0) / ownedProvs.length)
    : 50;

  const chokesSeen = new Set();
  let playerControlledChokes = 0;
  let blockadedChokes = 0;
  for (const cp of Object.values(simState?.chokepoints ?? {})) {
    if (!cp || chokesSeen.has(cp)) continue;
    chokesSeen.add(cp);
    if (cp.controllerIso3 === playerIso) playerControlledChokes += 1;
    if (cp.blockaded) blockadedChokes += 1;
  }

  return [
    {
      id: "grid_energy",
      title: "Energy & Grid Systems Leadership",
      mastery: scorecard.gridUptimePct >= 95 ? "Distinction" : scorecard.gridUptimePct >= 82 ? "Proficient" : "Experienced",
      metric: `${scorecard.gridUptimePct}% uptime · ${powerBuilds} grid assets`,
      summary:
        scorecard.gridUptimePct >= 90
          ? "Maintained sovereign power surpluses across provinces without chronic GDP/Science halving."
          : "Navigated provincial brownout trade-offs between generation, interconnectors, and rapid growth.",
    },
    {
      id: "statecraft_federalism",
      title: "Peaceful Statecraft & Constitutional Legitimacy",
      mastery: scorecard.peacefulUnions >= 1 && scorecard.warAnnexations === 0
        ? "Distinction"
        : scorecard.peacefulUnions >= scorecard.warAnnexations
          ? "Proficient"
          : "Applied",
      metric: `${scorecard.peacefulUnions} peaceful unions · ${avgLegit}% legitimacy`,
      summary:
        scorecard.peacefulUnions > scorecard.warAnnexations
          ? "Expanded federal union peacefully via referendums and confederations while preserving 100% infrastructure."
          : "Managed constitutional legitimacy, annexation stabilization, and war exhaustion trade-offs.",
    },
    {
      id: "macro_fx",
      title: "Macroeconomic & FX Currency Discipline",
      mastery: scorecard.fxStability >= 75 && scorecard.gdpGrowthPct >= 5
        ? "Distinction"
        : scorecard.fxStability >= 55
          ? "Proficient"
          : "Applied",
      metric: `${scorecard.gdpGrowthPct >= 0 ? "+" : ""}${scorecard.gdpGrowthPct}% GDP · FX ${scorecard.fxStability}/100`,
      summary:
        scorecard.fxStability >= 70
          ? "Steered sovereign treasury reserves, inflation expectations, and exchange-rate stability under global shocks."
          : "Evaluated fiscal spending limits, sovereign reserve buffers, and inflationary cost pressures.",
    },
    {
      id: "human_capital",
      title: "Water Security, Science & Human Capital (HDI)",
      mastery: scorecard.hdiDelta >= 0.01 && avgWater >= 60 ? "Distinction" : avgWater >= 50 ? "Proficient" : "Applied",
      metric: `HDI ${scorecard.hdiDelta >= 0 ? "+" : ""}${scorecard.hdiDelta} · Water ${avgWater}% · ${hdiBuilds} civic builds`,
      summary:
        "Balanced municipal water resilience, clean infrastructure, and technological capacity to raise citizen welfare.",
    },
    {
      id: "crisis_telemetry",
      title: "Live Telemetry & Crisis Governance",
      mastery: resolvedCount >= 3 || promoCount >= 2 ? "Distinction" : resolvedCount >= 1 || promoCount >= 1 ? "Proficient" : "Studied",
      metric: `${resolvedCount} crises handled · ${promoCount} doctrines`,
      summary:
        "Synthesized bilingual EN/AR intelligence, Open-Meteo weather, and hazard feeds into grounded policy choices.",
    },
    {
      id: "maritime_logistics",
      title: "Supply Corridor & Maritime Chokepoint Command",
      mastery: depotBuilds >= 1 || playerControlledChokes >= 1 ? "Proficient" : "Studied",
      metric: `${playerControlledChokes} chokepoints · ${depotBuilds} depots · ${blockadedChokes} blockaded`,
      summary:
        "Managed BFS operational supply lines and weighed maritime transit revenue against regional shipping stability.",
    },
  ];
}

/**
 * Assemble complete Certificate ViewModel from `simState`, `worldState`, and player's name.
 * @param {object} params
 * @returns {object}
 */
export function buildCertificateData({
  simState,
  worldState,
  scorecard = null,
  playerName = "",
  issuedDateStr = null,
}) {
  if (!simState) {
    return {
      unlocked: false,
      status: "no_campaign",
      recipientName: saveFallbackName(playerName),
      reason: "Start and win a Sovereign Generals campaign to earn your personalized Leadership Certificate.",
    };
  }

  const card = scorecard ?? computeLeadershipScorecard(simState);
  const playerIso = simState.playerIso3;
  const countryName = worldState?.countries?.[playerIso]?.name ?? playerIso;
  const arName = worldState?.countries?.[playerIso]?.ar_name ?? "";
  const ownedProvs = Object.values(simState.provinces ?? {}).filter((p) => p.ownerIso3 === playerIso);
  const nat = simState.nations?.[playerIso];
  const unlocked = simState.outcome?.status === "victory";
  const recipientName = saveFallbackName(playerName || simState.commanderName);

  const dateText = issuedDateStr ?? new Date().toISOString().slice(0, 10);
  const milestone = simState.outcome?.milestone ?? "Campaign In Progress";
  const competencies = deriveLeadershipCompetencies({ simState, scorecard: card });

  const yearsText = (simState.tickWeek / 52).toFixed(1);
  const totalPopM = (ownedProvs.reduce((s, p) => s + (p.pop ?? 0), 0) / 1e6).toFixed(1);
  const treasuryB = Number(nat?.treasuryB ?? 0).toFixed(2);
  const serial = `SG-${playerIso}-W${simState.tickWeek}-${card.overallGrade}-${dateText.replace(/-/g, "")}`;

  const distinguishedList = competencies
    .filter((c) => c.mastery === "Distinction" || c.mastery === "Proficient")
    .slice(0, 3)
    .map((c) => c.title);

  const summaryText = unlocked
    ? `${recipientName} led ${countryName} (${playerIso}) across ${simState.tickWeek} weeks (${yearsText} yrs) to ${milestone}, governing ${ownedProvs.length} provinces and ${totalPopM}M citizens with ${card.gridUptimePct}% power reliability, ${card.gdpGrowthPct >= 0 ? "+" : ""}${card.gdpGrowthPct}% GDP change, FX stability ${card.fxStability}/100, and ${card.peacefulUnions} peaceful unions (${card.warAnnexations} war annexations). Demonstrated core strengths in ${distinguishedList.join(", ") || "Sovereign Systems Leadership"}.`
    : `Certificate unlocks upon achieving Victory (Regional Federation, Grid & HDI Mastery, or Strategic Hegemony). Current command: ${countryName} (${playerIso}) at Week ${simState.tickWeek} (${ownedProvs.length} provinces governed).`;

  return {
    unlocked,
    status: simState.outcome?.status ?? "active",
    recipientName,
    countryName,
    arName,
    iso3: playerIso,
    milestone,
    reason: simState.outcome?.reason ?? "",
    overallGrade: card.overallGrade,
    tickWeek: simState.tickWeek,
    yearsText,
    issuedDate: dateText,
    serial,
    stats: {
      provinces: ownedProvs.length,
      populationM: totalPopM,
      treasuryB,
      gdpGrowthPct: card.gdpGrowthPct,
      gridUptimePct: card.gridUptimePct,
      peacefulUnions: card.peacefulUnions,
      warAnnexations: card.warAnnexations,
      hdiDelta: card.hdiDelta,
      fxStability: card.fxStability,
    },
    competencies,
    campaignSummary: summaryText,
  };
}

function saveFallbackName(raw) {
  const s = String(raw ?? "").trim();
  return s || "Commander";
}

/**
 * Render a standalone crisp 1200x850 landscape SVG Leadership Certificate suitable for download or rasterization.
 * @param {object} cert
 * @returns {string}
 */
export function renderCertificateSvg(cert) {
  const summaryLines = wrapTextLines(cert.campaignSummary ?? "", 94, 4);
  const compRows = (cert.competencies ?? []).slice(0, 6);

  const compXml = compRows
    .map((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 92 + col * 518;
      const y = 414 + row * 78;
      const badgeColor = c.mastery === "Distinction" ? "#047857" : c.mastery === "Proficient" ? "#0369a1" : "#92400e";
      return `
        <g transform="translate(${x}, ${y})">
          <rect x="0" y="0" width="498" height="66" rx="8" fill="#ffffff" stroke="#d6c59c" stroke-width="1.4" />
          <rect x="0" y="0" width="6" height="66" rx="3" fill="${badgeColor}" />
          <text x="16" y="23" font-family="Georgia, serif" font-size="14.5" font-weight="bold" fill="#0f172a">${escapeXml(c.title)}</text>
          <text x="484" y="23" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" font-weight="bold" fill="${badgeColor}">${escapeXml(c.mastery.toUpperCase())}</text>
          <text x="16" y="42" font-family="Consolas, monospace" font-size="11" fill="#475569">${escapeXml(c.metric)}</text>
          <text x="16" y="57" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" fill="#64748b">${escapeXml(c.summary.slice(0, 74))}</text>
        </g>
      `;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850">
  <defs>
    <linearGradient id="bgNavy" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07101f" />
      <stop offset="100%" stop-color="#0f1d32" />
    </linearGradient>
    <linearGradient id="goldBar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#9e762a" />
      <stop offset="50%" stop-color="#eab95c" />
      <stop offset="100%" stop-color="#9e762a" />
    </linearGradient>
  </defs>

  <rect width="1200" height="850" fill="url(#bgNavy)" />
  <rect x="24" y="24" width="1152" height="802" rx="12" fill="#fbf8ef" stroke="url(#goldBar)" stroke-width="5" />
  <rect x="38" y="38" width="1124" height="774" rx="8" fill="none" stroke="#c9a45c" stroke-width="1.5" stroke-dasharray="6 4" />

  <!-- Top Header -->
  <text x="600" y="92" text-anchor="middle" font-family="Consolas, monospace" font-size="13" letter-spacing="4" fill="#8b6920">SOVEREIGN GENERALS · AFRO-EURASIA &amp; MARITIME LIVE COMMAND</text>
  <text x="600" y="138" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-weight="bold" fill="#0f172a">CERTIFICATE OF SOVEREIGN LEADERSHIP</text>
  <rect x="360" y="154" width="480" height="3" fill="url(#goldBar)" />

  <text x="600" y="192" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="17" fill="#475569">
    This diploma is awarded in recognition of strategic command mastery to
  </text>

  <!-- Recipient Name -->
  <text x="600" y="250" text-anchor="middle" font-family="Georgia, serif" font-size="44" font-weight="bold" fill="#0d1b2a">
    ${escapeXml(cert.recipientName)}
  </text>
  <line x1="250" y1="264" x2="950" y2="264" stroke="#c9a45c" stroke-width="1.5" />

  <!-- Nation & Milestone Citation -->
  <text x="600" y="294" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#1e293b">
    Command of ${escapeXml(cert.countryName)} (${escapeXml(cert.iso3)}) · Milestone: ${escapeXml(cert.milestone)} · Grade: ${escapeXml(cert.overallGrade)}
  </text>

  <!-- Campaign Summary Box -->
  <rect x="92" y="312" width="1016" height="82" rx="8" fill="#f1ead8" stroke="#d9c698" stroke-width="1.2" />
  <text x="110" y="333" font-family="Consolas, monospace" font-size="11" font-weight="bold" fill="#8b6920">CAMPAIGN EXECUTIVE SUMMARY</text>
  ${summaryLines
    .map(
      (line, idx) =>
        `<text x="110" y="${353 + idx * 17}" font-family="Segoe UI, Arial, sans-serif" font-size="12.5" fill="#1e293b">${escapeXml(line)}</text>`
    )
    .join("")}

  <!-- Learned Competencies Grid -->
  <text x="92" y="406" font-family="Consolas, monospace" font-size="11.5" font-weight="bold" fill="#8b6920">LEADERSHIP QUALITIES &amp; COMPETENCIES DEMONSTRATED</text>
  ${compXml}

  <!-- Bottom Signatory & Official Seal -->
  <g transform="translate(92, 682)">
    <text x="0" y="18" font-family="Consolas, monospace" font-size="11" fill="#64748b">CAMPAIGN SCORE METRICS</text>
    <text x="0" y="39" font-family="Consolas, monospace" font-size="13" font-weight="bold" fill="#0f172a">
      Provinces: ${cert.stats?.provinces ?? 0} · Pop: ${cert.stats?.populationM ?? "0.0"}M · Grid Uptime: ${cert.stats?.gridUptimePct ?? 0}% · Peaceful Unions: ${cert.stats?.peacefulUnions ?? 0} · FX: ${cert.stats?.fxStability ?? 0}/100
    </text>
    <line x1="0" y1="74" x2="290" y2="74" stroke="#64748b" stroke-width="1.2" />
    <text x="0" y="94" font-family="Georgia, serif" font-size="13" font-weight="bold" fill="#0f172a">Issued Date: ${escapeXml(cert.issuedDate)}</text>
    <text x="0" y="111" font-family="Consolas, monospace" font-size="11" fill="#64748b">Serial: ${escapeXml(cert.serial)}</text>
  </g>

  <!-- Grade & Gold Seal -->
  <g transform="translate(990, 738)">
    <circle cx="0" cy="0" r="56" fill="#0d1b2a" stroke="#eab95c" stroke-width="4" />
    <circle cx="0" cy="0" r="46" fill="none" stroke="#c9a45c" stroke-width="1.2" stroke-dasharray="4 3" />
    <text x="0" y="-12" text-anchor="middle" font-family="Consolas, monospace" font-size="10" fill="#eab95c">RANK GRADE</text>
    <text x="0" y="22" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-weight="bold" fill="#f8d88a">${escapeXml(cert.overallGrade)}</text>
  </g>
</svg>`;
}

/**
 * Initialize Victory Certificate modal controller.
 * @param {object} app
 * @returns {object}
 */
export function initCertificate(app) {
  const el = {
    modal: document.getElementById("certificate-modal"),
    btnClose: document.getElementById("btn-close-certificate"),
    btnReturn: document.getElementById("btn-cert-close-action"),
    nameInput: document.getElementById("cert-player-name-input"),
    sheet: document.getElementById("certificate-sheet"),
    btnDownloadSvg: document.getElementById("btn-cert-download-svg"),
    btnDownloadPng: document.getElementById("btn-cert-download-png"),
    btnPrint: document.getElementById("btn-cert-print"),
  };

  let latestCert = null;

  function render() {
    if (!el.sheet) return;
    const sim = app.simState;
    const currentName = el.nameInput?.value ?? app.playerName ?? loadStoredPlayerName();
    latestCert = buildCertificateData({
      simState: sim,
      worldState: app.worldState,
      playerName: currentName,
    });

    if (el.nameInput && el.nameInput.value !== (app.playerName ?? "")) {
      el.nameInput.value = app.playerName ?? latestCert.recipientName;
    }

    if (!latestCert.unlocked) {
      el.sheet.innerHTML = `
        <div class="cert-locked-banner">
          <div class="cert-seal-mini">★</div>
          <div>
            <h3 style="margin:0 0 6px;">Victory Certificate Unlocks Upon Campaign Triumph</h3>
            <p class="muted" style="margin:0 0 8px;">${esc(latestCert.campaignSummary || latestCert.reason)}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span class="prov-badge tag-curated">Goal 1: Regional Federation (5+ Provinces &amp; ≥60% Legitimacy)</span>
              <span class="prov-badge tag-curated">Goal 2: Grid &amp; HDI Mastery (Wk 52+ · Full Surplus · +15% GDP · ≥80% Legitimacy)</span>
              <span class="prov-badge tag-curated">Goal 3: Strategic Hegemony (12+ Provinces or 35%+ Land)</span>
            </div>
          </div>
        </div>
      `;
      if (el.btnDownloadSvg) el.btnDownloadSvg.disabled = true;
      if (el.btnDownloadPng) el.btnDownloadPng.disabled = true;
      if (el.btnPrint) el.btnPrint.disabled = true;
      return;
    }

    if (el.btnDownloadSvg) el.btnDownloadSvg.disabled = false;
    if (el.btnDownloadPng) el.btnDownloadPng.disabled = false;
    if (el.btnPrint) el.btnPrint.disabled = false;

    const compHtml = latestCert.competencies
      .map((c) => {
        const tagCls = c.mastery === "Distinction" ? "tag-live" : c.mastery === "Proficient" ? "tag-pass" : "tag-curated";
        return `
          <div class="cert-comp-card">
            <div class="cert-comp-head">
              <strong>${esc(c.title)}</strong>
              <span class="prov-badge ${tagCls}">${esc(c.mastery)}</span>
            </div>
            <div class="cert-comp-metric mono">${esc(c.metric)}</div>
            <p class="cert-comp-desc">${esc(c.summary)}</p>
          </div>
        `;
      })
      .join("");

    el.sheet.innerHTML = `
      <div class="cert-diploma">
        <div class="cert-diploma-inner">
          <div class="cert-kicker mono">SOVEREIGN GENERALS &middot; AFRO-EURASIA &amp; MARITIME LIVE COMMAND</div>
          <h2 class="cert-main-title">Certificate of Sovereign Leadership</h2>
          <p class="cert-presented-to">Presented in formal recognition of strategic statecraft and victory to</p>
          <div class="cert-recipient-name">${esc(latestCert.recipientName)}</div>
          <div class="cert-citation">
            <strong>${esc(latestCert.countryName)} (${esc(latestCert.iso3)})</strong>
            ${latestCert.arName ? `<span dir="rtl">&nbsp;&middot; ${esc(latestCert.arName)}</span>` : ""}
            &nbsp;&middot; Milestone: <strong>${esc(latestCert.milestone)}</strong>
            &nbsp;&middot; Week <span class="mono">${latestCert.tickWeek}</span>
          </div>

          <div class="cert-summary-box">
            <div class="cert-section-label mono">Campaign Summary</div>
            <p>${esc(latestCert.campaignSummary)}</p>
          </div>

          <div class="cert-section-label mono" style="margin-top:12px;">Leadership Qualities &amp; Competencies Learned</div>
          <div class="cert-comp-grid">${compHtml}</div>

          <div class="cert-footer">
            <div>
              <div class="cert-stats-row mono">
                Provinces: ${latestCert.stats.provinces} &middot;
                Pop: ${latestCert.stats.populationM}M &middot;
                GDP: ${latestCert.stats.gdpGrowthPct >= 0 ? "+" : ""}${latestCert.stats.gdpGrowthPct}% &middot;
                Grid Uptime: ${latestCert.stats.gridUptimePct}% &middot;
                Peaceful Unions: ${latestCert.stats.peacefulUnions} &middot;
                FX: ${latestCert.stats.fxStability}/100
              </div>
              <div class="cert-serial-row mono">
                Issued: ${esc(latestCert.issuedDate)} &middot; Verification Serial: ${esc(latestCert.serial)}
              </div>
            </div>
            <div class="cert-seal" aria-label="Grade ${esc(latestCert.overallGrade)} Seal">
              <span class="cert-seal-sub mono">GRADE</span>
              <span class="cert-seal-grade">${esc(latestCert.overallGrade)}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function downloadSvg() {
    if (!latestCert?.unlocked) return;
    const svg = renderCertificateSvg(latestCert);
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    triggerBlobDownload(blob, `sovereign-certificate-${latestCert.iso3.toLowerCase()}.svg`);
    app.panels?.showToast?.("Victory Certificate SVG downloaded.", "ok");
  }

  function downloadPng() {
    if (!latestCert?.unlocked) return;
    const svg = renderCertificateSvg(latestCert);
    const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2400;
      canvas.height = 1700;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          triggerBlobDownload(pngBlob, `sovereign-certificate-${latestCert.iso3.toLowerCase()}.png`);
          app.panels?.showToast?.("Victory Certificate PNG downloaded (2400x1700).", "ok");
        }
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      app.panels?.showToast?.("PNG rasterization blocked by browser; downloaded SVG instead.", "warn");
      downloadSvg();
    };
    img.src = url;
  }

  el.nameInput?.addEventListener("input", () => {
    const cleaned = el.nameInput.value.slice(0, 80);
    app.setPlayerName?.(cleaned);
    render();
  });

  el.btnClose?.addEventListener("click", () => {
    app.audio?.playClick?.();
    close();
  });
  el.btnReturn?.addEventListener("click", () => {
    app.audio?.playClick?.();
    close();
  });
  el.btnDownloadSvg?.addEventListener("click", () => {
    app.audio?.playClick?.();
    downloadSvg();
  });
  el.btnDownloadPng?.addEventListener("click", () => {
    app.audio?.playClick?.();
    downloadPng();
  });
  el.btnPrint?.addEventListener("click", () => {
    app.audio?.playClick?.();
    if (!latestCert?.unlocked) return;
    window.print();
  });

  function open() {
    render();
    el.modal?.classList.remove("hidden");
  }

  function close() {
    el.modal?.classList.add("hidden");
  }

  return {
    open,
    close,
    render,
    getLatestCertificate: () => latestCert,
  };
}
