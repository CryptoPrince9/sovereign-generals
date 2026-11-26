"""Spatial hex world builder: TopoJSON decoding, territorial merges, microstates, and JSON export."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import statistics
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from shapely.geometry import MultiPolygon, Point, Polygon, shape
from shapely.geometry.base import BaseGeometry
from shapely.prepared import prep
from shapely.strtree import STRtree
from shapely.validation import make_valid

from data_pipeline.countries_catalog import (
    CHOKEPOINTS,
    COUNTRIES,
    DOCTRINES,
    EXCLUDED_TERRITORIES,
    SEA_LANES,
    TERRITORIAL_MERGES,
)
from data_pipeline.fetch_sources import (
    WB_INDICATORS,
    fetch_baseline_bundle,
    fetch_elevation_chunks,
)
from data_pipeline.projection import equal_earth_km, generate_hex_grid

BOUNDS = {"lat_min": -56.0, "lat_max": 72.0, "lon_min": -179.5, "lon_max": 179.5}
LON0 = 0.0

_INDICATOR_META: dict[str, dict[str, str]] = {
    "NY.GDP.MKTP.CD": {"name": "GDP (Current USD)", "unit": "USD", "category": "Macro"},
    "NY.GDP.PCAP.CD": {"name": "GDP per Capita (USD)", "unit": "USD", "category": "Macro"},
    "FP.CPI.TOTL.ZG": {"name": "Inflation (CPI Annual %)", "unit": "%", "category": "Macro"},
    "NE.TRD.GNFS.ZS": {"name": "Trade Openness (% of GDP)", "unit": "% GDP", "category": "Trade"},
    "SP.POP.TOTL": {"name": "Total Population", "unit": "People", "category": "Demographics"},
    "SP.URB.TOTL.IN.ZS": {"name": "Urban Population (%)", "unit": "%", "category": "Demographics"},
    "SL.UEM.TOTL.ZS": {"name": "Unemployment Rate (%)", "unit": "%", "category": "Labor"},
    "SE.ADT.LITR.ZS": {"name": "Adult Literacy Rate (%)", "unit": "%", "category": "Human Capital"},
    "IT.NET.USER.ZS": {"name": "Internet Users (%)", "unit": "%", "category": "Infrastructure"},
    "SH.XPD.CHEX.GD.ZS": {"name": "Health Expenditure (% GDP)", "unit": "% GDP", "category": "Human Capital"},
    "EG.ELC.ACCS.ZS": {"name": "Electricity Access (%)", "unit": "%", "category": "Energy"},
    "EG.FEC.RNEW.ZS": {"name": "Renewable Energy Share (%)", "unit": "%", "category": "Energy"},
    "AG.LND.ARBL.ZS": {"name": "Arable Land (%)", "unit": "%", "category": "Agriculture"},
    "ER.H2O.FWST.ZS": {"name": "Freshwater Withdrawal Stress (%)", "unit": "%", "category": "Water"},
    "MS.MIL.XPND.GD.ZS": {"name": "Defense Spending (% GDP)", "unit": "% GDP", "category": "Defense"},
}

_INDICATOR_FALLBACK_DEFAULTS: dict[str, float] = {
    "NY.GDP.MKTP.CD": 2.5e10,
    "NY.GDP.PCAP.CD": 3500.0,
    "FP.CPI.TOTL.ZG": 5.5,
    "NE.TRD.GNFS.ZS": 65.0,
    "SP.POP.TOTL": 8.0e6,
    "SP.URB.TOTL.IN.ZS": 55.0,
    "SL.UEM.TOTL.ZS": 8.5,
    "SE.ADT.LITR.ZS": 78.0,
    "IT.NET.USER.ZS": 58.0,
    "SH.XPD.CHEX.GD.ZS": 5.0,
    "EG.ELC.ACCS.ZS": 82.0,
    "EG.FEC.RNEW.ZS": 22.0,
    "AG.LND.ARBL.ZS": 12.0,
    "ER.H2O.FWST.ZS": 45.0,
    "MS.MIL.XPND.GD.ZS": 2.0,
}

_BOUNDED_0_100 = {
    "SP.URB.TOTL.IN.ZS",
    "SL.UEM.TOTL.ZS",
    "SE.ADT.LITR.ZS",
    "IT.NET.USER.ZS",
    "SH.XPD.CHEX.GD.ZS",
    "EG.ELC.ACCS.ZS",
    "EG.FEC.RNEW.ZS",
    "AG.LND.ARBL.ZS",
    "MS.MIL.XPND.GD.ZS",
}

_BIOMES_META: dict[str, dict[str, Any]] = {
    "ocean": {"label": "Maritime / Sea", "color": "#13293d", "agri_mod": 0.0, "move_cost": 1.0},
    "arid_desert": {"label": "Arid Desert", "color": "#d4b483", "agri_mod": 0.25, "move_cost": 1.35},
    "semi_arid_steppe": {"label": "Semi-Arid Steppe", "color": "#bfa36f", "agri_mod": 0.55, "move_cost": 1.15},
    "mediterranean": {"label": "Mediterranean Scrub", "color": "#7b9e56", "agri_mod": 0.90, "move_cost": 1.0},
    "savanna": {"label": "Tropical Savanna", "color": "#89a34a", "agri_mod": 0.85, "move_cost": 1.05},
    "tropical_rainforest": {"label": "Tropical Rainforest", "color": "#2f6f44", "agri_mod": 0.95, "move_cost": 1.45},
    "monsoon_forest": {"label": "Monsoon & Delta Forest", "color": "#45824f", "agri_mod": 1.05, "move_cost": 1.25},
    "temperate_grassland": {"label": "Temperate Plains", "color": "#6f9453", "agri_mod": 0.95, "move_cost": 1.0},
    "highland": {"label": "Highland Plateau", "color": "#8d8468", "agri_mod": 0.65, "move_cost": 1.30},
    "alpine": {"label": "Alpine Massif", "color": "#9ea4ab", "agri_mod": 0.20, "move_cost": 1.65},
}


def classify_biome(lat: float, elev_m: float, temp_c: float, precip_mm: float) -> str:
    """Classify hex biome deterministically from latitude, elevation, temperature, and precipitation."""
    if elev_m >= 2200.0 or temp_c <= 5.0:
        return "alpine"
    if elev_m >= 1200.0:
        return "highland"
    if precip_mm < 180.0:
        return "arid_desert"
    if precip_mm < 420.0:
        return "semi_arid_steppe"
    alat = abs(lat)
    if alat < 12.0 and precip_mm >= 1400.0:
        return "tropical_rainforest"
    if alat < 23.5 and precip_mm >= 700.0:
        return "savanna"
    if 28.0 <= alat <= 44.0 and 420.0 <= precip_mm < 950.0:
        return "mediterranean"
    if precip_mm >= 1100.0:
        return "monsoon_forest"
    return "temperate_grassland"


def _hex_distance(q1: int, r1: int, q2: int, r2: int) -> int:
    return (abs(q1 - q2) + abs(q1 + r1 - q2 - r2) + abs(r1 - r2)) // 2


def _point_to_segment_dist(
    px: float, py: float, ax: float, ay: float, bx: float, by: float
) -> float:
    dx = bx - ax
    dy = by - ay
    len_sq = dx * dx + dy * dy
    if len_sq <= 1e-12:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / len_sq))
    proj_x = ax + t * dx
    proj_y = ay + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def _decode_arcs(topo: dict[str, Any]) -> list[list[tuple[float, float]]]:
    raw_arcs = topo.get("arcs", [])
    transform = topo.get("transform")
    decoded: list[list[tuple[float, float]]] = []

    if transform:
        sx, sy = transform["scale"]
        tx, ty = transform["translate"]
        for raw_arc in raw_arcs:
            x, y = 0, 0
            pts: list[tuple[float, float]] = []
            for dx, dy in raw_arc:
                x += dx
                y += dy
                pts.append((x * sx + tx, y * sy + ty))
            decoded.append(pts)
    else:
        for raw_arc in raw_arcs:
            decoded.append([(float(p[0]), float(p[1])) for p in raw_arc])

    return decoded


def _stitch_ring(arc_indices: list[int], decoded_arcs: list[list[tuple[float, float]]]) -> list[tuple[float, float]]:
    ring: list[tuple[float, float]] = []
    for idx in arc_indices:
        if idx >= 0:
            pts = decoded_arcs[idx]
        else:
            pts = list(reversed(decoded_arcs[~idx]))
        if not pts:
            continue
        if ring and ring[-1] == pts[0]:
            ring.extend(pts[1:])
        else:
            ring.extend(pts)
    if len(ring) >= 3 and ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def _geometry_to_shapely(geom_obj: dict[str, Any], decoded_arcs: list[list[tuple[float, float]]]) -> BaseGeometry | None:
    gtype = geom_obj.get("type")
    arcs_spec = geom_obj.get("arcs")
    if not arcs_spec:
        return None

    if gtype == "Polygon":
        exterior = _stitch_ring(arcs_spec[0], decoded_arcs)
        if len(exterior) < 4:
            return None
        holes = [
            ring for ring in (_stitch_ring(r, decoded_arcs) for r in arcs_spec[1:]) if len(ring) >= 4
        ]
        geom: BaseGeometry = Polygon(exterior, holes)
    elif gtype == "MultiPolygon":
        polys: list[Polygon] = []
        for poly_rings in arcs_spec:
            if not poly_rings:
                continue
            exterior = _stitch_ring(poly_rings[0], decoded_arcs)
            if len(exterior) < 4:
                continue
            holes = [
                ring for ring in (_stitch_ring(r, decoded_arcs) for r in poly_rings[1:]) if len(ring) >= 4
            ]
            p = Polygon(exterior, holes)
            if not p.is_valid:
                p = make_valid(p)
            if isinstance(p, Polygon) and not p.is_empty:
                polys.append(p)
            elif isinstance(p, MultiPolygon):
                polys.extend(sub for sub in p.geoms if not sub.is_empty)
        if not polys:
            return None
        geom = MultiPolygon(polys)
    else:
        return None

    if not geom.is_valid:
        geom = make_valid(geom)
    return None if geom.is_empty else geom


def _resolve_feature_iso3(
    geom_obj: dict[str, Any],
    iso_num_to_iso3: dict[str, str],
    name_to_iso3: dict[str, str],
) -> tuple[str | None, bool]:
    """Return (iso3_or_None, is_excluded)."""
    raw_id_val = geom_obj.get("id")
    raw_id = str(raw_id_val).strip() if raw_id_val is not None else ""
    norm_id = raw_id.zfill(3) if raw_id.isdigit() else raw_id
    props = geom_obj.get("properties") or {}
    raw_name = str(props.get("name") or "").strip()

    if raw_name in EXCLUDED_TERRITORIES or raw_id in EXCLUDED_TERRITORIES or norm_id in EXCLUDED_TERRITORIES:
        return None, True

    for key in (norm_id, raw_id, raw_name):
        if key and key in TERRITORIAL_MERGES:
            return TERRITORIAL_MERGES[key], False

    if norm_id in iso_num_to_iso3:
        return iso_num_to_iso3[norm_id], False
    if raw_name.lower() in name_to_iso3:
        return name_to_iso3[raw_name.lower()], False
    return None, False


def _sanitize_indicator_value(code: str, val: float) -> float:
    if code in _BOUNDED_0_100:
        return max(0.0, min(100.0, val))
    if code == "ER.H2O.FWST.ZS":
        return max(0.0, min(5000.0, val))
    if code in ("FP.CPI.TOTL.ZG", "NE.TRD.GNFS.ZS"):
        return max(0.0, min(1000.0, val))
    if code in ("NY.GDP.MKTP.CD", "NY.GDP.PCAP.CD", "SP.POP.TOTL"):
        return max(1.0, val)
    return val


def _extract_country_indicators(
    world_bank: dict[str, tuple[Any, str]],
) -> dict[str, dict[str, dict[str, Any]]]:
    """Parse World Bank bulk payloads and impute missing country indicators by doctrine/global median."""
    raw_obs: dict[str, dict[str, tuple[float, int, str]]] = {iso: {} for iso in COUNTRIES}

    for code in WB_INDICATORS:
        payload, status_tag = world_bank[code]
        records = payload[1] if isinstance(payload, list) and len(payload) >= 2 and isinstance(payload[1], list) else []
        for rec in records:
            iso3 = str(rec.get("countryiso3code") or "").strip().upper()
            if iso3 not in COUNTRIES:
                continue
            val = rec.get("value")
            if val is None:
                continue
            try:
                fval = float(val)
                year = int(str(rec.get("date") or "0")[:4])
            except (TypeError, ValueError):
                continue
            if not math.isfinite(fval):
                continue
            prev = raw_obs[iso3].get(code)
            if prev is None or year > prev[1]:
                raw_obs[iso3][code] = (_sanitize_indicator_value(code, fval), year, status_tag)

    result: dict[str, dict[str, dict[str, Any]]] = {iso: {} for iso in COUNTRIES}
    for code in WB_INDICATORS:
        doctrine_vals: dict[str, list[float]] = {}
        global_vals: list[float] = []
        max_year = 2024
        for iso3, meta in COUNTRIES.items():
            hit = raw_obs[iso3].get(code)
            if hit is not None:
                v, yr, _ = hit
                doctrine_vals.setdefault(meta.doctrine_id, []).append(v)
                global_vals.append(v)
                if yr > max_year:
                    max_year = yr

        global_med = (
            statistics.median(global_vals)
            if global_vals
            else _INDICATOR_FALLBACK_DEFAULTS[code]
        )

        for iso3, meta in COUNTRIES.items():
            hit = raw_obs[iso3].get(code)
            if hit is not None:
                val, yr, tag = hit
                result[iso3][code] = {
                    "value": round(val, 4),
                    "obs_year": yr,
                    "imputed": False,
                    "source_tag": tag,
                }
            else:
                dvals = doctrine_vals.get(meta.doctrine_id)
                imp_val = statistics.median(dvals) if dvals else global_med
                imp_val = _sanitize_indicator_value(code, imp_val)
                result[iso3][code] = {
                    "value": round(imp_val, 4),
                    "obs_year": max_year,
                    "imputed": True,
                    "source_tag": "IMPUTED",
                }

    return result


def _estimate_climate_and_resources(
    lat: float,
    lon: float,
    elev_m: float,
    river_rank: int,
    water: bool,
    arable_pct: float,
    elec_pct: float,
    urban_pct: float,
    net_pct: float,
) -> tuple[float, float, float, float, str, float, float]:
    """Return (temp_c, precip_mm, solar_kw, wind_ms, biome, agri_score, infra_score)."""
    alat = abs(lat)
    temp_c = round(28.5 - 0.52 * alat - 0.0065 * max(0.0, elev_m), 1)
    if water:
        solar_kw = round(max(2.2, 6.4 - 0.06 * alat), 2)
        wind_ms = round(6.5 + 0.05 * alat, 2)
        return temp_c, 0.0, solar_kw, wind_ms, "ocean", 0.0, 0.0

    # Deterministic macro-climatic precipitation proxy worldwide
    itcz = 1750.0 * math.exp(-((lat - 1.0) / 10.5) ** 2)
    is_sahara_arabia = 16.0 <= lat <= 32.0 and -18.0 <= lon <= 62.0
    is_sw_na = 22.0 <= lat <= 34.0 and -118.0 <= lon <= -102.0
    is_south_arid = -30.0 <= lat <= -16.0 and ((-72.0 <= lon <= -68.0) or (11.5 <= lon <= 19.5) or (114.0 <= lon <= 140.0))
    subtropical_dry = 0.25 if (is_sahara_arabia or is_sw_na or is_south_arid) else 1.0
    monsoon = 1050.0 * max(0.0, math.sin(math.radians(max(0.0, min(90.0, (lon - 65.0) * 1.4))))) * math.exp(-((lat - 12.0) / 18.0) ** 2)
    midlat = 620.0 * math.exp(-((alat - 46.0) / 12.0) ** 2)
    river_moisture = 140.0 * river_rank
    precip_mm = max(20.0, (180.0 + itcz + monsoon + midlat) * subtropical_dry + river_moisture)

    biome = classify_biome(lat, elev_m, temp_c, precip_mm)

    cloud_penalty = min(0.32, precip_mm / 5000.0)
    solar_kw = round(max(2.4, (6.9 - 0.055 * alat) * (1.0 - cloud_penalty) + min(0.6, elev_m / 4000.0)), 2)
    wind_ms = round(max(2.2, 3.8 + 0.04 * alat + min(3.0, elev_m / 900.0)), 2)

    biome_agri = _BIOMES_META[biome]["agri_mod"]
    agri_raw = (biome_agri * 55.0) + min(25.0, arable_pct * 0.6) + min(20.0, river_rank * 7.5)
    agri_score = round(max(2.0, min(100.0, agri_raw)), 1)

    infra_raw = (elec_pct * 0.42) + (urban_pct * 0.28) + (net_pct * 0.25) + min(8.0, river_rank * 2.0)
    infra_score = round(max(5.0, min(100.0, infra_raw)), 1)

    return temp_c, precip_mm, solar_kw, wind_ms, biome, agri_score, infra_score


def build_world_artifacts(
    output_dir: Path,
    cache_dir: Path,
    use_live: bool = True,
    radius_km: float = 72.0,
) -> dict[str, Any]:
    """Build all 5 baseline global JSON artifacts and write them to output_dir."""
    output_dir = Path(output_dir)
    cache_dir = Path(cache_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    bundle = fetch_baseline_bundle(cache_dir=cache_dir, use_live=use_live, hex_coords=None)
    sources_log: list[dict[str, Any]] = bundle["sources_log"]

    # 1. Decode TopoJSON geometries and map to playable ISO3 codes
    decoded_arcs = _decode_arcs(bundle["world_atlas"])
    iso_num_to_iso3 = {meta.iso_num: iso3 for iso3, meta in COUNTRIES.items()}
    name_to_iso3 = {meta.name.lower(): iso3 for iso3, meta in COUNTRIES.items()}

    country_geoms_raw: dict[str, list[BaseGeometry]] = {}
    out_of_theatre_geoms: list[BaseGeometry] = []
    geometries = (
        bundle["world_atlas"]
        .get("objects", {})
        .get("countries", {})
        .get("geometries", [])
    )
    for g_obj in geometries:
        iso3, is_excluded = _resolve_feature_iso3(g_obj, iso_num_to_iso3, name_to_iso3)
        if is_excluded:
            continue
        geom = _geometry_to_shapely(g_obj, decoded_arcs)
        if geom is None:
            continue
        if iso3 is not None:
            country_geoms_raw.setdefault(iso3, []).append(geom)
        else:
            out_of_theatre_geoms.append(geom)

    # Flatten polygons for fast STRtree spatial lookup
    poly_list: list[BaseGeometry] = []
    poly_owners: list[str | None] = []  # str for playable, None for out-of-theatre land
    for iso3, geoms in country_geoms_raw.items():
        for g in geoms:
            poly_list.append(g)
            poly_owners.append(iso3)
    for g in out_of_theatre_geoms:
        poly_list.append(g)
        poly_owners.append(None)

    poly_tree = STRtree(poly_list) if poly_list else None
    prepared_polys = [prep(g) for g in poly_list]

    # 2. Generate Equal Earth hex grid and assign polygon ownership
    raw_hexes = generate_hex_grid(
        lat_min=BOUNDS["lat_min"],
        lat_max=BOUNDS["lat_max"],
        lon_min=BOUNDS["lon_min"],
        lon_max=BOUNDS["lon_max"],
        radius_km=radius_km,
        lon0=LON0,
    )
    qr_to_hex: dict[tuple[int, int], dict[str, Any]] = {}
    owned_counts: Counter[str] = Counter()

    pts = [Point(h["lon"], h["lat"]) for h in raw_hexes]
    hex_poly_hits: dict[int, list[int]] = {}
    if poly_tree is not None and pts:
        h_indices, p_indices = poly_tree.query(pts)
        for h_idx, p_idx in zip(h_indices.tolist(), p_indices.tolist()):
            if prepared_polys[p_idx].intersects(pts[h_idx]):
                hex_poly_hits.setdefault(h_idx, []).append(p_idx)

    for idx, h in enumerate(raw_hexes):
        owner: str | None = None
        is_land = False
        for p_idx in hex_poly_hits.get(idx, ()):
            cand_owner = poly_owners[p_idx]
            is_land = True
            if cand_owner is not None:
                owner = cand_owner
                break
        h["owner_iso3"] = owner
        h["original_iso3"] = owner
        h["water"] = not is_land
        qr_to_hex[(h["q"], h["r"])] = h
        if owner is not None:
            owned_counts[owner] += 1

    # 3. Micro-state anchor guarantee (>= 1 owned land hex for all 90 nations)
    for iso3, meta in COUNTRIES.items():
        if owned_counts[iso3] > 0:
            continue
        cx, cy = equal_earth_km(meta.cap_lat, meta.cap_lon, lon0=LON0)
        ranked = sorted(
            raw_hexes,
            key=lambda hx: math.hypot(hx["x_km"] - cx, hx["y_km"] - cy),
        )
        chosen: dict[str, Any] | None = None
        # Pass 1: unassigned hex within 120 km
        for hx in ranked:
            if math.hypot(hx["x_km"] - cx, hx["y_km"] - cy) > 120.0:
                break
            if hx["owner_iso3"] is None:
                chosen = hx
                break
        # Pass 2: donor country with >= 2 hexes within 120 km
        if chosen is None:
            for hx in ranked:
                if math.hypot(hx["x_km"] - cx, hx["y_km"] - cy) > 120.0:
                    break
                cur = hx["owner_iso3"]
                if cur is not None and owned_counts[cur] >= 2:
                    owned_counts[cur] -= 1
                    chosen = hx
                    break
        # Pass 3: globally closest unassigned hex
        if chosen is None:
            for hx in ranked:
                if hx["owner_iso3"] is None:
                    chosen = hx
                    break
        # Pass 4: globally closest donor with >= 2 hexes
        if chosen is None:
            for hx in ranked:
                cur = hx["owner_iso3"]
                if cur is not None and owned_counts[cur] >= 2:
                    owned_counts[cur] -= 1
                    chosen = hx
                    break
        if chosen is not None:
            chosen["owner_iso3"] = iso3
            chosen["original_iso3"] = iso3
            chosen["water"] = False
            owned_counts[iso3] += 1

    # 4. Determine retained hexes (all owned land + 2-ring buffer + chokepoints + sea-lane corridors)
    keep_keys: set[tuple[int, int]] = set()
    owned_by_country: dict[str, list[dict[str, Any]]] = {iso3: [] for iso3 in COUNTRIES}

    for h in raw_hexes:
        owner = h["owner_iso3"]
        if owner is not None and not h["water"]:
            owned_by_country[owner].append(h)
            q0, r0 = h["q"], h["r"]
            for dq in range(-2, 3):
                for dr in range(max(-2, -dq - 2), min(2, -dq + 2) + 1):
                    key = (q0 + dq, r0 + dr)
                    if key in qr_to_hex:
                        keep_keys.add(key)

    chokepoint_xy: dict[str, tuple[float, float]] = {}
    chokepoint_nearest_qr: dict[str, tuple[int, int]] = {}
    for cp in CHOKEPOINTS:
        cpx, cpy = equal_earth_km(cp["lat"], cp["lon"], lon0=LON0)
        chokepoint_xy[cp["name"]] = (cpx, cpy)
        best_hx = min(
            raw_hexes,
            key=lambda hx: (
                0 if (hx["water"] and math.hypot(hx["x_km"] - cpx, hx["y_km"] - cpy) <= 130.0) else 1,
                math.hypot(hx["x_km"] - cpx, hx["y_km"] - cpy),
            ),
        )
        chokepoint_nearest_qr[cp["name"]] = (best_hx["q"], best_hx["r"])
        for dq in range(-1, 2):
            for dr in range(max(-1, -dq - 1), min(1, -dq + 1) + 1):
                key = (best_hx["q"] + dq, best_hx["r"] + dr)
                if key in qr_to_hex:
                    keep_keys.add(key)

    corridor_radius = 1.65 * radius_km
    lane_endpoints: list[tuple[str, str, dict[str, Any], dict[str, Any], str, float]] = []

    for iso_a, iso_b, cp_tag in SEA_LANES:
        hexes_a = owned_by_country[iso_a]
        hexes_b = owned_by_country[iso_b]
        if cp_tag != "OpenSea" and cp_tag in chokepoint_xy:
            tx, ty = chokepoint_xy[cp_tag]
            ha = min(hexes_a, key=lambda h: math.hypot(h["x_km"] - tx, h["y_km"] - ty))
            hb = min(hexes_b, key=lambda h: math.hypot(h["x_km"] - tx, h["y_km"] - ty))
            segments = [
                (ha["x_km"], ha["y_km"], tx, ty),
                (tx, ty, hb["x_km"], hb["y_km"]),
            ]
            dist_km = math.hypot(tx - ha["x_km"], ty - ha["y_km"]) + math.hypot(hb["x_km"] - tx, hb["y_km"] - ty)
        else:
            bx_cap, by_cap = equal_earth_km(COUNTRIES[iso_b].cap_lat, COUNTRIES[iso_b].cap_lon, lon0=LON0)
            ha = min(hexes_a, key=lambda h: math.hypot(h["x_km"] - bx_cap, h["y_km"] - by_cap))
            hb = min(hexes_b, key=lambda h: math.hypot(h["x_km"] - ha["x_km"], h["y_km"] - ha["y_km"]))
            segments = [(ha["x_km"], ha["y_km"], hb["x_km"], hb["y_km"])]
            dist_km = math.hypot(hb["x_km"] - ha["x_km"], hb["y_km"] - ha["y_km"])

        lane_endpoints.append((iso_a, iso_b, ha, hb, cp_tag, round(dist_km, 1)))

        w_km = math.sqrt(3.0) * radius_km
        h_km = 1.5 * radius_km
        for ax, ay, bx, by in segments:
            seg_xmin = min(ax, bx) - corridor_radius
            seg_xmax = max(ax, bx) + corridor_radius
            seg_ymin = min(ay, by) - corridor_radius
            seg_ymax = max(ay, by) + corridor_radius
            r_lo = math.floor(seg_ymin / h_km) - 1
            r_hi = math.ceil(seg_ymax / h_km) + 1
            for rr in range(r_lo, r_hi + 1):
                q_off = rr / 2.0
                q_lo = math.floor(seg_xmin / w_km - q_off) - 1
                q_hi = math.ceil(seg_xmax / w_km - q_off) + 1
                for qq in range(q_lo, q_hi + 1):
                    h = qr_to_hex.get((qq, rr))
                    if h is not None and (qq, rr) not in keep_keys:
                        if _point_to_segment_dist(h["x_km"], h["y_km"], ax, ay, bx, by) <= corridor_radius:
                            keep_keys.add((qq, rr))

    # 5. Materialize compact, deterministically sorted hex list with integer IDs 0..N-1
    kept_hexes = sorted(
        (qr_to_hex[k] for k in keep_keys),
        key=lambda h: (h["r"], h["q"]),
    )
    qr_to_id: dict[tuple[int, int], int] = {}
    for idx, h in enumerate(kept_hexes):
        h["id"] = idx
        qr_to_id[(h["q"], h["r"])] = idx

    # 6. Elevation lookup for land hexes (Open-Meteo chunks if live or matching pre-cached; deterministic fallback otherwise)
    land_indices = [idx for idx, h in enumerate(kept_hexes) if not h["water"]]
    elev_prefix = f"elev_{len(land_indices)}_r{int(round(radius_km))}"
    has_elev_cache = (cache_dir / f"{elev_prefix}_chunk_0000.json").exists()
    if use_live or has_elev_cache:
        land_coords = [(kept_hexes[idx]["lat"], kept_hexes[idx]["lon"]) for idx in land_indices]
        land_elevations = fetch_elevation_chunks(
            land_coords,
            cache_dir=cache_dir,
            sources_log=sources_log,
            use_live=use_live,
            cache_prefix=elev_prefix,
        )
        elevations = [0.0] * len(kept_hexes)
        for idx, elev_val in zip(land_indices, land_elevations):
            elevations[idx] = elev_val
    else:
        elevations = []
        for h in kept_hexes:
            if h["water"]:
                elevations.append(0.0)
            else:
                # Deterministic highland/basin terrain proxy when running offline unit fixtures
                base = 180.0 + 380.0 * abs(math.sin(math.radians(h["lat"] * 2.3 + h["lon"] * 1.1)))
                elevations.append(round(base, 1))
        derived_bytes = json.dumps({"mode": "derived_terrain_fallback", "count": len(elevations)}).encode("utf-8")
        sources_log.append(
            {
                "id": "elevation_derived_fallback",
                "url": "https://api.open-meteo.com/v1/elevation",
                "fetched_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
                "http_status": 200,
                "record_count": len(elevations),
                "sha256": hashlib.sha256(derived_bytes).hexdigest(),
                "status_tag": "DERIVED",
            }
        )

    # 7. River intersections via STRtree
    river_geoms: list[BaseGeometry] = []
    river_ranks: list[int] = []
    deg_buffer = max(0.25, radius_km / 111.0 * 0.75)
    for feat in bundle["rivers"].get("features", []):
        geom_dict = feat.get("geometry")
        if not geom_dict:
            continue
        r_geom = shape(geom_dict)
        if r_geom.is_empty:
            continue
        props = feat.get("properties") or {}
        s_rank = props.get("scalerank", 3)
        try:
            rank = max(1, min(4, 5 - int(s_rank)))
        except (TypeError, ValueError):
            rank = 1
        river_geoms.append(r_geom.buffer(deg_buffer))
        river_ranks.append(rank)

    river_tree = STRtree(river_geoms) if river_geoms else None

    # 8. Extract & impute World Bank country indicators
    country_indicators = _extract_country_indicators(bundle["world_bank"])

    # 9. Populate hex attributes (elevation, river_rank, climate, biome, agri, infra)
    country_river_ranks: dict[str, list[int]] = {iso3: [] for iso3 in COUNTRIES}
    for idx, h in enumerate(kept_hexes):
        elev_m = round(0.0 if h["water"] else max(0.0, elevations[idx]), 1)
        r_rank = 0
        if not h["water"] and river_tree is not None:
            pt = Point(h["lon"], h["lat"])
            hits = river_tree.query(pt, predicate="intersects")
            if len(hits) > 0:
                r_rank = max(river_ranks[int(i)] for i in hits)

        owner = h["owner_iso3"]
        if owner is not None:
            country_river_ranks[owner].append(r_rank)
            inds = country_indicators[owner]
            arable_pct = inds["AG.LND.ARBL.ZS"]["value"]
            elec_pct = inds["EG.ELC.ACCS.ZS"]["value"]
            urban_pct = inds["SP.URB.TOTL.IN.ZS"]["value"]
            net_pct = inds["IT.NET.USER.ZS"]["value"]
        else:
            arable_pct, elec_pct, urban_pct, net_pct = 10.0, 75.0, 50.0, 50.0

        temp_c, _precip_mm, solar_kw, wind_ms, biome, agri_score, infra_score = (
            _estimate_climate_and_resources(
                lat=h["lat"],
                lon=h["lon"],
                elev_m=elev_m,
                river_rank=r_rank,
                water=h["water"],
                arable_pct=arable_pct,
                elec_pct=elec_pct,
                urban_pct=urban_pct,
                net_pct=net_pct,
            )
        )
        h["elev_m"] = elev_m
        h["river_rank"] = r_rank
        h["biome"] = biome
        h["solar_kw"] = solar_kw
        h["wind_ms"] = wind_ms
        h["temp_c"] = temp_c
        h["agri_score"] = agri_score
        h["infra_score"] = infra_score
        h["city_id"] = None
        h["strategic_tag"] = None

    # Mark chokepoints with resolved hex_id and strategic_tag
    resolved_chokepoints: list[dict[str, Any]] = []
    for cp in CHOKEPOINTS:
        cp_copy = dict(cp)
        cp_hex_id = qr_to_id[chokepoint_nearest_qr[cp["name"]]]
        cp_copy["hex_id"] = cp_hex_id
        resolved_chokepoints.append(cp_copy)
        if kept_hexes[cp_hex_id]["strategic_tag"] is None:
            kept_hexes[cp_hex_id]["strategic_tag"] = f"chokepoint:{cp['name']}"

    # 10. Build sea_lanes with resolved integer hex IDs
    sea_lanes_out: list[dict[str, Any]] = []
    for iso_a, iso_b, ha, hb, cp_tag, dist_km in lane_endpoints:
        sea_lanes_out.append(
            {
                "from_iso3": iso_a,
                "to_iso3": iso_b,
                "from_hex": ha["id"],
                "to_hex": hb["id"],
                "chokepoint": None if cp_tag == "OpenSea" else cp_tag,
                "distance_km": dist_km,
            }
        )

    # 11. Build cities (capitals + regional hubs + Natural Earth enrichment)
    _ne_place_iso_aliases: dict[str, str] = {
        "PSX": "PSE",
        "PALESTINE": "PSE",
        "WEST BANK": "PSE",
        "GAZA": "PSE",
        "SAH": "MAR",
        "ESH": "MAR",
        "WESTERN SAHARA": "MAR",
        "SOL": "SOM",
        "SML": "SOM",
        "NCY": "CYP",
        "CYN": "CYP",
        "NORTHERN CYPRUS": "CYP",
        "SDS": "SSD",
        "SOUTH SUDAN": "SSD",
        "ISRAEL": "ISR",
        "CONGO (KINSHASA)": "COD",
        "CONGO (BRAZZAVILLE)": "COG",
        "IVORY COAST": "CIV",
        "CÔTE D'IVOIRE": "CIV",
        "SWAZILAND": "SWZ",
        "CAPE VERDE": "CPV",
        "BURMA": "MMR",
        "TURKEY": "TUR",
        "TÜRKIYE": "TUR",
        "KOS": "XKX",
        "KOSOVO": "XKX",
        "CZECH REPUBLIC": "CZE",
        "MACEDONIA": "MKD",
        "UNITED STATES OF AMERICA": "USA",
        "UNITED STATES": "USA",
        "RUSSIAN FEDERATION": "RUS",
        "RUSSIA": "RUS",
        "KOREA, REP.": "KOR",
        "SOUTH KOREA": "KOR",
        "KOREA, DEM. PEOPLE'S REP.": "PRK",
        "NORTH KOREA": "PRK",
        "VIET NAM": "VNM",
        "EAST TIMOR": "TLS",
        "DOMINICAN REP.": "DOM",
        "THE BAHAMAS": "BHS",
        "ST. KITTS AND NEVIS": "KNA",
        "ST. VINCENT AND THE GRENADINES": "VCT",
        "ANTIGUA AND BARBUDA": "ATG",
        "SOLOMON IS.": "SLB",
        "MARSHALL IS.": "MHL",
    }
    _merges_lower = {k.lower(): v for k, v in TERRITORIAL_MERGES.items()}
    _excluded_lower = {x.lower() for x in EXCLUDED_TERRITORIES}

    def _resolve_place_iso3(props: dict[str, Any]) -> str | None:
        adm0_a3 = str(props.get("adm0_a3") or "").strip()
        adm0name = str(props.get("adm0name") or "").strip()
        sov_a3 = str(props.get("sov_a3") or "").strip()

        if adm0name.lower() in _excluded_lower or adm0_a3.lower() in _excluded_lower:
            return None

        for val in (adm0_a3, adm0name):
            if val and val.lower() in _merges_lower:
                return _merges_lower[val.lower()]
        if adm0_a3:
            u = adm0_a3.upper()
            if u in COUNTRIES:
                return u
            if u in _ne_place_iso_aliases:
                return _ne_place_iso_aliases[u]
        if adm0name:
            if adm0name.upper() in _ne_place_iso_aliases:
                return _ne_place_iso_aliases[adm0name.upper()]
            if adm0name.lower() in name_to_iso3:
                return name_to_iso3[adm0name.lower()]
        # If adm0 metadata explicitly names a non-90 country (e.g. MNE, ITA, JPN), skip
        if adm0_a3 or adm0name:
            return None

        if sov_a3:
            if sov_a3.lower() in _merges_lower:
                return _merges_lower[sov_a3.lower()]
            su = sov_a3.upper()
            if su in COUNTRIES:
                return su
            if su in _ne_place_iso_aliases:
                return _ne_place_iso_aliases[su]
        return None

    places_features = bundle["places"].get("features", [])
    places_index: list[tuple[str, str, float, float, float, str | None]] = []
    for feat in places_features:
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if len(coords) < 2:
            continue
        props = feat.get("properties") or {}
        pname = str(props.get("name") or "").strip()
        if not pname:
            continue
        pname_ascii = str(props.get("nameascii") or pname).strip()
        pop_val = props.get("pop_max") or props.get("pop_min") or 250_000
        try:
            pop_f = max(10_000.0, float(pop_val))
        except (TypeError, ValueError):
            pop_f = 250_000.0
        place_iso = _resolve_place_iso3(props)
        places_index.append((pname, pname_ascii, float(coords[1]), float(coords[0]), pop_f, place_iso))

    cities_out: list[dict[str, Any]] = []
    seen_city_keys: set[tuple[str, str]] = set()
    places_tag = bundle["places_tag"]

    def _find_place_match(
        cname: str,
        clat: float,
        clon: float,
        iso3: str,
        sibling_names: set[str],
    ) -> tuple[float, str] | None:
        norm = cname.lower()
        # Pass 1: exact normalized name match within 2.5 deg (prevents homonym collisions e.g. Tripoli LBY vs LBN)
        exact_hits: list[tuple[int, float, float]] = []
        for pname, pname_ascii, plat, plon, ppop, p_iso in places_index:
            if pname.lower() == norm or pname_ascii.lower() == norm:
                dist = math.hypot(plat - clat, plon - clon)
                if dist <= 2.5:
                    iso_mismatch = 0 if (p_iso is None or p_iso == iso3) else 1
                    exact_hits.append((iso_mismatch, dist, ppop))
        if exact_hits:
            exact_hits.sort(key=lambda item: (item[0], item[1]))
            return exact_hits[0][2], places_tag

        # Pass 2: tight proximity (< 0.35 deg) only if place ISO matches iso3 (when present)
        # and place does not already name a sibling canonical city/hub in the same country
        other_siblings = sibling_names - {norm}
        prox_hits: list[tuple[float, float]] = []
        for pname, pname_ascii, plat, plon, ppop, p_iso in places_index:
            if p_iso is not None and p_iso != iso3:
                continue
            if pname.lower() in other_siblings or pname_ascii.lower() in other_siblings:
                continue
            dist = math.hypot(plat - clat, plon - clon)
            if dist < 0.35:
                prox_hits.append((dist, ppop))
        if prox_hits:
            prox_hits.sort(key=lambda item: item[0])
            return prox_hits[0][1], places_tag
        return None

    for iso3, meta in COUNTRIES.items():
        c_hexes = [h for h in kept_hexes if h["owner_iso3"] == iso3 and not h["water"]]
        total_country_pop = country_indicators[iso3]["SP.POP.TOTL"]["value"]

        # Ensure canonical capital + all defined regional hubs (Laayoune/Dakhla, Hargeisa/Garowe, etc.)
        hub_entries: list[tuple[str, float, float, bool]] = [
            (meta.capital, meta.cap_lat, meta.cap_lon, True)
        ]
        for h_name, h_lat, h_lon in meta.hubs:
            if h_name.lower() != meta.capital.lower():
                hub_entries.append((h_name, h_lat, h_lon, False))
        sibling_names = {entry[0].lower() for entry in hub_entries}

        for cname, clat, clon, is_cap in hub_entries:
            key = (iso3, cname.lower())
            if key in seen_city_keys:
                continue
            seen_city_keys.add(key)

            cx, cy = equal_earth_km(clat, clon, lon0=LON0)
            target_hex = min(c_hexes, key=lambda h: math.hypot(h["x_km"] - cx, h["y_km"] - cy))

            matched = _find_place_match(cname, clat, clon, iso3, sibling_names)
            if matched is not None:
                c_pop, src_tag = matched
            else:
                c_pop = round(max(25_000.0, total_country_pop * (0.14 if is_cap else 0.05)), 0)
                src_tag = "CURATED"

            cid = f"{iso3}_{len(cities_out) + 1:03d}"
            cities_out.append(
                {
                    "id": cid,
                    "name": cname,
                    "country_iso3": iso3,
                    "lat": round(clat, 4),
                    "lon": round(clon, 4),
                    "pop": round(c_pop, 0),
                    "is_capital": is_cap,
                    "hex_id": target_hex["id"],
                    "source_tag": src_tag,
                }
            )
            if target_hex["city_id"] is None or is_cap:
                target_hex["city_id"] = cid
                target_hex["strategic_tag"] = "capital" if is_cap else "hub"

    # Also attach top Natural Earth populated places inside their sovereign's playable hexes (up to 2 extra per country)
    land_hexes_by_iso: dict[str, list[dict[str, Any]]] = {}
    for h in kept_hexes:
        owner = h["owner_iso3"]
        if owner is not None and not h["water"]:
            land_hexes_by_iso.setdefault(owner, []).append(h)

    extra_per_country: Counter[str] = Counter()
    for pname, pname_ascii, plat, plon, ppop, p_iso in sorted(places_index, key=lambda r: r[4], reverse=True):
        if not (BOUNDS["lat_min"] <= plat <= BOUNDS["lat_max"] and BOUNDS["lon_min"] <= plon <= BOUNDS["lon_max"]):
            continue
        if p_iso is None or p_iso not in COUNTRIES:
            continue
        iso3 = p_iso
        if extra_per_country[iso3] >= 2:
            continue
        c_land_hexes = land_hexes_by_iso.get(iso3)
        if not c_land_hexes:
            continue
        px, py = equal_earth_km(plat, plon, lon0=LON0)
        nearest = min(c_land_hexes, key=lambda h: math.hypot(h["x_km"] - px, h["y_km"] - py))
        if math.hypot(nearest["x_km"] - px, nearest["y_km"] - py) > radius_km * 1.4:
            continue
        if (iso3, pname.lower()) in seen_city_keys or (iso3, pname_ascii.lower()) in seen_city_keys:
            continue
        # Skip if within ~35 km (0.35 deg) of ANY already-placed city globally (prevents cross-border dupes)
        too_close = any(
            math.hypot(c["lat"] - plat, c["lon"] - plon) < 0.35
            for c in cities_out
        )
        if too_close:
            continue
        seen_city_keys.add((iso3, pname.lower()))
        extra_per_country[iso3] += 1
        cid = f"{iso3}_{len(cities_out) + 1:03d}"
        cities_out.append(
            {
                "id": cid,
                "name": pname,
                "country_iso3": iso3,
                "lat": round(plat, 4),
                "lon": round(plon, 4),
                "pop": round(ppop, 0),
                "is_capital": False,
                "hex_id": nearest["id"],
                "source_tag": places_tag,
            }
        )
        if nearest["city_id"] is None:
            nearest["city_id"] = cid
            if nearest["strategic_tag"] is None:
                nearest["strategic_tag"] = "hub"

    # 12. Build countries.json payload
    generated_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    countries_out: dict[str, dict[str, Any]] = {}
    for iso3, meta in COUNTRIES.items():
        inds = country_indicators[iso3]
        total_pop = inds["SP.POP.TOTL"]["value"]
        total_gdp = inds["NY.GDP.MKTP.CD"]["value"]
        gdp_pc = inds["NY.GDP.PCAP.CD"]["value"]
        elec = inds["EG.ELC.ACCS.ZS"]["value"]
        lit = inds["SE.ADT.LITR.ZS"]["value"]
        net = inds["IT.NET.USER.ZS"]["value"]
        water_stress = inds["ER.H2O.FWST.ZS"]["value"]
        ranks = country_river_ranks[iso3]
        avg_river = sum(ranks) / len(ranks) if ranks else 0.0

        base_power_mw = round(
            max(50.0, (total_pop / 1e6) * (elec / 100.0) * 320.0 + (total_gdp / 1e9) * 18.0),
            1,
        )
        base_water_score = round(
            max(5.0, min(100.0, 100.0 - min(95.0, water_stress * 0.45) + min(20.0, avg_river * 6.0))),
            1,
        )
        base_hdi = round(
            max(
                0.25,
                min(
                    0.96,
                    0.35 * (lit / 100.0)
                    + 0.35 * min(1.0, math.log10(max(400.0, gdp_pc)) / 5.0)
                    + 0.30 * min(1.0, (elec / 100.0) * 0.6 + (net / 100.0) * 0.4),
                ),
            ),
            3,
        )

        countries_out[iso3] = {
            "iso3": meta.iso3,
            "iso_num": meta.iso_num,
            "name": meta.name,
            "ar_name": meta.ar_name,
            "capital": meta.capital,
            "cap_lat": meta.cap_lat,
            "cap_lon": meta.cap_lon,
            "currency": meta.currency,
            "doctrine_id": meta.doctrine_id,
            "region": meta.region,
            "hubs": [list(h) for h in meta.hubs],
            "indicators": inds,
            "hex_count": owned_counts[iso3],
            "total_pop": total_pop,
            "total_gdp": total_gdp,
            "base_power_mw": base_power_mw,
            "base_water_score": base_water_score,
            "base_hdi": base_hdi,
        }

    # 13. Build grid metadata and serialize all 5 canonical JSON artifacts
    qs = [h["q"] for h in kept_hexes]
    rs = [h["r"] for h in kept_hexes]
    hex_world_payload = {
        "grid": {
            "radius_km": radius_km,
            "lon0": LON0,
            "bounds": BOUNDS,
            "cols": (max(qs) - min(qs) + 1) if qs else 0,
            "rows": (max(rs) - min(rs) + 1) if rs else 0,
        },
        "hexes": kept_hexes,
        "sea_lanes": sea_lanes_out,
        "chokepoints": resolved_chokepoints,
    }
    countries_payload = {
        "generated_at": generated_at,
        "countries": countries_out,
        "doctrines": DOCTRINES,
    }
    cities_payload = {"cities": cities_out}
    sources_payload = {"generated_at": generated_at, "entries": sources_log}
    almanac_payload = {
        "methodology": {
            "projection": "Equal Earth (Savric, Patterson & Jenny 2018)",
            "central_meridian_lon0": LON0,
            "hex_radius_km": radius_km,
            "country_count": len(COUNTRIES),
            "territorial_merges": {
                "W. Sahara (732)": "MAR",
                "Somaliland & Puntland": "SOM",
                "N. Cyprus": "CYP",
            },
            "excluded_territories": sorted(EXCLUDED_TERRITORIES),
            "imputation_policy": f"Latest non-null in World Bank mrv=5 -> doctrine_id median -> {len(COUNTRIES)}-nation median",
        },
        "indicators": _INDICATOR_META,
        "biomes": _BIOMES_META,
        "sources": sources_log,
    }

    (output_dir / "hex_world.json").write_text(json.dumps(hex_world_payload, ensure_ascii=False), encoding="utf-8")
    (output_dir / "countries.json").write_text(json.dumps(countries_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (output_dir / "cities.json").write_text(json.dumps(cities_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (output_dir / "almanac.json").write_text(json.dumps(almanac_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (output_dir / "sources.json").write_text(json.dumps(sources_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "hexes": kept_hexes,
        "countries": countries_out,
        "cities": cities_out,
        "sea_lanes": sea_lanes_out,
        "sources": sources_payload,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build global Equal Earth hex world artifacts.")
    parser.add_argument("--output-dir", type=Path, default=Path("data"))
    parser.add_argument("--cache-dir", type=Path, default=Path("data_pipeline/raw_cache"))
    parser.add_argument("--offline", action="store_true", help="Use cached raw files without live HTTP requests.")
    parser.add_argument("--radius-km", type=float, default=72.0)
    args = parser.parse_args()

    result = build_world_artifacts(
        output_dir=args.output_dir,
        cache_dir=args.cache_dir,
        use_live=not args.offline,
        radius_km=args.radius_km,
    )
    print(
        f"Built {len(result['hexes'])} hexes across {len(result['countries'])} countries, "
        f"{len(result['cities'])} cities, {len(result['sea_lanes'])} sea lanes -> {args.output_dir}"
    )


if __name__ == "__main__":
    main()
