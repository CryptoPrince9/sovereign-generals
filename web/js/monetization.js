/**
 * Non-Intrusive Footnote Ad & Free-Market Distribution Controller.
 * Zero hardcoded secrets or fake third-party pixels:
 * - Reads runtime configuration from ./ad-config.json
 * - Supports Google AdSense, EthicalAds, A-Ads, and safe built-in Footnote Campaigns
 * - Exposes pure selection/markup helpers testable cleanly in Node & Browser.
 */

const ESC_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escHtml(v) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
}

export const FOOTNOTE_STORAGE_KEY = "sovereign_generals_footnote_minimized_v1";

export const DEFAULT_AD_CONFIG = Object.freeze({
  enabled: true,
  provider: "auto",
  position: "footnote",
  adsense: { client: "", slot: "", format: "horizontal", fullWidthResponsive: true },
  ethicalads: { publisher: "", type: "text" },
  aads: { unitId: "", size: "728x90" },
  rotateSeconds: 18,
  footnoteCampaigns: [
    {
      tag: "FOOTNOTE AD SLOT",
      title: "Free Open-Market Edition — Configure Google AdSense, EthicalAds, or A-Ads in ad-config.json",
      cta: "Monetization Setup",
      action: "open_markets_info",
    },
    {
      tag: "INSTALL FREE",
      title: "Play Offline Anytime — Install Sovereign Generals as a Free Desktop & Mobile App (PWA)",
      cta: "Install App",
      action: "install_pwa",
    },
    {
      tag: "OPEN TELEMETRY",
      title: "Live World Bank WDI · Open-Meteo · NASA Blue Marble · EONET & USGS Quake Feeds",
      cta: "Audit Sources",
      action: "open_almanac",
    },
  ],
});

/**
 * Determine which ad network should render inside the footnote bar.
 * @param {object} config
 * @param {string} [searchQuery=""]
 * @param {boolean} [isAutomated=false]
 * @returns {{ mode: "disabled"|"portal_suppressed"|"adsense"|"ethicalads"|"aads"|"footnote", reason: string }}
 */
export function selectActiveAdNetwork(config = DEFAULT_AD_CONFIG, searchQuery = "", isAutomated = false) {
  if (!config || config.enabled === false) {
    return { mode: "disabled", reason: "Disabled in ad-config.json" };
  }

  let portal = "";
  try {
    const params = new URLSearchParams(String(searchQuery || "").replace(/^\?/, ""));
    portal = (params.get("portal") ?? "").trim().toLowerCase();
  } catch {
    portal = "";
  }
  if (portal === "poki" || portal === "crazygames" || portal === "sdk") {
    return { mode: "portal_suppressed", reason: `Host portal (${portal}) handles ads natively` };
  }

  const pref = String(config.provider ?? "auto").toLowerCase();
  const hasAdSense =
    /^ca-pub-\d{10,}$/i.test(String(config.adsense?.client ?? "").trim()) &&
    /^\d{6,}$/.test(String(config.adsense?.slot ?? "").trim());
  const hasEthical =
    /^[a-z0-9][a-z0-9_-]{2,}$/i.test(String(config.ethicalads?.publisher ?? "").trim()) &&
    !String(config.ethicalads?.publisher ?? "").toLowerCase().startsWith("your");
  const hasAAds = /^\d{4,}$/.test(String(config.aads?.unitId ?? "").trim());

  if (!isAutomated) {
    if ((pref === "adsense" || pref === "auto") && hasAdSense) {
      return { mode: "adsense", reason: "Configured Google AdSense footnote slot" };
    }
    if ((pref === "ethicalads" || pref === "auto") && hasEthical) {
      return { mode: "ethicalads", reason: "Configured EthicalAds developer footnote" };
    }
    if ((pref === "aads" || pref === "auto") && hasAAds) {
      return { mode: "aads", reason: "Configured A-Ads crypto-ready footnote banner" };
    }
  }

  return { mode: "footnote", reason: "Zero-tracker built-in open-market footnote slot" };
}

/**
 * Render HTML markup for the active footnote ad / sponsor bar state.
 */
export function buildFootnoteMarkup({
  mode = "footnote",
  config = DEFAULT_AD_CONFIG,
  campaignIndex = 0,
  minimized = false,
  canInstallPwa = false,
}) {
  if (mode === "disabled") return "";
  if (minimized) {
    return `
      <div class="footnote-min-strip">
        <span class="prov-badge tag-curated" style="font-size:9px;">AD / INFO</span>
        <button type="button" class="btn btn-xs" data-footnote-toggle="expand">Show Footnote Strip</button>
        <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
      </div>
    `;
  }

  if (mode === "portal_suppressed") {
    return `
      <div class="footnote-inner">
        <div class="footnote-meta">
          <span class="prov-badge tag-curated" style="font-size:9px;">PORTAL EDITION</span>
          <span class="muted">Portal-compatible build active &middot; Zero pop-ups</span>
        </div>
        <div class="footnote-actions">
          <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
          <button type="button" class="btn btn-xs" data-footnote-toggle="collapse" title="Minimize footnote">▾</button>
        </div>
      </div>
    `;
  }

  if (mode === "adsense") {
    const c = config.adsense ?? {};
    return `
      <div class="footnote-inner">
        <span class="prov-badge tag-cached" style="font-size:9px;">ADVERTISEMENT</span>
        <div class="footnote-network-slot">
          <ins class="adsbygoogle"
            style="display:inline-block;width:100%;max-width:728px;height:44px;"
            data-ad-client="${escHtml(c.client)}"
            data-ad-slot="${escHtml(c.slot)}"
            data-ad-format="${escHtml(c.format ?? "horizontal")}"
            data-full-width-responsive="${c.fullWidthResponsive !== false ? "true" : "false"}"></ins>
        </div>
        <div class="footnote-actions">
          ${canInstallPwa ? `<button type="button" class="btn btn-xs btn-gold" data-footnote-action="install_pwa">Install App</button>` : ""}
          <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy &amp; Ads</a>
          <button type="button" class="btn btn-xs" data-footnote-toggle="collapse" title="Minimize footnote">▾</button>
        </div>
      </div>
    `;
  }

  if (mode === "ethicalads") {
    const ea = config.ethicalads ?? {};
    return `
      <div class="footnote-inner">
        <span class="prov-badge tag-cached" style="font-size:9px;">SPONSORED FOOTNOTE</span>
        <div class="footnote-network-slot" data-ea-publisher="${escHtml(ea.publisher)}" data-ea-type="${escHtml(ea.type ?? "text")}"></div>
        <div class="footnote-actions">
          ${canInstallPwa ? `<button type="button" class="btn btn-xs btn-gold" data-footnote-action="install_pwa">Install App</button>` : ""}
          <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
          <button type="button" class="btn btn-xs" data-footnote-toggle="collapse" title="Minimize footnote">▾</button>
        </div>
      </div>
    `;
  }

  if (mode === "aads") {
    const uid = String(config.aads?.unitId ?? "").trim();
    return `
      <div class="footnote-inner">
        <span class="prov-badge tag-cached" style="font-size:9px;">AD FOOTNOTE</span>
        <iframe data-aa="${escHtml(uid)}" src="https://acceptable.a-ads.com/${escHtml(uid)}" title="Sponsored Footnote" style="border:0;padding:0;width:min(728px,100%);height:42px;overflow:hidden;background:transparent;"></iframe>
        <div class="footnote-actions">
          <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy</a>
          <button type="button" class="btn btn-xs" data-footnote-toggle="collapse" title="Minimize footnote">▾</button>
        </div>
      </div>
    `;
  }

  const list = Array.isArray(config.footnoteCampaigns) && config.footnoteCampaigns.length > 0
    ? config.footnoteCampaigns
    : DEFAULT_AD_CONFIG.footnoteCampaigns;
  const item = list[((Number(campaignIndex) || 0) % list.length + list.length) % list.length];
  const actionBtn =
    item.action === "install_pwa" && !canInstallPwa
      ? `<button type="button" class="btn btn-xs btn-accent" data-footnote-action="open_markets_info">Free Markets Guide</button>`
      : `<button type="button" class="btn btn-xs btn-accent" data-footnote-action="${escHtml(item.action ?? "open_markets_info")}">${escHtml(item.cta ?? "Learn More")}</button>`;

  return `
    <div class="footnote-inner">
      <div class="footnote-copy">
        <span class="prov-badge tag-cached" style="font-size:9px;">${escHtml(item.tag ?? "FOOTNOTE")}</span>
        <span class="footnote-text">${escHtml(item.title ?? "")}</span>
      </div>
      <div class="footnote-actions">
        ${actionBtn}
        ${canInstallPwa ? `<button type="button" class="btn btn-xs btn-gold" data-footnote-action="install_pwa">Install App</button>` : ""}
        <a class="footnote-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">Privacy &amp; Ads</a>
        <button type="button" class="btn btn-xs" data-footnote-toggle="collapse" title="Minimize footnote bar">▾</button>
      </div>
    </div>
  `;
}

/**
 * Initialize footnote ads inside DOM when running in a browser.
 */
export function initFootnoteAds(app) {
  const host = typeof document !== "undefined" ? document.getElementById("footnote-ad-bar") : null;
  if (!host) return null;

  let config = DEFAULT_AD_CONFIG;
  let modeInfo = { mode: "footnote", reason: "Default" };
  let campaignIdx = 0;
  let minimized = false;
  let deferredPrompt = null;
  let externalInjected = false;

  try {
    minimized = localStorage.getItem(FOOTNOTE_STORAGE_KEY) === "1";
  } catch {
    minimized = false;
  }

  function injectNetworkScriptIfNeeded() {
    if (externalInjected || minimized) return;
    if (modeInfo.mode === "adsense") {
      externalInjected = true;
      const client = config.adsense?.client;
      if (!document.querySelector('script[src*="pagead2.googlesyndication.com"]')) {
        const s = document.createElement("script");
        s.async = true;
        s.crossOrigin = "anonymous";
        s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
        document.head.appendChild(s);
      }
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // Ignore blocked third-party ad scripts (e.g. adblockers)
      }
    } else if (modeInfo.mode === "ethicalads") {
      externalInjected = true;
      if (!document.querySelector('script[src*="media.ethicalads.io"]')) {
        const s = document.createElement("script");
        s.async = true;
        s.src = "https://media.ethicalads.io/media/client/ethicalads.min.js";
        document.head.appendChild(s);
      }
    }
  }

  function render() {
    host.classList.toggle("minimized", minimized);
    host.innerHTML = buildFootnoteMarkup({
      mode: modeInfo.mode,
      config,
      campaignIndex: campaignIdx,
      minimized,
      canInstallPwa: Boolean(deferredPrompt),
    });
    if (modeInfo.mode === "disabled") {
      host.classList.add("hidden");
    } else {
      host.classList.remove("hidden");
      injectNetworkScriptIfNeeded();
    }
  }

  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
    render();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    app?.panels?.showToast?.("Sovereign Generals installed as a standalone app!", "ok");
    render();
  });

  host.addEventListener("click", async (ev) => {
    const toggleBtn = ev.target.closest("[data-footnote-toggle]");
    if (toggleBtn) {
      minimized = toggleBtn.dataset.footnoteToggle === "collapse";
      try {
        localStorage.setItem(FOOTNOTE_STORAGE_KEY, minimized ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      render();
      return;
    }

    const actBtn = ev.target.closest("[data-footnote-action]");
    if (!actBtn) return;
    const action = actBtn.dataset.footnoteAction;
    if (action === "install_pwa" && deferredPrompt) {
      try {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch {
        // Ignore cancelled install prompt
      }
      deferredPrompt = null;
      render();
    } else if (action === "open_almanac") {
      app?.almanac?.openAlmanac?.("sources");
    } else if (action === "export_save") {
      app?.exportCampaignJson?.();
    } else if (action === "open_markets_info") {
      app?.panels?.showToast?.(
        "Footnote Ad Ready: Set AdSense/EthicalAds/A-Ads publisher ID in web/ad-config.json & web/ads.txt.",
        "info",
        5200
      );
    }
  });

  fetch("./ad-config.json")
    .then((r) => (r.ok ? r.json() : DEFAULT_AD_CONFIG))
    .then((loaded) => {
      config = { ...DEFAULT_AD_CONFIG, ...(loaded ?? {}) };
      modeInfo = selectActiveAdNetwork(
        config,
        typeof location !== "undefined" ? location.search : "",
        Boolean(typeof navigator !== "undefined" && navigator.webdriver)
      );
      render();
    })
    .catch(() => {
      modeInfo = selectActiveAdNetwork(DEFAULT_AD_CONFIG, "", true);
      render();
    });

  const rotateMs = Math.max(8000, Number(config.rotateSeconds ?? 18) * 1000);
  const timer = setInterval(() => {
    if (!minimized && modeInfo.mode === "footnote") {
      campaignIdx += 1;
      render();
    }
  }, rotateMs);

  render();
  return {
    get mode() {
      return modeInfo.mode;
    },
    render,
    destroy: () => clearInterval(timer),
  };
}
