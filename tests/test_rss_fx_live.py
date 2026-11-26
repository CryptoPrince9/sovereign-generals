"""TDD tests for Task 4: live telemetry overlay & bilingual 11-feed RSS matcher."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from data_pipeline.countries_catalog import COUNTRIES


def test_arabic_english_rss_matching_and_dedup_cooldown():
    from data_pipeline.rss_matcher import (
        RSS_FEEDS,
        match_rss_items,
        normalize_arabic,
        parse_rss_xml,
    )

    # 1. Exact 11 RSS feeds required by specification
    assert len(RSS_FEEDS) == 11
    feed_names = [f["outlet"] for f in RSS_FEEDS]
    assert feed_names == [
        "BBC Africa",
        "BBC Middle East",
        "BBC Asia",
        "BBC Europe",
        "Al Jazeera",
        "Sky News World",
        "Sky News Arabia",
        "RT News",
        "RT Arabic",
        "Al Arabiya",
        "Al Qahera News",
    ]
    assert {f["lang"] for f in RSS_FEEDS} == {"en", "ar"}

    # 2. Arabic normalization: tashkeel, tatweel, hamza variants, taa marbuta, alif maqsura, punctuation
    raw_ar = "الجمهوريّة العربيّة المِصْرِيّة — أزمةُ المِيَاهِ في مَرْسَى مَطْرُوح!"
    norm_ar = normalize_arabic(raw_ar)
    assert norm_ar == "الجمهوريه العربيه المصريه ازمه المياه في مرسي مطروح"

    # 3. RSS 2.0 and Atom XML parsing
    rss_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>Test Feed</title>
        <item>
          <title>Egypt expands Suez Canal solar grid</title>
          <link>https://example.com/egypt-suez</link>
          <pubDate>Thu, 26 Nov 2026 10:00:00 GMT</pubDate>
        </item>
      </channel>
    </rss>"""
    atom_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <title>Atom Test</title>
      <entry>
        <title>Port Sudan shipping corridor resumes</title>
        <link href="https://example.com/port-sudan" rel="alternate" />
        <updated>2026-11-26T10:30:00Z</updated>
      </entry>
    </feed>"""

    rss_items = parse_rss_xml(rss_xml, outlet="BBC Africa", lang="en")
    atom_items = parse_rss_xml(atom_xml, outlet="Al Jazeera", lang="en")
    assert len(rss_items) == 1
    assert rss_items[0]["title"] == "Egypt expands Suez Canal solar grid"
    assert rss_items[0]["outlet"] == "BBC Africa"
    assert rss_items[0]["lang"] == "en"
    assert rss_items[0]["url"] == "https://example.com/egypt-suez"
    assert rss_items[0]["published"]

    assert len(atom_items) == 1
    assert atom_items[0]["title"] == "Port Sudan shipping corridor resumes"
    assert atom_items[0]["url"] == "https://example.com/port-sudan"

    # 4. Bilingual matching + word-boundary & longest-match entity disambiguation
    sample_items = [
        {
            "title": "Nigeria expands Lagos port infrastructure amid trade surge",
            "outlet": "BBC Africa",
            "lang": "en",
            "url": "https://example.com/1",
            "published": "2026-11-26T09:00:00Z",
        },
        {
            "title": "Somalia faces severe drought emergency around Mogadishu",
            "outlet": "BBC Africa",
            "lang": "en",
            "url": "https://example.com/2",
            "published": "2026-11-26T09:05:00Z",
        },
        {
            "title": "South Sudan ceasefire talks resume in Juba",
            "outlet": "Al Jazeera",
            "lang": "en",
            "url": "https://example.com/3",
            "published": "2026-11-26T09:10:00Z",
        },
        {
            "title": "Equatorial Guinea boosts offshore gas output in Malabo",
            "outlet": "BBC Africa",
            "lang": "en",
            "url": "https://example.com/4",
            "published": "2026-11-26T09:15:00Z",
        },
        {
            "title": "Guinea-Bissau prepares for legislative elections",
            "outlet": "BBC Africa",
            "lang": "en",
            "url": "https://example.com/5",
            "published": "2026-11-26T09:20:00Z",
        },
        {
            "title": "Democratic Republic of the Congo mines expand copper exports from Kinshasa",
            "outlet": "BBC Africa",
            "lang": "en",
            "url": "https://example.com/6",
            "published": "2026-11-26T09:25:00Z",
        },
        {
            "title": "Roman history museum welcomes woman leaders summit",
            "outlet": "BBC Europe",
            "lang": "en",
            "url": "https://example.com/7",
            "published": "2026-11-26T09:30:00Z",
        },
        {
            "title": "سلطنة عُمان توقّع اتفاقية طاقة شمسية في مسقط",
            "outlet": "Sky News Arabia",
            "lang": "ar",
            "url": "https://example.com/8",
            "published": "2026-11-26T09:35:00Z",
        },
        {
            "title": "قمة اقتصادية في العاصمة الأردنية عمّان لبحث التجارة",
            "outlet": "Al Qahera News",
            "lang": "ar",
            "url": "https://example.com/9",
            "published": "2026-11-26T09:40:00Z",
        },
        {
            "title": "القَاهِرَةُ تشهدُ إطلاقَ مشروعِ ربطٍ كهربائيّ جديدٍ في مِصْرَ",
            "outlet": "RT Arabic",
            "lang": "ar",
            "url": "https://example.com/10",
            "published": "2026-11-26T09:45:00Z",
        },
        # Duplicate / overlapping cross-outlet headlines (should deduplicate cleanly)
        {
            "title": "Egypt and Saudi Arabia sign Red Sea power grid cable deal",
            "outlet": "BBC Middle East",
            "lang": "en",
            "url": "https://example.com/11a",
            "published": "2026-11-26T10:00:00Z",
        },
        {
            "title": "Saudi Arabia and Egypt sign Red Sea power grid cable deal",
            "outlet": "Al Jazeera",
            "lang": "en",
            "url": "https://example.com/11b",
            "published": "2026-11-26T10:02:00Z",
        },
        # High-severity conflict item
        {
            "title": "Sudan airstrike and heavy military clashes reported near Khartoum",
            "outlet": "Al Jazeera",
            "lang": "en",
            "url": "https://example.com/12",
            "published": "2026-11-26T10:10:00Z",
        },
    ]

    matched = match_rss_items(sample_items, COUNTRIES)
    by_url = {item["url"]: item for item in matched}

    # Word-boundary & longest-match checks
    assert "NGA" in by_url["https://example.com/1"]["matched_iso3"]
    assert "NER" not in by_url["https://example.com/1"]["matched_iso3"]

    assert "SOM" in by_url["https://example.com/2"]["matched_iso3"]
    assert "MLI" not in by_url["https://example.com/2"]["matched_iso3"]
    assert by_url["https://example.com/2"]["topic"] == "climate"

    assert "SSD" in by_url["https://example.com/3"]["matched_iso3"]
    assert "SDN" not in by_url["https://example.com/3"]["matched_iso3"]

    assert "GNQ" in by_url["https://example.com/4"]["matched_iso3"]
    assert "GIN" not in by_url["https://example.com/4"]["matched_iso3"]

    assert "GNB" in by_url["https://example.com/5"]["matched_iso3"]
    assert "GIN" not in by_url["https://example.com/5"]["matched_iso3"]

    assert "COD" in by_url["https://example.com/6"]["matched_iso3"]
    assert "COG" not in by_url["https://example.com/6"]["matched_iso3"]

    # "Roman" / "woman" must NOT match Oman (OMN)
    if "https://example.com/7" in by_url:
        assert "OMN" not in by_url["https://example.com/7"]["matched_iso3"]

    # Arabic Oman vs Amman disambiguation
    assert "OMN" in by_url["https://example.com/8"]["matched_iso3"]
    assert "JOR" not in by_url["https://example.com/8"]["matched_iso3"]
    assert by_url["https://example.com/8"]["topic"] == "energy"

    assert "JOR" in by_url["https://example.com/9"]["matched_iso3"]
    assert "OMN" not in by_url["https://example.com/9"]["matched_iso3"]

    assert "EGY" in by_url["https://example.com/10"]["matched_iso3"]

    # Cross-outlet deduplication: 11a and 11b should collapse into one entry
    dup_entries = [
        item for item in matched
        if "power grid cable deal" in item["title"].lower()
    ]
    assert len(dup_entries) == 1
    assert set(dup_entries[0]["matched_iso3"]) >= {"EGY", "SAU"}
    assert len(dup_entries[0]["id_hash"]) == 16
    assert dup_entries[0]["topic"] in {"energy", "infrastructure"}

    # Conflict severity = 3
    conflict_item = by_url["https://example.com/12"]
    assert "SDN" in conflict_item["matched_iso3"]
    assert conflict_item["topic"] == "conflict"
    assert conflict_item["severity"] == 3


def test_live_sync_partial_timeout_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    from data_pipeline.live_sync import sync_live_overlay
    from data_pipeline.rss_matcher import RSS_FEEDS

    # Create protected baseline files that MUST remain untouched
    countries_path = tmp_path / "countries.json"
    hex_path = tmp_path / "hex_world.json"
    countries_bytes = json.dumps({"countries": {"EGY": {"name": "Egypt"}}}).encode("utf-8")
    hex_bytes = json.dumps({"hexes": [{"id": 0, "owner_iso3": "EGY"}]}).encode("utf-8")
    countries_path.write_bytes(countries_bytes)
    hex_path.write_bytes(hex_bytes)

    # Pre-seed cached live_overlay.json
    cached_weather = {
        iso3: {
            "temp_c": 21.5,
            "wind_ms": 3.5,
            "precip_mm": 0.0,
            "solar_kw": 0.45,
            "source_tag": "LIVE",
        }
        for iso3 in COUNTRIES
    }
    cached_overlay = {
        "synced_at": "2026-11-25T12:00:00Z",
        "weather_by_iso3": cached_weather,
        "fx_rates": {
            "base": "USD",
            "updated_at": "2026-11-25T12:00:00Z",
            "rates": {"USD": 1.0, "EGP": 49.25, "SAR": 3.75},
            "source_tag": "LIVE",
        },
        "hazards": [
            {
                "id": "usgs_cached_01",
                "source": "USGS",
                "title": "M 5.1 - Cached Quake near Tehran",
                "category": "Earthquake",
                "lat": 35.7,
                "lon": 51.4,
                "magnitude": 5.1,
                "matched_iso3": "IRN",
                "timestamp": "2026-11-25T10:00:00Z",
                "url": "https://earthquake.usgs.gov/cached",
                "source_tag": "LIVE",
            }
        ],
        "news": [
            {
                "id_hash": hashlib.sha256(b"cached_rt_ar").hexdigest()[:16],
                "title": "مصر توقع اتفاقية غاز جديدة في القاهرة",
                "outlet": "RT Arabic",
                "lang": "ar",
                "url": "https://arabic.rt.com/cached",
                "published": "2026-11-25T11:00:00Z",
                "matched_iso3": ["EGY"],
                "topic": "energy",
                "severity": 1,
                "source_tag": "LIVE",
            }
        ],
        "feed_status": {},
    }
    (tmp_path / "live_overlay.json").write_text(
        json.dumps(cached_overlay, ensure_ascii=False),
        encoding="utf-8",
    )

    sorted_isos = sorted(COUNTRIES.keys())
    batch0_count = min(30, len(sorted_isos))

    def _mock_response(status_code: int, payload: Any = None, content: bytes | None = None) -> httpx.Response:
        req = httpx.Request("GET", "https://mock.local")
        if content is not None:
            return httpx.Response(status_code=status_code, content=content, request=req)
        return httpx.Response(status_code=status_code, json=payload, request=req)

    open_meteo_calls = {"count": 0}

    def fake_get(self: httpx.Client, url: str, *args: Any, **kwargs: Any) -> httpx.Response:
        if "api.open-meteo.com/v1/forecast" in url:
            idx = open_meteo_calls["count"]
            open_meteo_calls["count"] += 1
            if idx == 0:
                return _mock_response(
                    200,
                    payload=[
                        {
                            "current": {
                                "temperature_2m": 29.5,
                                "wind_speed_10m": 5.2,
                                "precipitation": 0.4,
                                "shortwave_radiation": 620.0,
                            }
                        }
                        for _ in range(batch0_count)
                    ],
                )
            if idx == 1:
                raise httpx.ReadTimeout("Simulated Open-Meteo batch 1 timeout")
            return _mock_response(500, payload={"error": "server error"})

        if "open.er-api.com" in url:
            return _mock_response(503, payload={"result": "error"})

        if "eonet.gsfc.nasa.gov" in url:
            return _mock_response(
                200,
                payload={
                    "events": [
                        {
                            "id": "EONET_LIVE_1",
                            "title": "Red Sea Tropical Cyclone Alert",
                            "categories": [{"id": "severeStorms", "title": "Severe Storms"}],
                            "geometry": [{"date": "2026-11-26T09:00:00Z", "type": "Point", "coordinates": [38.0, 19.0]}],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_LIVE_1",
                        },
                        {
                            "id": "EONET_OUTSIDE",
                            "title": "Antarctic Ice Shelf Anomaly",
                            "categories": [{"id": "seaLakeIce", "title": "Sea and Lake Ice"}],
                            "geometry": [{"date": "2026-11-26T09:00:00Z", "type": "Point", "coordinates": [0.0, -82.0]}],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_OUTSIDE",
                        },
                    ]
                },
            )

        if "earthquake.usgs.gov" in url:
            raise httpx.ConnectTimeout("Simulated USGS timeout")

        # RSS feeds: BBC Africa & Al Jazeera succeed, RT Arabic times out, Sky News Arabia returns 403, others empty valid RSS
        if url == RSS_FEEDS[0]["url"]:  # BBC Africa
            xml = b"""<?xml version="1.0"?><rss version="2.0"><channel>
                <item><title>Kenya launches Mombasa port rail corridor</title>
                <link>https://bbc.co.uk/kenya-rail</link><pubDate>Thu, 26 Nov 2026 11:00:00 GMT</pubDate></item>
            </channel></rss>"""
            return _mock_response(200, content=xml)
        if url == RSS_FEEDS[4]["url"]:  # Al Jazeera
            xml = b"""<?xml version="1.0"?><rss version="2.0"><channel>
                <item><title>Morocco solar plant reaches record output in Rabat</title>
                <link>https://aljazeera.com/morocco-solar</link><pubDate>Thu, 26 Nov 2026 11:15:00 GMT</pubDate></item>
            </channel></rss>"""
            return _mock_response(200, content=xml)
        if url == RSS_FEEDS[8]["url"]:  # RT Arabic
            raise httpx.ReadTimeout("Simulated RT Arabic timeout")
        if url == RSS_FEEDS[6]["url"]:  # Sky News Arabia
            return _mock_response(403, content=b"Forbidden")

        return _mock_response(
            200,
            content=b'<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>',
        )

    monkeypatch.setattr(httpx.Client, "get", fake_get)

    overlay = sync_live_overlay(tmp_path, timeout=2.0, use_live=True)

    # Canonical top-level schema
    assert set(overlay.keys()) >= {
        "synced_at",
        "weather_by_iso3",
        "fx_rates",
        "hazards",
        "news",
        "feed_status",
    }
    assert (tmp_path / "live_overlay.json").exists()

    # Weather: 197 nations preserved; batch 0 LIVE, batch 1 & 2 CACHED
    wx = overlay["weather_by_iso3"]
    assert len(wx) == len(COUNTRIES)
    first_batch_iso = sorted_isos[0]
    second_batch_iso = sorted_isos[30]
    assert wx[first_batch_iso]["source_tag"] == "LIVE"
    assert wx[first_batch_iso]["temp_c"] == 29.5
    assert wx[second_batch_iso]["source_tag"] == "CACHED"
    assert wx[second_batch_iso]["temp_c"] == 21.5

    # FX fell back cleanly to cache
    assert overlay["fx_rates"]["source_tag"] == "CACHED"
    assert overlay["fx_rates"]["rates"]["EGP"] == 49.25

    # Hazards: live in-theatre EONET kept, out-of-theatre California excluded, cached USGS preserved
    hazard_ids = {h["id"] for h in overlay["hazards"]}
    assert "EONET_LIVE_1" in hazard_ids
    assert "EONET_OUTSIDE" not in hazard_ids
    assert "usgs_cached_01" in hazard_ids
    eonet_item = next(h for h in overlay["hazards"] if h["id"] == "EONET_LIVE_1")
    assert eonet_item["source_tag"] == "LIVE"
    assert eonet_item["matched_iso3"] in COUNTRIES

    # News: live BBC Africa & Al Jazeera + cached RT Arabic preserved
    outlets_in_news = {n["outlet"] for n in overlay["news"]}
    assert "BBC Africa" in outlets_in_news
    assert "Al Jazeera" in outlets_in_news
    assert "RT Arabic" in outlets_in_news

    # Feed status records failures & successes accurately
    assert overlay["feed_status"]["fx"]["status_tag"] == "CACHED"
    assert overlay["feed_status"]["fx"]["ok"] is False
    assert overlay["feed_status"]["eonet"]["status_tag"] == "LIVE"
    assert overlay["feed_status"]["usgs"]["status_tag"] == "CACHED"
    assert overlay["feed_status"]["rss:RT Arabic"]["status_tag"] == "CACHED"
    assert overlay["feed_status"]["rss:Sky News Arabia"]["ok"] is False

    # Baseline files MUST NOT be touched
    assert countries_path.read_bytes() == countries_bytes
    assert hex_path.read_bytes() == hex_bytes


def test_eonet_mixed_polygon_point_and_malformed_geometry(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    from data_pipeline.live_sync import sync_live_overlay

    def fake_get(self: httpx.Client, url: str, *args: Any, **kwargs: Any) -> httpx.Response:
        req = httpx.Request("GET", url)
        if "eonet.gsfc.nasa.gov" in url:
            return httpx.Response(
                200,
                json={
                    "events": [
                        {
                            "id": "EONET_POLY_IN_THEATRE",
                            "title": "Nile Delta Flood Polygon",
                            "categories": [{"id": "floods", "title": "Floods"}],
                            "geometry": [
                                {
                                    "date": "2026-11-26T10:00:00Z",
                                    "type": "Polygon",
                                    "coordinates": [
                                        [
                                            [30.0, 30.0],
                                            [32.0, 30.0],
                                            [32.0, 32.0],
                                            [30.0, 32.0],
                                            [30.0, 30.0],
                                        ]
                                    ],
                                }
                            ],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_POLY_IN_THEATRE",
                        },
                        {
                            "id": "EONET_POINT_IN_THEATRE",
                            "title": "Arabian Sea Cyclone",
                            "categories": [{"id": "severeStorms", "title": "Severe Storms"}],
                            "geometry": [
                                {
                                    "date": "2026-11-26T11:00:00Z",
                                    "type": "Point",
                                    "coordinates": [58.4, 23.6],
                                }
                            ],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_POINT_IN_THEATRE",
                        },
                        {
                            "id": "EONET_BAD_GEOM",
                            "title": "Malformed Geometry Event",
                            "categories": [{"id": "wildfires", "title": "Wildfires"}],
                            "geometry": [
                                {
                                    "date": "2026-11-26T11:30:00Z",
                                    "type": "Polygon",
                                    "coordinates": [["bad", "coords"]],
                                }
                            ],
                            "link": "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_BAD_GEOM",
                        },
                    ]
                },
                request=req,
            )
        if "open.er-api.com" in url:
            return httpx.Response(200, json={"rates": {"USD": 1.0, "EGP": 49.0}}, request=req)
        if "earthquake.usgs.gov" in url:
            return httpx.Response(200, json={"features": []}, request=req)
        if "api.open-meteo.com" in url:
            return httpx.Response(500, json={}, request=req)
        return httpx.Response(
            200,
            content=b'<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>',
            request=req,
        )

    monkeypatch.setattr(httpx.Client, "get", fake_get)

    overlay = sync_live_overlay(tmp_path, timeout=2.0, use_live=True)
    assert overlay["feed_status"]["eonet"]["ok"] is True
    assert overlay["feed_status"]["eonet"]["status_tag"] == "LIVE"
    assert overlay["feed_status"]["eonet"]["count"] == 2

    by_id = {h["id"]: h for h in overlay["hazards"]}
    assert set(by_id.keys()) == {"EONET_POLY_IN_THEATRE", "EONET_POINT_IN_THEATRE"}
    assert by_id["EONET_POLY_IN_THEATRE"]["lat"] == 31.0
    assert by_id["EONET_POLY_IN_THEATRE"]["lon"] == 31.0
    assert by_id["EONET_POLY_IN_THEATRE"]["matched_iso3"] == "EGY"
    assert by_id["EONET_POINT_IN_THEATRE"]["matched_iso3"] == "OMN"


def test_google_news_publisher_suffix_stripping_and_boilerplate_skip():
    from data_pipeline.rss_matcher import match_rss_items, parse_rss_xml

    rss_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0">
      <channel>
        <title>Al Qahera News</title>
        <item>
          <title>\xd8\xa7\xd9\x84\xd8\xb5\xd9\x81\xd8\xad\xd8\xa9 \xd8\xa7\xd9\x84\xd8\xb1\xd8\xa6\xd9\x8a\xd8\xb3\xd9\x8a\xd8\xa9 | \xd8\xa7\xd9\x84\xd9\x82\xd8\xa7\xd9\x87\xd8\xb1\xd8\xa9 \xd8\xa7\xd9\x84\xd8\xa7\xd8\xae\xd8\xa8\xd8\xa7\xd8\xb1\xd9\x8a\xd8\xa9</title>
          <link>https://alqaheranews.net/</link>
        </item>
        <item>
          <title>\xd8\xa7\xd9\x84\xd9\x8a\xd8\xa7\xd8\xa8\xd8\xa7\xd9\x86 \xd8\xaa\xd9\x86\xd8\xaa\xd8\xac \xd8\xa3\xd9\x88\xd9\x84 \xd8\xba\xd8\xb3\xd8\xa7\xd9\x84\xd8\xa9 - \xd8\xa7\xd9\x84\xd9\x82\xd8\xa7\xd9\x87\xd8\xb1\xd8\xa9 \xd8\xa7\xd9\x84\xd8\xa7\xd8\xae\xd8\xa8\xd8\xa7\xd8\xb1\xd9\x8a\xd8\xa9</title>
          <link>https://alqaheranews.net/japan</link>
        </item>
        <item>
          <title>\xd9\x85\xd8\xb5\xd8\xb1 \xd8\xaa\xd9\x81\xd8\xaa\xd8\xaa\xd8\xad \xd9\x85\xd8\xad\xd8\xb7\xd8\xa9 \xd8\xb7\xd8\xa7\xd9\x82\xd8\xa9 \xd8\xb4\xd9\x85\xd8\xb3\xd9\x8a\xd8\xa9 \xd8\xac\xd8\xaf\xd9\x8a\xd8\xaf\xd8\xa9 - \xd8\xa7\xd9\x84\xd9\x82\xd8\xa7\xd9\x87\xd8\xb1\xd8\xa9 \xd8\xa7\xd9\x84\xd8\xa7\xd8\xae\xd8\xa8\xd8\xa7\xd8\xb1\xd9\x8a\xd8\xa9</title>
          <link>https://alqaheranews.net/egypt-solar</link>
        </item>
      </channel>
    </rss>"""

    parsed = parse_rss_xml(rss_xml, outlet="Al Qahera News", lang="ar")
    assert len(parsed) == 2
    assert all("الصفحة الرئيسية" not in item["title"] for item in parsed)

    matched = match_rss_items(
        parsed
        + [
            {
                "title": "الصفحة الرئيسية | القاهرة الاخبارية",
                "outlet": "Al Qahera News",
                "lang": "ar",
                "url": "https://alqaheranews.net/home",
                "published": "",
            },
            {
                "title": "بث مباشر - القاهرة الاخبارية",
                "outlet": "Al Qahera News",
                "lang": "ar",
                "url": "https://alqaheranews.net/live",
                "published": "",
            },
            {
                "title": "رياضة - القاهرة الاخبارية",
                "outlet": "Al Qahera News",
                "lang": "ar",
                "url": "https://alqaheranews.net/sports",
                "published": "",
            },
            {
                "title": "Home | Al Arabiya English",
                "outlet": "Al Arabiya",
                "lang": "en",
                "url": "https://alarabiya.net/home",
                "published": "",
            },
        ],
        COUNTRIES,
    )
    by_url = {item["url"]: item for item in matched}
    assert "https://alqaheranews.net/home" not in by_url
    assert "https://alqaheranews.net/live" not in by_url
    assert "https://alqaheranews.net/sports" not in by_url
    assert "https://alarabiya.net/home" not in by_url
    assert by_url["https://alqaheranews.net/japan"]["matched_iso3"] == ["JPN"]
    assert by_url["https://alqaheranews.net/egypt-solar"]["matched_iso3"] == ["EGY"]


def test_usgs_hazards_exclude_out_of_theatre_over_450km(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    from data_pipeline.live_sync import sync_live_overlay

    # Seed hex_world.json with representative owned land hexes so haversine checks run against land hexes
    (tmp_path / "hex_world.json").write_text(
        json.dumps(
            {
                "hexes": [
                    {"id": 0, "owner_iso3": "PHL", "water": False, "lat": 14.5995, "lon": 120.9842},
                    {"id": 1, "owner_iso3": "IDN", "water": False, "lat": -0.3849, "lon": 122.9500},
                    {"id": 2, "owner_iso3": "TUR", "water": False, "lat": 37.0918, "lon": 27.7790},
                    {"id": 3, "owner_iso3": "MAR", "water": False, "lat": 34.0209, "lon": -6.8416},
                ]
            }
        ),
        encoding="utf-8",
    )

    usgs_features = [
        # Out-of-theatre (> 450 km from any owned land hex) inside THEATRE_BOUNDS
        {
            "id": "eq_japan_out",
            "geometry": {"type": "Point", "coordinates": [140.0, 34.5]},
            "properties": {"title": "M 5.4 - Off Tokyo, Japan", "mag": 5.4, "time": 1764150000000},
        },
        {
            "id": "eq_taiwan_out",
            "geometry": {"type": "Point", "coordinates": [121.8, 25.0]},
            "properties": {"title": "M 5.1 - Northern Taiwan", "mag": 5.1, "time": 1764150100000},
        },
        {
            "id": "eq_palau_out",
            "geometry": {"type": "Point", "coordinates": [134.5, 7.5]},
            "properties": {"title": "M 4.9 - Near Koror, Palau", "mag": 4.9, "time": 1764150200000},
        },
        # Legitimate in-theatre earthquakes (<= 450 km)
        {
            "id": "eq_phl_in",
            "geometry": {"type": "Point", "coordinates": [121.2, 14.3]},
            "properties": {"title": "M 4.8 - Luzon, Philippines", "mag": 4.8, "time": 1764150300000},
        },
        {
            "id": "eq_idn_in",
            "geometry": {"type": "Point", "coordinates": [123.0, -0.4]},
            "properties": {"title": "M 5.0 - Luwuk, Indonesia", "mag": 5.0, "time": 1764150400000},
        },
        {
            "id": "eq_tur_in",
            "geometry": {"type": "Point", "coordinates": [27.8, 37.1]},
            "properties": {"title": "M 4.7 - Mugla, Turkey", "mag": 4.7, "time": 1764150500000},
        },
        {
            "id": "eq_mar_in",
            "geometry": {"type": "Point", "coordinates": [-5.4, 35.2]},
            "properties": {"title": "M 4.9 - Rif, Morocco", "mag": 4.9, "time": 1764150600000},
        },
    ]

    def fake_get(self: httpx.Client, url: str, *args: Any, **kwargs: Any) -> httpx.Response:
        req = httpx.Request("GET", url)
        if "earthquake.usgs.gov" in url:
            return httpx.Response(200, json={"features": usgs_features}, request=req)
        if "eonet.gsfc.nasa.gov" in url:
            return httpx.Response(200, json={"events": []}, request=req)
        if "open.er-api.com" in url:
            return httpx.Response(200, json={"rates": {"USD": 1.0, "EGP": 49.0}}, request=req)
        if "api.open-meteo.com" in url:
            return httpx.Response(500, json={}, request=req)
        return httpx.Response(
            200,
            content=b'<?xml version="1.0"?><rss version="2.0"><channel></channel></rss>',
            request=req,
        )

    monkeypatch.setattr(httpx.Client, "get", fake_get)

    overlay = sync_live_overlay(tmp_path, timeout=2.0, use_live=True)
    by_id = {h["id"]: h for h in overlay["hazards"]}

    assert "eq_japan_out" not in by_id
    assert "eq_taiwan_out" not in by_id
    assert "eq_palau_out" not in by_id
    assert by_id["eq_phl_in"]["matched_iso3"] == "PHL"
    assert by_id["eq_idn_in"]["matched_iso3"] == "IDN"
    assert by_id["eq_tur_in"]["matched_iso3"] == "TUR"
    assert by_id["eq_mar_in"]["matched_iso3"] == "MAR"

