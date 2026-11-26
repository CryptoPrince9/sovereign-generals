/**
 * Strategic Almanac (5 Tabs) & Leadership Debrief Modal.
 * Zero external dependencies; relies on safe escaping helpers from panels.js.
 */

import { esc, safeHttpUrl } from "./panels.js";
import { deriveLeadershipCompetencies } from "./certificate.js";
import {
  STRUCTURE_CATALOG,
  UNIT_CATALOG,
  PROMOTION_CATALOG,
  computeLeadershipScorecard,
  continueSandbox,
} from "../sim/engine.js";

function fmtUsdCompact(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "--";
  if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  return `$${v.toFixed(0)}`;
}

function fmtPop(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "--";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

function statusTagClass(tag) {
  const t = String(tag ?? "").toUpperCase();
  if (t === "LIVE" || t === "PASS") return "tag-live";
  if (t === "IMPUTED" || t === "CACHED" || t === "WARN") return "tag-imputed";
  if (t === "FAIL") return "tag-fail";
  return "tag-curated";
}

/**
 * Initialize Almanac & Debrief modals.
 * @param {object} dataStore `{ almanac, sources, checkReport, countriesData, hexWorldMeta }`
 * @param {object} app
 */
export function initAlmanac(dataStore, app) {
  const el = {
    almanacModal: document.getElementById("almanac-modal"),
    btnOpenAlmanac: document.getElementById("btn-almanac"),
    btnCloseAlmanac: document.getElementById("btn-close-almanac"),
    almanacTabs: [...document.querySelectorAll("[data-almanac-tab]")],
    almanacBody: document.getElementById("almanac-body"),
    debriefModal: document.getElementById("debrief-modal"),
    btnOpenDebrief: document.getElementById("btn-debrief"),
    btnCloseDebrief: document.getElementById("btn-close-debrief"),
    debriefBody: document.getElementById("debrief-body"),
  };

  let activeTab = "methodology";
  let countryQuery = "";
  let countrySortKey = "total_gdp";
  let countrySortDir = -1;
  let inspectedIso3 = null;
  let sourceQuery = "";

  function renderMethodologyTab() {
    const meth = dataStore.almanac?.methodology ?? {};
    const biomes = dataStore.almanac?.biomes ?? {};
    const summary = dataStore.checkReport?.summary ?? {};
    const merges = meth.territorial_merges ?? {};
    const excluded = meth.excluded_territories ?? [];

    return `
      <div class="kv-grid" style="margin-bottom:12px;">
        <div class="kv-box"><span class="kv-label">Cartographic Projection</span><span class="kv-val">${esc(meth.projection ?? "Equal Earth")} (lon0=${esc(meth.central_meridian_lon0 ?? 52.0)}°)</span></div>
        <div class="kv-box"><span class="kv-label">Pointy-Top Axial Hex Grid</span><span class="kv-val mono">R = ${esc(meth.hex_radius_km ?? 72)} km · ${summary.hex_count ?? "--"} hexes (${summary.land_hex_count ?? "--"} land / ${summary.water_hex_count ?? "--"} water)</span></div>
        <div class="kv-box"><span class="kv-label">Canonical Sovereign Roster</span><span class="kv-val mono">${esc(meth.country_count ?? 197)} Nations · ${summary.city_count ?? "--"} Cities · ${summary.chokepoint_count ?? 12} Chokepoints</span></div>
        <div class="kv-box"><span class="kv-label">Missing Data Policy</span><span class="kv-val">${esc(meth.imputation_policy ?? "World Bank mrv=5 -> doctrine median -> global median")}</span></div>
      </div>

      <div class="panel-card" style="margin-bottom:12px;">
        <h3>Territorial Merges &amp; Scope Rules</h3>
        <p style="margin:0 0 6px;">
          ${Object.entries(merges).map(([k, v]) => `<span class="prov-badge tag-curated">${esc(k)} &rarr; ${esc(v)}</span>`).join(" ")}
        </p>
        <p class="muted" style="margin:0;font-size:11.5px;">
          Excluded non-theatre/policy territories: ${excluded.map((x) => esc(x)).join(", ")}
        </p>
      </div>

      <div class="panel-card">
        <h3>10 Terrain Biomes &amp; Movement/Agriculture Modifiers</h3>
        <table class="data-table">
          <thead>
            <tr><th>Biome</th><th>Label</th><th>Agri Mod</th><th>Move Cost</th><th>Swatch</th></tr>
          </thead>
          <tbody>
            ${Object.entries(biomes)
              .map(
                ([id, b]) => `
              <tr>
                <td class="mono">${esc(id)}</td>
                <td>${esc(b.label)}</td>
                <td class="mono">${Number(b.agri_mod ?? 0).toFixed(2)}x</td>
                <td class="mono">${Number(b.move_cost ?? 1).toFixed(2)}x</td>
                <td><span style="display:inline-block;width:26px;height:12px;border-radius:3px;background:${esc(b.color ?? "#334155")};border:1px solid rgba(255,255,255,0.2);"></span></td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderFormulasTab() {
    const indicators = dataStore.almanac?.indicators ?? {};
    return `
      <div class="panel-card" style="margin-bottom:12px;">
        <h3>Core Simulation Formulas &amp; Realism Rules</h3>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:12px;">
          <li><strong>Localized Provincial Power Grids:</strong> Each province computes <code>localGeneratedMw = basePowerMw &times; weatherMult &times; infraIntegrity + builtGenMw</code>. Deficits draw only across directly connected land/sea-lane interconnectors up to <code>interconnectorCapMW</code> (1.5&times; with <em>Interconnector Pact</em>).</li>
          <li><strong>Brownout Penalty:</strong> When <code>powerMw &lt; demandMw</code>, that province suffers <strong>-50%</strong> GDP &amp; Science flow, <strong>-1.5/wk</strong> Legitimacy, <strong>-1.1/wk</strong> Stability, and +1.5/wk Resistance if annexed.</li>
          <li><strong>Logistics Supply BFS:</strong> Units must stay within 26 hops of owned cities, <em>Supply Depots</em>, or <em>Command HQs</em> via friendly land or un-blockaded sea lanes. Unsupplied units lose <strong>-0.14</strong> readiness/wk and suffer attrition below 0.25 readiness.</li>
          <li><strong>4-Path Unification vs. War Damage:</strong> Peaceful Referendum, Confederation Compact, and Stabilization transfer provinces with <strong>0%</strong> infrastructure loss. Military combat inflicts <strong>25–45%</strong> hex <code>infra_score</code> destruction, FX/inflation stress, and multilateral sanctions coalitions.</li>
          <li><strong>Secession Risk:</strong> Annexed provinces whose <code>resistance &ge; 75%</code> and (<code>stability &lt; 20%</code> or <code>legitimacy &lt; 20%</code>) reinstate original sovereignty.</li>
        </ul>
      </div>

      <div class="panel-card" style="margin-bottom:12px;">
        <h3>Infrastructure Catalog (7 Structures)</h3>
        <table class="data-table">
          <thead><tr><th>Structure</th><th>Cost</th><th>Power / Cap</th><th>Weekly Yields</th><th>Description</th></tr></thead>
          <tbody>
            ${Object.values(STRUCTURE_CATALOG)
              .map(
                (s) => `
              <tr>
                <td><strong>${esc(s.name)}</strong></td>
                <td class="mono">$${s.costB}B</td>
                <td class="mono">${s.powerMw ? `+${s.powerMw} MW` : s.interconnectorMw ? `+${s.interconnectorMw} MW tie` : s.demandDeltaMw ? `-${s.demandDeltaMw} MW load` : "0 MW"}</td>
                <td class="mono">+$${s.treasuryDelta}B · +${s.scienceDelta} sci${s.waterDelta ? ` · ${s.waterDelta > 0 ? "+" : ""}${s.waterDelta}% H2O` : ""}${s.forceCapDelta ? ` · +${s.forceCapDelta} cap` : ""}</td>
                <td class="muted">${esc(s.description)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="panel-card" style="margin-bottom:12px;">
        <h3>Task Forces &amp; 3-Tier General Promotions</h3>
        <table class="data-table" style="margin-bottom:10px;">
          <thead><tr><th>Unit</th><th>Cost</th><th>Strength</th><th>Speed</th><th>Supply Load</th><th>Domain</th></tr></thead>
          <tbody>
            ${Object.values(UNIT_CATALOG)
              .map(
                (u) => `
              <tr>
                <td><strong>${esc(u.name)}</strong></td>
                <td class="mono">$${u.costB}B</td>
                <td class="mono">${u.strength}</td>
                <td class="mono">${u.speed}x</td>
                <td class="mono">${u.supplyConsumption}</td>
                <td>${esc(u.domain)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
        <table class="data-table">
          <thead><tr><th>Tier</th><th>Promotion</th><th>CP Cost</th><th>Effect</th></tr></thead>
          <tbody>
            ${Object.values(PROMOTION_CATALOG)
              .map(
                (p) => `
              <tr>
                <td class="mono">Tier ${p.tier}</td>
                <td><strong>${esc(p.name)}</strong></td>
                <td class="mono">${p.costCp} CP</td>
                <td class="muted">${esc(p.description)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="panel-card">
        <h3>15 World Bank WDI Empirical Indicators</h3>
        <table class="data-table">
          <thead><tr><th>Code</th><th>Indicator Name</th><th>Unit</th><th>Category</th></tr></thead>
          <tbody>
            ${Object.entries(indicators)
              .map(
                ([code, meta]) => `
              <tr>
                <td class="mono">${esc(code)}</td>
                <td>${esc(meta.name)}</td>
                <td class="mono">${esc(meta.unit)}</td>
                <td>${esc(meta.category)}</td>
              </tr>
            `
              )
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function getCountryRowValue(c, key) {
    switch (key) {
      case "iso3":
      case "name":
      case "doctrine_id":
        return String(c[key] ?? "");
      case "total_gdp":
        return Number(c.total_gdp ?? 0);
      case "total_pop":
        return Number(c.total_pop ?? 0);
      case "base_power_mw":
        return Number(c.base_power_mw ?? 0);
      case "base_water_score":
        return Number(c.base_water_score ?? 0);
      case "base_hdi":
        return Number(c.base_hdi ?? 0);
      case "mil_pct":
        return Number(c.indicators?.["MS.MIL.XPND.GD.ZS"]?.value ?? 0);
      case "obs_year":
        return Number(c.indicators?.["NY.GDP.MKTP.CD"]?.obs_year ?? 0);
      default:
        return 0;
    }
  }

  function renderCountriesTab() {
    const countries = Object.values(dataStore.countriesData?.countries ?? {});
    const doctrines = dataStore.countriesData?.doctrines ?? {};
    const q = countryQuery.trim().toLowerCase();

    const rows = countries
      .filter((c) => {
        if (!q) return true;
        return (
          c.iso3.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          (c.ar_name ?? "").toLowerCase().includes(q) ||
          (doctrines[c.doctrine_id]?.name ?? c.doctrine_id ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const va = getCountryRowValue(a, countrySortKey);
        const vb = getCountryRowValue(b, countrySortKey);
        if (typeof va === "string" && typeof vb === "string") {
          return va.localeCompare(vb) * countrySortDir;
        }
        return (va - vb) * countrySortDir;
      });

    const sortArrow = (k) => (countrySortKey === k ? (countrySortDir > 0 ? " ▲" : " ▼") : "");

    let detailHtml = "";
    if (inspectedIso3 && dataStore.countriesData?.countries?.[inspectedIso3]) {
      const c = dataStore.countriesData.countries[inspectedIso3];
      const indMeta = dataStore.almanac?.indicators ?? {};
      detailHtml = `
        <div class="panel-card" style="margin-bottom:12px;border-color:var(--cyan);">
          <div class="card-head">
            <h3><span class="iso-pill">${esc(c.iso3)}</span> ${esc(c.name)} — All 15 World Bank Indicators</h3>
            <button id="btn-close-country-detail" class="btn btn-xs" type="button">Close</button>
          </div>
          <table class="data-table">
            <thead><tr><th>Indicator</th><th>Value</th><th>Obs Year</th><th>Provenance</th></tr></thead>
            <tbody>
              ${Object.entries(c.indicators ?? {})
                .map(([code, rec]) => {
                  const label = indMeta[code]?.name ?? code;
                  const unit = indMeta[code]?.unit ?? "";
                  const tag = rec.imputed ? "IMPUTED" : (rec.source_tag ?? "LIVE");
                  return `
                    <tr>
                      <td><strong>${esc(label)}</strong> <span class="muted mono">${esc(code)}</span></td>
                      <td class="mono">${Number(rec.value).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${esc(unit)}</td>
                      <td class="mono">${esc(rec.obs_year ?? "--")}</td>
                      <td><span class="prov-badge ${statusTagClass(tag)}">${esc(tag)}</span></td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <div class="launcher-toolbar" style="padding:0 0 10px;border-bottom:none;">
        <input id="almanac-country-search" type="search" class="input-search" value="${esc(countryQuery)}" placeholder="Filter ${countries.length} countries by name, ISO3, Arabic name, or doctrine..." />
        <span class="muted mono">${rows.length} / ${countries.length} countries (click row for all 15 indicators)</span>
      </div>
      ${detailHtml}
      <table class="data-table">
        <thead>
          <tr>
            <th data-sort-col="iso3">ISO3${sortArrow("iso3")}</th>
            <th data-sort-col="name">Country${sortArrow("name")}</th>
            <th data-sort-col="doctrine_id">Doctrine${sortArrow("doctrine_id")}</th>
            <th data-sort-col="total_gdp">GDP${sortArrow("total_gdp")}</th>
            <th data-sort-col="total_pop">Pop${sortArrow("total_pop")}</th>
            <th data-sort-col="base_power_mw">Power${sortArrow("base_power_mw")}</th>
            <th data-sort-col="base_water_score">Water${sortArrow("base_water_score")}</th>
            <th data-sort-col="base_hdi">HDI${sortArrow("base_hdi")}</th>
            <th data-sort-col="mil_pct">Mil %${sortArrow("mil_pct")}</th>
            <th data-sort-col="obs_year">GDP Yr${sortArrow("obs_year")}</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((c) => {
              const inds = Object.values(c.indicators ?? {});
              const imputedCount = inds.filter((i) => i.imputed).length;
              const gdpInd = c.indicators?.["NY.GDP.MKTP.CD"];
              const milInd = c.indicators?.["MS.MIL.XPND.GD.ZS"];
              const badgeTag = imputedCount === 0 ? "LIVE" : `${inds.length - imputedCount}/${inds.length} LIVE`;
              const badgeCls = imputedCount === 0 ? "tag-live" : "tag-imputed";
              return `
                <tr data-inspect-country="${esc(c.iso3)}" style="cursor:pointer;">
                  <td class="mono"><strong>${esc(c.iso3)}</strong></td>
                  <td>${esc(c.name)} <span class="muted" dir="rtl">${esc(c.ar_name ?? "")}</span></td>
                  <td>${esc(doctrines[c.doctrine_id]?.name ?? c.doctrine_id)}</td>
                  <td class="mono">${fmtUsdCompact(c.total_gdp)}</td>
                  <td class="mono">${fmtPop(c.total_pop)}</td>
                  <td class="mono">${Math.round(c.base_power_mw ?? 0)} MW</td>
                  <td class="mono">${Number(c.base_water_score ?? 0).toFixed(0)}</td>
                  <td class="mono">${Number(c.base_hdi ?? 0).toFixed(3)}</td>
                  <td class="mono">${milInd ? `${Number(milInd.value).toFixed(1)}%` : "--"}</td>
                  <td class="mono">${esc(gdpInd?.obs_year ?? "--")}</td>
                  <td><span class="prov-badge ${badgeCls}">${esc(badgeTag)}</span></td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderSourcesTab() {
    const entries = dataStore.sources?.entries ?? [];
    const q = sourceQuery.trim().toLowerCase();
    const filtered = entries.filter((e) => {
      if (!q) return true;
      return (
        String(e.id ?? "").toLowerCase().includes(q) ||
        String(e.url ?? "").toLowerCase().includes(q) ||
        String(e.status_tag ?? "").toLowerCase().includes(q)
      );
    });

    return `
      <div class="launcher-toolbar" style="padding:0 0 10px;border-bottom:none;">
        <input id="almanac-source-search" type="search" class="input-search" value="${esc(sourceQuery)}" placeholder="Filter provenance manifest by ID, URL, or status tag..." />
        <span class="muted mono">${filtered.length} / ${entries.length} records · Generated ${esc(dataStore.sources?.generated_at ?? "--")}</span>
      </div>
      <table class="data-table">
        <thead>
          <tr><th>Source ID</th><th>Tag</th><th>HTTP</th><th>Records</th><th>Fetched At</th><th>SHA-256</th><th>Upstream URL</th></tr>
        </thead>
        <tbody>
          ${filtered
            .map((e) => {
              const href = safeHttpUrl(e.url);
              return `
                <tr>
                  <td class="mono"><strong>${esc(e.id)}</strong></td>
                  <td><span class="prov-badge ${statusTagClass(e.status_tag)}">${esc(e.status_tag ?? "LIVE")}</span></td>
                  <td class="mono">${esc(e.http_status ?? "--")}</td>
                  <td class="mono">${esc(e.record_count ?? "--")}</td>
                  <td class="mono" style="font-size:10.5px;">${esc(e.fetched_at ?? "--")}</td>
                  <td class="mono" style="font-size:10.5px;" title="${esc(e.sha256 ?? "")}">${esc(String(e.sha256 ?? "").slice(0, 16))}…</td>
                  <td style="max-width:280px;word-break:break-all;">${href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="color:var(--cyan);">${esc(href)}</a>` : esc(e.url ?? "")}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderAuditTab() {
    const rep = dataStore.checkReport ?? {};
    const summary = rep.summary ?? {};
    const checks = rep.checks ?? [];
    const status = rep.status ?? "MISSING";

    return `
      <div class="score-hero">
        <div class="grade-plaque" style="font-size:18px;width:82px;">
          <span class="prov-badge ${statusTagClass(status)}" style="font-size:12px;">${esc(status)}</span>
        </div>
        <div style="flex:1;">
          <h3 style="margin:0 0 4px;">Pipeline Data Integrity Audit (<code>check.py</code>)</h3>
          <div class="muted" style="font-size:11.5px;">Checked at: <span class="mono">${esc(rep.checked_at ?? "--")}</span></div>
          <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;">
            <span class="prov-badge tag-pass">PASS: ${summary.PASS ?? 0}</span>
            <span class="prov-badge tag-info">INFO: ${summary.INFO ?? 0}</span>
            <span class="prov-badge tag-warn">WARN: ${summary.WARN ?? 0}</span>
            <span class="prov-badge tag-fail">FAIL: ${summary.FAIL ?? 0}</span>
            <span class="prov-badge tag-live">LIVE CELLS: ${summary.live_indicator_cells ?? 0}</span>
            <span class="prov-badge tag-imputed">IMPUTED: ${summary.imputed_indicator_cells ?? 0}</span>
          </div>
        </div>
        <button id="btn-rebuild-baseline" class="btn btn-accent" type="button">Rebuild Baseline &amp; Re-Check</button>
      </div>

      <table class="data-table">
        <thead><tr><th>Check Name</th><th>Level</th><th>Details</th></tr></thead>
        <tbody>
          ${checks
            .map(
              (ck) => `
            <tr>
              <td class="mono"><strong>${esc(ck.name)}</strong></td>
              <td><span class="prov-badge ${statusTagClass(ck.level)}">${esc(ck.level)}</span></td>
              <td>${esc(ck.detail)}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderAlmanacTab() {
    if (!el.almanacBody) return;
    for (const tab of el.almanacTabs) {
      tab.classList.toggle("active", tab.dataset.almanacTab === activeTab);
    }

    if (activeTab === "methodology") el.almanacBody.innerHTML = renderMethodologyTab();
    else if (activeTab === "formulas") el.almanacBody.innerHTML = renderFormulasTab();
    else if (activeTab === "countries") el.almanacBody.innerHTML = renderCountriesTab();
    else if (activeTab === "sources") el.almanacBody.innerHTML = renderSourcesTab();
    else if (activeTab === "audit") el.almanacBody.innerHTML = renderAuditTab();

    // Re-bind dynamic controls inside current tab
    const cSearch = document.getElementById("almanac-country-search");
    cSearch?.addEventListener("input", (ev) => {
      countryQuery = ev.target.value;
      renderAlmanacTab();
      const restored = document.getElementById("almanac-country-search");
      restored?.focus();
      restored?.setSelectionRange?.(countryQuery.length, countryQuery.length);
    });

    const sSearch = document.getElementById("almanac-source-search");
    sSearch?.addEventListener("input", (ev) => {
      sourceQuery = ev.target.value;
      renderAlmanacTab();
      const restored = document.getElementById("almanac-source-search");
      restored?.focus();
      restored?.setSelectionRange?.(sourceQuery.length, sourceQuery.length);
    });

    document.getElementById("btn-close-country-detail")?.addEventListener("click", () => {
      inspectedIso3 = null;
      renderAlmanacTab();
    });

    document.getElementById("btn-rebuild-baseline")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      btn.textContent = "Rebuilding...";
      try {
        await app.rebuildBaseline?.();
        renderAlmanacTab();
      } catch (err) {
        app.panels?.showToast?.(`Baseline rebuild failed: ${err.message}`, "danger");
      } finally {
        btn.disabled = false;
        btn.textContent = "Rebuild Baseline & Re-Check";
      }
    });
  }

  function renderDebrief() {
    if (!el.debriefBody) return;
    const sim = app.simState;
    if (!sim) {
      el.debriefBody.innerHTML = `<p class="muted">Start or resume a campaign to inspect your Leadership Debrief.</p>`;
      return;
    }

    const card = computeLeadershipScorecard(sim);
    const outcome = sim.outcome;
    const countryName = app.worldState?.countries?.[sim.playerIso3]?.name ?? sim.playerIso3;
    const recipientName = app.playerName || sim.commanderName || "Commander";
    const competencies = deriveLeadershipCompetencies({ simState: sim, scorecard: card });
    const isVictory = outcome?.status === "victory";

    let bannerHtml = `<span class="prov-badge tag-curated">ACTIVE CAMPAIGN &middot; WK ${sim.tickWeek}</span>`;
    if (outcome?.status === "victory") {
      bannerHtml = `<span class="prov-badge tag-live">VICTORY &middot; ${esc(outcome.milestone ?? "Strategic Success")}</span>`;
    } else if (outcome?.status === "defeat") {
      bannerHtml = `<span class="prov-badge tag-fail">DEFEAT &middot; WK ${outcome.tickWeek}</span>`;
    }

    const showContinueSandbox = Boolean(outcome && !outcome.sandboxContinued);

    el.debriefBody.innerHTML = `
      <div class="score-hero">
        <div class="grade-plaque">${esc(card.overallGrade)}</div>
        <div style="flex:1;">
          <div style="margin-bottom:4px;">${bannerHtml}</div>
          <h3 style="margin:0 0 3px;">${esc(countryName)} (${esc(sim.playerIso3)}) &mdash; ${esc(recipientName)}</h3>
          <p class="muted" style="margin:0;font-size:12px;">
            ${esc(outcome?.reason ?? "Ongoing sovereign evaluation across power reliability, fiscal FX resilience, HDI, and peaceful vs. military statecraft.")}
          </p>
        </div>
        <button id="btn-open-certificate" class="btn ${isVictory ? "btn-gold" : "btn-accent"}" type="button">
          ${isVictory ? "★ Claim Victory Certificate" : "Certificate Progress"}
        </button>
      </div>

      <div class="score-metrics">
        <div class="kv-box"><span class="kv-label">GDP Growth</span><span class="kv-val mono">${card.gdpGrowthPct >= 0 ? "+" : ""}${card.gdpGrowthPct}%</span></div>
        <div class="kv-box"><span class="kv-label">Grid Uptime</span><span class="kv-val mono">${card.gridUptimePct}%</span></div>
        <div class="kv-box"><span class="kv-label">Peaceful Unions</span><span class="kv-val mono">${card.peacefulUnions}</span></div>
        <div class="kv-box"><span class="kv-label">War Annexations</span><span class="kv-val mono">${card.warAnnexations}</span></div>
        <div class="kv-box"><span class="kv-label">HDI Delta</span><span class="kv-val mono">${card.hdiDelta >= 0 ? "+" : ""}${card.hdiDelta}</span></div>
        <div class="kv-box"><span class="kv-label">FX Stability</span><span class="kv-val mono">${card.fxStability}/100</span></div>
      </div>

      <div class="panel-card" style="margin-bottom:14px;">
        <h3>Leadership Competencies Tracked (${competencies.length})</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;">
          ${competencies
            .map(
              (c) => `
            <div class="kv-box">
              <span class="kv-label">${esc(c.title)} &middot; <strong style="color:var(--gold);">${esc(c.mastery)}</strong></span>
              <span class="kv-val mono" style="font-size:11px;">${esc(c.metric)}</span>
            </div>
          `
            )
            .join("")}
        </div>
      </div>

      <div class="panel-card" style="margin-bottom:14px;">
        <h3>Strategic Lessons Learned</h3>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px;font-size:12px;">
          ${card.lessonsLearned.map((l) => `<li>${esc(l)}</li>`).join("")}
        </ul>
      </div>

      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
        <button id="btn-debrief-certificate-foot" class="btn ${isVictory ? "btn-gold" : ""}" type="button">
          ${isVictory ? "Open &amp; Download Certificate" : "Certificate Status"}
        </button>
        ${showContinueSandbox ? `<button id="btn-continue-sandbox" class="btn btn-gold" type="button">Continue in Endless Sandbox</button>` : ""}
        <button id="btn-debrief-new-campaign" class="btn btn-accent" type="button">New Campaign</button>
        <button id="btn-debrief-close-action" class="btn" type="button">Return to Command</button>
      </div>
    `;

    const handleOpenCert = () => {
      app.audio?.playClick();
      closeDebrief();
      app.certificate?.open();
    };
    document.getElementById("btn-open-certificate")?.addEventListener("click", handleOpenCert);
    document.getElementById("btn-debrief-certificate-foot")?.addEventListener("click", handleOpenCert);

    document.getElementById("btn-continue-sandbox")?.addEventListener("click", () => {
      app.audio?.playClick();
      continueSandbox(sim);
      sim.speed = 1;
      app.saveAutosave?.();
      closeDebrief();
      app.panels?.renderAll();
      app.panels?.showToast("Endless Sandbox mode enabled.", "ok");
    });
    document.getElementById("btn-debrief-new-campaign")?.addEventListener("click", () => {
      app.audio?.playClick();
      closeDebrief();
      app.panels?.openLauncher();
    });
    document.getElementById("btn-debrief-close-action")?.addEventListener("click", () => {
      app.audio?.playClick();
      closeDebrief();
    });
  }

  function openAlmanac(tab = null) {
    if (tab) activeTab = tab;
    renderAlmanacTab();
    el.almanacModal?.classList.remove("hidden");
  }

  function closeAlmanac() {
    el.almanacModal?.classList.add("hidden");
  }

  function openDebrief() {
    renderDebrief();
    el.debriefModal?.classList.remove("hidden");
  }

  function closeDebrief() {
    el.debriefModal?.classList.add("hidden");
  }

  el.btnOpenAlmanac?.addEventListener("click", () => {
    app.audio?.playClick();
    openAlmanac();
  });
  el.btnCloseAlmanac?.addEventListener("click", () => {
    app.audio?.playClick();
    closeAlmanac();
  });
  el.btnOpenDebrief?.addEventListener("click", () => {
    app.audio?.playClick();
    openDebrief();
  });
  el.btnCloseDebrief?.addEventListener("click", () => {
    app.audio?.playClick();
    closeDebrief();
  });

  el.almanacTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      app.audio?.playClick();
      activeTab = tab.dataset.almanacTab;
      renderAlmanacTab();
    });
  });

  el.almanacBody?.addEventListener("click", (ev) => {
    const th = ev.target.closest("th[data-sort-col]");
    if (th) {
      const key = th.dataset.sortCol;
      if (countrySortKey === key) countrySortDir *= -1;
      else {
        countrySortKey = key;
        countrySortDir = key === "iso3" || key === "name" || key === "doctrine_id" ? 1 : -1;
      }
      renderAlmanacTab();
      return;
    }
    const tr = ev.target.closest("tr[data-inspect-country]");
    if (tr) {
      inspectedIso3 = tr.dataset.inspectCountry;
      renderAlmanacTab();
    }
  });

  return {
    openAlmanac,
    closeAlmanac,
    openDebrief,
    closeDebrief,
    renderAlmanacTab,
    renderDebrief,
  };
}
