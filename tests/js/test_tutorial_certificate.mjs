import test from "node:test";
import assert from "node:assert/strict";

import {
  TUTORIAL_STEPS,
  createTutorialState,
  hasCompletedTutorial,
  setTutorialCompleted,
} from "../../web/js/ui/tutorial.js";
import {
  buildCertificateData,
  deriveLeadershipCompetencies,
  renderCertificateSvg,
  loadStoredPlayerName,
  saveStoredPlayerName,
} from "../../web/js/ui/certificate.js";
import {
  haversineKm,
  extractEonetLonLat,
  syncLiveDataWithFallback,
} from "../../web/js/live_sync_browser.js";
import { computeLeadershipScorecard } from "../../web/js/sim/engine.js";

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("tutorial state machine navigates steps safely and persists completion", () => {
  assert.equal(TUTORIAL_STEPS.length, 7);
  const storage = createMockStorage();
  assert.equal(hasCompletedTutorial(storage), false);

  const tut = createTutorialState();
  tut.open(0);
  assert.equal(tut.active, true);
  assert.equal(tut.current.id, "yields");

  const prevAtZero = tut.prev();
  assert.equal(prevAtZero.index, 0);

  for (let i = 0; i < 6; i++) {
    const res = tut.next();
    assert.equal(res.finished, false);
    assert.equal(res.index, i + 1);
  }
  const doneRes = tut.next();
  assert.equal(doneRes.finished, true);
  assert.equal(tut.active, false);

  setTutorialCompleted(true, storage);
  assert.equal(hasCompletedTutorial(storage), true);
});

test("victory certificate embeds player name, learned competencies, summary, and escaped SVG", () => {
  const storage = createMockStorage();
  saveStoredPlayerName("Amina & Sons <Egypt>", storage);
  assert.equal(loadStoredPlayerName(storage), "Amina & Sons <Egypt>");

  const simState = {
    tickWeek: 42,
    playerIso3: "EGY",
    originalPlayerIso3: "EGY",
    commanderName: "Commander",
    provinces: {
      EGY: {
        ownerIso3: "EGY",
        gdp: 420e9,
        pop: 112e6,
        stability: 84,
        waterScore: 76,
        legitimacy: 86,
        brownout: false,
      },
      SDN: {
        ownerIso3: "EGY",
        gdp: 45e9,
        pop: 48e6,
        stability: 78,
        waterScore: 68,
        legitimacy: 82,
        brownout: false,
      },
    },
    nations: {
      EGY: {
        treasuryB: 19.5,
        fxStress: 12,
        inflationPct: 7.5,
        initialInflationPct: 7.5,
        warAnnexations: 0,
        unlockedPowers: ["solar_compact", "joint_staff"],
      },
    },
    builtByHex: {
      10: ["solar_wind", "desalination"],
      11: ["interconnector", "tech_campus", "depot_port"],
    },
    chokepoints: {
      suez: { name: "suez", controllerIso3: "EGY", blockaded: false },
    },
    resolvedCrises: [{ id: "c1" }, { id: "c2" }, { id: "c3" }],
    secessionEvents: [],
    peacefulUnions: 2,
    outcome: {
      status: "victory",
      milestone: "Regional Federation",
      reason: "Unified 5 provinces constitutionally.",
      tickWeek: 42,
      sandboxContinued: false,
    },
    metrics: {
      playerInitialGdpB: 380,
      gridProvinceWeeks: 80,
      brownoutProvinceWeeks: 2,
      warsDeclared: 0,
      warCaptures: 0,
    },
  };

  const worldState = { countries: { EGY: { name: "Egypt", ar_name: "مصر" } } };
  const scorecard = computeLeadershipScorecard(simState);
  const competencies = deriveLeadershipCompetencies({ simState, scorecard });
  assert.equal(competencies.length, 6);
  assert.equal(competencies[0].mastery, "Distinction");
  assert.equal(competencies[1].mastery, "Distinction");

  const cert = buildCertificateData({
    simState,
    worldState,
    scorecard,
    playerName: loadStoredPlayerName(storage),
    issuedDateStr: "2026-11-26",
  });

  assert.equal(cert.unlocked, true);
  assert.equal(cert.recipientName, "Amina & Sons <Egypt>");
  assert.match(cert.campaignSummary, /Amina & Sons <Egypt>/);
  assert.match(cert.campaignSummary, /Egypt \(EGY\)/);
  assert.match(cert.campaignSummary, /Regional Federation/);
  assert.equal(cert.serial, `SG-EGY-W42-${cardGradeOr(cardValue(scorecard))}-20261126`);

  const svg = renderCertificateSvg(cert);
  assert.match(svg, /^<\?xml version="1\.0"/);
  assert.match(svg, /Amina &amp; Sons &lt;Egypt&gt;/);
  assert.match(svg, /CERTIFICATE OF SOVEREIGN LEADERSHIP/);
  assert.match(svg, /Energy &amp; Grid Systems Leadership/);
  assert.equal(svg.includes("<Egypt>"), false);
});

function cardValue(sc) {
  return sc.overallGrade;
}
function cardGradeOr(g) {
  return g;
}

test("certificate remains locked before victory milestone", () => {
  const simState = {
    tickWeek: 8,
    playerIso3: "SAU",
    originalPlayerIso3: "SAU",
    provinces: {
      SAU: { ownerIso3: "SAU", gdp: 1000e9, pop: 36e6, stability: 80, waterScore: 70, legitimacy: 82, brownout: false },
    },
    nations: { SAU: { treasuryB: 30, fxStress: 10, inflationPct: 3, initialInflationPct: 3, warAnnexations: 0, unlockedPowers: [] } },
    builtByHex: {},
    chokepoints: {},
    resolvedCrises: [],
    secessionEvents: [],
    peacefulUnions: 0,
    outcome: null,
    metrics: { playerInitialGdpB: 1000, gridProvinceWeeks: 8, brownoutProvinceWeeks: 0, warsDeclared: 0, warCaptures: 0 },
  };
  const cert = buildCertificateData({
    simState,
    worldState: { countries: { SAU: { name: "Saudi Arabia" } } },
    playerName: "Tariq",
  });
  assert.equal(cert.unlocked, false);
  assert.match(cert.campaignSummary, /unlocks upon achieving Victory/i);
});

test("browser CORS fallback sync updates weather, FX, EONET & USGS when /api/sync-live returns 404", async () => {
  assert.ok(haversineKm(30.0444, 31.2357, 30.0444, 31.2357) < 0.01);
  assert.deepEqual(extractEonetLonLat({ type: "Polygon", coordinates: [[[30, 29], [32, 29], [32, 31], [30, 31]]] }), [31, 30]);

  const countriesData = {
    countries: {
      EGY: { cap_lat: 30.0444, cap_lon: 31.2357, hubs: [["Alexandria", 31.2, 29.9]] },
      SAU: { cap_lat: 24.7136, cap_lon: 46.6753, hubs: [] },
    },
  };
  const baseOverlay = {
    news: [{ outlet: "Al Arabiya", title: "Red Sea trade volume rises", matched_iso3: ["EGY"], severity: 1 }],
    feed_status: { "rss:Al Arabiya": { ok: true, count: 1, lang: "en" } },
  };

  const mockFetch = async (url) => {
    if (String(url).includes("/api/sync-live")) {
      return { ok: false, status: 404, headers: { get: () => "text/html" } };
    }
    if (String(url).includes("open-meteo.com")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          { current: { temperature_2m: 29.4, wind_speed_10m: 5.1, precipitation: 0.0, shortwave_radiation: 680 } },
          { current: { temperature_2m: 34.2, wind_speed_10m: 4.3, precipitation: 0.0, shortwave_radiation: 750 } },
        ],
      };
    }
    if (String(url).includes("open.er-api.com")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ time_last_update_utc: "2026-11-26T18:00:00Z", rates: { USD: 1, EGP: 49.5, SAR: 3.75 } }),
      };
    }
    if (String(url).includes("eonet.gsfc.nasa.gov")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          events: [
            {
              id: "EONET_1",
              title: "Dust Plume Sinai",
              link: "https://eonet.gsfc.nasa.gov/EONET_1",
              categories: [{ title: "Dust and Haze" }],
              geometry: [{ date: "2026-11-26T12:00:00Z", type: "Point", coordinates: [32.5, 30.1] }],
            },
          ],
        }),
      };
    }
    if (String(url).includes("earthquake.usgs.gov")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          features: [
            {
              id: "us7000abcd",
              geometry: { coordinates: [31.5, 29.9, 10] },
              properties: { mag: 4.8, title: "M 4.8 - Northern Egypt", time: 1764180000000, url: "https://earthquake.usgs.gov/us7000abcd" },
            },
          ],
        }),
      };
    }
    throw new Error(`Unexpected URL in mock: ${url}`);
  };

  const result = await syncLiveDataWithFallback({
    apiUrl: "./api/sync-live",
    baseOverlay,
    countriesData,
    fetchImpl: mockFetch,
  });

  assert.equal(result.mode, "browser_cors");
  assert.equal(result.overlay.weather_by_iso3.EGY.temp_c, 29.4);
  assert.equal(result.overlay.weather_by_iso3.EGY.solar_kw, 0.68);
  assert.equal(result.overlay.fx_rates.rates.EGP, 49.5);
  assert.equal(result.overlay.hazards.length, 2);
  assert.equal(result.overlay.hazards[0].matched_iso3, "EGY");
  assert.equal(result.overlay.news.length, 1);
  assert.equal(result.overlay.feed_status["rss:Al Arabiya"].status_tag, "SNAPSHOT");
});
