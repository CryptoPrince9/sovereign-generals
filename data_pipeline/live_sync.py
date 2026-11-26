"""Live telemetry overlay sync (Open-Meteo, Open ER FX, NASA EONET, USGS, 11-feed RSS)."""

from __future__ import annotations

import argparse
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from data_pipeline.countries_catalog import COUNTRIES
from data_pipeline.rss_matcher import RSS_FEEDS, match_rss_items, parse_rss_xml

OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_ER_FX_URL = "https://open.er-api.com/v6/latest/USD"
NASA_EONET_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50"
USGS_QUAKES_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson"

THEATRE_BOUNDS = {"lat_min": -60.0, "lat_max": 75.0, "lon_min": -180.0, "lon_max": 180.0}
DEFAULT_USER_AGENT = "AfroArabGenerals-Telemetry/1.0 (https://localhost; zero-key-research)"
MAX_HAZARD_DISTANCE_KM = 450.0


def _utc_iso_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _in_theatre(lat: float, lon: float) -> bool:
    return (
        THEATRE_BOUNDS["lat_min"] <= lat <= THEATRE_BOUNDS["lat_max"]
        and THEATRE_BOUNDS["lon_min"] <= lon <= THEATRE_BOUNDS["lon_max"]
    )


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def _load_theatre_anchors(data_dir: Path) -> list[tuple[str, float, float]]:
    """Load owned land hex coordinates from hex_world.json, falling back to COUNTRIES capitals/hubs."""
    hex_path = data_dir / "hex_world.json"
    anchors: list[tuple[str, float, float]] = []
    if hex_path.exists():
        try:
            payload = json.loads(hex_path.read_text(encoding="utf-8"))
            for h in payload.get("hexes", []):
                if not isinstance(h, dict) or h.get("water"):
                    continue
                iso3 = h.get("owner_iso3")
                lat = h.get("lat")
                lon = h.get("lon")
                if (
                    iso3 in COUNTRIES
                    and isinstance(lat, (int, float))
                    and not isinstance(lat, bool)
                    and math.isfinite(float(lat))
                    and isinstance(lon, (int, float))
                    and not isinstance(lon, bool)
                    and math.isfinite(float(lon))
                ):
                    anchors.append((iso3, float(lat), float(lon)))
        except Exception:
            anchors = []
    if anchors:
        return anchors
    for iso3, meta in COUNTRIES.items():
        anchors.append((iso3, meta.cap_lat, meta.cap_lon))
        for _hname, hlat, hlon in meta.hubs:
            anchors.append((iso3, hlat, hlon))
    return anchors


def _nearest_iso3(
    lat: float,
    lon: float,
    anchors: list[tuple[str, float, float]] | None = None,
    max_km: float | None = MAX_HAZARD_DISTANCE_KM,
) -> str | None:
    if anchors is None:
        anchors = []
        for iso3, meta in COUNTRIES.items():
            anchors.append((iso3, meta.cap_lat, meta.cap_lon))
            for _hname, hlat, hlon in meta.hubs:
                anchors.append((iso3, hlat, hlon))
    best_iso: str | None = None
    best_dist = float("inf")
    for iso3, alat, alon in anchors:
        d = _haversine_km(lat, lon, alat, alon)
        if d < best_dist:
            best_dist = d
            best_iso = iso3
    if max_km is not None and best_dist > max_km:
        return None
    return best_iso


def _load_cached_overlay(overlay_path: Path) -> dict[str, Any]:
    if not overlay_path.exists():
        return {}
    try:
        parsed = json.loads(overlay_path.read_text(encoding="utf-8"))
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _default_weather_entry(iso3: str, cached_wx: dict[str, Any]) -> dict[str, Any]:
    prev = cached_wx.get(iso3)
    if isinstance(prev, dict):
        return {
            "temp_c": float(prev.get("temp_c", 24.0)),
            "wind_ms": float(prev.get("wind_ms", 4.0)),
            "precip_mm": float(prev.get("precip_mm", 0.0)),
            "solar_kw": float(prev.get("solar_kw", 0.5)),
            "source_tag": "CACHED",
        }
    return {
        "temp_c": 24.0,
        "wind_ms": 4.0,
        "precip_mm": 0.0,
        "solar_kw": 0.5,
        "source_tag": "CACHED",
    }


def _sync_weather_batches(
    client: httpx.Client,
    cached_wx: dict[str, Any],
    feed_status: dict[str, dict[str, Any]],
    timeout: float,
    use_live: bool,
    chunk_size: int = 30,
) -> dict[str, dict[str, Any]]:
    sorted_isos = sorted(COUNTRIES.keys())
    weather_by_iso3: dict[str, dict[str, Any]] = {}

    for start in range(0, len(sorted_isos), chunk_size):
        batch = sorted_isos[start : start + chunk_size]
        batch_idx = start // chunk_size
        status_key = f"open_meteo_batch_{batch_idx}"

        if not use_live:
            for iso3 in batch:
                weather_by_iso3[iso3] = _default_weather_entry(iso3, cached_wx)
            feed_status[status_key] = {"ok": False, "status_tag": "CACHED", "count": len(batch)}
            continue

        lats = ",".join(f"{COUNTRIES[iso].cap_lat:.4f}" for iso in batch)
        lons = ",".join(f"{COUNTRIES[iso].cap_lon:.4f}" for iso in batch)
        url = (
            f"{OPEN_METEO_FORECAST_URL}?latitude={lats}&longitude={lons}"
            "&current=temperature_2m,wind_speed_10m,precipitation,shortwave_radiation"
            "&wind_speed_unit=ms&timezone=GMT"
        )
        try:
            resp = client.get(url, timeout=timeout)
            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code}")
            payload = resp.json()
            records = payload if isinstance(payload, list) else [payload]
            if len(records) != len(batch):
                raise ValueError(f"Expected {len(batch)} records, got {len(records)}")

            for iso3, rec in zip(batch, records):
                cur = rec.get("current") if isinstance(rec, dict) else None
                if not isinstance(cur, dict):
                    raise ValueError(f"Missing 'current' block for {iso3}")
                weather_by_iso3[iso3] = {
                    "temp_c": round(float(cur.get("temperature_2m") or 0.0), 2),
                    "wind_ms": round(float(cur.get("wind_speed_10m") or 0.0), 2),
                    "precip_mm": round(float(cur.get("precipitation") or 0.0), 2),
                    "solar_kw": round(max(0.0, float(cur.get("shortwave_radiation") or 0.0) / 1000.0), 3),
                    "source_tag": "LIVE",
                }
            feed_status[status_key] = {"ok": True, "status_tag": "LIVE", "count": len(batch)}
        except Exception as exc:
            for iso3 in batch:
                weather_by_iso3[iso3] = _default_weather_entry(iso3, cached_wx)
            feed_status[status_key] = {
                "ok": False,
                "status_tag": "CACHED",
                "count": len(batch),
                "error": str(exc),
            }

    return weather_by_iso3


def _sync_fx(
    client: httpx.Client,
    cached_fx: dict[str, Any],
    feed_status: dict[str, dict[str, Any]],
    timeout: float,
    use_live: bool,
    now_iso: str,
) -> dict[str, Any]:
    if use_live:
        try:
            resp = client.get(OPEN_ER_FX_URL, timeout=timeout)
            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code}")
            data = resp.json()
            rates = data.get("rates") if isinstance(data, dict) else None
            if not isinstance(rates, dict) or not rates:
                raise ValueError("Empty or invalid FX rates payload")
            clean_rates = {str(k): round(float(v), 6) for k, v in rates.items() if isinstance(v, (int, float))}
            feed_status["fx"] = {"ok": True, "status_tag": "LIVE", "count": len(clean_rates)}
            return {
                "base": "USD",
                "updated_at": str(data.get("time_last_update_utc") or now_iso),
                "rates": clean_rates,
                "source_tag": "LIVE",
            }
        except Exception as exc:
            err_msg = str(exc)
    else:
        err_msg = "offline mode"

    rates_fallback = (
        dict(cached_fx.get("rates"))
        if isinstance(cached_fx, dict) and isinstance(cached_fx.get("rates"), dict)
        else {"USD": 1.0}
    )
    updated_fallback = (
        str(cached_fx.get("updated_at") or now_iso)
        if isinstance(cached_fx, dict)
        else now_iso
    )
    feed_status["fx"] = {
        "ok": False,
        "status_tag": "CACHED",
        "count": len(rates_fallback),
        "error": err_msg,
    }
    return {
        "base": "USD",
        "updated_at": updated_fallback,
        "rates": rates_fallback,
        "source_tag": "CACHED",
    }


def _extract_eonet_lonlat(geom: Any) -> tuple[float, float] | None:
    """Extract (lon, lat) from an EONET Point, Polygon, MultiPolygon, or LineString geometry."""
    if not isinstance(geom, dict):
        return None
    coords = geom.get("coordinates")
    if not isinstance(coords, list) or not coords:
        return None

    gtype = str(geom.get("type") or "").lower()
    try:
        # Flat Point: [lon, lat]
        if isinstance(coords[0], (int, float)) and len(coords) >= 2 and isinstance(coords[1], (int, float)):
            lon, lat = float(coords[0]), float(coords[1])
            return (lon, lat) if (math.isfinite(lon) and math.isfinite(lat)) else None

        # Polygon: [[[lon, lat], ...], ...] -> outer ring centroid
        ring: list[Any] | None = None
        if gtype == "polygon" or (
            isinstance(coords[0], list)
            and coords[0]
            and isinstance(coords[0][0], list)
            and coords[0][0]
            and isinstance(coords[0][0][0], (int, float))
        ):
            ring = coords[0]
        # MultiPolygon: [[[[lon, lat], ...], ...], ...] -> first polygon outer ring centroid
        elif (
            isinstance(coords[0], list)
            and coords[0]
            and isinstance(coords[0][0], list)
            and coords[0][0]
            and isinstance(coords[0][0][0], list)
        ):
            ring = coords[0][0]
        # LineString / MultiPoint: [[lon, lat], ...]
        elif isinstance(coords[0], list) and len(coords[0]) >= 2 and isinstance(coords[0][0], (int, float)):
            ring = coords

        if not ring:
            return None
        pts = [
            (float(pt[0]), float(pt[1]))
            for pt in ring
            if isinstance(pt, list)
            and len(pt) >= 2
            and isinstance(pt[0], (int, float))
            and isinstance(pt[1], (int, float))
            and math.isfinite(float(pt[0]))
            and math.isfinite(float(pt[1]))
        ]
        if not pts:
            return None
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        lon = sum(p[0] for p in pts) / len(pts)
        lat = sum(p[1] for p in pts) / len(pts)
        return (lon, lat)
    except (TypeError, ValueError, IndexError):
        return None


def _sync_eonet(
    client: httpx.Client,
    cached_hazards: list[dict[str, Any]],
    feed_status: dict[str, dict[str, Any]],
    timeout: float,
    use_live: bool,
    anchors: list[tuple[str, float, float]] | None = None,
) -> list[dict[str, Any]]:
    if use_live:
        try:
            resp = client.get(NASA_EONET_URL, timeout=timeout)
            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code}")
            data = resp.json()
            events = data.get("events") if isinstance(data, dict) else None
            if not isinstance(events, list):
                raise ValueError("Invalid EONET events list")

            out: list[dict[str, Any]] = []
            for ev in events:
                if not isinstance(ev, dict):
                    continue
                geoms = ev.get("geometry") or []
                if not isinstance(geoms, list) or not geoms:
                    continue
                last_g = geoms[-1]
                lonlat = _extract_eonet_lonlat(last_g)
                if lonlat is None:
                    continue
                lon, lat = lonlat
                if not _in_theatre(lat, lon):
                    continue
                matched_iso = _nearest_iso3(
                    lat, lon, anchors=anchors, max_km=MAX_HAZARD_DISTANCE_KM
                )
                if matched_iso is None:
                    continue
                cats = ev.get("categories") or []
                cat_title = str(cats[0].get("title")) if cats and isinstance(cats[0], dict) else "Natural Event"
                out.append(
                    {
                        "id": str(ev.get("id") or ""),
                        "source": "EONET",
                        "title": str(ev.get("title") or "EONET Event"),
                        "category": cat_title,
                        "lat": round(lat, 4),
                        "lon": round(lon, 4),
                        "magnitude": None,
                        "matched_iso3": matched_iso,
                        "timestamp": str(last_g.get("date") or ""),
                        "url": str(ev.get("link") or ""),
                        "source_tag": "LIVE",
                    }
                )
            feed_status["eonet"] = {"ok": True, "status_tag": "LIVE", "count": len(out)}
            return out
        except Exception as exc:
            err_msg = str(exc)
    else:
        err_msg = "offline mode"

    fallback = [
        {**h, "source_tag": "CACHED"}
        for h in cached_hazards
        if isinstance(h, dict) and h.get("source") == "EONET"
    ]
    feed_status["eonet"] = {
        "ok": False,
        "status_tag": "CACHED",
        "count": len(fallback),
        "error": err_msg,
    }
    return fallback


def _sync_usgs(
    client: httpx.Client,
    cached_hazards: list[dict[str, Any]],
    feed_status: dict[str, dict[str, Any]],
    timeout: float,
    use_live: bool,
    anchors: list[tuple[str, float, float]] | None = None,
) -> list[dict[str, Any]]:
    if use_live:
        try:
            resp = client.get(USGS_QUAKES_URL, timeout=timeout)
            if resp.status_code != 200:
                raise RuntimeError(f"HTTP {resp.status_code}")
            data = resp.json()
            features = data.get("features") if isinstance(data, dict) else None
            if not isinstance(features, list):
                raise ValueError("Invalid USGS GeoJSON features")

            out: list[dict[str, Any]] = []
            for feat in features:
                if not isinstance(feat, dict):
                    continue
                geom = feat.get("geometry") or {}
                coords = geom.get("coordinates") if isinstance(geom, dict) else None
                if not isinstance(coords, list) or len(coords) < 2:
                    continue
                lon, lat = float(coords[0]), float(coords[1])
                if not _in_theatre(lat, lon):
                    continue
                matched_iso = _nearest_iso3(
                    lat, lon, anchors=anchors, max_km=MAX_HAZARD_DISTANCE_KM
                )
                if matched_iso is None:
                    continue
                props = feat.get("properties") or {}
                mag = props.get("mag")
                ts_ms = props.get("time")
                ts_iso = (
                    datetime.fromtimestamp(float(ts_ms) / 1000.0, tz=timezone.utc)
                    .isoformat()
                    .replace("+00:00", "Z")
                    if isinstance(ts_ms, (int, float))
                    else ""
                )
                out.append(
                    {
                        "id": str(feat.get("id") or ""),
                        "source": "USGS",
                        "title": str(props.get("title") or props.get("place") or "Earthquake"),
                        "category": "Earthquake",
                        "lat": round(lat, 4),
                        "lon": round(lon, 4),
                        "magnitude": round(float(mag), 2) if isinstance(mag, (int, float)) else None,
                        "matched_iso3": matched_iso,
                        "timestamp": ts_iso,
                        "url": str(props.get("url") or ""),
                        "source_tag": "LIVE",
                    }
                )
            feed_status["usgs"] = {"ok": True, "status_tag": "LIVE", "count": len(out)}
            return out
        except Exception as exc:
            err_msg = str(exc)
    else:
        err_msg = "offline mode"

    fallback = [
        {**h, "source_tag": "CACHED"}
        for h in cached_hazards
        if isinstance(h, dict) and h.get("source") == "USGS"
    ]
    feed_status["usgs"] = {
        "ok": False,
        "status_tag": "CACHED",
        "count": len(fallback),
        "error": err_msg,
    }
    return fallback


def _sync_rss_feeds(
    client: httpx.Client,
    cached_news: list[dict[str, Any]],
    feed_status: dict[str, dict[str, Any]],
    timeout: float,
    use_live: bool,
) -> list[dict[str, Any]]:
    collected_raw: list[dict[str, Any]] = []

    for feed in RSS_FEEDS:
        outlet = feed["outlet"]
        url = feed["url"]
        lang = feed["lang"]
        status_key = f"rss:{outlet}"

        if use_live:
            try:
                resp = client.get(url, timeout=timeout)
                if resp.status_code != 200 or not resp.content:
                    raise RuntimeError(f"HTTP {resp.status_code}")
                parsed = parse_rss_xml(resp.content, outlet=outlet, lang=lang)
                # Guard against HTML error/consent pages returning HTTP 200 with invalid XML
                lower_head = resp.content[:256].lstrip().lower()
                if not parsed and b"<rss" not in lower_head and b"<feed" not in lower_head and b"<?xml" not in lower_head:
                    raise ValueError("Non-XML payload received")
                for item in parsed:
                    item["source_tag"] = "LIVE"
                collected_raw.extend(parsed)
                feed_status[status_key] = {
                    "ok": True,
                    "status_tag": "LIVE",
                    "lang": lang,
                    "count": len(parsed),
                }
                continue
            except Exception as exc:
                err_msg = str(exc)
        else:
            err_msg = "offline mode"

        outlet_cached = [
            {**n, "source_tag": "CACHED"}
            for n in cached_news
            if isinstance(n, dict) and n.get("outlet") == outlet
        ]
        collected_raw.extend(outlet_cached)
        feed_status[status_key] = {
            "ok": False,
            "status_tag": "CACHED",
            "lang": lang,
            "count": len(outlet_cached),
            "error": err_msg,
        }

    matched = match_rss_items(collected_raw, COUNTRIES)
    return [item for item in matched if item["matched_iso3"]]


def sync_live_overlay(
    data_dir: Path,
    timeout: float = 10.0,
    use_live: bool = True,
) -> dict[str, Any]:
    """Fetch live telemetry overlays with per-feed cached fallback and write data_dir/live_overlay.json."""
    data_dir = Path(data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    overlay_path = data_dir / "live_overlay.json"

    cached = _load_cached_overlay(overlay_path)
    cached_wx = cached.get("weather_by_iso3") if isinstance(cached.get("weather_by_iso3"), dict) else {}
    cached_fx = cached.get("fx_rates") if isinstance(cached.get("fx_rates"), dict) else {}
    cached_hazards = cached.get("hazards") if isinstance(cached.get("hazards"), list) else []
    cached_news = cached.get("news") if isinstance(cached.get("news"), list) else []

    now_iso = _utc_iso_now()
    feed_status: dict[str, dict[str, Any]] = {}
    anchors = _load_theatre_anchors(data_dir)

    headers = {"User-Agent": DEFAULT_USER_AGENT}
    with httpx.Client(headers=headers, timeout=timeout, follow_redirects=True) as client:
        weather_by_iso3 = _sync_weather_batches(
            client, cached_wx, feed_status, timeout=timeout, use_live=use_live
        )
        fx_rates = _sync_fx(
            client, cached_fx, feed_status, timeout=timeout, use_live=use_live, now_iso=now_iso
        )
        eonet_hazards = _sync_eonet(
            client, cached_hazards, feed_status, timeout=timeout, use_live=use_live, anchors=anchors
        )
        usgs_hazards = _sync_usgs(
            client, cached_hazards, feed_status, timeout=timeout, use_live=use_live, anchors=anchors
        )
        news = _sync_rss_feeds(
            client, cached_news, feed_status, timeout=timeout, use_live=use_live
        )

    overlay: dict[str, Any] = {
        "synced_at": now_iso,
        "weather_by_iso3": weather_by_iso3,
        "fx_rates": fx_rates,
        "hazards": eonet_hazards + usgs_hazards,
        "news": news,
        "feed_status": feed_status,
    }

    overlay_path.write_text(
        json.dumps(overlay, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return overlay


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync live telemetry overlay (weather, FX, hazards, 11-feed RSS).")
    parser.add_argument("--data-dir", type=Path, default=Path("data"))
    parser.add_argument("--timeout", type=float, default=10.0)
    parser.add_argument("--offline", action="store_true", help="Use cached fallback without network calls.")
    args = parser.parse_args()

    overlay = sync_live_overlay(data_dir=args.data_dir, timeout=args.timeout, use_live=not args.offline)
    fs = overlay["feed_status"]
    ok_count = sum(1 for v in fs.values() if v.get("ok"))
    print(
        f"Live overlay synced at {overlay['synced_at']}: "
        f"weather={len(overlay['weather_by_iso3'])}, "
        f"fx_rates={len(overlay['fx_rates'].get('rates', {}))} ({overlay['fx_rates'].get('source_tag')}), "
        f"hazards={len(overlay['hazards'])}, "
        f"news={len(overlay['news'])}, "
        f"feeds_ok={ok_count}/{len(fs)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
