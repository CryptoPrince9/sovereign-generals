import test from "node:test";
import assert from "node:assert/strict";

import { createAudioController } from "../../web/js/audio.js";
import { esc, safeHttpUrl } from "../../web/js/ui/panels.js";

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    dump: () => Object.fromEntries(map.entries()),
  };
}

function createMockAudioContextClass() {
  const instances = [];

  class MockAudioContext {
    constructor() {
      this.currentTime = 10.0;
      this.state = "suspended";
      this.destination = { id: "dest" };
      this.oscillators = [];
      this.gains = [];
      this.resumeCalls = 0;
      instances.push(this);
    }

    resume() {
      this.resumeCalls += 1;
      this.state = "running";
      return Promise.resolve();
    }

    createGain() {
      const node = {
        connectedTo: [],
        gain: {
          value: 1,
          setValueAtTimeCalls: [],
          linearRamps: [],
          expRamps: [],
          setValueAtTime(val, t) {
            this.value = val;
            this.setValueAtTimeCalls.push([val, t]);
          },
          linearRampToValueAtTime(val, t) {
            this.linearRamps.push([val, t]);
          },
          exponentialRampToValueAtTime(val, t) {
            this.expRamps.push([val, t]);
          },
        },
        connect(target) {
          this.connectedTo.push(target);
        },
      };
      this.gains.push(node);
      return node;
    }

    createOscillator() {
      const osc = {
        type: "sine",
        startedAt: null,
        stoppedAt: null,
        connectedTo: [],
        frequency: {
          setValueAtTimeCalls: [],
          expRamps: [],
          setValueAtTime(val, t) {
            this.setValueAtTimeCalls.push([val, t]);
          },
          exponentialRampToValueAtTime(val, t) {
            this.expRamps.push([val, t]);
          },
        },
        connect(target) {
          this.connectedTo.push(target);
        },
        start(t) {
          this.startedAt = t;
        },
        stop(t) {
          this.stoppedAt = t;
        },
      };
      this.oscillators.push(osc);
      return osc;
    }
  }

  return { MockAudioContext, instances };
}

test("createAudioController persists mute toggle and suppresses tones when muted", () => {
  const storage = createMockStorage({ sovereign_generals_muted_v1: "1" });
  const { MockAudioContext, instances } = createMockAudioContextClass();

  const audio = createAudioController({ storage, AudioContextClass: MockAudioContext });
  assert.equal(audio.muted, true);
  assert.equal(audio.unlock(), false);
  assert.equal(audio.playClick(), false);
  assert.equal(instances.length, 0);

  // Unmute and trigger SFX
  assert.equal(audio.toggleMute(), false);
  assert.equal(storage.dump().sovereign_generals_muted_v1, "0");

  assert.equal(audio.playClick(), true);
  assert.equal(instances.length, 1);
  const ctx = instances[0];
  assert.equal(ctx.resumeCalls, 1);
  assert.equal(ctx.oscillators.length, 1);

  // Mute again: updates masterGain to 0 and persists "1"
  assert.equal(audio.toggleMute(), true);
  assert.equal(storage.dump().sovereign_generals_muted_v1, "1");
  const masterGain = ctx.gains[0];
  const lastGainSet = masterGain.gain.setValueAtTimeCalls.at(-1);
  assert.equal(lastGainSet[0], 0);
  assert.equal(audio.playBuild(), false);
});

test("createAudioController schedules procedural Web Audio waveforms for all 5 SFX methods", () => {
  const storage = createMockStorage();
  const { MockAudioContext, instances } = createMockAudioContextClass();
  const audio = createAudioController({ storage, AudioContextClass: MockAudioContext });

  assert.equal(audio.muted, false);
  assert.equal(audio.playClick(), true);     // 1 osc
  assert.equal(audio.playBuild(), true);     // 2 oscs
  assert.equal(audio.playBrownout(), true);  // 2 oscs (sawtooth + triangle)
  assert.equal(audio.playTriumph(), true);   // 4 oscs
  assert.equal(audio.playAlert(), true);     // 2 oscs

  assert.equal(instances.length, 1);
  const ctx = instances[0];
  assert.equal(ctx.oscillators.length, 11);
  assert.ok(ctx.oscillators.every((o) => typeof o.startedAt === "number" && o.stoppedAt > o.startedAt));
  assert.ok(ctx.oscillators.some((o) => o.type === "sawtooth"));
  assert.ok(ctx.oscillators.some((o) => o.type === "triangle"));
  assert.ok(ctx.oscillators.some((o) => o.type === "sine"));
});

test("createAudioController degrades gracefully in headless Node without AudioContext", () => {
  const audio = createAudioController({ storage: createMockStorage() });
  assert.equal(audio.unlock(), false);
  assert.equal(audio.playClick(), false);
  assert.equal(audio.playBuild(), false);
  assert.equal(audio.playBrownout(), false);
  assert.equal(audio.playTriumph(), false);
  assert.equal(audio.playAlert(), false);
});

test("esc safely escapes HTML metacharacters and handles nullish/primitive values", () => {
  assert.equal(esc(null), "");
  assert.equal(esc(undefined), "");
  assert.equal(esc(42), "42");
  assert.equal(
    esc(`<script>alert("xss" & 'evil')</script>`),
    "&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;evil&#39;)&lt;/script&gt;"
  );
  assert.equal(esc("القاهرة — Cairo"), "القاهرة — Cairo");
});

test("safeHttpUrl permits only http/https URLs and blocks dangerous schemes", () => {
  assert.equal(safeHttpUrl("https://www.bbc.co.uk/news/world-123"), "https://www.bbc.co.uk/news/world-123");
  assert.equal(safeHttpUrl("  http://example.org/feed?a=1&b=2  "), "http://example.org/feed?a=1&b=2");

  assert.equal(safeHttpUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpUrl("  JAVASCRIPT:alert(document.cookie) "), null);
  assert.equal(safeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeHttpUrl("vbscript:msgbox(1)"), null);
  assert.equal(safeHttpUrl("file:///C:/Windows/win.ini"), null);
  assert.equal(safeHttpUrl(""), null);
  assert.equal(safeHttpUrl(null), null);
  assert.equal(safeHttpUrl("not a valid url"), null);
});
