"""TDD tests for Task 2: spatial hex world builder, merges, microstates, and provenance."""

import json
import re
from pathlib import Path

from data_pipeline.countries_catalog import COUNTRIES
from data_pipeline.fetch_sources import WB_INDICATORS
from data_pipeline.build_world import build_world_artifacts, classify_biome


def _box_ring_coords(lat_min: float, lat_max: float, lon_min: float, lon_max: float) -> list[list[float]]:
    return [
        [lon_min, lat_min],
        [lon_max, lat_min],
        [lon_max, lat_max],
        [lon_min, lat_max],
        [lon_min, lat_min],
    ]


def _make_synthetic_cache(cache_dir: Path, include_microstate_polygons: bool = False) -> Path:
    cache_dir.mkdir(parents=True, exist_ok=True)

    # Build TopoJSON with transform & delta-encoded arcs to exercise arc/delta decoding
    scale = [0.001, 0.001]
    translate = [-30.0, -40.0]

    def encode_arc(coords: list[list[float]]) -> list[list[int]]:
        pts: list[list[int]] = []
        px, py = 0, 0
        for lon, lat in coords:
            qx = round((lon - translate[0]) / scale[0])
            qy = round((lat - translate[1]) / scale[1])
            pts.append([qx - px, qy - py])
            px, py = qx, qy
        return pts

    polygons_spec: list[tuple[str | None, str, float, float, float, float]] = [
        ("504", "Morocco", 31.0, 35.8, -8.5, -2.0),
        ("732", "W. Sahara", 21.5, 27.6, -17.0, -9.0),
        ("706", "Somalia", 0.5, 5.5, 42.0, 48.0),
        (None, "Somaliland", 8.0, 11.2, 43.0, 48.5),
        ("196", "Cyprus", 34.5, 35.15, 32.3, 34.1),
        (None, "N. Cyprus", 35.15, 35.7, 32.8, 34.6),
        ("818", "Egypt", 22.0, 31.5, 25.0, 34.5),
        ("682", "Saudi Arabia", 18.0, 30.0, 37.0, 50.0),
        ("356", "India", 10.0, 30.0, 72.0, 86.0),
        ("086", "Br. Indian Ocean Ter.", -8.0, -6.5, 71.5, 73.2),
        ("710", "South Africa", -34.0, -23.0, 18.0, 31.0),
        ("360", "Indonesia", -8.0, 2.0, 96.0, 120.0),
        # Excluded territory polygon inside bounding box
        ("010", "Antarctica", -54.0, -51.0, -58.0, -50.0),
    ]
    if include_microstate_polygons:
        # Deliberately tiny 0.02-deg polygons (unlikely to contain any R=55km hex center)
        polygons_spec.append(("470", "Malta", 35.89, 35.91, 14.50, 14.52))
        polygons_spec.append(("702", "Singapore", 1.34, 1.36, 103.81, 103.83))

    arcs: list[list[list[int]]] = []
    geometries: list[dict] = []
    for idx, (gid, name, lat0, lat1, lon0, lon1) in enumerate(polygons_spec):
        arcs.append(encode_arc(_box_ring_coords(lat0, lat1, lon0, lon1)))
        geom: dict = {
            "type": "Polygon",
            "arcs": [[idx]],
            "properties": {"name": name},
        }
        if gid is not None:
            geom["id"] = gid
        geometries.append(geom)

    topo = {
        "type": "Topology",
        "transform": {"scale": scale, "translate": translate},
        "objects": {
            "countries": {
                "type": "GeometryCollection",
                "geometries": geometries,
            }
        },
        "arcs": arcs,
    }
    (cache_dir / "countries-50m.json").write_text(json.dumps(topo), encoding="utf-8")

    # Rivers GeoJSON (Nile running through Egypt)
    rivers = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Nile", "scalerank": 1},
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[32.5, 22.5], [32.6, 25.5], [31.2, 29.8], [31.1, 31.3]],
                },
            }
        ],
    }
    (cache_dir / "ne_50m_rivers.geojson").write_text(json.dumps(rivers), encoding="utf-8")

    # Populated places GeoJSON
    places = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Cairo", "iso_a2": "EG", "adm0_a3": "EGY", "pop_max": 20000000, "featurecla": "Admin-0 capital"},
                "geometry": {"type": "Point", "coordinates": [31.2357, 30.0444]},
            },
            {
                "type": "Feature",
                "properties": {"name": "Laayoune", "iso_a2": "EH", "adm0_a3": "ESH", "pop_max": 217000, "featurecla": "Populated place"},
                "geometry": {"type": "Point", "coordinates": [-13.2033, 27.1536]},
            },
            {
                "type": "Feature",
                "properties": {"name": "Hargeisa", "iso_a2": "SO", "adm0_a3": "SOM", "pop_max": 1200000, "featurecla": "Admin-1 capital"},
                "geometry": {"type": "Point", "coordinates": [44.0650, 9.5600]},
            },
        ],
    }
    (cache_dir / "ne_50m_populated_places.geojson").write_text(json.dumps(places), encoding="utf-8")

    # World Bank indicators: leave MYS / BHR / MLT / SYC missing on some indicators to verify imputation
    for code in WB_INDICATORS:
        rows = []
        for idx, iso3 in enumerate(sorted(COUNTRIES.keys())):
            # Intentionally omit some countries for specific indicators to exercise imputation
            if code == "EG.ELC.ACCS.ZS" and iso3 in ("MLT", "SYC", "SSD"):
                continue
            if code == "NY.GDP.MKTP.CD" and iso3 in ("SYR", "SOM"):
                continue
            val = 50.0 + (idx % 40)
            if code == "NY.GDP.MKTP.CD":
                val = 1.0e10 + idx * 2.5e9
            elif code == "NY.GDP.PCAP.CD":
                val = 1500.0 + idx * 450.0
            elif code == "SP.POP.TOTL":
                val = 1.2e6 + idx * 9.0e5
            elif code == "FP.CPI.TOTL.ZG":
                val = 4.5 + (idx % 12)
            elif code == "NE.TRD.GNFS.ZS":
                val = 45.0 + (idx % 80)
            elif code == "ER.H2O.FWST.ZS":
                val = 25.0 + (idx % 120)
            rows.append(
                {
                    "indicator": {"id": code, "value": code},
                    "country": {"id": iso3[:2], "value": COUNTRIES[iso3].name},
                    "countryiso3code": iso3,
                    "date": "2023",
                    "value": val,
                }
            )
        payload = [{"page": 1, "pages": 1, "total": len(rows)}, rows]
        (cache_dir / f"wb_{code}.json").write_text(json.dumps(payload), encoding="utf-8")

    return cache_dir


def test_territorial_merges_and_exclusions(tmp_path: Path):
    fixture_cache = _make_synthetic_cache(tmp_path / "cache")
    out_dir = tmp_path / "data"

    out = build_world_artifacts(out_dir, cache_dir=fixture_cache, use_live=False)

    # Exact global sovereign country count
    assert len(out["countries"]) == len(COUNTRIES)
    assert set(out["countries"].keys()) == set(COUNTRIES.keys())

    # No leaked merge aliases or excluded territories anywhere
    forbidden = {"732", "W. Sahara", "Somaliland", "N. Cyprus", "Indian Ocean Ter.", "Br. Indian Ocean Ter.", "ESH", "SML", "NCY"}
    owners = {h["owner_iso3"] for h in out["hexes"] if h["owner_iso3"] is not None}
    originals = {h["original_iso3"] for h in out["hexes"] if h["original_iso3"] is not None}
    assert owners.isdisjoint(forbidden)
    assert originals.isdisjoint(forbidden)

    # Merged territories belong to MAR / SOM / CYP
    mar_hexes = [h for h in out["hexes"] if h["owner_iso3"] == "MAR" and not h["water"]]
    som_hexes = [h for h in out["hexes"] if h["owner_iso3"] == "SOM" and not h["water"]]
    cyp_hexes = [h for h in out["hexes"] if h["owner_iso3"] == "CYP" and not h["water"]]

    assert any(abs(h["lat"] - 24.2) < 1.5 and abs(h["lon"] + 13.0) < 1.5 for h in mar_hexes)
    assert any(abs(h["lat"] - 9.56) < 1.5 and abs(h["lon"] - 44.06) < 1.5 for h in som_hexes)
    assert any(abs(h["lat"] - 35.35) < 1.5 and abs(h["lon"] - 33.5) < 1.5 for h in cyp_hexes)

    # Br. Indian Ocean Ter. excluded from playable ownership
    biot_owned = [
        h for h in out["hexes"]
        if abs(h["lat"] + 7.3) < 1.0 and abs(h["lon"] - 72.4) < 1.0 and h["owner_iso3"] is not None
    ]
    assert biot_owned == []

    # Regional cities surfaced under MAR and SOM
    cities_by_country = {}
    for c in out["cities"]:
        cities_by_country.setdefault(c["country_iso3"], set()).add(c["name"])
    assert {"Laayoune", "Dakhla"}.issubset(cities_by_country["MAR"])
    assert {"Hargeisa", "Garowe", "Mogadishu"}.issubset(cities_by_country["SOM"])


def test_microstate_hex_and_sealane_connectivity(tmp_path: Path):
    fixture_cache = _make_synthetic_cache(tmp_path / "cache", include_microstate_polygons=True)
    out_dir = tmp_path / "data"

    out = build_world_artifacts(out_dir, cache_dir=fixture_cache, use_live=False)

    # Every single sovereign country gets >= 1 land hex
    counts = {iso: 0 for iso in COUNTRIES}
    hex_by_id = {}
    for h in out["hexes"]:
        assert isinstance(h["id"], int)
        hex_by_id[h["id"]] = h
        if not h["water"] and h["owner_iso3"] in counts:
            counts[h["owner_iso3"]] += 1

    missing_land = [iso for iso, cnt in counts.items() if cnt < 1]
    assert missing_land == [], f"Countries missing land hexes: {missing_land}"

    for iso, cnt in counts.items():
        assert out["countries"][iso]["hex_count"] == cnt

    # Sea lanes resolve valid integer hex IDs owned by endpoints
    assert len(out["sea_lanes"]) >= 20
    for lane in out["sea_lanes"]:
        assert lane["from_hex"] in hex_by_id
        assert lane["to_hex"] in hex_by_id
        assert hex_by_id[lane["from_hex"]]["owner_iso3"] == lane["from_iso3"]
        assert hex_by_id[lane["to_hex"]]["owner_iso3"] == lane["to_iso3"]
        assert lane["distance_km"] > 0

    # All 5 JSON artifacts written to out_dir
    for fname in ("hex_world.json", "countries.json", "cities.json", "almanac.json", "sources.json"):
        assert (out_dir / fname).exists()

    # SHA-256 provenance entries in sources.json
    sources_data = json.loads((out_dir / "sources.json").read_text(encoding="utf-8"))
    assert len(sources_data["entries"]) >= 18  # atlas + rivers + places + 15 WB indicators
    for entry in sources_data["entries"]:
        assert re.fullmatch(r"[0-9a-f]{64}", entry["sha256"])
        assert entry["url"].startswith("https://")
        assert entry["status_tag"] in ("LIVE", "CACHED", "IMPUTED", "CURATED", "DERIVED")

    # Imputation flags on intentionally missing indicators
    mlt_elec = out["countries"]["MLT"]["indicators"]["EG.ELC.ACCS.ZS"]
    assert mlt_elec["imputed"] is True
    assert mlt_elec["source_tag"] == "IMPUTED"
    egy_elec = out["countries"]["EGY"]["indicators"]["EG.ELC.ACCS.ZS"]
    assert egy_elec["imputed"] is False
    assert egy_elec["source_tag"] == "CACHED"

    # Biome classification sanity
    assert classify_biome(25.0, 300.0, 29.0, 40.0) == "arid_desert"
    assert classify_biome(1.0, 200.0, 27.0, 2200.0) == "tropical_rainforest"
    assert classify_biome(35.0, 2600.0, 4.0, 600.0) == "alpine"


def test_city_exact_name_priority_and_cross_border_dedup(tmp_path: Path):
    cache_dir = _make_synthetic_cache(tmp_path / "cache")

    # Add ISR, PSE, ALB, MNE (outside 90), LBY, and LBN polygons to world-atlas TopoJSON
    topo = json.loads((cache_dir / "countries-50m.json").read_text(encoding="utf-8"))
    scale = topo["transform"]["scale"]
    translate = topo["transform"]["translate"]

    def encode_arc(coords: list[list[float]]) -> list[list[int]]:
        pts: list[list[int]] = []
        px, py = 0, 0
        for lon, lat in coords:
            qx = round((lon - translate[0]) / scale[0])
            qy = round((lat - translate[1]) / scale[1])
            pts.append([qx - px, qy - py])
            px, py = qx, qy
        return pts

    extra_polys = [
        ("376", "Israel", 31.2, 33.1, 34.6, 35.6),
        ("275", "Palestine", 31.3, 32.5, 34.2, 35.4),
        ("008", "Albania", 39.8, 42.3, 19.3, 21.0),
        ("499", "Montenegro", 42.3, 43.4, 18.6, 20.1),
        ("434", "Libya", 28.0, 33.2, 10.0, 22.0),
        ("422", "Lebanon", 33.1, 34.7, 35.1, 36.5),
    ]
    for gid, name, lat0, lat1, lon0, lon1 in extra_polys:
        arc_idx = len(topo["arcs"])
        topo["arcs"].append(encode_arc(_box_ring_coords(lat0, lat1, lon0, lon1)))
        topo["objects"]["countries"]["geometries"].append(
            {"type": "Polygon", "arcs": [[arc_idx]], "id": gid, "properties": {"name": name}}
        )
    (cache_dir / "countries-50m.json").write_text(json.dumps(topo), encoding="utf-8")

    # Put small Ramallah BEFORE Jerusalem & Tel Aviv, plus Podgorica (MNE), homonym Tripoli (LBN),
    # and a foreign neighbor town near Tel Aviv / Ramallah to test exact-name & cross-border guards
    places = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {
                    "name": "Ramallah",
                    "nameascii": "Ramallah",
                    "adm0_a3": "PSX",
                    "sov_a3": "IS1",
                    "adm0name": "Palestine",
                    "pop_max": 24599,
                },
                "geometry": {"type": "Point", "coordinates": [35.2062, 31.9029]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Jerusalem",
                    "nameascii": "Jerusalem",
                    "adm0_a3": "ISR",
                    "sov_a3": "IS1",
                    "adm0name": "Israel",
                    "pop_max": 1029300,
                },
                "geometry": {"type": "Point", "coordinates": [35.2066, 31.7784]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Tel Aviv",
                    "nameascii": "Tel Aviv-Yafo",
                    "adm0_a3": "ISR",
                    "sov_a3": "IS1",
                    "adm0name": "Israel",
                    "pop_max": 3112000,
                },
                "geometry": {"type": "Point", "coordinates": [34.7681, 32.0819]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Gaza City",
                    "nameascii": "Gaza",
                    "adm0_a3": "PSX",
                    "sov_a3": "IS1",
                    "adm0name": "Palestine",
                    "pop_max": 505700,
                },
                "geometry": {"type": "Point", "coordinates": [34.4450, 31.5300]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Podgorica",
                    "nameascii": "Podgorica",
                    "adm0_a3": "MNE",
                    "sov_a3": "MNE",
                    "adm0name": "Montenegro",
                    "pop_max": 145850,
                },
                "geometry": {"type": "Point", "coordinates": [19.2663, 42.4660]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Diego Garcia",
                    "nameascii": "Diego Garcia",
                    "adm0_a3": "IOA",
                    "adm0name": "Br. Indian Ocean Ter.",
                    "pop_max": 4000,
                },
                "geometry": {"type": "Point", "coordinates": [72.4111, -7.3133]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Tripoli",
                    "nameascii": "Tripoli",
                    "adm0_a3": "LBN",
                    "sov_a3": "LBN",
                    "adm0name": "Lebanon",
                    "pop_max": 400000,
                },
                "geometry": {"type": "Point", "coordinates": [35.8400, 34.4400]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Diego Garcia",
                    "nameascii": "Diego Garcia",
                    "adm0_a3": "IOA",
                    "adm0name": "Br. Indian Ocean Ter.",
                    "pop_max": 4000,
                },
                "geometry": {"type": "Point", "coordinates": [72.4111, -7.3133]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "Tripoli",
                    "nameascii": "Tripoli",
                    "adm0_a3": "LBY",
                    "sov_a3": "LBY",
                    "adm0name": "Libya",
                    "pop_max": 2189000,
                },
                "geometry": {"type": "Point", "coordinates": [13.1800, 32.8925]},
            },
            {
                "type": "Feature",
                "properties": {
                    "name": "BorderNearTelAviv",
                    "nameascii": "BorderNearTelAviv",
                    "adm0_a3": "PSE",
                    "adm0name": "Palestine",
                    "pop_max": 180000,
                },
                "geometry": {"type": "Point", "coordinates": [34.9000, 32.0800]},
            },
        ],
    }
    (cache_dir / "ne_50m_populated_places.geojson").write_text(json.dumps(places), encoding="utf-8")

    out = build_world_artifacts(tmp_path / "data", cache_dir=cache_dir, use_live=False)
    cities = out["cities"]
    by_country_name = {(c["country_iso3"], c["name"]): c for c in cities}

    # Exact name priority over proximity: Jerusalem & Tel Aviv must NOT get Ramallah's 24,599 pop
    assert by_country_name[("ISR", "Jerusalem")]["pop"] == 1_029_300.0
    assert by_country_name[("ISR", "Tel Aviv")]["pop"] == 3_112_000.0
    assert by_country_name[("PSE", "Ramallah")]["pop"] == 24_599.0
    assert by_country_name[("PSE", "Gaza")]["pop"] == 505_700.0
    assert by_country_name[("PSE", "East Jerusalem")]["pop"] != 24_599.0
    assert by_country_name[("PSE", "East Jerusalem")]["source_tag"] == "CURATED"

    # Homonym guard: LBY Tripoli keeps Libya's 2.189M pop, not Lebanon's 400k
    assert by_country_name[("LBY", "Tripoli")]["pop"] == 2_189_000.0

    # Sovereign MNE matched & excluded territory skipped & foreign neighbor cities not misassigned
    assert by_country_name[("MNE", "Podgorica")]["pop"] == 145_850.0
    assert all(c["name"] != "Diego Garcia" for c in cities)
    assert ("PSE", "Tel Aviv") not in by_country_name
    assert ("ISR", "Gaza City") not in by_country_name
    # Global cross-border proximity (< 0.35 deg) prevents placing BorderNearTelAviv atop Tel Aviv
    assert ("PSE", "BorderNearTelAviv") not in by_country_name
