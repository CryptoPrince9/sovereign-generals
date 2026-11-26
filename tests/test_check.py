"""TDD tests for Task 3: automated verification gate (data_pipeline/check.py)."""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from pathlib import Path

from data_pipeline.countries_catalog import CHOKEPOINTS, COUNTRIES
from data_pipeline.fetch_sources import WB_INDICATORS


def _write_valid_baseline_fixture(data_dir: Path, imputed_eg_mlt: bool = False, source_tag: str = "LIVE") -> None:
    """Create a minimal, schema-valid 90-nation baseline dataset in data_dir."""
    data_dir.mkdir(parents=True, exist_ok=True)
    sorted_isos = sorted(COUNTRIES.keys())

    hexes: list[dict] = []
    cities: list[dict] = []
    country_hex_id: dict[str, int] = {}

    for idx, iso3 in enumerate(sorted_isos):
        meta = COUNTRIES[iso3]
        hex_id = idx
        country_hex_id[iso3] = hex_id
        city_id = f"{iso3}_{idx + 1:03d}"
        hexes.append(
            {
                "id": hex_id,
                "q": idx,
                "r": 0,
                "x_km": float(idx * 95),
                "y_km": 0.0,
                "lat": meta.cap_lat,
                "lon": meta.cap_lon,
                "owner_iso3": iso3,
                "original_iso3": iso3,
                "water": False,
                "elev_m": 150.0,
                "river_rank": 1,
                "biome": "semi_arid_steppe",
                "solar_kw": 5.5,
                "wind_ms": 4.2,
                "temp_c": 24.0,
                "agri_score": 52.0,
                "infra_score": 68.0,
                "city_id": city_id,
                "strategic_tag": "capital",
            }
        )
        cities.append(
            {
                "id": city_id,
                "name": meta.capital,
                "country_iso3": iso3,
                "lat": meta.cap_lat,
                "lon": meta.cap_lon,
                "pop": 1_000_000.0,
                "is_capital": True,
                "hex_id": hex_id,
                "source_tag": source_tag,
            }
        )

    # Add 8 chokepoint water hexes
    chokepoints_out: list[dict] = []
    for cp_idx, cp in enumerate(CHOKEPOINTS):
        hid = len(hexes)
        hexes.append(
            {
                "id": hid,
                "q": 200 + cp_idx,
                "r": 1,
                "x_km": float((200 + cp_idx) * 95),
                "y_km": 82.0,
                "lat": cp["lat"],
                "lon": cp["lon"],
                "owner_iso3": None,
                "original_iso3": None,
                "water": True,
                "elev_m": 0.0,
                "river_rank": 0,
                "biome": "ocean",
                "solar_kw": 5.2,
                "wind_ms": 7.1,
                "temp_c": 23.0,
                "agri_score": 0.0,
                "infra_score": 0.0,
                "city_id": None,
                "strategic_tag": f"chokepoint:{cp['name']}",
            }
        )
        cp_copy = dict(cp)
        cp_copy["hex_id"] = hid
        chokepoints_out.append(cp_copy)

    sea_lanes = [
        {
            "from_iso3": "MAR",
            "to_iso3": "TUN",
            "from_hex": country_hex_id["MAR"],
            "to_hex": country_hex_id["TUN"],
            "chokepoint": "Gibraltar",
            "distance_km": 1600.0,
        },
        {
            "from_iso3": "EGY",
            "to_iso3": "SAU",
            "from_hex": country_hex_id["EGY"],
            "to_hex": country_hex_id["SAU"],
            "chokepoint": "Suez",
            "distance_km": 1200.0,
        },
    ]

    countries_out: dict[str, dict] = {}
    for idx, iso3 in enumerate(sorted_isos):
        meta = COUNTRIES[iso3]
        inds: dict[str, dict] = {}
        for code in WB_INDICATORS:
            is_imp = imputed_eg_mlt and iso3 == "MLT" and code == "EG.ELC.ACCS.ZS"
            val = 60.0
            if code == "NY.GDP.MKTP.CD":
                val = 2.0e10 + idx * 1.0e9
            elif code == "NY.GDP.PCAP.CD":
                val = 3000.0 + idx * 100.0
            elif code == "SP.POP.TOTL":
                val = 5.0e6 + idx * 5.0e5
            elif code == "ER.H2O.FWST.ZS":
                # Exercise high arid-state freshwater stress > 100% (valid up to 5000%)
                val = 2150.0 if iso3 in ("KWT", "SAU", "EGY") else 45.0
            elif code == "NE.TRD.GNFS.ZS":
                # Singapore-style entrepot trade openness > 100% (valid up to 1000%)
                val = 320.0 if iso3 == "SGP" else 75.0
            inds[code] = {
                "value": val,
                "obs_year": 2024,
                "imputed": is_imp,
                "source_tag": "IMPUTED" if is_imp else source_tag,
            }

        countries_out[iso3] = {
            "iso3": iso3,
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
            "hex_count": 1,
            "total_pop": inds["SP.POP.TOTL"]["value"],
            "total_gdp": inds["NY.GDP.MKTP.CD"]["value"],
            "base_power_mw": 1500.0,
            "base_water_score": 55.0,
            "base_hdi": 0.72,
        }

    (data_dir / "hex_world.json").write_text(
        json.dumps(
            {
                "grid": {"radius_km": 55.0, "lon0": 52.0, "bounds": {}, "cols": 210, "rows": 2},
                "hexes": hexes,
                "sea_lanes": sea_lanes,
                "chokepoints": chokepoints_out,
            }
        ),
        encoding="utf-8",
    )
    (data_dir / "countries.json").write_text(
        json.dumps({"generated_at": "2026-11-26T00:00:00Z", "countries": countries_out, "doctrines": {}}),
        encoding="utf-8",
    )
    (data_dir / "cities.json").write_text(json.dumps({"cities": cities}), encoding="utf-8")

    entries = [
        {
            "id": "world_atlas_50m",
            "url": "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json",
            "fetched_at": "2026-11-26T00:00:00Z",
            "http_status": 200,
            "record_count": 241,
            "sha256": hashlib.sha256(b"atlas").hexdigest(),
            "status_tag": source_tag,
        },
        {
            "id": "wb_NY.GDP.MKTP.CD",
            "url": "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?format=json&mrv=5&per_page=1500",
            "fetched_at": "2026-11-26T00:00:00Z",
            "http_status": 200,
            "record_count": 266,
            "sha256": hashlib.sha256(b"wb_gdp").hexdigest(),
            "status_tag": source_tag,
        },
    ]
    (data_dir / "sources.json").write_text(
        json.dumps({"generated_at": "2026-11-26T00:00:00Z", "entries": entries}),
        encoding="utf-8",
    )


def test_check_fails_on_missing_country_or_orphan_merge(tmp_path: Path):
    from data_pipeline.check import run_checks

    # Case 1: Missing country (89 instead of 90)
    dir_missing = tmp_path / "missing_country"
    _write_valid_baseline_fixture(dir_missing)
    c_data = json.loads((dir_missing / "countries.json").read_text(encoding="utf-8"))
    c_data["countries"].pop("MLT")
    (dir_missing / "countries.json").write_text(json.dumps(c_data), encoding="utf-8")

    report = run_checks(dir_missing)
    assert report["status"] == "FAIL"
    by_name = {c["name"]: c for c in report["checks"]}
    assert by_name["country_count"]["level"] == "FAIL"
    assert (dir_missing / "check_report.json").exists()

    # Case 2: Orphan territorial merge leaked into original_iso3 / owner_iso3
    dir_orphan = tmp_path / "orphan_merge"
    _write_valid_baseline_fixture(dir_orphan)
    hw_data = json.loads((dir_orphan / "hex_world.json").read_text(encoding="utf-8"))
    hw_data["hexes"][0]["original_iso3"] = "732"
    hw_data["hexes"][1]["owner_iso3"] = "Somaliland"
    (dir_orphan / "hex_world.json").write_text(json.dumps(hw_data), encoding="utf-8")

    report_orphan = run_checks(dir_orphan)
    assert report_orphan["status"] == "FAIL"
    by_name_orphan = {c["name"]: c for c in report_orphan["checks"]}
    assert by_name_orphan["territorial_merges"]["level"] == "FAIL"

    # Case 3: Out-of-bounds macro indicator & invalid sea lane hex
    dir_bad_macro = tmp_path / "bad_macro"
    _write_valid_baseline_fixture(dir_bad_macro)
    c_bad = json.loads((dir_bad_macro / "countries.json").read_text(encoding="utf-8"))
    c_bad["countries"]["EGY"]["indicators"]["EG.ELC.ACCS.ZS"]["value"] = 125.0
    c_bad["countries"]["SAU"]["total_gdp"] = 0.0
    (dir_bad_macro / "countries.json").write_text(json.dumps(c_bad), encoding="utf-8")
    hw_bad = json.loads((dir_bad_macro / "hex_world.json").read_text(encoding="utf-8"))
    hw_bad["sea_lanes"][0]["to_hex"] = 999999
    (dir_bad_macro / "hex_world.json").write_text(json.dumps(hw_bad), encoding="utf-8")

    report_bad = run_checks(dir_bad_macro)
    assert report_bad["status"] == "FAIL"
    by_name_bad = {c["name"]: c for c in report_bad["checks"]}
    assert by_name_bad["macro_bounds"]["level"] == "FAIL"
    assert by_name_bad["sea_lanes_chokepoints"]["level"] == "FAIL"

    # CLI exits 1 on FAIL
    proc = subprocess.run(
        [sys.executable, "-m", "data_pipeline.check", "--data-dir", str(dir_bad_macro)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 1
    assert "[FAIL]" in proc.stdout


def test_check_warns_on_imputed_indicator_and_passes_baseline(tmp_path: Path):
    from data_pipeline.check import run_checks

    # Clean direct LIVE baseline -> PASS (live_overlay absent -> INFO)
    dir_pass = tmp_path / "clean_pass"
    _write_valid_baseline_fixture(dir_pass, imputed_eg_mlt=False, source_tag="LIVE")
    report_pass = run_checks(dir_pass)
    assert report_pass["status"] == "PASS"
    by_name_pass = {c["name"]: c for c in report_pass["checks"]}
    assert by_name_pass["country_count"]["level"] == "PASS"
    assert by_name_pass["microstate_coverage"]["level"] == "PASS"
    assert by_name_pass["territorial_merges"]["level"] == "PASS"
    assert by_name_pass["macro_bounds"]["level"] == "PASS"
    assert by_name_pass["imputation_audit"]["level"] == "PASS"
    assert by_name_pass["cities_coverage"]["level"] == "PASS"
    assert by_name_pass["sea_lanes_chokepoints"]["level"] == "PASS"
    assert by_name_pass["sources_manifest"]["level"] == "PASS"
    assert by_name_pass["live_overlay_check"]["level"] == "INFO"

    # Imputed indicator -> WARN (overall status WARN, CLI still exits 0)
    dir_warn = tmp_path / "imputed_warn"
    _write_valid_baseline_fixture(dir_warn, imputed_eg_mlt=True, source_tag="LIVE")
    # Also attach a valid live_overlay.json to verify optional overlay validation
    (dir_warn / "live_overlay.json").write_text(
        json.dumps(
            {
                "generated_at": "2026-11-26T12:00:00Z",
                "fx": {"EGP": 49.5, "SAR": 3.75},
                "weather": {"EGY": {"temp_c": 24.2, "wind_ms": 4.1}},
            }
        ),
        encoding="utf-8",
    )
    report_warn = run_checks(dir_warn)
    assert report_warn["status"] == "WARN"
    by_name_warn = {c["name"]: c for c in report_warn["checks"]}
    assert by_name_warn["imputation_audit"]["level"] == "WARN"
    assert by_name_warn["live_overlay_check"]["level"] == "PASS"

    # Empty nested fx_rates.rates -> WARN (must NOT count 4 envelope keys as fx=4)
    dir_empty_fx = tmp_path / "empty_fx_rates"
    _write_valid_baseline_fixture(dir_empty_fx, imputed_eg_mlt=False, source_tag="LIVE")
    (dir_empty_fx / "live_overlay.json").write_text(
        json.dumps(
            {
                "synced_at": "2026-11-26T12:00:00Z",
                "fx_rates": {
                    "base": "USD",
                    "updated_at": "2026-11-26T12:00:00Z",
                    "rates": {},
                    "source_tag": "LIVE",
                },
                "weather_by_iso3": {"EGY": {"temp_c": 24.2, "wind_ms": 4.1}},
            }
        ),
        encoding="utf-8",
    )
    report_empty_fx = run_checks(dir_empty_fx)
    by_name_empty_fx = {c["name"]: c for c in report_empty_fx["checks"]}
    assert by_name_empty_fx["live_overlay_check"]["level"] == "WARN"

    # Nested fx_rates with 2 entries + 4 envelope keys -> PASS reporting fx=2 (not fx=4)
    (dir_empty_fx / "live_overlay.json").write_text(
        json.dumps(
            {
                "synced_at": "2026-11-26T12:00:00Z",
                "fx_rates": {
                    "base": "USD",
                    "updated_at": "2026-11-26T12:00:00Z",
                    "rates": {"EGP": 49.5, "SAR": 3.75},
                    "source_tag": "LIVE",
                },
                "weather_by_iso3": {"EGY": {"temp_c": 24.2, "wind_ms": 4.1}},
            }
        ),
        encoding="utf-8",
    )
    report_nested_fx = run_checks(dir_empty_fx)
    by_name_nested_fx = {c["name"]: c for c in report_nested_fx["checks"]}
    assert by_name_nested_fx["live_overlay_check"]["level"] == "PASS"
    assert "fx=2," in by_name_nested_fx["live_overlay_check"]["detail"]

    proc = subprocess.run(
        [sys.executable, "-m", "data_pipeline.check", "--data-dir", str(dir_warn)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0
    assert "[WARN] imputation_audit:" in proc.stdout
    assert "[PASS] country_count:" in proc.stdout
