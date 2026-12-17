# Sovereign Generals — Free Markets & Footnote Ads Publishing Guide

Sovereign Generals is pre-packaged as a zero-backend static web application, installable Progressive Web App (PWA), and portable HTML5 ZIP bundle, designed to remain **100% free-to-play** via its non-intrusive bottom **Footnote Ad Bar**.

---

## 1. Live & Automated Market Channels

| Market / Storefront | Status | How to Publish / Distribute |
|---|---|---|
| **GitHub Pages (Web)** | **Live & Auto-Deployed** | Live at `https://cryptoprince9.github.io/sovereign-generals/` (updates automatically on push and every 6 hours via `.github/workflows/deploy-pages.yml`). |
| **Desktop & Mobile PWA** | **Live Immediately** | Install directly from Chrome, Edge, or mobile browsers (`manifest.webmanifest` + offline Service Worker `sw.js` + `192px`/`512px` icons). |
| **Microsoft Store (Free Individual App)** | **Ready for Submission** | Go to `pwabuilder.com`, enter `https://cryptoprince9.github.io/sovereign-generals/`, generate the `.msix` package, and publish free to Microsoft Partner Center. |
| **Google Play & Android Stores (TWA)** | **Ready for Wrapping** | Use PWABuilder or `bubblewrap` against the live URL (`display: standalone`, `manifest.webmanifest`, `privacy.html`) to export an Android AAB/APK. |
| **itch.io / GameJolt / Newgrounds** | **ZIP Bundle Built in CI** | Run `uv run python scripts/build_markets.py` (or download `sovereign-generals-html5-portal.zip` from GitHub Actions artifacts) and upload as an **HTML5 Play-in-Browser** project. Append `?portal=itch` or share cleanly. |
| **CrazyGames / Poki / GamePix** | **Portal-Safe Build** | Uses relative asset paths and auto-suppresses self-serve footnote ads when opened with `?portal=crazygames` or `?portal=poki` so host SDK ads comply cleanly. |
| **Cloudflare Pages / Netlify Drop / Vercel** | **Drag-and-Drop Ready** | Deploy the generated `_site/` folder directly for instant global CDN mirrors. |

---

## 2. Activating Revenue on the Footnote Ad Bar

The game includes a compact, policy-compliant bottom **Footnote Bar** (`#footnote-ad-bar`) that never blocks map interaction or tooltips. Zero tracking cookies load until you configure a provider ID in `web/ad-config.json`:

1. **Google AdSense:**
   - Open `web/ads.txt`, uncomment the line and replace `pub-0000000000000000` with your AdSense Publisher ID.
   - Open `web/ad-config.json`, set `"adsense": { "client": "ca-pub-YOUR_ID", "slot": "YOUR_SLOT_ID" }`.
   - Submit `https://cryptoprince9.github.io/sovereign-generals/` and `https://cryptoprince9.github.io/sovereign-generals/privacy.html` in AdSense.
2. **EthicalAds (Privacy-First, Zero Cookies):**
   - Set `"ethicalads": { "publisher": "your-publisher-slug", "type": "text" }` in `web/ad-config.json`.
3. **A-Ads (Permissionless Instant Web Banner):**
   - Set `"aads": { "unitId": "YOUR_NUMERIC_UNIT_ID" }` in `web/ad-config.json`.

---

## 3. Rebuilding All Distribution Artifacts Locally

```bash
uv run python scripts/build_markets.py --site-dir _site --dist-dir dist
```
Generates `_site/` (ready for static hosting mirrors) and `dist/sovereign-generals-html5-portal.zip` (self-contained HTML5 portal package).
