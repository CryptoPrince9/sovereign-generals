"""Bilingual (EN/AR) 11-feed RSS parser, entity disambiguation matcher, topic/severity scorer, and deduplicator."""

from __future__ import annotations

import hashlib
import re
import xml.etree.ElementTree as ET
from typing import Any

RSS_FEEDS: list[dict[str, str]] = [
    {
        "outlet": "BBC Africa",
        "url": "https://feeds.bbci.co.uk/news/world/africa/rss.xml",
        "lang": "en",
    },
    {
        "outlet": "BBC Middle East",
        "url": "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml",
        "lang": "en",
    },
    {
        "outlet": "BBC Asia",
        "url": "https://feeds.bbci.co.uk/news/world/asia/rss.xml",
        "lang": "en",
    },
    {
        "outlet": "BBC Europe",
        "url": "https://feeds.bbci.co.uk/news/world/europe/rss.xml",
        "lang": "en",
    },
    {
        "outlet": "Al Jazeera",
        "url": "https://www.aljazeera.com/xml/rss/all.xml",
        "lang": "en",
    },
    {
        "outlet": "Sky News World",
        "url": "https://feeds.skynews.com/feeds/rss/world.xml",
        "lang": "en",
    },
    {
        "outlet": "Sky News Arabia",
        "url": "https://www.skynewsarabia.com/rss",
        "lang": "ar",
    },
    {
        "outlet": "RT News",
        "url": "https://www.rt.com/rss/news/",
        "lang": "en",
    },
    {
        "outlet": "RT Arabic",
        "url": "https://arabic.rt.com/rss/",
        "lang": "ar",
    },
    {
        "outlet": "Al Arabiya",
        "url": "https://news.google.com/rss/search?q=site:alarabiya.net&hl=en-US&gl=US&ceid=US:en",
        "lang": "en",
    },
    {
        "outlet": "Al Qahera News",
        "url": "https://news.google.com/rss/search?q=site:alqaheranews.net&hl=ar&gl=EG&ceid=EG:ar",
        "lang": "ar",
    },
]

_AR_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670\u0640]")
_PUNCT_RE = re.compile(r"[\W_]+", re.UNICODE)
_WS_RE = re.compile(r"\s+")

_KNOWN_PUBLISHERS: frozenset[str] = frozenset({
    "bbc", "bbc news", "bbc africa", "bbc middle east", "bbc asia", "bbc europe",
    "al jazeera", "al jazeera english", "sky news", "sky news world", "sky news arabia",
    "rt", "rt news", "rt arabic", "al arabiya", "al arabiya english", "alarabiya",
    "alarabiya english", "al qahera news", "alqaheranews", "alqahera news",
    "reuters", "afp", "associated press", "bloomberg",
    "القاهره الاخباريه", "موقع القاهره الاخباريه", "قناه القاهره الاخباريه",
    "العربيه", "العربيه نت", "الحدث", "الجزيره", "الجزيره نت",
    "سكاي نيوز", "سكاي نيوز عربيه", "بي بي سي", "روسيا اليوم",
})

_PUBLISHER_HINT_TOKENS: frozenset[str] = frozenset({
    "news", "english", "arabic", "tv", "media", "press", "online",
    "الاخباريه", "العربيه", "نيوز", "اخبار", "مباشر",
})

_BOILERPLATE_TITLES: frozenset[str] = frozenset({
    "الصفحه الرئيسيه", "الرئيسيه", "بث مباشر", "البث المباشر",
    "رياضه", "منوعات", "سياسه", "اقتصاد", "اخبار", "عالم",
    "فيديو", "فيديوهات", "برامج", "مقالات", "انفوجراف", "تغطيه خاصه",
    "اخر الاخبار", "عاجل",
    "home", "homepage", "home page", "main", "main page",
    "live", "live stream", "livestream", "sports", "sport",
    "entertainment", "variety", "news", "world", "politics",
    "economy", "business", "video", "videos", "opinion",
})

_BOILERPLATE_PREFIXES: tuple[str, ...] = (
    "الصفحه الرئيسيه",
    "بث مباشر",
    "البث المباشر",
    "home page",
    "homepage",
    "home",
)

_STOPWORDS: set[str] = {
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "after",
    "amid", "near", "says", "said", "will", "have", "has", "are", "was", "were",
    "its", "his", "her", "new", "more", "than", "about", "between", "under",
    "في", "من", "الي", "علي", "عن", "مع", "ان", "بعد", "قبل", "حول", "بين", "هذا", "هذه",
}

# Supplementary EN aliases (beyond catalog names/capitals/hubs)
_EXTRA_EN_ALIASES: dict[str, list[str]] = {
    "ARE": ["UAE", "Emirates", "Abu Dhabi", "Dubai"],
    "COD": ["Democratic Republic of the Congo", "DR Congo", "DRC"],
    "COG": ["Republic of the Congo", "Congo-Brazzaville"],
    "CIV": ["Cote d'Ivoire", "Côte d'Ivoire", "Ivory Coast"],
    "CPV": ["Cabo Verde", "Cape Verde"],
    "TUR": ["Turkey", "Türkiye", "Turkiye"],
    "SAU": ["Saudi Arabia", "KSA", "Saudi"],
    "PSE": ["Palestine", "Gaza", "West Bank", "East Jerusalem", "Ramallah"],
    "ISR": ["Israel", "Jerusalem", "Tel Aviv", "Haifa"],
    "YEM": ["Yemen", "Sanaa", "Sana'a", "Aden", "Hodeidah"],
    "SWZ": ["Eswatini", "Swaziland"],
    "MMR": ["Myanmar", "Burma"],
    "LKA": ["Sri Lanka", "Colombo"],
    "EGY": ["Egypt", "Cairo", "Suez Canal", "Alexandria"],
    "SSD": ["South Sudan", "Juba"],
    "GNQ": ["Equatorial Guinea", "Malabo"],
    "GNB": ["Guinea-Bissau", "Guinea Bissau", "Bissau"],
    "SOM": ["Somalia", "Somaliland", "Mogadishu", "Hargeisa", "Berbera"],
    "MAR": ["Morocco", "Rabat", "Casablanca", "Tangier"],
    "USA": ["United States", "US", "U.S.", "America", "Washington", "New York", "Pentagon"],
    "GBR": ["United Kingdom", "UK", "Britain", "British", "London"],
    "FRA": ["France", "Paris", "Macron"],
    "DEU": ["Germany", "Berlin", "Frankfurt"],
    "RUS": ["Russia", "Moscow", "Kremlin"],
    "CHN": ["China", "Beijing", "Shanghai"],
    "UKR": ["Ukraine", "Kyiv", "Kiev", "Odesa"],
    "JPN": ["Japan", "Tokyo"],
    "KOR": ["South Korea", "Seoul"],
    "PRK": ["North Korea", "Pyongyang"],
    "AUS": ["Australia", "Canberra", "Sydney"],
    "CAN": ["Canada", "Ottawa", "Toronto"],
    "BRA": ["Brazil", "Brasilia", "Rio", "Sao Paulo"],
    "ARG": ["Argentina", "Buenos Aires"],
    "MEX": ["Mexico", "Mexico City"],
    "ITA": ["Italy", "Rome"],
    "ESP": ["Spain", "Madrid", "Barcelona"],
    "POL": ["Poland", "Warsaw"],
}

# Supplementary Arabic city/hub/demonym aliases (normalized form is computed dynamically)
_EXTRA_AR_ALIASES: dict[str, list[str]] = {
    "EGY": ["مصر", "القاهرة", "الاسكندرية", "السويس", "قناة السويس", "اسوان"],
    "LBY": ["ليبيا", "طرابلس", "بنغازي"],
    "TUN": ["تونس", "صفاقس"],
    "DZA": ["الجزائر", "وهران"],
    "MAR": ["المغرب", "الرباط", "الدار البيضاء", "طنجة"],
    "SDN": ["السودان", "الخرطوم", "بورتسودان"],
    "SSD": ["جنوب السودان", "جوبا"],
    "SOM": ["الصومال", "مقديشو", "هرجيسا"],
    "DJI": ["جيبوتي"],
    "ERI": ["إريتريا", "أسمرة"],
    "ETH": ["إثيوبيا", "أديس أبابا"],
    "KEN": ["كينيا", "نيروبي", "مومباسا"],
    "UGA": ["أوغندا", "كمبالا"],
    "TZA": ["تنزانيا", "دار السلام", "دودوما"],
    "RWA": ["رواندا", "كيغالي"],
    "NGA": ["نيجيريا", "أبوجا", "لاغوس"],
    "NER": ["النيجر", "نيامي"],
    "MLI": ["مالي", "باماكو"],
    "SEN": ["السنغال", "داكار"],
    "MRT": ["موريتانيا", "نواكشوط"],
    "GHA": ["غانا", "أكرا"],
    "CIV": ["ساحل العاج", "كوت ديفوار", "أبيدجان"],
    "CMR": ["الكاميرون", "ياوندي", "دوالا"],
    "COD": ["الكونغو الديمقراطية", "كينشاسا"],
    "COG": ["جمهورية الكونغو", "برازافيل"],
    "TCD": ["تشاد", "نجامينا"],
    "CAF": ["أفريقيا الوسطى", "بانغي"],
    "AGO": ["أنغولا", "لواندا"],
    "ZAF": ["جنوب أفريقيا", "بريتوريا", "جوهانسبرغ", "كيب تاون"],
    "MOZ": ["موزمبيق", "مابوتو"],
    "ZWE": ["زيمبابوي", "هراري"],
    "SAU": ["السعودية", "المملكة العربية السعودية", "الرياض", "جدة", "الدمام"],
    "ARE": ["الإمارات", "أبوظبي", "دبي"],
    "QAT": ["قطر", "الدوحة"],
    "KWT": ["الكويت"],
    "BHR": ["البحرين", "المنامة"],
    "OMN": ["سلطنة عمان", "مسقط", "صلالة"],
    "YEM": ["اليمن", "صنعاء", "عدن", "الحديدة"],
    "JOR": ["الأردن", "العاصمة عمان", "عمان الاردن", "العقبة"],
    "IRQ": ["العراق", "بغداد", "البصرة", "أربيل"],
    "SYR": ["سوريا", "دمشق", "حلب"],
    "LBN": ["لبنان", "بيروت"],
    "PSE": ["فلسطين", "غزة", "رام الله", "القدس الشرقية", "الضفة الغربية"],
    "ISR": ["إسرائيل", "تل أبيب", "حيفا", "القدس"],
    "TUR": ["تركيا", "أنقرة", "إسطنبول", "إزمير"],
    "GRC": ["اليونان", "أثينا"],
    "CYP": ["قبرص", "نيقوسيا"],
    "IRN": ["إيران", "طهران", "بندر عباس"],
    "AFG": ["أفغانستان", "كابل"],
    "PAK": ["باكستان", "إسلام آباد", "كراتشي", "لاهور"],
    "KAZ": ["كازاخستان", "أستانا", "ألماتي"],
    "UZB": ["أوزبكستان", "طشقند"],
    "IND": ["الهند", "نيودلهي", "مومباي"],
    "LKA": ["سريلانكا", "كولومبو"],
    "MMR": ["ميانمار", "رانغون"],
    "MYS": ["ماليزيا", "كوالالمبور"],
    "SGP": ["سنغافورة"],
    "IDN": ["إندونيسيا", "جاكرتا"],
    "PHL": ["الفلبين", "مانيلا"],
    "USA": ["الولايات المتحدة", "أمريكا", "واشنطن", "نيويورك"],
    "GBR": ["بريطانيا", "المملكة المتحدة", "لندن"],
    "FRA": ["فرنسا", "باريس"],
    "DEU": ["ألمانيا", "برلين"],
    "RUS": ["روسيا", "موسكو", "الكرملين"],
    "CHN": ["الصين", "بكين"],
    "UKR": ["أوكرانيا", "كييف"],
    "JPN": ["اليابان", "طوكيو"],
    "BRA": ["البرازيل", "برازيليا"],
    "ESP": ["إسبانيا", "مدريد"],
    "ITA": ["إيطاليا", "روما"],
    "CAN": ["كندا", "أوتاوا"],
    "AUS": ["أستراليا", "كانبيرا"],
}

_TOPIC_KEYWORDS: dict[str, tuple[str, ...]] = {
    "conflict": (
        "airstrike", "airstrikes", "war", "clash", "clashes", "ceasefire", "military",
        "missile", "missiles", "drone", "drones", "rebel", "rebels", "militia", "coup",
        "troops", "fighting", "artillery", "bombing", "shelling", "attack", "conflict",
        "حرب", "غاره", "غارات", "قصف", "اشتباكات", "هدنه", "عسكري", "عسكريه", "صاروخ",
        "صواريخ", "مسيره", "مسيرات", "متمرد", "انقلاب", "جيش", "هجوم", "قتال",
    ),
    "energy": (
        "oil", "gas", "lng", "solar", "wind", "power", "electricity", "grid", "pipeline",
        "energy", "nuclear", "fuel", "refinery", "opec", "renewable", "hydro", "megawatt",
        "نفط", "غاز", "طاقه", "كهرباء", "كهربائي", "شمسيه", "وقود", "مصفاه", "انابيب",
        "اوبك", "متجدده", "ربط كهربائي",
    ),
    "infrastructure": (
        "port", "rail", "railway", "airport", "corridor", "canal", "bridge", "highway",
        "telecom", "cable", "shipping", "logistics", "dam", "desalination", "infrastructure",
        "ميناء", "سكه حديد", "مطار", "ممر", "قناه", "جسر", "طريق", "كابل", "شحن", "سد",
        "بنيه تحتيه", "تحليه",
    ),
    "climate": (
        "drought", "flood", "floods", "flooding", "cyclone", "storm", "earthquake",
        "wildfire", "heatwave", "climate", "famine", "rain", "water", "desertification",
        "جفاف", "فيضان", "فيضانات", "اعصار", "عاصفه", "زلزال", "حرائق", "مناخ",
        "مجاعه", "امطار", "مياه", "تصحر",
    ),
    "economy": (
        "gdp", "inflation", "bank", "currency", "fx", "imf", "debt", "trade", "export",
        "exports", "import", "imports", "investment", "tariff", "market", "economy",
        "economic", "copper", "mining", "اقتصاد", "اقتصادي", "اقتصاديه", "تضخم", "بنك",
        "عمله", "دين", "تجاره", "صادرات", "واردات", "استثمار", "سوق", "نمو",
    ),
    "diplomacy": (
        "summit", "treaty", "pact", "talks", "minister", "ambassador", "diplomatic",
        "agreement", "election", "elections", "parliament", "legislative", "un", "accord",
        "قمه", "اتفاقيه", "مباحثات", "وزير", "سفير", "دبلوماسي", "انتخابات", "برلمان",
        "معاهده", "تشاور",
    ),
}

_CRITICAL_TERMS: tuple[str, ...] = (
    "airstrike", "airstrikes", "war", "invasion", "coup", "earthquake", "cyclone",
    "famine", "clashes", "missile", "missiles", "bombing", "tsunami", "shelling",
    "حرب", "غاره", "غارات", "انقلاب", "زلزال", "اعصار", "اشتباكات", "صاروخ",
    "صواريخ", "مجاعه", "قصف",
)

_ELEVATED_TERMS: tuple[str, ...] = (
    "sanction", "sanctions", "blockade", "drought", "flood", "floods", "shortage",
    "protest", "protests", "crisis", "strike", "disruption", "ceasefire", "storm",
    "توترات", "ازمه", "جفاف", "فيضان", "فيضانات", "عقوبات", "حصار", "احتجاجات", "هدنه",
)


def normalize_arabic(text: str) -> str:
    """Normalize Arabic/Latin text: strip diacritics & tatweel, unify alef/taa/yaa, strip punctuation."""
    if not text:
        return ""
    cleaned = _AR_DIACRITICS_RE.sub("", text)
    cleaned = cleaned.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ٱ", "ا")
    cleaned = cleaned.replace("ة", "ه").replace("ى", "ي")
    cleaned = _PUNCT_RE.sub(" ", cleaned)
    return _WS_RE.sub(" ", cleaned).strip()


def _is_publisher_tag(tail: str, outlet: str = "") -> bool:
    """Return True when a trailing headline segment identifies a news outlet or site."""
    norm_tail = normalize_arabic(tail).lower()
    if not norm_tail:
        return False
    norm_outlet = normalize_arabic(outlet).lower()
    if norm_outlet and (norm_tail == norm_outlet or norm_outlet in norm_tail):
        return True
    if norm_tail in _KNOWN_PUBLISHERS:
        return True
    if any(dom in tail.lower() for dom in (".com", ".net", ".org", ".co.uk")):
        return True
    words = norm_tail.split()
    if len(words) <= 4 and (
        norm_outlet in {"al qahera news", "al arabiya"}
        or any(tok in _PUBLISHER_HINT_TOKENS for tok in words)
    ):
        return True
    return False


def _strip_publisher_suffix(title: str, outlet: str = "") -> str:
    """Strip trailing Google News / site attribution suffixes (' - <publisher>', ' | <site>')."""
    working = _WS_RE.sub(" ", str(title or "")).strip()
    if not working:
        return ""
    for _ in range(3):
        stripped = False
        for sep in (" - ", " | "):
            if sep not in working:
                continue
            head, tail = working.rsplit(sep, 1)
            head_clean = head.strip()
            tail_clean = tail.strip()
            if not head_clean or not tail_clean:
                continue
            # Strip trailing ' | <site>' when short site attribution, or ' - <publisher>' when matched
            if _is_publisher_tag(tail_clean, outlet) or (sep == " | " and len(tail_clean.split()) <= 4):
                working = head_clean
                stripped = True
                break
        if not stripped:
            break
    return working


def _is_non_news_title(clean_title: str, raw_title: str = "") -> bool:
    """Return True for portal navigation, index, or live-stream boilerplate pages."""
    norm_clean = normalize_arabic(clean_title).lower()
    if not norm_clean:
        return True
    if norm_clean in _BOILERPLATE_TITLES:
        return True
    raw_working = _WS_RE.sub(" ", str(raw_title or clean_title)).strip()
    for sep in (" | ", " - "):
        if sep in raw_working:
            first_seg, tail_seg = raw_working.split(sep, 1)
            norm_first = normalize_arabic(first_seg).lower()
            if norm_first in _BOILERPLATE_TITLES and len(normalize_arabic(tail_seg).split()) <= 5:
                return True
    for pref in _BOILERPLATE_PREFIXES:
        if norm_clean == pref:
            return True
    return False


def _local_tag(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower() if "}" in tag else tag.lower()


def _first_child_text(elem: ET.Element, names: tuple[str, ...]) -> str:
    for child in elem:
        if _local_tag(child.tag) in names and child.text:
            val = _WS_RE.sub(" ", child.text).strip()
            if val:
                return val
    return ""


def parse_rss_xml(xml_bytes: bytes, outlet: str, lang: str) -> list[dict[str, str]]:
    """Safely parse RSS 2.0 or Atom XML bytes into normalized headline item dicts."""
    if not xml_bytes or not xml_bytes.strip():
        return []
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return []

    items: list[dict[str, str]] = []
    root_tag = _local_tag(root.tag)

    if root_tag == "feed":
        # Atom feed
        for entry in root.iter():
            if _local_tag(entry.tag) != "entry":
                continue
            title = _first_child_text(entry, ("title",))
            if not title:
                continue
            clean_title = _strip_publisher_suffix(title, outlet)
            if _is_non_news_title(clean_title, title):
                continue
            url = ""
            for child in entry:
                if _local_tag(child.tag) == "link":
                    href = (child.attrib.get("href") or "").strip()
                    rel = (child.attrib.get("rel") or "alternate").strip()
                    if href and (rel == "alternate" or not url):
                        url = href
                    elif child.text and not url:
                        url = child.text.strip()
            published = _first_child_text(entry, ("published", "updated", "date"))
            items.append(
                {
                    "title": title,
                    "outlet": outlet,
                    "lang": lang,
                    "url": url,
                    "published": published,
                }
            )
    else:
        # RSS 2.0 / RDF
        for item_el in root.iter():
            if _local_tag(item_el.tag) != "item":
                continue
            title = _first_child_text(item_el, ("title",))
            if not title:
                continue
            clean_title = _strip_publisher_suffix(title, outlet)
            if _is_non_news_title(clean_title, title):
                continue
            url = _first_child_text(item_el, ("link", "guid"))
            published = _first_child_text(item_el, ("pubdate", "date", "published", "updated"))
            items.append(
                {
                    "title": title,
                    "outlet": outlet,
                    "lang": lang,
                    "url": url,
                    "published": published,
                }
            )

    return items


def _meta_field(meta: Any, key: str, default: Any = None) -> Any:
    if isinstance(meta, dict):
        return meta.get(key, default)
    return getattr(meta, key, default)


def _build_entity_patterns(
    countries: dict[str, Any],
) -> tuple[list[tuple[str, str, re.Pattern[str]]], list[tuple[str, str, re.Pattern[str]]]]:
    """Build longest-first EN and AR regex phrase tables for all 90 nations."""
    en_phrases: list[tuple[str, str]] = []
    ar_phrases: list[tuple[str, str]] = []

    for iso3, meta in countries.items():
        name = _meta_field(meta, "name", "")
        ar_name = _meta_field(meta, "ar_name", "")
        capital = _meta_field(meta, "capital", "")
        hubs = _meta_field(meta, "hubs", []) or []

        en_candidates: list[str] = []
        if name:
            en_candidates.append(name)
        if capital:
            en_candidates.append(capital)
        for hub in hubs:
            if isinstance(hub, (list, tuple)) and hub:
                en_candidates.append(str(hub[0]))
        en_candidates.extend(_EXTRA_EN_ALIASES.get(iso3, []))

        seen_en: set[str] = set()
        for phrase in en_candidates:
            norm = _WS_RE.sub(" ", _PUNCT_RE.sub(" ", phrase.lower())).strip()
            if len(norm) < 3 or norm in seen_en:
                continue
            seen_en.add(norm)
            en_phrases.append((norm, iso3))

        ar_candidates: list[str] = []
        if ar_name:
            ar_candidates.append(ar_name)
        ar_candidates.extend(_EXTRA_AR_ALIASES.get(iso3, []))

        seen_ar: set[str] = set()
        for phrase in ar_candidates:
            norm = normalize_arabic(phrase)
            # Defer bare "عمان" to explicit Amman vs Oman disambiguation logic
            if not norm or len(norm) < 3 or norm == "عمان" or norm in seen_ar:
                continue
            seen_ar.add(norm)
            ar_phrases.append((norm, iso3))

    # Longest-phrase-first so e.g. "equatorial guinea" & "guinea bissau" match before "guinea",
    # "south sudan" before "sudan", "nigeria" before "niger", "somalia" before "mali"
    en_phrases.sort(key=lambda x: (-len(x[0]), x[0], x[1]))
    ar_phrases.sort(key=lambda x: (-len(x[0]), x[0], x[1]))

    en_compiled = [
        (
            phrase,
            iso3,
            re.compile(rf"(?<!\w){re.escape(phrase)}(?!\w)", re.IGNORECASE),
        )
        for phrase, iso3 in en_phrases
    ]
    ar_compiled = [
        (
            phrase,
            iso3,
            # Allow single-letter Arabic proclitic (و/ب/ل/ف/ك) only at word start for >=3-char phrases
            re.compile(rf"(?<!\w)[وبلفك]?{re.escape(phrase)}(?!\w)"),
        )
        for phrase, iso3 in ar_phrases
    ]
    return en_compiled, ar_compiled


def _extract_matched_iso3(
    title: str,
    en_patterns: list[tuple[str, str, re.Pattern[str]]],
    ar_patterns: list[tuple[str, str, re.Pattern[str]]],
) -> list[str]:
    matched: list[str] = []
    seen: set[str] = set()

    def _add(iso3: str) -> None:
        if iso3 not in seen:
            seen.add(iso3)
            matched.append(iso3)

    # 1. Raw Arabic diacritic disambiguation for عمّان (Amman -> JOR) vs عُمان (Oman -> OMN)
    raw_working = title
    if re.search(r"(?<!\w)[وبلفك]?عم\u0651ان(?!\w)", raw_working):
        _add("JOR")
        raw_working = re.sub(r"(?<!\w)[وبلفك]?عم\u0651ان(?!\w)", " ", raw_working)
    if re.search(r"(?<!\w)[وبلفك]?ع\u064fمان(?!\w)", raw_working):
        _add("OMN")
        raw_working = re.sub(r"(?<!\w)[وبلفك]?ع\u064fمان(?!\w)", " ", raw_working)

    # 2. English longest-first word-boundary matching with span masking
    en_working = _WS_RE.sub(" ", _PUNCT_RE.sub(" ", raw_working.lower())).strip()
    for _phrase, iso3, pat in en_patterns:
        if pat.search(en_working):
            _add(iso3)
            en_working = pat.sub(lambda m: " " * len(m.group(0)), en_working)

    # 3. Arabic longest-first word-boundary matching with span masking
    ar_working = normalize_arabic(raw_working)
    for _phrase, iso3, pat in ar_patterns:
        if pat.search(ar_working):
            _add(iso3)
            ar_working = pat.sub(lambda m: " " * len(m.group(0)), ar_working)

    # 4. Remaining bare "عمان" after context phrases ("سلطنه عمان", "العاصمه عمان", "عمان الاردن") were matched
    if re.search(r"(?<!\w)[وبلفك]?عمان(?!\w)", ar_working):
        if "JOR" in seen and "OMN" not in seen:
            _add("JOR")
        else:
            _add("OMN")

    return matched


def _score_topic_and_severity(title: str, matched_iso3: list[str]) -> tuple[str, int]:
    en_norm = _WS_RE.sub(" ", _PUNCT_RE.sub(" ", title.lower())).strip()
    ar_norm = normalize_arabic(title)
    combined = f" {en_norm} {ar_norm} "

    topic_scores: dict[str, int] = {}
    for topic, kws in _TOPIC_KEYWORDS.items():
        score = 0
        for kw in kws:
            if re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", combined):
                score += 1
        if score > 0:
            topic_scores[topic] = score

    if topic_scores:
        priority = ("conflict", "energy", "climate", "infrastructure", "economy", "diplomacy")
        best_topic = max(
            topic_scores.keys(),
            key=lambda t: (topic_scores[t], -priority.index(t)),
        )
    else:
        best_topic = "diplomacy"

    crit_hits = sum(
        1 for kw in _CRITICAL_TERMS if re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", combined)
    )
    elev_hits = sum(
        1 for kw in _ELEVATED_TERMS if re.search(rf"(?<!\w){re.escape(kw)}(?!\w)", combined)
    )

    if crit_hits >= 1 or (best_topic == "conflict" and (topic_scores.get("conflict", 0) >= 2 or len(matched_iso3) >= 2)):
        severity = 3
    elif elev_hits >= 1 or best_topic in {"conflict", "climate"} or len(matched_iso3) >= 2:
        severity = 2
    else:
        severity = 1

    return best_topic, severity


def _headline_tokens(title: str) -> set[str]:
    norm = normalize_arabic(title).lower()
    return {
        tok for tok in norm.split()
        if len(tok) >= 2 and tok not in _STOPWORDS
    }


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    union = len(a | b)
    return len(a & b) / union if union else 0.0


def match_rss_items(items: list[dict[str, Any]], countries: dict[str, Any]) -> list[dict[str, Any]]:
    """Match EN/AR RSS items to 90 theatre nations, assign topic/severity, and deduplicate across outlets."""
    if not items:
        return []

    en_patterns, ar_patterns = _build_entity_patterns(countries)

    kept: list[dict[str, Any]] = []
    kept_tokens: list[set[str]] = []
    kept_prefixes: list[str] = []
    seen_hashes: dict[str, int] = {}

    for raw in items:
        raw_title = _WS_RE.sub(" ", str(raw.get("title") or "")).strip()
        if not raw_title:
            continue
        outlet_str = str(raw.get("outlet") or "")
        clean_title = _strip_publisher_suffix(raw_title, outlet_str)
        if _is_non_news_title(clean_title, raw_title):
            continue

        norm_for_hash = normalize_arabic(clean_title).lower()
        id_hash = hashlib.sha256(norm_for_hash.encode("utf-8")).hexdigest()[:16]
        matched_iso3 = _extract_matched_iso3(clean_title, en_patterns, ar_patterns)
        topic, severity = _score_topic_and_severity(clean_title, matched_iso3)

        tokens = _headline_tokens(clean_title)
        prefix_key = " ".join(sorted(tokens)[:5]) if tokens else norm_for_hash[:40]

        dup_idx: int | None = None
        if id_hash in seen_hashes:
            dup_idx = seen_hashes[id_hash]
        else:
            for idx, existing_toks in enumerate(kept_tokens):
                if (prefix_key and prefix_key == kept_prefixes[idx] and len(tokens) >= 4) or (
                    _jaccard(tokens, existing_toks) >= 0.65
                ):
                    dup_idx = idx
                    break

        if dup_idx is not None:
            existing = kept[dup_idx]
            merged_isos = list(existing["matched_iso3"])
            for iso in matched_iso3:
                if iso not in merged_isos:
                    merged_isos.append(iso)
            existing["matched_iso3"] = merged_isos
            existing["severity"] = max(int(existing["severity"]), severity)
            continue

        entry: dict[str, Any] = {
            "id_hash": id_hash,
            "title": clean_title,
            "outlet": outlet_str,
            "lang": str(raw.get("lang") or "en"),
            "url": str(raw.get("url") or ""),
            "published": str(raw.get("published") or ""),
            "matched_iso3": matched_iso3,
            "topic": topic,
            "severity": severity,
            "source_tag": str(raw.get("source_tag") or "LIVE"),
        }
        idx = len(kept)
        kept.append(entry)
        kept_tokens.append(tokens)
        kept_prefixes.append(prefix_key)
        seen_hashes[id_hash] = idx

    return kept
