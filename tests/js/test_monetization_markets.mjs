import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_AD_CONFIG,
  selectActiveAdNetwork,
  buildFootnoteMarkup,
} from "../../web/js/monetization.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

test("selectActiveAdNetwork handles built-in footnote, external ad configs, and portal SDK suppression safely", () => {
  // Default unconfigured ad-config uses zero-tracker built-in footnote strip
  const def = selectActiveAdNetwork(DEFAULT_AD_CONFIG, "", false);
  assert.equal(def.mode, "footnote");

  // External portal mode suppresses duplicate footnote ads cleanly
  assert.equal(selectActiveAdNetwork(DEFAULT_AD_CONFIG, "?portal=poki", false).mode, "portal_suppressed");
  assert.equal(selectActiveAdNetwork(DEFAULT_AD_CONFIG, "?portal=crazygames", false).mode, "portal_suppressed");

  // Valid AdSense credentials activate adsense mode in real user sessions
  const adsenseCfg = {
    enabled: true,
    provider: "auto",
    adsense: { client: "ca-pub-1234567890123456", slot: "9876543210" },
  };
  assert.equal(selectActiveAdNetwork(adsenseCfg, "", false).mode, "adsense");
  // Automated headless runners still default safely to non-tracking footnote
  assert.equal(selectActiveAdNetwork(adsenseCfg, "", true).mode, "footnote");

  // EthicalAds & A-Ads activation
  assert.equal(
    selectActiveAdNetwork({ enabled: true, provider: "ethicalads", ethicalads: { publisher: "sovereign-gen" } }, "", false).mode,
    "ethicalads"
  );
  assert.equal(
    selectActiveAdNetwork({ enabled: true, provider: "aads", aads: { unitId: "2345678" } }, "", false).mode,
    "aads"
  );
  assert.equal(selectActiveAdNetwork({ enabled: false }, "", false).mode, "disabled");
});

test("buildFootnoteMarkup renders clean footnote HTML, XSS-escapes publisher inputs, and supports minimize toggle", () => {
  const html = buildFootnoteMarkup({
    mode: "footnote",
    config: DEFAULT_AD_CONFIG,
    campaignIndex: 1,
    minimized: false,
    canInstallPwa: true,
  });
  assert.match(html, /INSTALL FREE/);
  assert.match(html, /Install App/);
  assert.match(html, /\.\/privacy\.html/);

  const minHtml = buildFootnoteMarkup({ mode: "footnote", config: DEFAULT_AD_CONFIG, minimized: true });
  assert.match(minHtml, /Show Footnote Strip/);

  const maliciousAdSense = buildFootnoteMarkup({
    mode: "adsense",
    config: { adsense: { client: 'ca-pub-1111111111111"<script>', slot: '123456"<img/onerror=1>' } },
  });
  assert.ok(!maliciousAdSense.includes("<script>"));
  assert.ok(!maliciousAdSense.includes("<img/onerror"));
  assert.match(maliciousAdSense, /ADVERTISEMENT/);
});

test("free-market distribution files (manifest, ads.txt, ad-config, sw.js, privacy, SEO, icons) are valid", () => {
  const adConfig = JSON.parse(fs.readFileSync(path.join(ROOT, "web/ad-config.json"), "utf8"));
  assert.equal(adConfig.enabled, true);
  assert.equal(adConfig.position, "footnote");

  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "web/manifest.webmanifest"), "utf8"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);

  for (const rel of [
    "web/ads.txt",
    "web/sw.js",
    "web/privacy.html",
    "web/robots.txt",
    "web/sitemap.xml",
    "web/favicon.svg",
    "PUBLISH_FREE_MARKETS.md",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Expected free-market asset: ${rel}`);
  }
});
