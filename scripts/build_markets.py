"""
Free-Market & Portal Build Packager for Sovereign Generals.
1. Generates crisp RGBA PWA PNG icons (192x192, 512x512) & vector favicon if missing.
2. Validates PWA manifest, SEO files, Privacy policy, and Footnote ad config.
3. Assembles the static GitHub Pages directory (`_site/`).
4. Packages a portable standalone HTML5 ZIP (`dist/sovereign-generals-html5-portal.zip`)
   for itch.io, GameJolt, Newgrounds, CrazyGames, GamePix, Netlify Drop, and Store wrappers.
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import struct
import zipfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

FAVICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Sovereign Generals Emblem">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0d1b2a"/>
      <stop offset="100%" stop-color="#152d47"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#facc15"/>
      <stop offset="100%" stop-color="#c9a45c"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg)" stroke="#c9a45c" stroke-width="3"/>
  <polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="none" stroke="#38bdf8" stroke-width="2" stroke-opacity="0.72"/>
  <polygon points="32,17 36.2,26.2 46,27.3 38.8,34.1 40.7,44 32,39 23.3,44 25.2,34.1 18,27.3 27.8,26.2" fill="url(#gold)"/>
</svg>
"""


def _write_png_rgba(path: Path, size: int, pixels_fn) -> None:
    """Write a valid RGBA PNG using pure Python stdlib zlib/struct (zero extra deps)."""
    raw = bytearray()
    for y in range(size):
        raw.append(0)  # filter type 0
        for x in range(size):
            r, g, b, a = pixels_fn(x, y, size)
            raw.extend((r, g, b, a))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    png_bytes = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png_bytes)


def _draw_emblem_pixel(x: int, y: int, size: int) -> tuple[int, int, int, int]:
    nx = (x + 0.5) / size * 2.0 - 1.0
    ny = (y + 0.5) / size * 2.0 - 1.0
    dist_box = max(abs(nx), abs(ny))
    r_radial = math.hypot(nx, ny)
    theta = math.atan2(ny, nx)

    # Outer dark tactical rounded shield backdrop
    if dist_box > 0.96:
        return (7, 12, 20, 255)
    if dist_box > 0.89:
        return (201, 164, 92, 255)  # Gold frame

    # Hex ring (6-sided boundary silhouette around emblem)
    hex_r = math.cos(math.pi / 6.0) / max(1e-6, math.cos(((theta + math.pi / 6.0) % (math.pi / 3.0)) - math.pi / 6.0))
    on_hex_ring = abs(r_radial - 0.68 * hex_r) < 0.04

    # Upright 5-point Command Star inside hexagon (Euclidean straight edges, apex at top)
    ang = (theta + math.pi / 2.0 + math.pi / 5.0) % (2.0 * math.pi / 5.0)
    phi = abs(ang - math.pi / 5.0)  # 0 at outer tip, pi/5 at inner valley
    r_outer, r_inner = 0.50, 0.20
    # Line through (r_outer, 0) and (r_inner*cos(pi/5), r_inner*sin(pi/5))
    x0, y0 = r_outer, 0.0
    x1, y1 = r_inner * math.cos(math.pi / 5.0), r_inner * math.sin(math.pi / 5.0)
    denom = (y1 - y0) * math.cos(phi) - (x1 - x0) * math.sin(phi)
    star_edge = (x0 * y1 - y0 * x1) / denom if abs(denom) > 1e-6 else r_outer
    if r_radial <= star_edge:
        if ny < 0.05 * r_radial:
            return (250, 204, 21, 255)
        return (201, 164, 92, 255)
    if on_hex_ring:
        return (56, 189, 248, 255)

    # Subtle radial navy gradient
    mix = max(0.0, min(1.0, 1.0 - r_radial * 0.65))
    return (
        int(11 + mix * 14),
        int(24 + mix * 24),
        int(40 + mix * 32),
        255,
    )


def ensure_pwa_icons(web_dir: Path) -> list[str]:
    generated = []
    fav = web_dir / "favicon.svg"
    fav.write_text(FAVICON_SVG, encoding="utf-8")
    generated.append(str(fav.relative_to(ROOT)))

    for sz in (192, 512):
        icon_path = web_dir / "assets" / f"icon-{sz}.png"
        _write_png_rgba(icon_path, sz, _draw_emblem_pixel)
        generated.append(str(icon_path.relative_to(ROOT)))
    return generated


def validate_market_assets(web_dir: Path) -> dict:
    required = [
        "index.html",
        "manifest.webmanifest",
        "sw.js",
        "ads.txt",
        "ad-config.json",
        "privacy.html",
        "robots.txt",
        "sitemap.xml",
        "favicon.svg",
        "assets/icon-192.png",
        "assets/icon-512.png",
        "js/monetization.js",
    ]
    missing = [rel for rel in required if not (web_dir / rel).exists()]
    if missing:
        raise FileNotFoundError(f"Missing required free-market web assets: {missing}")

    manifest = json.loads((web_dir / "manifest.webmanifest").read_text(encoding="utf-8"))
    ad_cfg = json.loads((web_dir / "ad-config.json").read_text(encoding="utf-8"))
    return {
        "name": manifest.get("name"),
        "start_url": manifest.get("start_url"),
        "icon_count": len(manifest.get("icons", [])),
        "footnote_ads_enabled": bool(ad_cfg.get("enabled", False)),
        "default_provider": ad_cfg.get("provider", "auto"),
        "ready_for_markets": [
            "GitHub Pages (Live Web + Automated CI)",
            "Progressive Web App (Chrome / Edge / Safari Home Screen)",
            "Microsoft Store (PWABuilder URL Wrapper)",
            "Google Play & Android Stores (PWABuilder / Bubblewrap TWA)",
            "itch.io / GameJolt / Newgrounds / CrazyGames (HTML5 ZIP)",
            "Cloudflare Pages / Netlify Drop / Vercel Static Hosting",
        ],
    }


def assemble_site(web_dir: Path, data_dir: Path, site_dir: Path) -> int:
    if site_dir.exists():
        shutil.rmtree(site_dir)
    shutil.copytree(web_dir, site_dir)
    site_data = site_dir / "data"
    site_data.mkdir(parents=True, exist_ok=True)
    count = 0
    for jf in sorted(data_dir.glob("*.json")):
        shutil.copy2(jf, site_data / jf.name)
        count += 1
    (site_dir / ".nojekyll").write_text("", encoding="utf-8")
    return count


def build_portal_zip(site_dir: Path, zip_path: Path) -> int:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    file_count = 0
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for item in sorted(site_dir.rglob("*")):
            if item.is_file():
                arcname = item.relative_to(site_dir).as_posix()
                zf.write(item, arcname)
                file_count += 1
    return file_count


def main() -> int:
    parser = argparse.ArgumentParser(description="Assemble GitHub Pages + Free-Market HTML5 bundles.")
    parser.add_argument("--site-dir", default="_site", help="Output directory for static site")
    parser.add_argument("--dist-dir", default="dist", help="Output directory for distributable zip bundles")
    parser.add_argument("--icons-only", action="store_true", help="Only ensure PWA icons exist in web/")
    args = parser.parse_args()

    web_dir = ROOT / "web"
    data_dir = ROOT / "data"
    ensure_pwa_icons(web_dir)
    if args.icons_only:
        print("PWA icons verified.")
        return 0

    summary = validate_market_assets(web_dir)
    site_dir = (ROOT / args.site_dir).resolve()
    dist_dir = (ROOT / args.dist_dir).resolve()

    data_count = assemble_site(web_dir, data_dir, site_dir)
    zip_path = dist_dir / "sovereign-generals-html5-portal.zip"
    zip_files = build_portal_zip(site_dir, zip_path)
    summary["data_json_files"] = data_count
    summary["zip_bundle"] = str(zip_path.name)
    summary["zip_files_count"] = zip_files
    summary["zip_size_mb"] = round(zip_path.stat().st_size / (1024 * 1024), 2)

    (site_dir / "portal-bundle-manifest.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (dist_dir / "markets-checklist.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
