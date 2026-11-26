"""Tests for 90-country registry, doctrines, chokepoints, sea lanes, and Equal Earth hex projection."""

import math

from data_pipeline.countries_catalog import (
    CHOKEPOINTS,
    COUNTRIES,
    DOCTRINES,
    EXCLUDED_TERRITORIES,
    SEA_LANES,
    TERRITORIAL_MERGES,
)
from data_pipeline.projection import (
    equal_earth_km,
    generate_hex_grid,
    inv_equal_earth,
)


def test_exact_90_countries_and_doctrines():
    assert len(COUNTRIES) == 197
    assert len(DOCTRINES) == 14
    assert len(CHOKEPOINTS) == 12

    for code in (
        "EGY", "SAU", "PSE", "ISR", "MAR", "SOM", "SEN", "COD",
        "TUR", "IRN", "KAZ", "IND", "IDN", "SGP", "PHL",
        "MLT", "MDV", "BHR", "COM", "SYC", "MUS", "STP", "CPV", "BRN",
        "USA", "CAN", "BRA", "GBR", "FRA", "DEU", "CHN", "JPN", "AUS", "RUS", "UKR", "NZL",
    ):
        assert code in COUNTRIES

    # Unique 3-digit zero-padded ISO numeric codes matching world-atlas 50m + Sovereign Registry
    iso_nums = [c.iso_num for c in COUNTRIES.values()]
    assert len(set(iso_nums)) == len(COUNTRIES)
    for iso3, meta in COUNTRIES.items():
        assert meta.iso3 == iso3
        assert len(meta.iso_num) == 3 and meta.iso_num.isdigit()
        assert meta.name and meta.ar_name and meta.capital and meta.currency
        assert meta.doctrine_id in DOCTRINES
        assert -56.0 <= meta.cap_lat <= 72.0
        assert -180.0 <= meta.cap_lon <= 180.0

    # Specific territorial merge hubs
    mar_hub_names = {h[0] for h in COUNTRIES["MAR"].hubs}
    assert {"Laayoune", "Dakhla"}.issubset(mar_hub_names)
    som_hub_names = {h[0] for h in COUNTRIES["SOM"].hubs}
    assert {"Mogadishu", "Hargeisa", "Garowe"}.issubset(som_hub_names)

    # Territorial merges & exclusions
    assert TERRITORIAL_MERGES["732"] == "MAR"
    assert TERRITORIAL_MERGES["W. Sahara"] == "MAR"
    assert TERRITORIAL_MERGES["Somaliland"] == "SOM"
    assert TERRITORIAL_MERGES["N. Cyprus"] == "CYP"
    assert "Indian Ocean Ter." in EXCLUDED_TERRITORIES
    assert "Br. Indian Ocean Ter." in EXCLUDED_TERRITORIES

    # Doctrines partition all sovereign nations cleanly and match meta.doctrine_id bijectively
    assigned = []
    for did, doc in DOCTRINES.items():
        assert doc["id"] == did
        assert doc["name"]
        assigned.extend(doc["members"])
    assert len(assigned) == len(COUNTRIES)
    assert set(assigned) == set(COUNTRIES.keys())
    for iso3, meta in COUNTRIES.items():
        assert iso3 in DOCTRINES[meta.doctrine_id]["members"]


def test_chokepoints_and_sea_lanes():
    chokepoint_names = {cp["name"] for cp in CHOKEPOINTS}
    assert {
        "Gibraltar",
        "Otranto",
        "Bosphorus",
        "Suez",
        "BabElMandeb",
        "Hormuz",
        "Malacca",
        "Luzon",
        "Dover",
        "Skagerrak",
        "Panama",
        "GoodHope",
    }.issubset(chokepoint_names)
    for cp in CHOKEPOINTS:
        assert -56.0 <= cp["lat"] <= 72.0
        assert -180.0 <= cp["lon"] <= 180.0
        assert isinstance(cp["controllers"], list) and len(cp["controllers"]) >= 1
        for ctrl in cp["controllers"]:
            assert ctrl in COUNTRIES

    assert len(SEA_LANES) >= 80
    lane_tags = set()
    adj: dict[str, set[str]] = {}
    unordered_edges: set[frozenset[str]] = set()
    for src, dst, tag in SEA_LANES:
        assert src in COUNTRIES and dst in COUNTRIES
        assert src != dst
        assert tag in chokepoint_names or tag == "OpenSea"
        edge = frozenset((src, dst))
        assert edge not in unordered_edges, f"Duplicate unordered sea lane: {src}-{dst}"
        unordered_edges.add(edge)
        lane_tags.add(tag)
        adj.setdefault(src, set()).add(dst)
        adj.setdefault(dst, set()).add(src)

    # All 12 chokepoints must appear in sea lanes
    assert chokepoint_names.issubset(lane_tags)
    # Island & maritime micro-states must be connected
    connected_nodes = set(adj.keys())
    for island in ("CPV", "STP", "COM", "MDG", "MUS", "SYC", "MDV", "LKA", "MLT", "CYP", "BHR", "SGP", "IDN", "BRN", "PHL", "GBR", "JPN", "AUS", "NZL", "CUB", "FJI", "ISL"):
        assert island in connected_nodes

    # Entire SEA_LANES maritime graph must form a single connected component
    start = next(iter(connected_nodes))
    visited = {start}
    stack = [start]
    while stack:
        cur = stack.pop()
        for nb in adj[cur]:
            if nb not in visited:
                visited.add(nb)
                stack.append(nb)
    assert visited == connected_nodes, f"Disconnected maritime nodes: {connected_nodes - visited}"


def test_equal_earth_roundtrip_and_hex_grid():
    x0, y0 = equal_earth_km(0.0, 0.0, lon0=0.0)
    assert abs(x0) < 1e-6 and abs(y0) < 1e-6

    test_pts = [
        (30.04, 31.23),    # Cairo
        (14.71, -17.46),   # Dakar
        (1.35, 103.82),    # Singapore
        (-33.92, 18.42),   # Cape Town
        (51.17, 71.45),    # Astana
        (14.60, 120.98),   # Manila
    ]
    for lat, lon in test_pts:
        x, y = equal_earth_km(lat, lon)
        lat2, lon2 = inv_equal_earth(x, y)
        assert abs(lat - lat2) < 1e-3
        assert abs(lon - lon2) < 1e-3

    hexes = generate_hex_grid(
        lat_min=20.0, lat_max=32.0, lon_min=25.0, lon_max=36.0, radius_km=55.0
    )
    assert len(hexes) > 100
    required_keys = {"id", "q", "r", "x_km", "y_km", "lat", "lon"}
    assert required_keys.issubset(hexes[0].keys())

    coords = set()
    ids = set()
    for h in hexes:
        assert 20.0 <= h["lat"] <= 32.0
        assert 25.0 <= h["lon"] <= 36.0
        coords.add((h["q"], h["r"]))
        ids.add(h["id"])
    assert len(coords) == len(hexes)
    assert len(ids) == len(hexes)

    # Check pointy-top spacing between axial neighbor (q+1, r) if present
    by_qr = {(h["q"], h["r"]): h for h in hexes}
    expected_w = math.sqrt(3.0) * 55.0
    for (q, r), h in by_qr.items():
        if (q + 1, r) in by_qr:
            nb = by_qr[(q + 1, r)]
            dist = math.hypot(nb["x_km"] - h["x_km"], nb["y_km"] - h["y_km"])
            assert abs(dist - expected_w) < 1e-6
            break
