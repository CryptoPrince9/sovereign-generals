import json
import struct
import zipfile
from pathlib import Path

from scripts.build_markets import (
    ROOT,
    assemble_site,
    build_portal_zip,
    ensure_pwa_icons,
    validate_market_assets,
)


def test_pwa_icons_and_free_market_bundle(tmp_path: Path):
    web_dir = ROOT / "web"
    data_dir = ROOT / "data"

    generated = ensure_pwa_icons(web_dir)
    assert len(generated) == 3

    for sz in (192, 512):
        icon_bytes = (web_dir / "assets" / f"icon-{sz}.png").read_bytes()
        assert icon_bytes[:8] == b"\x89PNG\r\n\x1a\n"
        w, h = struct.unpack(">II", icon_bytes[16:24])
        assert (w, h) == (sz, sz)

    summary = validate_market_assets(web_dir)
    assert summary["footnote_ads_enabled"] is True
    assert len(summary["ready_for_markets"]) >= 5

    site_out = tmp_path / "_site"
    data_count = assemble_site(web_dir, data_dir, site_out)
    assert data_count >= 5
    assert (site_out / ".nojekyll").exists()
    assert (site_out / "index.html").exists()
    assert (site_out / "manifest.webmanifest").exists()
    assert (site_out / "sw.js").exists()
    assert (site_out / "ads.txt").exists()
    assert (site_out / "privacy.html").exists()

    zip_out = tmp_path / "dist" / "sovereign-generals-html5-portal.zip"
    zip_count = build_portal_zip(site_out, zip_out)
    assert zip_count >= 25
    assert zip_out.exists()
    with zipfile.ZipFile(zip_out, "r") as zf:
        names = set(zf.namelist())
        assert "index.html" in names
        assert "manifest.webmanifest" in names
        assert "js/monetization.js" in names
        assert "data/countries.json" in names
        manifest = json.loads(zf.read("manifest.webmanifest").decode("utf-8"))
        assert manifest["display"] == "standalone"
