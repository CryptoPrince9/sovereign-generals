/**
 * Static-Host Live Data Sync Fallback (GitHub Pages / Static HTTP)
 * Tries local FastAPI POST ./api/sync-live first; on 404/405/network unavailability,
 * fetches CORS-friendly public APIs directly in the browser (Open-Meteo, Open ER FX,
 * NASA EONET v3, USGS Earthquakes) and preserves scheduled RSS headlines from baseOverlay.
 */

export const BROWSER_ENDPOINTS = Object.freeze({
  OPEN_METEO: "https://api.open-meteo.com/v1/forecast",
  OPEN_ER_FX: "https://open.er-api.com/v6/latest/USD",
  NASA_EONET: "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50",
  USGS_QUAKES: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson",
});

const THEATRE_BOUNDS = Object.freeze({ latMin: -60, latMax: 75, lonMin: -180, lonMax: 180 });
const MAX_HAZARD_DISTANCE_KM = 450;

function inTheatre(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= THEATRE_BOUNDS.latMin &&
    lat <= THEATRE_BOUNDS.latMax &&
    lon >= THEATRE_BOUNDS.lonMin &&
    lon <= THEATRE_BOUNDS.lonMax
  );
}

/**
 * Great-circle distance in kilometers using the Haversine formula.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number}
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const r = 6371.0;
  const toRad = Math.PI / 180;
  const p1 = lat1 * toRad;
  const p2 = lat2 * toRad;
  const dp = (lat2 - lat1) * toRad;
  const dl = (lon2 - lon1) * toRad;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

/**
 * Build geographic coordinate anchors for theatre ISO3 matching.
 * @param {object} countriesData
 * @returns {Array<{iso3: string, lat: number, lon: number}>}
 */
export function buildTheatreAnchors(countriesData) {
  const anchors = [];
  for (const [iso3, c] of Object.entries(countriesData?.countries ?? {})) {
    const capLat = Number(c?.cap_lat);
    const capLon = Number(c?.cap_lon);
    if (Number.isFinite(capLat) && Number.isFinite(capLon)) {
      anchors.push({ iso3, lat: capLat, lon: capLon });
    }
    for (const hub of c?.hubs ?? []) {
      const hLat = Number(hub?.[1]);
      const hLon = Number(hub?.[2]);
      if (Number.isFinite(hLat) && Number.isFinite(hLon)) {
        anchors.push({ iso3, lat: hLat, lon: hLon });
      }
    }
  }
  return anchors;
}

/**
 * Match a geographic point to the nearest theatre ISO3 within `maxKm`.
 * @param {number} lat
 * @param {number} lon
 * @param {Array<{iso3: string, lat: number, lon: number}>} anchors
 * @param {number} maxKm
 * @returns {string|null}
 */
export function nearestIso3(lat, lon, anchors, maxKm = MAX_HAZARD_DISTANCE_KM) {
  let bestIso = null;
  let bestDist = Infinity;
  for (const a of anchors) {
    const d = haversineKm(lat, lon, a.lat, a.lon);
    if (d < bestDist) {
      bestDist = d;
      bestIso = a.iso3;
    }
  }
  return bestDist <= maxKm ? bestIso : null;
}

/**
 * Extract [lon, lat] centroid/point from NASA EONET geometry shapes.
 * @param {object} geom
 * @returns {[number, number]|null}
 */
export function extractEonetLonLat(geom) {
  if (!geom || !Array.isArray(geom.coordinates) || geom.coordinates.length === 0) return null;
  const coords = geom.coordinates;
  const gtype = String(geom.type ?? "").toLowerCase();

  if (typeof coords[0] === "number" && typeof coords[1] === "number") {
    const lon = Number(coords[0]);
    const lat = Number(coords[1]);
    return Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null;
  }

  let ring = null;
  if (gtype === "polygon" || (Array.isArray(coords[0]) && Array.isArray(coords[0][0]) && typeof coords[0][0][0] === "number")) {
    ring = coords[0];
  } else if (Array.isArray(coords[0]) && Array.isArray(coords[0][0]) && Array.isArray(coords[0][0][0])) {
    ring = coords[0][0];
  } else if (Array.isArray(coords[0]) && typeof coords[0][0] === "number") {
    ring = coords;
  }
  if (!Array.isArray(ring) || ring.length === 0) return null;

  let sumLon = 0;
  let sumLat = 0;
  let count = 0;
  for (const pt of ring) {
    if (Array.isArray(pt) && typeof pt[0] === "number" && typeof pt[1] === "number") {
      sumLon += pt[0];
      sumLat += pt[1];
      count += 1;
    }
  }
  if (count === 0) return null;
  return [sumLon / count, sumLat / count];
}

async function fetchJsonWithTimeout(fetchImpl, url, options = {}, timeoutMs = 9000) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, {
      ...options,
      signal: controller ? controller.signal : options.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Directly synchronize live telemetry in static browser mode via CORS-safe public APIs.
 * RSS items are preserved from `baseOverlay.news` (refreshed via GitHub Actions schedule).
 * @param {object} params
 * @returns {Promise<object>}
 */
export async function syncBrowserLiveOverlay({
  baseOverlay = {},
  countriesData = {},
  fetchImpl = globalThis.fetch,
}) {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const countriesMap = countriesData?.countries ?? {};
  const sortedIsos = Object.keys(countriesMap).sort();
  const anchors = buildTheatreAnchors(countriesData);
  const cachedWx = baseOverlay?.weather_by_iso3 ?? {};
  const cachedFx = baseOverlay?.fx_rates ?? { base: "USD", rates: { USD: 1.0 } };
  const cachedHazards = Array.isArray(baseOverlay?.hazards) ? baseOverlay.hazards : [];
  const cachedNews = Array.isArray(baseOverlay?.news) ? baseOverlay.news : [];
  const feedStatus = {};

  // 1. Batched Open-Meteo weather (chunks of 30)
  const weatherByIso3 = {};
  const chunkSize = 30;
  const weatherBatches = [];
  for (let start = 0; start < sortedIsos.length; start += chunkSize) {
    const batch = sortedIsos.slice(start, start + chunkSize);
    const batchIdx = Math.floor(start / chunkSize);
    weatherBatches.push(
      (async () => {
        const key = `open_meteo_batch_${batchIdx}`;
        const lats = batch.map((iso) => Number(countriesMap[iso]?.cap_lat ?? 0).toFixed(4)).join(",");
        const lons = batch.map((iso) => Number(countriesMap[iso]?.cap_lon ?? 0).toFixed(4)).join(",");
        const url =
          `${BROWSER_ENDPOINTS.OPEN_METEO}?latitude=${lats}&longitude=${lons}` +
          "&current=temperature_2m,wind_speed_10m,precipitation,shortwave_radiation" +
          "&wind_speed_unit=ms&timezone=GMT";
        try {
          const payload = await fetchJsonWithTimeout(fetchImpl, url);
          const records = Array.isArray(payload) ? payload : [payload];
          if (records.length !== batch.length) {
            throw new Error(`Expected ${batch.length} weather records, got ${records.length}`);
          }
          batch.forEach((iso, i) => {
            const cur = records[i]?.current;
            if (!cur) throw new Error(`Missing weather block for ${iso}`);
            weatherByIso3[iso] = {
              temp_c: Math.round(Number(cur.temperature_2m ?? 0) * 100) / 100,
              wind_ms: Math.round(Number(cur.wind_speed_10m ?? 0) * 100) / 100,
              precip_mm: Math.round(Number(cur.precipitation ?? 0) * 100) / 100,
              solar_kw: Math.round(Math.max(0, Number(cur.shortwave_radiation ?? 0) / 1000) * 1000) / 1000,
              source_tag: "LIVE",
            };
          });
          feedStatus[key] = { ok: true, status_tag: "LIVE", count: batch.length };
        } catch (err) {
          for (const iso of batch) {
            const prev = cachedWx[iso] ?? {};
            weatherByIso3[iso] = {
              temp_c: Number(prev.temp_c ?? 24),
              wind_ms: Number(prev.wind_ms ?? 4),
              precip_mm: Number(prev.precip_mm ?? 0),
              solar_kw: Number(prev.solar_kw ?? 0.5),
              source_tag: "CACHED",
            };
          }
          feedStatus[key] = { ok: false, status_tag: "CACHED", count: batch.length, error: err.message };
        }
      })()
    );
  }

  // 2. Open ER FX rates
  let fxRates = null;
  const fxTask = (async () => {
    try {
      const data = await fetchJsonWithTimeout(fetchImpl, BROWSER_ENDPOINTS.OPEN_ER_FX);
      const rawRates = data?.rates;
      if (!rawRates || typeof rawRates !== "object") throw new Error("Invalid FX payload");
      const cleanRates = {};
      for (const [k, v] of Object.entries(rawRates)) {
        if (typeof v === "number" && Number.isFinite(v)) {
          cleanRates[k] = Math.round(v * 1e6) / 1e6;
        }
      }
      fxRates = {
        base: "USD",
        updated_at: String(data.time_last_update_utc ?? nowIso),
        rates: cleanRates,
        source_tag: "LIVE",
      };
      feedStatus.fx = { ok: true, status_tag: "LIVE", count: Object.keys(cleanRates).length };
    } catch (err) {
      fxRates = {
        base: "USD",
        updated_at: String(cachedFx.updated_at ?? nowIso),
        rates: { ...(cachedFx.rates ?? { USD: 1.0 }) },
        source_tag: "CACHED",
      };
      feedStatus.fx = { ok: false, status_tag: "CACHED", count: Object.keys(fxRates.rates).length, error: err.message };
    }
  })();

  // 3. NASA EONET natural hazards
  let eonetHazards = [];
  const eonetTask = (async () => {
    try {
      const data = await fetchJsonWithTimeout(fetchImpl, BROWSER_ENDPOINTS.NASA_EONET);
      const events = Array.isArray(data?.events) ? data.events : [];
      const out = [];
      for (const ev of events) {
        const geoms = Array.isArray(ev?.geometry) ? ev.geometry : [];
        if (geoms.length === 0) continue;
        const lastG = geoms[geoms.length - 1];
        const lonlat = extractEonetLonLat(lastG);
        if (!lonlat) continue;
        const [lon, lat] = lonlat;
        if (!inTheatre(lat, lon)) continue;
        const matchedIso = nearestIso3(lat, lon, anchors);
        if (!matchedIso) continue;
        const catTitle = ev.categories?.[0]?.title ?? "Natural Event";
        out.push({
          id: String(ev.id ?? ""),
          source: "EONET",
          title: String(ev.title ?? "EONET Event"),
          category: String(catTitle),
          lat: Math.round(lat * 10000) / 10000,
          lon: Math.round(lon * 10000) / 10000,
          magnitude: null,
          matched_iso3: matchedIso,
          timestamp: String(lastG.date ?? ""),
          url: String(ev.link ?? ""),
          source_tag: "LIVE",
        });
      }
      eonetHazards = out;
      feedStatus.eonet = { ok: true, status_tag: "LIVE", count: out.length };
    } catch (err) {
      eonetHazards = cachedHazards.filter((h) => h?.source === "EONET").map((h) => ({ ...h, source_tag: "CACHED" }));
      feedStatus.eonet = { ok: false, status_tag: "CACHED", count: eonetHazards.length, error: err.message };
    }
  })();

  // 4. USGS M4.5+ Earthquakes
  let usgsHazards = [];
  const usgsTask = (async () => {
    try {
      const data = await fetchJsonWithTimeout(fetchImpl, BROWSER_ENDPOINTS.USGS_QUAKES);
      const features = Array.isArray(data?.features) ? data.features : [];
      const out = [];
      for (const feat of features) {
        const coords = feat?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (!inTheatre(lat, lon)) continue;
        const matchedIso = nearestIso3(lat, lon, anchors);
        if (!matchedIso) continue;
        const props = feat.properties ?? {};
        const mag = typeof props.mag === "number" ? Math.round(props.mag * 100) / 100 : null;
        const tsIso = typeof props.time === "number" ? new Date(props.time).toISOString().replace(/\.\d{3}Z$/, "Z") : "";
        out.push({
          id: String(feat.id ?? ""),
          source: "USGS",
          title: String(props.title ?? props.place ?? "Earthquake"),
          category: "Earthquake",
          lat: Math.round(lat * 10000) / 10000,
          lon: Math.round(lon * 10000) / 10000,
          magnitude: mag,
          matched_iso3: matchedIso,
          timestamp: tsIso,
          url: String(props.url ?? ""),
          source_tag: "LIVE",
        });
      }
      usgsHazards = out;
      feedStatus.usgs = { ok: true, status_tag: "LIVE", count: out.length };
    } catch (err) {
      usgsHazards = cachedHazards.filter((h) => h?.source === "USGS").map((h) => ({ ...h, source_tag: "CACHED" }));
      feedStatus.usgs = { ok: false, status_tag: "CACHED", count: usgsHazards.length, error: err.message };
    }
  })();

  await Promise.all([...weatherBatches, fxTask, eonetTask, usgsTask]);

  // Preserve baseOverlay RSS feed entries synced via scheduled backend / Actions
  for (const [k, v] of Object.entries(baseOverlay?.feed_status ?? {})) {
    if (k.startsWith("rss:")) {
      feedStatus[k] = {
        ...v,
        status_tag: v?.ok ? "SNAPSHOT" : "CACHED",
      };
    }
  }

  return {
    synced_at: nowIso,
    weather_by_iso3: weatherByIso3,
    fx_rates: fxRates,
    hazards: [...eonetHazards, ...usgsHazards],
    news: cachedNews.map((n) => ({ ...n, source_tag: n.source_tag ?? "SNAPSHOT" })),
    feed_status: feedStatus,
  };
}

/**
 * Attempt local backend sync first, seamlessly falling back to direct browser CORS telemetry
 * when running statically (e.g. GitHub Pages).
 * @param {object} params
 * @returns {Promise<{overlay: object, check_report: object|null, mode: "backend"|"browser_cors"}>}
 */
export async function syncLiveDataWithFallback({
  apiUrl = "./api/sync-live",
  baseOverlay = {},
  countriesData = {},
  fetchImpl = globalThis.fetch,
}) {
  try {
    const res = await fetchImpl(apiUrl, { method: "POST" });
    if (res.ok) {
      const contentType = res.headers?.get?.("content-type") ?? "application/json";
      if (contentType.includes("json")) {
        const payload = await res.json();
        if (payload?.overlay?.weather_by_iso3) {
          return {
            overlay: payload.overlay,
            check_report: payload.check_report ?? null,
            mode: "backend",
          };
        }
      }
    }
  } catch {
    // Expected on static hosting such as GitHub Pages; fall back cleanly.
  }

  const overlay = await syncBrowserLiveOverlay({
    baseOverlay,
    countriesData,
    fetchImpl,
  });
  return {
    overlay,
    check_report: null,
    mode: "browser_cors",
  };
}
