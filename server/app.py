"""FastAPI local command server with safe JSON/static serving and serialized live sync."""

from __future__ import annotations

import asyncio
import json
import mimetypes
import re
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse

from data_pipeline.build_world import build_world_artifacts
from data_pipeline.check import run_checks
from data_pipeline.live_sync import sync_live_overlay

# Ensure Windows environments never serve ES modules as text/plain.
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")

_SAFE_JSON_FILENAME_RE = re.compile(r"^[a-z0-9_.-]+\.json$")

_STATIC_MEDIA_TYPES: dict[str, str] = {
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


def _read_json_dict(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        parsed = json.loads(path.read_text(encoding="utf-8"))
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _media_type_for(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in _STATIC_MEDIA_TYPES:
        return _STATIC_MEDIA_TYPES[ext]
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed or "application/octet-stream"


def create_app(
    data_dir: Path = Path("data"),
    web_dir: Path = Path("web"),
    cache_dir: Path = Path("data_pipeline/raw_cache"),
) -> FastAPI:
    """Create the Sovereign Generals local FastAPI application."""
    data_dir = Path(data_dir)
    web_dir = Path(web_dir)
    cache_dir = Path(cache_dir)

    fastapi_app = FastAPI(
        title="Sovereign Generals Local Server",
        version="0.1.0",
    )
    operation_lock = asyncio.Lock()
    fastapi_app.state.operation_lock = operation_lock

    @fastapi_app.get("/api/health")
    async def api_health() -> dict[str, Any]:
        countries_payload = _read_json_dict(data_dir / "countries.json")
        countries_map = countries_payload.get("countries") if countries_payload else None
        countries_count = len(countries_map) if isinstance(countries_map, dict) else 0

        report_payload = _read_json_dict(data_dir / "check_report.json")
        raw_status = report_payload.get("status") if report_payload else None
        check_status = raw_status if isinstance(raw_status, str) else "MISSING"

        overlay_payload = _read_json_dict(data_dir / "live_overlay.json")
        raw_synced = overlay_payload.get("synced_at") if overlay_payload else None
        live_synced_at = raw_synced if isinstance(raw_synced, str) else None

        return {
            "ok": True,
            "countries": countries_count,
            "check_status": check_status,
            "live_synced_at": live_synced_at,
        }

    @fastapi_app.get("/data/{filename}")
    async def get_data_artifact(filename: str) -> FileResponse:
        if not _SAFE_JSON_FILENAME_RE.fullmatch(filename) or ".." in filename:
            raise HTTPException(status_code=400, detail="Invalid data artifact filename.")

        data_root = data_dir.resolve()
        target = (data_root / filename).resolve()
        if target.parent != data_root:
            raise HTTPException(status_code=400, detail="Invalid data artifact path.")
        if not target.is_file():
            raise HTTPException(status_code=404, detail="Data artifact not found.")

        return FileResponse(
            target,
            media_type="application/json",
            headers={"Cache-Control": "no-store"},
        )

    @fastapi_app.post("/api/sync-live")
    async def api_sync_live() -> dict[str, Any]:
        async with operation_lock:
            overlay = await asyncio.to_thread(sync_live_overlay, data_dir)
            check_report = await asyncio.to_thread(run_checks, data_dir, data_dir / "sources.json")
            return {"overlay": overlay, "check_report": check_report}

    @fastapi_app.post("/api/rebuild-baseline")
    async def api_rebuild_baseline() -> dict[str, Any]:
        async with operation_lock:
            await asyncio.to_thread(build_world_artifacts, data_dir, cache_dir)
            check_report = await asyncio.to_thread(run_checks, data_dir, data_dir / "sources.json")
            status = check_report.get("status") if isinstance(check_report, dict) else "UNKNOWN"
            return {
                "status": str(status or "UNKNOWN"),
                "check_report": check_report,
            }

    @fastapi_app.get("/")
    async def serve_index():
        if web_dir.is_dir():
            web_root = web_dir.resolve()
            index_path = (web_root / "index.html").resolve()
            if index_path.parent == web_root and index_path.is_file():
                return FileResponse(index_path, media_type="text/html; charset=utf-8")
        return JSONResponse(
            {"detail": "Frontend assets not built yet (web/index.html missing)."},
            status_code=404,
        )

    @fastapi_app.get("/{asset_path:path}")
    async def serve_web_asset(asset_path: str) -> FileResponse:
        if (
            not asset_path
            or asset_path == "api"
            or asset_path.startswith("api/")
            or asset_path == "data"
            or asset_path.startswith("data/")
        ):
            raise HTTPException(status_code=404, detail="Not found.")

        if "\\" in asset_path or ".." in asset_path.split("/"):
            raise HTTPException(status_code=400, detail="Invalid asset path.")

        if not web_dir.is_dir():
            raise HTTPException(status_code=404, detail="Web directory not found.")

        web_root = web_dir.resolve()
        candidate = (web_root / asset_path).resolve()
        if not candidate.is_relative_to(web_root) or candidate == web_root:
            raise HTTPException(status_code=400, detail="Invalid asset path.")
        if not candidate.is_file():
            raise HTTPException(status_code=404, detail="Asset not found.")

        return FileResponse(candidate, media_type=_media_type_for(candidate))

    return fastapi_app


app = create_app()
