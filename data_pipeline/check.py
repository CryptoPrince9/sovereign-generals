"""Automated verification gate (Karpathy-style [PASS|INFO|WARN|FAIL] checks) for world data artifacts."""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from data_pipeline.countries_catalog import (
    COUNTRIES,
    EXCLUDED_TERRITORIES,
    TERRITORIAL_MERGES,
)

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

_BOUNDED_0_1000 = {"FP.CPI.TOTL.ZG", "NE.TRD.GNFS.ZS"}
_POSITIVE_MACRO = {"NY.GDP.MKTP.CD", "NY.GDP.PCAP.CD", "SP.POP.TOTL"}
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


def _utc_iso_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _is_finite_number(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val))


def _load_json(path: Path) -> tuple[Any | None, str | None]:
    if not path.exists():
        return None, f"Missing file: {path}"
    try:
        return json.loads(path.read_text(encoding="utf-8")), None
    except Exception as exc:
        return None, f"Invalid JSON in {path}: {exc}"


def _add_check(checks: list[dict[str, str]], name: str, level: str, detail: str) -> None:
    checks.append({"name": name, "level": level, "detail": detail})


def run_checks(data_dir: Path, sources_path: Path | None = None) -> dict[str, Any]:
    """Run all automated data-quality & provenance checks against data_dir and write check_report.json."""
    data_dir = Path(data_dir)
    resolved_sources_path = Path(sources_path) if sources_path is not None else data_dir / "sources.json"
    checks: list[dict[str, str]] = []

    hex_world_payload, hw_err = _load_json(data_dir / "hex_world.json")
    countries_payload, c_err = _load_json(data_dir / "countries.json")
    cities_payload, ci_err = _load_json(data_dir / "cities.json")
    sources_payload, src_err = _load_json(resolved_sources_path)

    countries_map: dict[str, Any] = (
        countries_payload.get("countries", {}) if isinstance(countries_payload, dict) else {}
    )
    hexes: list[dict[str, Any]] = (
        hex_world_payload.get("hexes", []) if isinstance(hex_world_payload, dict) else []
    )
    sea_lanes: list[dict[str, Any]] = (
        hex_world_payload.get("sea_lanes", []) if isinstance(hex_world_payload, dict) else []
    )
    chokepoints: list[dict[str, Any]] = (
        hex_world_payload.get("chokepoints", []) if isinstance(hex_world_payload, dict) else []
    )
    cities: list[dict[str, Any]] = (
        cities_payload.get("cities", []) if isinstance(cities_payload, dict) else []
    )
    source_entries: list[dict[str, Any]] = (
        sources_payload.get("entries", []) if isinstance(sources_payload, dict) else []
    )

    hex_by_id: dict[int, dict[str, Any]] = {}
    for hx in hexes:
        hid = hx.get("id")
        if isinstance(hid, int) and not isinstance(hid, bool):
            hex_by_id[hid] = hx

    # 1. country_count
    expected_isos = set(COUNTRIES.keys())
    expected_count = len(expected_isos)
    actual_isos = set(countries_map.keys()) if isinstance(countries_map, dict) else set()
    if c_err:
        _add_check(checks, "country_count", "FAIL", c_err)
    elif len(countries_map) != expected_count or actual_isos != expected_isos:
        missing = sorted(expected_isos - actual_isos)
        extra = sorted(actual_isos - expected_isos)
        _add_check(
            checks,
            "country_count",
            "FAIL",
            f"Expected {expected_count} canonical countries, got {len(countries_map)} (missing={missing[:5]}, extra={extra[:5]})",
        )
    else:
        _add_check(checks, "country_count", "PASS", f"{expected_count}/{expected_count} canonical countries present")

    # 2. microstate_coverage
    land_counts: Counter[str] = Counter()
    for hx in hexes:
        owner = hx.get("owner_iso3")
        if owner is not None and not hx.get("water", False):
            land_counts[owner] += 1

    if hw_err:
        _add_check(checks, "microstate_coverage", "FAIL", hw_err)
    else:
        zero_hex = sorted(iso for iso in expected_isos if land_counts[iso] < 1)
        if zero_hex:
            _add_check(
                checks,
                "microstate_coverage",
                "FAIL",
                f"{len(zero_hex)} countries have < 1 land hex: {zero_hex[:8]}",
            )
        else:
            counts_vals = [land_counts[iso] for iso in expected_isos]
            _add_check(
                checks,
                "microstate_coverage",
                "PASS",
                f"All {expected_count} countries own >= 1 land hex (min={min(counts_vals)}, max={max(counts_vals)})",
            )

    # 3. territorial_merges
    forbidden_tokens = (
        set(TERRITORIAL_MERGES.keys())
        | set(EXCLUDED_TERRITORIES)
        | {"732", "W. Sahara", "Somaliland", "N. Cyprus", "Puntland", "ESH", "SML", "NCY"}
    )
    leaked: list[str] = []
    for k in actual_isos:
        if k in forbidden_tokens:
            leaked.append(f"countries:{k}")
    for hx in hexes:
        for field in ("owner_iso3", "original_iso3"):
            val = hx.get(field)
            if val is not None and str(val) in forbidden_tokens:
                leaked.append(f"hex[{hx.get('id')}].{field}={val}")
                if len(leaked) >= 8:
                    break
        if len(leaked) >= 8:
            break
    for city in cities:
        c_iso = city.get("country_iso3")
        if c_iso is not None and str(c_iso) in forbidden_tokens:
            leaked.append(f"city[{city.get('name')}].country_iso3={c_iso}")

    if hw_err or c_err:
        _add_check(checks, "territorial_merges", "FAIL", hw_err or c_err or "Missing required artifacts")
    elif leaked:
        _add_check(
            checks,
            "territorial_merges",
            "FAIL",
            f"Unmerged or excluded territory tokens detected: {leaked[:8]}",
        )
    else:
        _add_check(
            checks,
            "territorial_merges",
            "PASS",
            "W. Sahara (732)->MAR, Somaliland->SOM, N. Cyprus->CYP verified; excluded territories absent",
        )

    # 4. macro_bounds
    macro_violations: list[str] = []
    if c_err:
        _add_check(checks, "macro_bounds", "FAIL", c_err)
    else:
        for iso3, cdata in countries_map.items():
            if not isinstance(cdata, dict):
                macro_violations.append(f"{iso3}: invalid country record")
                continue
            gdp = cdata.get("total_gdp")
            pop = cdata.get("total_pop")
            if not _is_finite_number(gdp) or float(gdp) <= 0.0:
                macro_violations.append(f"{iso3}.total_gdp={gdp}")
            if not _is_finite_number(pop) or float(pop) <= 0.0:
                macro_violations.append(f"{iso3}.total_pop={pop}")

            for field in ("base_power_mw", "base_water_score", "base_hdi"):
                if field in cdata and not _is_finite_number(cdata[field]):
                    macro_violations.append(f"{iso3}.{field}={cdata[field]}")

            inds = cdata.get("indicators") or {}
            if not isinstance(inds, dict) or not inds:
                macro_violations.append(f"{iso3}: missing indicators")
                continue
            for code, ind_obj in inds.items():
                val = ind_obj.get("value") if isinstance(ind_obj, dict) else None
                if not _is_finite_number(val):
                    macro_violations.append(f"{iso3}.{code}={val}")
                    continue
                fval = float(val)
                if code in _BOUNDED_0_100 and not (0.0 <= fval <= 100.0):
                    macro_violations.append(f"{iso3}.{code}={fval} outside [0,100]")
                elif code == "ER.H2O.FWST.ZS" and not (0.0 <= fval <= 5000.0):
                    macro_violations.append(f"{iso3}.{code}={fval} outside [0,5000]")
                elif code in _BOUNDED_0_1000 and not (0.0 <= fval <= 1000.0):
                    macro_violations.append(f"{iso3}.{code}={fval} outside [0,1000]")
                elif code in _POSITIVE_MACRO and fval <= 0.0:
                    macro_violations.append(f"{iso3}.{code}={fval} <= 0")

        if macro_violations:
            _add_check(
                checks,
                "macro_bounds",
                "FAIL",
                f"{len(macro_violations)} macro/indicator bound violations: {macro_violations[:6]}",
            )
        else:
            _add_check(
                checks,
                "macro_bounds",
                "PASS",
                f"All {expected_count} countries pass finite, positive GDP/pop, and indicator bounds",
            )

    # 5. imputation_audit + provenance counts
    ind_tag_counts: Counter[str] = Counter()
    imputed_examples: list[str] = []
    total_ind_cells = 0
    for iso3, cdata in countries_map.items():
        if not isinstance(cdata, dict):
            continue
        inds = cdata.get("indicators") or {}
        if not isinstance(inds, dict):
            continue
        for code, ind_obj in inds.items():
            if not isinstance(ind_obj, dict):
                continue
            total_ind_cells += 1
            tag = str(ind_obj.get("source_tag") or ("IMPUTED" if ind_obj.get("imputed") else "UNKNOWN"))
            ind_tag_counts[tag] += 1
            if ind_obj.get("imputed") is True or tag == "IMPUTED":
                if len(imputed_examples) < 6:
                    imputed_examples.append(f"{iso3}:{code}")

    src_tag_counts: Counter[str] = Counter()
    for entry in source_entries if isinstance(source_entries, list) else []:
        if isinstance(entry, dict):
            src_tag_counts[str(entry.get("status_tag") or "UNKNOWN")] += 1

    imputed_count = sum(
        1
        for cdata in countries_map.values()
        if isinstance(cdata, dict)
        for ind_obj in (cdata.get("indicators") or {}).values()
        if isinstance(ind_obj, dict) and (ind_obj.get("imputed") is True or ind_obj.get("source_tag") == "IMPUTED")
    )

    if c_err:
        _add_check(checks, "imputation_audit", "FAIL", c_err)
    elif imputed_count > 0:
        _add_check(
            checks,
            "imputation_audit",
            "WARN",
            f"{imputed_count}/{total_ind_cells} indicator cells used regional/global median fallback (e.g. {imputed_examples})",
        )
    else:
        _add_check(
            checks,
            "imputation_audit",
            "PASS",
            f"All {total_ind_cells} indicator cells populated directly without imputation",
        )

    _add_check(
        checks,
        "provenance_counts",
        "INFO",
        (
            f"Indicators LIVE={ind_tag_counts['LIVE']} CACHED={ind_tag_counts['CACHED']} IMPUTED={imputed_count}; "
            f"Manifest LIVE={src_tag_counts['LIVE']} CACHED={src_tag_counts['CACHED']} DERIVED={src_tag_counts['DERIVED']}"
        ),
    )

    # 6. cities_coverage
    if ci_err or hw_err:
        _add_check(checks, "cities_coverage", "FAIL", ci_err or hw_err or "Missing cities or hex_world")
    else:
        capitals_seen: set[str] = set()
        city_errors: list[str] = []
        for city in cities:
            cname = city.get("name")
            c_iso = city.get("country_iso3")
            lat = city.get("lat")
            lon = city.get("lon")
            hid = city.get("hex_id")
            if c_iso not in expected_isos:
                city_errors.append(f"{cname}: unknown country_iso3={c_iso}")
            if not _is_finite_number(lat) or not (-90.0 <= float(lat) <= 90.0):
                city_errors.append(f"{cname}: invalid lat={lat}")
            if not _is_finite_number(lon) or not (-180.0 <= float(lon) <= 180.0):
                city_errors.append(f"{cname}: invalid lon={lon}")
            if not isinstance(hid, int) or isinstance(hid, bool) or hid not in hex_by_id:
                city_errors.append(f"{cname}: invalid hex_id={hid}")
            if city.get("is_capital") is True and c_iso in expected_isos:
                capitals_seen.add(c_iso)

        missing_caps = sorted(expected_isos - capitals_seen)
        if missing_caps:
            city_errors.append(f"Missing capitals for {len(missing_caps)} countries: {missing_caps[:6]}")

        if city_errors:
            _add_check(checks, "cities_coverage", "FAIL", f"{len(city_errors)} city issues: {city_errors[:6]}")
        else:
            _add_check(
                checks,
                "cities_coverage",
                "PASS",
                f"{len(cities)} cities validated; all {expected_count} capitals mapped to valid hexes",
            )

    # 7. sea_lanes_chokepoints
    if hw_err:
        _add_check(checks, "sea_lanes_chokepoints", "FAIL", hw_err)
    else:
        sl_errors: list[str] = []
        if len(chokepoints) < 8:
            sl_errors.append(f"Expected >= 8 chokepoints, got {len(chokepoints)}")
        for cp in chokepoints:
            hid = cp.get("hex_id")
            if not isinstance(hid, int) or isinstance(hid, bool) or hid not in hex_by_id:
                sl_errors.append(f"Chokepoint {cp.get('name')} invalid hex_id={hid}")
        if not sea_lanes:
            sl_errors.append("No sea lanes defined")
        for idx, lane in enumerate(sea_lanes):
            f_hex = lane.get("from_hex")
            t_hex = lane.get("to_hex")
            f_iso = lane.get("from_iso3")
            t_iso = lane.get("to_iso3")
            if not isinstance(f_hex, int) or isinstance(f_hex, bool) or f_hex not in hex_by_id:
                sl_errors.append(f"lane[{idx}] unknown from_hex={f_hex}")
            if not isinstance(t_hex, int) or isinstance(t_hex, bool) or t_hex not in hex_by_id:
                sl_errors.append(f"lane[{idx}] unknown to_hex={t_hex}")
            if f_iso not in expected_isos or t_iso not in expected_isos:
                sl_errors.append(f"lane[{idx}] invalid endpoints {f_iso}->{t_iso}")

        if sl_errors:
            _add_check(
                checks,
                "sea_lanes_chokepoints",
                "FAIL",
                f"{len(sl_errors)} maritime graph errors: {sl_errors[:6]}",
            )
        else:
            _add_check(
                checks,
                "sea_lanes_chokepoints",
                "PASS",
                f"{len(chokepoints)} chokepoints and {len(sea_lanes)} sea lanes reference valid hex IDs",
            )

    # 8. sources_manifest
    if src_err:
        _add_check(checks, "sources_manifest", "FAIL", src_err)
    elif not isinstance(source_entries, list) or len(source_entries) == 0:
        _add_check(checks, "sources_manifest", "FAIL", "sources.json has empty or missing entries list")
    else:
        bad_entries: list[str] = []
        cached_entries: list[str] = []
        for entry in source_entries:
            if not isinstance(entry, dict):
                bad_entries.append("non-dict entry")
                continue
            eid = str(entry.get("id") or "<unnamed>")
            url = str(entry.get("url") or "")
            sha = str(entry.get("sha256") or "")
            if not (url.startswith("https://") or url.startswith("http://")):
                bad_entries.append(f"{eid}: invalid url")
            if not _SHA256_RE.fullmatch(sha):
                bad_entries.append(f"{eid}: invalid sha256")
            if entry.get("status_tag") == "CACHED":
                cached_entries.append(eid)

        if bad_entries:
            _add_check(
                checks,
                "sources_manifest",
                "FAIL",
                f"{len(bad_entries)} invalid provenance entries: {bad_entries[:6]}",
            )
        elif cached_entries:
            _add_check(
                checks,
                "sources_manifest",
                "WARN",
                f"{len(cached_entries)}/{len(source_entries)} manifest entries used CACHED fallback ({cached_entries[:5]})",
            )
        else:
            _add_check(
                checks,
                "sources_manifest",
                "PASS",
                f"{len(source_entries)} provenance entries verified with valid URLs and SHA-256 hashes",
            )

    # 9. live_overlay_check (optional for Task 3 baseline)
    overlay_path = data_dir / "live_overlay.json"
    if not overlay_path.exists():
        _add_check(
            checks,
            "live_overlay_check",
            "INFO",
            "live_overlay.json absent (optional for Task 3 baseline)",
        )
    else:
        overlay_data, ov_err = _load_json(overlay_path)
        if ov_err or not isinstance(overlay_data, dict):
            _add_check(checks, "live_overlay_check", "FAIL", ov_err or "Invalid live_overlay.json payload")
        else:
            ts_raw = (
                overlay_data.get("synced_at")
                or overlay_data.get("generated_at")
                or overlay_data.get("updated_at")
                or overlay_data.get("fetched_at")
                or overlay_data.get("timestamp")
            )
            ts_ok = False
            if isinstance(ts_raw, str) and ts_raw.strip():
                try:
                    datetime.fromisoformat(ts_raw.strip().replace("Z", "+00:00"))
                    ts_ok = True
                except ValueError:
                    ts_ok = False
            fx_obj = overlay_data.get("fx") if isinstance(overlay_data.get("fx"), dict) else overlay_data.get("fx_rates")
            rates_obj = (
                fx_obj.get("rates")
                if isinstance(fx_obj, dict) and isinstance(fx_obj.get("rates"), dict)
                else fx_obj
            )
            wx_obj = overlay_data.get("weather") or overlay_data.get("weather_by_iso3")
            fx_ok = isinstance(rates_obj, dict) and len(rates_obj) > 0
            wx_ok = isinstance(wx_obj, dict) and len(wx_obj) > 0
            if ts_ok and fx_ok and wx_ok:
                _add_check(
                    checks,
                    "live_overlay_check",
                    "PASS",
                    f"live_overlay.json valid (fx={len(rates_obj)}, weather={len(wx_obj)})",
                )
            else:
                _add_check(
                    checks,
                    "live_overlay_check",
                    "WARN",
                    f"live_overlay.json incomplete (ts_ok={ts_ok}, fx_ok={fx_ok}, wx_ok={wx_ok})",
                )

    levels = [c["level"] for c in checks]
    level_counts = Counter(levels)
    if level_counts["FAIL"] > 0:
        overall_status = "FAIL"
    elif level_counts["WARN"] > 0:
        overall_status = "WARN"
    else:
        overall_status = "PASS"

    report: dict[str, Any] = {
        "status": overall_status,
        "checked_at": _utc_iso_now(),
        "checks": checks,
        "summary": {
            "PASS": level_counts["PASS"],
            "INFO": level_counts["INFO"],
            "WARN": level_counts["WARN"],
            "FAIL": level_counts["FAIL"],
            "country_count": len(countries_map),
            "hex_count": len(hexes),
            "land_hex_count": sum(1 for h in hexes if not h.get("water", False)),
            "water_hex_count": sum(1 for h in hexes if h.get("water", False)),
            "city_count": len(cities),
            "chokepoint_count": len(chokepoints),
            "sea_lane_count": len(sea_lanes),
            "imputed_indicator_cells": imputed_count,
            "live_indicator_cells": ind_tag_counts["LIVE"],
            "cached_indicator_cells": ind_tag_counts["CACHED"],
            "sources_count": len(source_entries) if isinstance(source_entries, list) else 0,
            "cached_sources_count": src_tag_counts["CACHED"],
        },
    }

    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "check_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Run automated verification gate on world data artifacts.")
    parser.add_argument("--data-dir", type=Path, default=Path("data"))
    parser.add_argument("--sources-path", type=Path, default=None)
    args = parser.parse_args()

    report = run_checks(data_dir=args.data_dir, sources_path=args.sources_path)
    for chk in report["checks"]:
        print(f"[{chk['level']}] {chk['name']}: {chk['detail']}")

    s = report["summary"]
    print(
        f"Summary: status={report['status']} PASS={s['PASS']} INFO={s['INFO']} "
        f"WARN={s['WARN']} FAIL={s['FAIL']} | "
        f"countries={s['country_count']} hexes={s['hex_count']} cities={s['city_count']} "
        f"sea_lanes={s['sea_lane_count']}"
    )
    return 1 if report["status"] == "FAIL" else 0


if __name__ == "__main__":
    sys.exit(main())
