// Sounds and touches. Every sound is made on the spot with WebAudio (no files to load), and a controller that can
// rumble gets a pulse with it. The browser only lets sound start after a click or a press: `wake()` is called then.
import { PANEL as P } from './settings.js';

let ctx = null, out = null;

/** Starts the sound (or resumes it). Call from a user gesture: a click, a key, entering XR. */
export function wake() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    const squeeze = ctx.createDynamicsCompressor(); // so a chord on top of a pop never clips
    squeeze.threshold.value = -14; squeeze.ratio.value = 4;
    out = ctx.createGain();
    out.connect(squeeze).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

const live = () => ctx && ctx.state === 'running' && P.volume > 0;
const now = () => ctx.currentTime;

/** One note: a pitch (that may glide to another), shaped by a quick rise and a long-ish fall. */
function tone({ f, to = f, type = 'sine', at = 0, dur = 0.15, gain = 0.2, attack = 0.004 }) {
  if (!live()) return;
  out.gain.value = P.volume;
  const t = now() + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** A breath of filtered noise: glass, air, a swish. */
function hiss({ at = 0, dur = 0.2, gain = 0.08, freq = 3000, to = freq, q = 1.5 }) {
  if (!live()) return;
  out.gain.value = P.volume;
  const t = now() + at, n = Math.ceil(ctx.sampleRate * (dur + 0.05));
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer;
  band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(freq, t);
  band.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(band).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

// A major scale from C5, for chimes that climb.
const NOTE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1396.91, 1567.98];

// ---- Rumble ----------------------------------------------------------------------------------------------------
/** A pulse on a controller that can rumble (hands can't; nothing happens then). */
export function rumble(source, strength = 0.3, ms = 20) {
  const a = source && source.gamepad && source.gamepad.hapticActuators && source.gamepad.hapticActuators[0];
  if (!a) return;
  try {
    if (a.pulse) a.pulse(strength, ms);
    else if (a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength });
  } catch { /* not every runtime takes it */ }
}

// ---- The cube ----------------------------------------------------------------------------------------------------
export const sfx = {
  /** The face parting into tiles: glass coming apart. */
  open() {
    hiss({ dur: 0.35, gain: 0.05, freq: 5000, to: 2200, q: 2 });
    [0, 1, 2].forEach((k) => tone({ f: 1760 * (1 + k * 0.26), at: 0.03 + k * 0.045, dur: 0.18, gain: 0.05 }));
  },
  /** The tiles closing back into the face. */
  close() {
    hiss({ dur: 0.25, gain: 0.035, freq: 2200, to: 4200, q: 2 });
    tone({ f: 1400, to: 1000, at: 0.02, dur: 0.12, gain: 0.035 });
  },
  /** Onto another tile: a small click, higher toward the top right of the tiles. */
  tick(k = 0) {
    tone({ f: 1100 + k * 70, type: 'triangle', dur: 0.035, gain: 0.07, attack: 0.002 });
  },

  // ---- The drawing -------------------------------------------------------------------------------------------------
  /** On a number's color: a ping that says "that's one". */
  found(n = 1) {
    tone({ f: NOTE[(n - 1) % 7 + 2], dur: 0.16, gain: 0.1 });
    tone({ f: NOTE[(n - 1) % 7 + 2] * 2, at: 0.02, dur: 0.1, gain: 0.03 });
  },
  /** Holding it: a tone that climbs as the hold runs, silent at 0. */
  charge(p) {
    if (!live()) { if (this._hum) this._hum = null; return; }
    if (p > 0 && !this._hum) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; g.gain.value = 0;
      o.connect(g).connect(out); o.start();
      this._hum = { o, g };
    }
    if (!this._hum) return;
    const { o, g } = this._hum, t = now();
    o.frequency.setTargetAtTime(330 * (1 + p * 1.2), t, 0.03);
    g.gain.setTargetAtTime(p > 0 ? 0.025 + p * 0.04 : 0, t, 0.04);
    if (p <= 0) { o.stop(t + 0.3); this._hum = null; }
  },
  /** A number taken: a bright rising chord. */
  fill(n = 1) {
    const base = (n - 1) % 5;
    [0, 2, 4, 7].forEach((step, k) => {
      tone({ f: NOTE[base + step], at: k * 0.055, dur: 0.5, gain: 0.11 });
      tone({ f: NOTE[base + step] * 2, type: 'triangle', at: k * 0.055, dur: 0.25, gain: 0.025 });
    });
    hiss({ at: 0.18, dur: 0.4, gain: 0.03, freq: 7000, to: 9000, q: 3 });
  },
  /** One area beginning to flood: a soft bubble, a little higher each time. */
  pop(k = 0) {
    tone({ f: 420 + k * 45, to: 900 + k * 70, dur: 0.09, gain: 0.07 });
  },
  /** Let go on a color that isn't a number: a soft, low "nope". */
  wrong() {
    tone({ f: 240, to: 170, type: 'triangle', dur: 0.16, gain: 0.16 });
    tone({ f: 180, to: 120, type: 'triangle', at: 0.11, dur: 0.22, gain: 0.14 });
  },
  /** That number is already colored in: neutral, two notes down. */
  already() {
    tone({ f: 660, type: 'triangle', dur: 0.12, gain: 0.07 });
    tone({ f: 495, type: 'triangle', at: 0.1, dur: 0.18, gain: 0.07 });
  },
  /** Every area colored: a little fanfare. */
  done() {
    [0, 2, 4, 7, 9, 11].forEach((s, k) => tone({ f: NOTE[s], at: 0.25 + k * 0.08, dur: 0.6, gain: 0.09 }));
    [0, 4, 7].forEach((s) => tone({ f: NOTE[s + 4], at: 0.8, dur: 1.4, gain: 0.07 }));
    hiss({ at: 0.75, dur: 1.2, gain: 0.04, freq: 8000, to: 6000, q: 2 });
  },

  // ---- The panel ---------------------------------------------------------------------------------------------------
  press() { tone({ f: 1500, type: 'triangle', dur: 0.03, gain: 0.08, attack: 0.001 }); tone({ f: 700, at: 0.015, dur: 0.07, gain: 0.06 }); },
  turn(way = 1) { hiss({ dur: 0.3, gain: 0.05, freq: way > 0 ? 1200 : 4000, to: way > 0 ? 4000 : 1200, q: 1 }); },
  grab() { tone({ f: 200, to: 160, dur: 0.07, gain: 0.12 }); hiss({ dur: 0.08, gain: 0.03, freq: 2500 }); },
  drop() { tone({ f: 160, to: 130, dur: 0.06, gain: 0.08 }); }
};
