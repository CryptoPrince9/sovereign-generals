"""Live zero-key data source fetchers with disk caching and SHA-256 provenance logging."""

from __future__ import annotations

import hashlib
import json
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

import httpx

WB_INDICATORS: list[str] = [
    "NY.GDP.MKTP.CD",
    "NY.GDP.PCAP.CD",
    "FP.CPI.TOTL.ZG",
    "NE.TRD.GNFS.ZS",
    "SP.POP.TOTL",
    "SP.URB.TOTL.IN.ZS",
    "SL.UEM.TOTL.ZS",
    "SE.ADT.LITR.ZS",
    "IT.NET.USER.ZS",
    "SH.XPD.CHEX.GD.ZS",
    "EG.ELC.ACCS.ZS",
    "EG.FEC.RNEW.ZS",
    "AG.LND.ARBL.ZS",
    "ER.H2O.FWST.ZS",
    "MS.MIL.XPND.GD.ZS",
]

WORLD_ATLAS_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json"
NE_RIVERS_URL = (
    "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/"
    "geojson/ne_50m_rivers_lake_centerlines.geojson"
)
NE_PLACES_URL = (
    "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/"
    "geojson/ne_50m_populated_places_simple.geojson"
)
WB_URL_TEMPLATE = (
    "https://api.worldbank.org/v2/country/all/indicator/{code}?format=json&mrv=5&per_page=1500"
)
OPEN_METEO_ELEVATION_URL = "https://api.open-meteo.com/v1/elevation"


def _utc_iso_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _estimate_record_count(payload: bytes) -> int:
    try:
        parsed = json.loads(payload)
    except Exception:
        return 1

    if isinstance(parsed, dict):
        if "features" in parsed and isinstance(parsed["features"], list):
            return len(parsed["features"])
        if "objects" in parsed and isinstance(parsed["objects"], dict):
            countries_obj = parsed["objects"].get("countries")
            if isinstance(countries_obj, dict) and isinstance(countries_obj.get("geometries"), list):
                return len(countries_obj["geometries"])
        if "elevation" in parsed and isinstance(parsed["elevation"], list):
            return len(parsed["elevation"])
        return len(parsed)

    if isinstance(parsed, list):
        if len(parsed) == 2 and isinstance(parsed[1], list):
            return len(parsed[1])
        return len(parsed)

    return 1


def _retry_delay_seconds(resp: httpx.Response, attempt: int) -> float:
    if resp.status_code == 429:
        retry_after = resp.headers.get("retry-after")
        if retry_after:
            try:
                return max(1.0, min(65.0, float(retry_after) + 1.0))
            except ValueError:
                pass
        reset_hdr = resp.headers.get("x-ratelimit-reset")
        if reset_hdr:
            try:
                now_ts = time.time()
                date_hdr = resp.headers.get("date")
                if date_hdr:
                    now_ts = parsedate_to_datetime(date_hdr).timestamp()
                wait = float(reset_hdr) - now_ts + 1.5
                return max(2.0, min(65.0, wait))
            except Exception:
                pass
        return min(60.0, 15.0 * (attempt + 1))
    return 0.5 * (attempt + 1)


def fetch_with_manifest(
    url: str,
    cache_path: Path,
    sources_log: list[dict[str, Any]],
    timeout: float = 20.0,
    use_live: bool = True,
    source_id: str = "",
    client: httpx.Client | None = None,
) -> tuple[bytes, str]:
    """Fetch URL with local disk cache fallback and append SHA-256 provenance entry."""
    cache_path = Path(cache_path)
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    entry_id = source_id or cache_path.stem

    if use_live:
        last_exc: Exception | None = None
        max_attempts = 5
        for attempt in range(max_attempts):
            try:
                if client is not None:
                    resp = client.get(url, timeout=timeout, follow_redirects=True)
                else:
                    resp = httpx.get(url, timeout=timeout, follow_redirects=True)
                if resp.status_code == 200 and resp.content:
                    payload = resp.content
                    cache_path.write_bytes(payload)
                    sources_log.append(
                        {
                            "id": entry_id,
                            "url": url,
                            "fetched_at": _utc_iso_now(),
                            "http_status": resp.status_code,
                            "record_count": _estimate_record_count(payload),
                            "sha256": hashlib.sha256(payload).hexdigest(),
                            "status_tag": "LIVE",
                        }
                    )
                    return payload, "LIVE"
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < max_attempts - 1:
                    time.sleep(_retry_delay_seconds(resp, attempt))
                    continue
                if not cache_path.exists():
                    resp.raise_for_status()
                break
            except httpx.HTTPError as exc:
                last_exc = exc
                if attempt < max_attempts - 1:
                    time.sleep(0.5 * (attempt + 1))
                    continue
                if not cache_path.exists():
                    raise
        if last_exc is not None and not cache_path.exists():
            raise last_exc

    if not cache_path.exists():
        raise FileNotFoundError(f"Offline cache missing for {entry_id}: {cache_path}")

    payload = cache_path.read_bytes()
    sources_log.append(
        {
            "id": entry_id,
            "url": url,
            "fetched_at": _utc_iso_now(),
            "http_status": 200,
            "record_count": _estimate_record_count(payload),
            "sha256": hashlib.sha256(payload).hexdigest(),
            "status_tag": "CACHED",
        }
    )
    return payload, "CACHED"


def fetch_elevation_chunks(
    hex_coords: list[tuple[float, float]],
    cache_dir: Path,
    sources_log: list[dict[str, Any]],
    use_live: bool = True,
    chunk_size: int = 100,
    timeout: float = 20.0,
    client: httpx.Client | None = None,
    cache_prefix: str = "elevation",
) -> list[float]:
    """Fetch batched Open-Meteo elevation values in chunks of up to 100 coordinates."""
    elevations: list[float] = []
    if not hex_coords:
        return elevations

    own_client = client is None
    active_client = client if client is not None else httpx.Client(timeout=timeout, follow_redirects=True)
    try:
        for idx in range(0, len(hex_coords), chunk_size):
            chunk = hex_coords[idx : idx + chunk_size]
            lat_str = ",".join(f"{lat:.4f}" for lat, _ in chunk)
            lon_str = ",".join(f"{lon:.4f}" for _, lon in chunk)
            url = f"{OPEN_METEO_ELEVATION_URL}?latitude={lat_str}&longitude={lon_str}"
            chunk_idx = idx // chunk_size
            cache_path = cache_dir / f"{cache_prefix}_chunk_{chunk_idx:04d}.json"
            payload, _ = fetch_with_manifest(
                url,
                cache_path,
                sources_log,
                timeout=timeout,
                use_live=use_live,
                source_id=f"open_meteo_elevation_{chunk_idx:04d}",
                client=active_client,
            )
            parsed = json.loads(payload)
            vals = parsed.get("elevation", [])
            for i in range(len(chunk)):
                raw_v = vals[i] if i < len(vals) else 0.0
                elevations.append(float(raw_v) if raw_v is not None else 0.0)
    finally:
        if own_client:
            active_client.close()

    return elevations


def fetch_baseline_bundle(
    cache_dir: Path,
    use_live: bool = True,
    hex_coords: list[tuple[float, float]] | None = None,
    timeout: float = 25.0,
) -> dict[str, Any]:
    """Fetch all baseline static & macro datasets and record provenance entries."""
    cache_dir = Path(cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)
    sources_log: list[dict[str, Any]] = []

    with httpx.Client(timeout=timeout, follow_redirects=True) as client:
        atlas_bytes, atlas_tag = fetch_with_manifest(
            WORLD_ATLAS_URL,
            cache_dir / "countries-50m.json",
            sources_log,
            timeout=timeout,
            use_live=use_live,
            source_id="world_atlas_50m",
            client=client,
        )
        rivers_bytes, rivers_tag = fetch_with_manifest(
            NE_RIVERS_URL,
            cache_dir / "ne_50m_rivers.geojson",
            sources_log,
            timeout=timeout,
            use_live=use_live,
            source_id="ne_50m_rivers",
            client=client,
        )
        places_bytes, places_tag = fetch_with_manifest(
            NE_PLACES_URL,
            cache_dir / "ne_50m_populated_places.geojson",
            sources_log,
            timeout=timeout,
            use_live=use_live,
            source_id="ne_50m_places",
            client=client,
        )

        world_bank: dict[str, tuple[Any, str]] = {}
        for code in WB_INDICATORS:
            wb_url = WB_URL_TEMPLATE.format(code=code)
            wb_bytes, wb_tag = fetch_with_manifest(
                wb_url,
                cache_dir / f"wb_{code}.json",
                sources_log,
                timeout=timeout,
                use_live=use_live,
                source_id=f"wb_{code}",
                client=client,
            )
            world_bank[code] = (json.loads(wb_bytes), wb_tag)

        elevations: list[float] | None = None
        if hex_coords:
            elevations = fetch_elevation_chunks(
                hex_coords,
                cache_dir=cache_dir,
                sources_log=sources_log,
                use_live=use_live,
                timeout=timeout,
                client=client,
            )

    return {
        "world_atlas": json.loads(atlas_bytes),
        "world_atlas_tag": atlas_tag,
        "rivers": json.loads(rivers_bytes),
        "rivers_tag": rivers_tag,
        "places": json.loads(places_bytes),
        "places_tag": places_tag,
        "world_bank": world_bank,
        "elevations": elevations,
        "sources_log": sources_log,
    }
