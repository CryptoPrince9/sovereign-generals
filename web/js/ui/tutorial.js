/**
 * Interactive 7-Step Sovereign Leadership & Command Tutorial.
 * Teaches both C&C Generals operational mechanics and real-world macro/energy governance
 * by spotlighting live HUD panels inside the running interface.
 */

export const TUTORIAL_STORAGE_KEY = "sovereign_generals_tutorial_done_v1";

export const TUTORIAL_STEPS = Object.freeze([
  {
    id: "yields",
    badge: "Lesson 1 / 7 · Sovereign Dashboard",
    title: "Track Economic Growth, Leadership Grade & Alert Pills",
    targetSelector: "#hud-yields",
    sidebarTab: "briefing",
    summary:
      "The Topbar displays net weekly cashflow (+B/wk), Power Grid surplus, Water, Legitimacy, FX Stress, and your live S-F Leadership Grade. Open Economy & Pulse in the right sidebar for 40-week GDP & cashflow sparklines plus Victory Progress bars.",
    bullets: [
      "Economy & Pulse Tab: Inspect Tax Revenue minus Force Upkeep & War Burn, plus rolling GDP & cashflow sparklines.",
      "Action Pills below Doctrine Promotions flag brownouts, droughts, referendums ready, and wars—click any pill to jump right there.",
      "Pause / Speed (Space, 1, 2, 4): Plan calmly while paused or advance up to 4x speed.",
    ],
    leadershipLesson: "Watch net weekly trends, not single snapshots: positive cashflow + zero brownouts compounds GDP every week.",
  },
  {
    id: "inspector",
    badge: "Lesson 2 / 7 · Hex Cartography",
    title: "Inspect Terrain, Cities & Sovereign Baselines",
    targetSelector: "#inspector-province-card",
    sidebarTab: "inspector",
    summary:
      "Click any hex on the Equal Earth global hex map to inspect its biome, elevation, infrastructure score, and provincial metrics anchored to real World Bank and Open-Meteo data.",
    bullets: [
      "Province Card shows GDP/week, Power Balance, Water/Food %, Stability, and Public Legitimacy.",
      "Your capitals and strategic hubs anchor supply corridors across mountainous, coastal, and arid hexes.",
      "Switch countries or start fresh anytime with / or the country pill in the top-left corner.",
    ],
    leadershipLesson: "Policy begins with empirical diagnosis: terrain and baseline deficits differ sharply province by province.",
  },
  {
    id: "construction",
    badge: "Lesson 3 / 7 · Infrastructure & Grids",
    title: "Build Clean Power, Water & Interconnectors",
    targetSelector: "#inspector-build-card",
    sidebarTab: "inspector",
    summary:
      "Select one of your owned hexes and invest in civilian infrastructure first. Each Solar/Wind site scales with real-time solar irradiation telemetry from Open-Meteo.",
    bullets: [
      "Solar/Wind & Power Plant expand provincial MW capacity; Interconnector raises cross-border grid transfer.",
      "Desalination & Aqueduct protects arid/coastal Water & Food scores against heatwaves.",
      "Supply Depot / Port extends Task Force supply range; Tech Campus accelerates Science & CP.",
    ],
    leadershipLesson: "Build energy, water, and logistics redundancy before expanding obligations or military deployments.",
  },
  {
    id: "lenses",
    badge: "Lesson 4 / 7 · 12 Cartographic Lenses",
    title: "Read Continental Disparities via 12 Data Lenses",
    targetSelector: "#lens-dock",
    sidebarTab: null,
    summary:
      "Toggle across 12 live analytical lenses along the bottom dock—or press R to reveal maritime Sea Lanes and regional supply corridors across Afro-Eurasia.",
    bullets: [
      "Power Grid & Water/Food lenses immediately spotlight neighboring deficits and peaceful aid opportunities.",
      "Weather & Hazards lenses display live Open-Meteo temperatures and USGS/EONET events in real time.",
      "Union Affinity highlights which neighbors favor voluntary integration vs. diplomatic friction.",
    ],
    leadershipLesson: "Data visualization turns complex continental interdependence into clear strategic choices.",
  },
  {
    id: "unification",
    badge: "Lesson 5 / 7 · Statecraft & Chokepoints",
    title: "Unify Peacefully vs. Costs of War & Blockades",
    targetSelector: "#tab-diplomacy",
    sidebarTab: "diplomacy",
    summary:
      "Countries join through 4 realistic paths: Economic Confederation, Popular Referendum (Affinity ≥ 75), Mutual Defense Alliance, or Armed Conflict. Below sit the 8 critical maritime chokepoints.",
    bullets: [
      "Peaceful Unions integrate provinces with 0% infrastructure damage, higher legitimacy, and strong Victory Scorecard credit.",
      "Armed Conflict triggers 25-45% hex damage, FX/inflation spikes, sanctions, and secession risk if legitimacy falls.",
      "Maritime Chokepoints (Suez, Bab el-Mandeb, Hormuz, Malacca...) generate transit tolls—or cause global FX shocks if blockaded.",
    ],
    leadershipLesson: "Consensual federalism preserves institutions and public trust; force destroys the capital base you aim to lead.",
  },
  {
    id: "promotions",
    badge: "Lesson 6 / 7 · Promotions & Task Forces",
    title: "Spend Command Points & Route Supplied Forces",
    targetSelector: "#promotions-bar",
    sidebarTab: null,
    summary:
      "As national Science accumulates, you unlock Command Points (CP). Spend CP along three Doctrine Tiers: Sovereign Grid & Trade, Combined Arms Logistics, and FX & Civic Resilience.",
    bullets: [
      "Deploy Task Forces on owned hexes, click Move, and hover any enemy hex to preview Battle Odds & terrain multipliers before attacking.",
      "Dashed route arrows on the map trace supply corridors from cities, depots, or ports—cut-off formations lose readiness.",
      "During active wars, check the pulsing Topbar Warscore pill and Diplomacy & War Room to track enemy capitulation progress.",
    ],
    leadershipLesson: "Sustainable security rests on logistics, fiscal discipline, and technological depth.",
  },
  {
    id: "live_certificate",
    badge: "Lesson 7 / 7 · Provenance & Victory Certificate",
    title: "Respond to Live World Crises & Earn Your Certificate",
    targetSelector: "#live-wire",
    sidebarTab: "inspector",
    summary:
      "The Live Wire streams bilingual EN/AR RSS news and NASA/USGS hazards that raise Crisis Decision Cards. Open the Almanac anytime to audit formulas and SHA-256 sources.",
    bullets: [
      "Click Sync Live whenever you want fresh weather, exchange rates, earthquakes, and hazards.",
      "Win via Regional Federation (5+ provinces & 60%+ legitimacy), Grid & HDI Mastery (Wk 52+ with surplus/HDI growth), or Strategic Hegemony.",
      "Upon Victory, receive an individualized printable Leadership Certificate listing your name, competencies learned, and campaign summary!",
    ],
    leadershipLesson: "Great leaders stay accountable to transparent facts, adapt cleanly to shocks, and leave citizens stronger.",
  },
]);

/**
 * Safely check whether player previously completed or skipped the interactive tutorial.
 * @param {Storage|object|null} storage
 * @returns {boolean}
 */
export function hasCompletedTutorial(storage = null) {
  try {
    const store = storage ?? globalThis.localStorage;
    return store?.getItem?.(TUTORIAL_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Persist tutorial completion flag safely.
 * @param {boolean} done
 * @param {Storage|object|null} storage
 */
export function setTutorialCompleted(done = true, storage = null) {
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store?.setItem) return;
    store.setItem(TUTORIAL_STORAGE_KEY, done ? "1" : "0");
  } catch {
    // Ignore restricted storage contexts.
  }
}

/**
 * Pure state machine for interactive tutorial stepping and bounds clamping.
 * @param {Array<object>} steps
 */
export function createTutorialState(steps = TUTORIAL_STEPS) {
  const safeSteps = Array.isArray(steps) && steps.length > 0 ? steps : TUTORIAL_STEPS;
  let active = false;
  let index = 0;

  return {
    get active() {
      return active;
    },
    get index() {
      return index;
    },
    get total() {
      return safeSteps.length;
    },
    get current() {
      return safeSteps[index] ?? safeSteps[0];
    },
    open(startIndex = 0) {
      index = Math.max(0, Math.min(safeSteps.length - 1, Number(startIndex) || 0));
      active = true;
      return this.current;
    },
    close() {
      active = false;
      return null;
    },
    next() {
      if (index < safeSteps.length - 1) {
        index += 1;
        return { finished: false, step: this.current, index };
      }
      active = false;
      return { finished: true, step: this.current, index };
    },
    prev() {
      if (index > 0) index -= 1;
      return { step: this.current, index };
    },
    goTo(targetIdx) {
      index = Math.max(0, Math.min(safeSteps.length - 1, Number(targetIdx) || 0));
      return { step: this.current, index };
    },
  };
}

/**
 * Bind and run the interactive Spotlight Tutorial overlay in the browser DOM.
 * @param {object} app
 * @param {object} options
 */
export function initTutorial(app, options = {}) {
  const storage = options.storage ?? null;
  const el = {
    overlay: document.getElementById("tutorial-overlay"),
    spotlight: document.getElementById("tutorial-spotlight"),
    card: document.getElementById("tutorial-card"),
    badge: document.getElementById("tutorial-badge"),
    title: document.getElementById("tutorial-title"),
    summary: document.getElementById("tutorial-summary"),
    bullets: document.getElementById("tutorial-bullets"),
    lesson: document.getElementById("tutorial-lesson"),
    progress: document.getElementById("tutorial-progress"),
    btnPrev: document.getElementById("btn-tutorial-prev"),
    btnNext: document.getElementById("btn-tutorial-next"),
    btnSkip: document.getElementById("btn-tutorial-skip"),
    btnClose: document.getElementById("btn-tutorial-close"),
    btnOpenTopbar: document.getElementById("btn-tutorial"),
    btnOpenLauncher: document.getElementById("btn-launcher-tutorial"),
  };

  const state = createTutorialState(TUTORIAL_STEPS);
  let highlightedEl = null;

  function clearHighlight() {
    if (highlightedEl) {
      highlightedEl.classList.remove("tutorial-target-highlight");
      highlightedEl = null;
    }
  }

  function positionSpotlightAndCard() {
    if (!state.active || !el.overlay || !el.card || !el.spotlight) return;
    const step = state.current;
    const target = step?.targetSelector ? document.querySelector(step.targetSelector) : null;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const cardW = Math.min(410, Math.max(280, vw - 32));
    const cardH = el.card.offsetHeight || 290;

    if (target) {
      const r = target.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const pad = 6;
        el.spotlight.classList.remove("hidden");
        el.spotlight.style.left = `${Math.max(4, r.left - pad)}px`;
        el.spotlight.style.top = `${Math.max(4, r.top - pad)}px`;
        el.spotlight.style.width = `${Math.min(vw - 8, r.width + pad * 2)}px`;
        el.spotlight.style.height = `${Math.min(vh - 8, r.height + pad * 2)}px`;

        let left = r.left;
        let top = r.bottom + 14;
        if (top + cardH > vh - 14) {
          top = r.top - cardH - 14;
        }
        if (top < 14) {
          // Place beside right-hand sidebar or center-left map stage when vertical space is tight
          top = Math.max(64, Math.min(vh - cardH - 16, r.top));
          left = r.left > cardW + 28 ? r.left - cardW - 18 : r.right + 18;
        }
        left = Math.max(14, Math.min(vw - cardW - 14, left));
        top = Math.max(14, Math.min(vh - cardH - 14, top));

        el.card.style.left = `${left}px`;
        el.card.style.top = `${top}px`;
        return;
      }
    }

    el.spotlight.classList.add("hidden");
    el.card.style.left = `${Math.max(14, Math.round((vw - cardW) / 2))}px`;
    el.card.style.top = `${Math.max(24, Math.round((vh - cardH) / 2))}px`;
  }

  function renderStep() {
    if (!state.active || !el.overlay) return;
    clearHighlight();

    const step = state.current;
    if (step.sidebarTab && app.panels?.setSidebarTab) {
      app.panels.setSidebarTab(step.sidebarTab);
    }

    if (el.badge) el.badge.textContent = step.badge;
    if (el.title) el.title.textContent = step.title;
    if (el.summary) el.summary.textContent = step.summary;
    if (el.bullets) {
      el.bullets.innerHTML = step.bullets.map((b) => `<li>${b}</li>`).join("");
    }
    if (el.lesson) {
      el.lesson.innerHTML = `<strong>Leadership Insight:</strong> ${step.leadershipLesson}`;
    }
    if (el.progress) {
      el.progress.textContent = `Step ${state.index + 1} of ${state.total}`;
    }
    if (el.btnPrev) {
      el.btnPrev.disabled = state.index === 0;
    }
    if (el.btnNext) {
      el.btnNext.textContent = state.index === state.total - 1 ? "Finish & Lead ★" : "Next Step →";
    }

    const target = step?.targetSelector ? document.querySelector(step.targetSelector) : null;
    if (target) {
      target.classList.add("tutorial-target-highlight");
      highlightedEl = target;
    }

    el.overlay.classList.remove("hidden");
    requestAnimationFrame(positionSpotlightAndCard);
  }

  function open(startIndex = 0) {
    if (!el.overlay) return;
    if (!app.simState) {
      app.panels?.showToast?.("Select a country first or let a campaign start, then step through the tutorial.", "info");
      return;
    }
    app.panels?.closeLauncher?.();
    app.almanac?.closeAlmanac?.();
    app.almanac?.closeDebrief?.();
    app.certificate?.close?.();
    state.open(startIndex);
    renderStep();
  }

  function close({ markDone = true } = {}) {
    state.close();
    clearHighlight();
    el.overlay?.classList.add("hidden");
    if (markDone) {
      setTutorialCompleted(true, storage);
    }
  }

  function maybeAutoStartForNewPlayer() {
    if (!app.simState || hasCompletedTutorial(storage)) return;
    // Slight delay lets camera fitCountry & sidebar initial paint finish before measuring rects
    setTimeout(() => {
      if (app.simState && !state.active) {
        open(0);
      }
    }, 180);
  }

  el.btnPrev?.addEventListener("click", () => {
    app.audio?.playClick?.();
    state.prev();
    renderStep();
  });

  el.btnNext?.addEventListener("click", () => {
    app.audio?.playClick?.();
    const res = state.next();
    if (res.finished) {
      close({ markDone: true });
      app.panels?.showToast?.("Tutorial completed! You are ready to command your nation.", "ok");
    } else {
      renderStep();
    }
  });

  el.btnSkip?.addEventListener("click", () => {
    app.audio?.playClick?.();
    close({ markDone: true });
    app.panels?.showToast?.("Tutorial skipped. Click Tutorial in the top bar anytime to replay.", "info");
  });

  el.btnClose?.addEventListener("click", () => {
    app.audio?.playClick?.();
    close({ markDone: true });
  });

  el.btnOpenTopbar?.addEventListener("click", () => {
    app.audio?.playClick?.();
    open(0);
  });

  el.btnOpenLauncher?.addEventListener("click", () => {
    app.audio?.playClick?.();
    if (!app.simState) {
      app.startNewCampaign?.("EGY", {
        liveCrisisShocks: Boolean(document.getElementById("launcher-shocks-toggle")?.checked ?? true),
        skipAutoTutorial: true,
      });
    }
    open(0);
  });

  window.addEventListener("resize", () => {
    if (state.active) positionSpotlightAndCard();
  });

  window.addEventListener("keydown", (ev) => {
    if (!state.active) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      close({ markDone: true });
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      const res = state.next();
      if (res.finished) close({ markDone: true });
      else renderStep();
    } else if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      state.prev();
      renderStep();
    }
  });

  return {
    get active() {
      return state.active;
    },
    open,
    close,
    maybeAutoStartForNewPlayer,
    isCompleted: () => hasCompletedTutorial(storage),
    resetCompletion: () => setTutorialCompleted(false, storage),
  };
}
