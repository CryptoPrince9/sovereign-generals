"""TDD tests for Task 5: FastAPI local server & state-safe live refresh endpoints."""

from __future__ import annotations

import asyncio
import hashlib
import json
import shutil
import threading
import time
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from data_pipeline.countries_catalog import COUNTRIES
from data_pipeline.rss_matcher import RSS_FEEDS

REPO_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _copy_baseline_data(target_dir: Path) -> None:
    target_dir.mkdir(parents=True, exist_ok=True)
    for item in REPO_DATA_DIR.glob("*.json"):
        shutil.copy2(item, target_dir / item.name)


def _sha256_bytes(path: Path) -> tuple[str, bytes]:
    raw = path.read_bytes()
    return hashlib.sha256(raw).hexdigest(), raw


def test_health_and_safe_data_serving(tmp_path: Path) -> None:
    from server.app import app as default_app, create_app

    assert isinstance(default_app, FastAPI)

    data_dir = tmp_path / "data"
    web_dir = tmp_path / "web"
    cache_dir = tmp_path / "cache"
    _copy_baseline_data(data_dir)

    test_app = create_app(data_dir=data_dir, web_dir=web_dir, cache_dir=cache_dir)
    client = TestClient(test_app)

    # When web/ does not exist yet, GET / returns a clear 404 JSON notice
    missing_root = client.get("/")
    assert missing_root.status_code == 404
    assert "detail" in missing_root.json()

    # Health check returns canonical counts & status from isolated data_dir
    health = client.get("/api/health")
    assert health.status_code == 200
    health_payload = health.json()
    assert health_payload["ok"] is True
    assert health_payload["countries"] == 90
    assert health_payload["check_status"] in ("PASS", "WARN", "FAIL")
    assert isinstance(health_payload["live_synced_at"], str)

    # Valid JSON artifact serving
    countries_resp = client.get("/data/countries.json")
    assert countries_resp.status_code == 200
    assert "application/json" in countries_resp.headers["content-type"]
    assert len(countries_resp.json()["countries"]) == 90

    # Non-existent allowed-format JSON returns 404
    assert client.get("/data/does_not_exist.json").status_code == 404

    # Path traversal & disallowed filenames rejected (400 or 404)
    for bad_path in (
        "/data/../pyproject.toml",
        "/data/%2e%2e/pyproject.toml",
        "/data/..%2fpyproject.toml",
        "/data/%2e%2e.json",
        "/data/UPPERCASE.json",
        "/data/subdir/countries.json",
    ):
        resp = client.get(bad_path)
        assert resp.status_code in (400, 404), f"Expected 400/404 for {bad_path}, got {resp.status_code}"

    # Once web/ is populated, /, /js/*, /css/* serve with proper MIME types (incl. Windows ES modules)
    (web_dir / "js").mkdir(parents=True, exist_ok=True)
    (web_dir / "css").mkdir(parents=True, exist_ok=True)
    (web_dir / "index.html").write_text("<!doctype html><html><body>OK</body></html>", encoding="utf-8")
    (web_dir / "js" / "main.js").write_text("export const ready = true;\n", encoding="utf-8")
    (web_dir / "js" / "mod.mjs").write_text("export default 42;\n", encoding="utf-8")
    (web_dir / "css" / "app.css").write_text("body { margin: 0; }\n", encoding="utf-8")

    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert "text/html" in root_resp.headers["content-type"]
    assert "OK" in root_resp.text

    js_resp = client.get("/js/main.js")
    assert js_resp.status_code == 200
    assert any(ct in js_resp.headers["content-type"] for ct in ("application/javascript", "text/javascript"))

    mjs_resp = client.get("/js/mod.mjs")
    assert mjs_resp.status_code == 200
    assert any(ct in mjs_resp.headers["content-type"] for ct in ("application/javascript", "text/javascript"))

    css_resp = client.get("/css/app.css")
    assert css_resp.status_code == 200
    assert "text/css" in css_resp.headers["content-type"]

    # Web path traversal must also be blocked
    for bad_web in ("/js/%2e%2e/data/countries.json", "/%2e%2e/pyproject.toml"):
        resp = client.get(bad_web)
        assert resp.status_code in (400, 404)


def test_live_sync_partial_failure_preserves_campaign_state(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from server.app import create_app

    data_dir = tmp_path / "data"
    web_dir = tmp_path / "web"
    cache_dir = tmp_path / "cache"
    _copy_baseline_data(data_dir)

    immutable_files = ("countries.json", "hex_world.json", "cities.json", "sources.json")
    before_digests = {name: _sha256_bytes(data_dir / name) for name in immutable_files}

    def fake_get(self: httpx.Client, url: str, *args: Any, **kwargs: Any) -> httpx.Response:
        req = httpx.Request("GET", url)
        if "api.open-meteo.com" in url:
            # Succeed on batch 0, fail with 503 on subsequent batches to simulate partial failure
            if not getattr(fake_get, "_meteo_called", False):
                fake_get._meteo_called = True  # type: ignore[attr-defined]
                # Count latitudes in query
                lat_param = url.split("latitude=")[1].split("&")[0]
                count = len(lat_param.split(","))
                return httpx.Response(
                    200,
                    json=[
                        {
                            "current": {
                                "temperature_2m": 27.5,
                                "wind_speed_10m": 3.4,
                                "precipitation": 0.0,
                                "shortwave_radiation": 520.0,
                            }
                        }
                        for _ in range(count)
                    ],
                    request=req,
                )
            return httpx.Response(503, json={"error": "upstream busy"}, request=req)

        if "open.er-api.com" in url:
            return httpx.Response(
                200,
                json={"rates": {"USD": 1.0, "EGP": 49.5, "SAR": 3.75, "EUR": 0.94}},
                request=req,
            )

        if "eonet.gsfc.nasa.gov" in url:
            return httpx.Response(
                200,
                json={
                    "events": [
                        {
                            "id": "EONET_SERVER_TEST",
                            "title": "Red Sea Dust Plume",
                            "categories": [{"id": "dustHaze", "title": "Dust and Haze"}],
                            "geometry": [{"date": "2026-11-26T12:00:00Z", "type": "Point", "coordinates": [38.0, 21.5]}],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_SERVER_TEST",
                        }
                    ]
                },
                request=req,
            )

        if "earthquake.usgs.gov" in url:
            raise httpx.ConnectTimeout("Simulated USGS timeout")

        if url == RSS_FEEDS[0]["url"]:
            xml = b"""<?xml version="1.0"?><rss version="2.0"><channel>
                <item><title>Egypt opens Red Sea grid interconnector</title>
                <link>https://bbc.co.uk/egypt-grid</link><pubDate>Thu, 26 Nov 2026 12:00:00 GMT</pubDate></item>
            </channel></rss>"""
            return httpx.Response(200, content=xml, request=req)

        if url == RSS_FEEDS[8]["url"]:
            raise httpx.ReadTimeout("Simulated RT Arabic timeout")

        return httpx.Response(
            200,
            content=b'<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>',
            request=req,
        )

    monkeypatch.setattr(httpx.Client, "get", fake_get)

    test_app = create_app(data_dir=data_dir, web_dir=web_dir, cache_dir=cache_dir)
    client = TestClient(test_app)

    resp = client.post("/api/sync-live")
    assert resp.status_code == 200
    payload = resp.json()

    assert "overlay" in payload
    assert "check_report" in payload
    overlay = payload["overlay"]
    check_report = payload["check_report"]

    assert len(overlay["weather_by_iso3"]) == len(COUNTRIES) == 90
    assert overlay["feed_status"]["usgs"]["ok"] is False
    assert overlay["feed_status"]["usgs"]["status_tag"] == "CACHED"
    assert overlay["feed_status"]["rss:RT Arabic"]["ok"] is False
    assert overlay["feed_status"]["eonet"]["ok"] is True
    assert check_report["status"] in ("PASS", "WARN")

    # Baseline campaign/world artifacts MUST remain byte-for-byte identical
    for name in immutable_files:
        after_sha, after_bytes = _sha256_bytes(data_dir / name)
        before_sha, before_bytes = before_digests[name]
        assert after_sha == before_sha, f"{name} SHA-256 changed during /api/sync-live!"
        assert after_bytes == before_bytes, f"{name} bytes changed during /api/sync-live!"


def test_rebuild_baseline_endpoint(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import server.app as server_app

    data_dir = tmp_path / "data"
    web_dir = tmp_path / "web"
    cache_dir = tmp_path / "cache"
    data_dir.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    calls: list[tuple[str, tuple[Any, ...]]] = []

    def fake_build_world_artifacts(output_dir: Path, c_dir: Path, use_live: bool = True, radius_km: float = 55.0) -> dict[str, Any]:
        calls.append(("build", (output_dir, c_dir)))
        return {"hexes": [], "countries": {}, "cities": [], "sea_lanes": [], "sources": {"entries": []}}

    def fake_run_checks(d_dir: Path, sources_path: Path | None = None) -> dict[str, Any]:
        calls.append(("check", (d_dir, sources_path)))
        report = {
            "status": "PASS",
            "checked_at": "2026-11-26T14:20:00Z",
            "checks": [{"name": "country_count", "level": "PASS", "detail": "90/90"}],
            "summary": {"PASS": 1, "INFO": 0, "WARN": 0, "FAIL": 0, "country_count": 90},
        }
        (d_dir / "check_report.json").write_text(json.dumps(report), encoding="utf-8")
        return report

    monkeypatch.setattr(server_app, "build_world_artifacts", fake_build_world_artifacts)
    monkeypatch.setattr(server_app, "run_checks", fake_run_checks)

    test_app = server_app.create_app(data_dir=data_dir, web_dir=web_dir, cache_dir=cache_dir)
    client = TestClient(test_app)

    resp = client.post("/api/rebuild-baseline")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "PASS"
    assert body["check_report"]["status"] == "PASS"
    assert calls == [
        ("build", (data_dir, cache_dir)),
        ("check", (data_dir, data_dir / "sources.json")),
    ]


def test_sync_and_rebuild_serialize_with_lock(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import server.app as server_app

    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    active = 0
    max_active = 0
    guard = threading.Lock()

    def slow_sync(d_dir: Path, timeout: float = 10.0, use_live: bool = True) -> dict[str, Any]:
        nonlocal active, max_active
        with guard:
            active += 1
            max_active = max(max_active, active)
        time.sleep(0.05)
        with guard:
            active -= 1
        return {"synced_at": "2026-11-26T14:20:00Z", "weather_by_iso3": {}, "fx_rates": {}, "hazards": [], "news": [], "feed_status": {}}

    def fake_checks(d_dir: Path, sources_path: Path | None = None) -> dict[str, Any]:
        return {"status": "WARN", "checked_at": "2026-11-26T14:20:00Z", "checks": [], "summary": {}}

    monkeypatch.setattr(server_app, "sync_live_overlay", slow_sync)
    monkeypatch.setattr(server_app, "run_checks", fake_checks)

    test_app = server_app.create_app(data_dir=data_dir, web_dir=tmp_path / "web", cache_dir=tmp_path / "cache")

    async def _run_concurrent() -> list[int]:
        transport = httpx.ASGITransport(app=test_app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
            r1, r2 = await asyncio.gather(ac.post("/api/sync-live"), ac.post("/api/sync-live"))
            return [r1.status_code, r2.status_code]

    statuses = asyncio.run(_run_concurrent())
    assert statuses == [200, 200]
    assert max_active == 1
