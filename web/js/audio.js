/**
 * Procedural Web Audio API synthesizer for Sovereign Generals.
 * Zero external audio assets; safe to import and invoke in headless/Node environments.
 */

const MUTE_STORAGE_KEY = "sovereign_generals_muted_v1";

function readMutedPref(storage) {
  try {
    const store = storage ?? (typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null);
    return store?.getItem?.(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMutedPref(storage, muted) {
  try {
    const store = storage ?? (typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null);
    store?.setItem?.(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

function resolveAudioContextClass(customCtor) {
  if (typeof customCtor === "function") return customCtor;
  if (typeof globalThis.AudioContext === "function") return globalThis.AudioContext;
  if (typeof globalThis.webkitAudioContext === "function") return globalThis.webkitAudioContext;
  return null;
}

/**
 * Create a procedural Web Audio SFX controller.
 * @param {object} [options]
 * @param {boolean} [options.muted]
 * @param {Function} [options.AudioContextClass]
 * @param {object} [options.storage]
 */
export function createAudioController(options = {}) {
  let muted = typeof options.muted === "boolean" ? options.muted : readMutedPref(options.storage);
  let ctx = null;
  let masterGain = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const Ctor = resolveAudioContextClass(options.AudioContextClass);
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.22;
        masterGain.connect(ctx.destination);
      } catch {
        ctx = null;
        masterGain = null;
        return null;
      }
    }
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === "function") res.catch(() => {});
      } catch {
        // Ignore gesture-policy errors until next interaction.
      }
    }
    return ctx;
  }

  function scheduleTone(type, freqStart, freqEnd, startOffsetSec, durationSec, peakGain = 0.35) {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return false;
    try {
      const now = audioCtx.currentTime ?? 0;
      const t0 = now + startOffsetSec;
      const t1 = t0 + durationSec;

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd !== freqStart && typeof osc.frequency.exponentialRampToValueAtTime === "function") {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t1);
      }

      gain.gain.setValueAtTime(0.0001, t0);
      if (typeof gain.gain.linearRampToValueAtTime === "function") {
        gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.015, durationSec * 0.25));
      } else {
        gain.gain.setValueAtTime(peakGain, t0);
      }
      if (typeof gain.gain.exponentialRampToValueAtTime === "function") {
        gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      }

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t0);
      osc.stop(t1 + 0.01);
      return true;
    } catch {
      return false;
    }
  }

  return {
    get muted() {
      return muted;
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      writeMutedPref(options.storage, muted);
      if (masterGain && ctx) {
        try {
          masterGain.gain.setValueAtTime(muted ? 0 : 0.22, ctx.currentTime ?? 0);
        } catch {
          // Ignore mock gain limitations.
        }
      }
      return muted;
    },
    toggleMute() {
      return this.setMuted(!muted);
    },
    unlock() {
      if (muted) return false;
      return Boolean(ensureContext());
    },
    playClick() {
      return scheduleTone("triangle", 860, 520, 0, 0.048, 0.24);
    },
    playBuild() {
      const a = scheduleTone("triangle", 330, 440, 0, 0.09, 0.3);
      const b = scheduleTone("triangle", 440, 660, 0.08, 0.14, 0.34);
      return a || b;
    },
    playBrownout() {
      const a = scheduleTone("sawtooth", 210, 72, 0, 0.34, 0.24);
      const b = scheduleTone("triangle", 155, 62, 0.04, 0.34, 0.22);
      return a || b;
    },
    playTriumph() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      let played = false;
      notes.forEach((freq, i) => {
        played = scheduleTone("triangle", freq, freq * 1.005, i * 0.09, 0.28, 0.28) || played;
      });
      return played;
    },
    playAlert() {
      const a = scheduleTone("sine", 880, 840, 0, 0.11, 0.32);
      const b = scheduleTone("sine", 660, 620, 0.13, 0.14, 0.3);
      return a || b;
    },
  };
}
