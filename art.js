// The drawings to color in by number. Each lives in its own 140 by 100 frame — the paper's shape — as a short list of
// areas, every area carrying the number of the color it wants.
//
// Two rules hold for every drawing, and art.test.mjs keeps them: each of its colors is on the cube's surface, where one
// channel is 0 or 1, so each of them can actually be picked; and no two of its colors are within twice the matching
// distance of each other, so picking one can never be read as picking another.
import { PANEL as P } from './settings.js';

const COLORS = {
  sky:   ['#5bb8ff', 'Sky'],
  deep:  ['#0b5fa0', 'Deep water'],
  cream: ['#fff3d6', 'Cream'],
  flame: ['#ff7a00', 'Flame'],
  rust:  ['#a62800', 'Rust'],
  sun:   ['#ffd633', 'Sun'],
  teal:  ['#00a88f', 'Teal'],
  petal: ['#ff8cba', 'Petal'],
  plum:  ['#7a00a3', 'Plum'],
  leaf:  ['#2fb300', 'Leaf'],
  night: ['#13124d', 'Night'],
  snow:  ['#ffffff', 'Snow'],
  ice:   ['#00c2ff', 'Ice']
};

export const hexRgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
const r2 = (v) => Math.round(v * 100) / 100;
const smooth = (t) => t * t * (3 - 2 * t);

// ---- Shapes, where a straight path is awkward to write out ---------------------------------------------------------
/** A circle, as two half arcs. */
const disc = (x, y, r) => `M${r2(x)} ${r2(y - r)}a${r} ${r} 0 1 0 0 ${r2(2 * r)}a${r} ${r} 0 1 0 0 ${r2(-2 * r)}Z`;

/** A leaf shape from (cx, cy), `len` long toward `deg` (0 to the right, 90 down), `wid` out to each side. */
const petal = (cx, cy, deg, len, wid) => {
  const t = (deg * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t);
  const arm = (s) => `${r2(cx + ux * len * 0.42 - uy * wid * s)} ${r2(cy + uy * len * 0.42 + ux * wid * s)}`;
  return `M${r2(cx)} ${r2(cy)}Q${arm(1)} ${r2(cx + ux * len)} ${r2(cy + uy * len)}Q${arm(-1)} ${r2(cx)} ${r2(cy)}Z`;
};

/** A ribbon of `n` humps `h` high, `w` across, starting at (x, y): a wave, or its reflection. */
const wave = (x, y, w, h, n) => {
  const s = w / n;
  let d = `M${r2(x)} ${r2(y)}`;
  for (let k = 0; k < n; k++) d += `q${r2(s / 2)} ${r2(-h)} ${r2(s)} 0`;
  d += `v${r2(h * 0.85)}`;
  for (let k = 0; k < n; k++) d += `q${r2(-s / 2)} ${r2(-h)} ${r2(-s)} 0`;
  return `${d}Z`;
};

/** `count` petals round (cx, cy), taking the given numbers in turn, each numbered where it is widest. */
const ring = (count, cx, cy, len, wid, numbers) => Array.from({ length: count }, (_, k) => {
  const deg = (360 / count) * k - 90, t = (deg * Math.PI) / 180;
  return { n: numbers[k % numbers.length], d: petal(cx, cy, deg, len, wid), at: [r2(cx + Math.cos(t) * len * 0.58), r2(cy + Math.sin(t) * len * 0.58)] };
});

// ---- The drawings --------------------------------------------------------------------------------------------------
// Back to front: an area later in the list covers one before it. `at` is where its number goes, left off for a sliver
// too small to hold one — it fills with the rest of its number anyway.
export const DRAWINGS = [
  {
    name: 'Sailboat',
    box: [140, 100],
    colors: ['sky', 'deep', 'cream', 'flame', 'rust', 'sun'],
    areas: [
      { n: 1, d: 'M0 0H140V56H0Z', at: [20, 16] },
      { n: 6, d: disc(114, 20, 12), at: [114, 20] },
      { n: 2, d: 'M0 56H140V100H0Z', at: [18, 90] },
      { n: 3, d: wave(10, 66, 50, 5, 3) },
      { n: 3, d: wave(84, 64, 48, 5, 3) },
      { n: 5, d: 'M68.5 15H71.5V78H68.5Z' },
      { n: 3, d: 'M74 22V74H114Z', at: [89, 61] },
      { n: 4, d: 'M65 26V74H36Z', at: [52, 63] },
      { n: 5, d: 'M22 74H118L104 92Q70 96 36 92Z', at: [70, 85] },
      { n: 6, d: 'M71.5 13L88 18L71.5 23Z' }
    ]
  },
  {
    name: 'Blossom',
    box: [140, 100],
    colors: ['teal', 'petal', 'plum', 'sun', 'leaf'],
    areas: [
      { n: 1, d: 'M0 0H140V100H0Z', at: [14, 13] },
      { n: 5, d: 'M67 54Q63 78 59 100H73Q71 76 73 54Z', at: [66, 90] },
      { n: 5, d: petal(63, 76, 172, 27, 10) },
      { n: 5, d: petal(72, 84, 8, 27, 10) },
      ...ring(8, 70, 42, 32, 14, [2, 3]),
      { n: 4, d: disc(70, 42, 12), at: [70, 42] }
    ]
  },
  {
    name: 'Moonrise',
    box: [140, 100],
    colors: ['night', 'sun', 'plum', 'deep', 'snow', 'ice'],
    areas: [
      { n: 1, d: 'M0 0H140V64H0Z', at: [16, 14] },
      { n: 5, d: disc(30, 11, 2) },
      { n: 5, d: disc(62, 21, 1.8) },
      { n: 5, d: disc(84, 9, 2) },
      { n: 2, d: disc(104, 16, 12), at: [104, 16] },
      { n: 3, d: 'M0 44Q22 26 44 44Q64 60 88 40Q114 20 140 42V64H0Z', at: [11, 55] },
      { n: 4, d: 'M74 64L102 30L130 64Z', at: [104, 56] },
      { n: 5, d: 'M102 30L112 42Q107 38 102 41Q97 38 92 42Z' },
      { n: 4, d: 'M14 64L48 14L88 64Z', at: [48, 52] },
      { n: 5, d: 'M48 14L62 32Q55 27 48 31Q41 27 34 32Z' },
      { n: 6, d: 'M0 64H140V100H0Z', at: [18, 90] },
      { n: 5, d: wave(12, 74, 50, 5, 3) },
      { n: 5, d: wave(64, 86, 46, 5, 3) }
    ]
  }
];

/** One drawing, and how far it has been colored in. */
export class Drawing {
  constructor({ name, box, colors, areas }) {
    this.name = name;
    this.box = box;
    this.colors = colors.map((key, i) => {
      const [hex, label] = COLORS[key];
      return { n: i + 1, hex, name: label, rgb: hexRgb(hex) };
    });
    // `done` is set the moment a number is picked; `fill` is how far that area has flooded with its color since.
    this.areas = areas.map((a) => ({ ...a, done: false, fill: 0, wait: 0 }));
  }

  color(n) { return this.colors[n - 1]; }
  /** How many areas of number `n` have no color in them yet. */
  left(n) { return this.areas.reduce((k, a) => k + (a.n === n && !a.done ? 1 : 0), 0); }
  get filled() { return this.areas.reduce((k, a) => k + (a.done ? 1 : 0), 0); }
  get complete() { return this.areas.every((a) => a.done); }
  /** The lowest number with areas still to color: the one to pick now. 0 when the drawing is done. */
  get target() { const c = this.colors.find((c) => this.left(c.n)); return c ? c.n : 0; }

  /** The number whose color is nearest `rgb`, within `match`, and still wanted somewhere; 0 for none. */
  numberFor(rgb, match) {
    let best = 0, near = match;
    for (const c of this.colors) {
      if (!this.left(c.n)) continue;
      const d = Math.hypot(rgb[0] - c.rgb[0], rgb[1] - c.rgb[1], rgb[2] - c.rgb[2]);
      if (d <= near) { near = d; best = c.n; }
    }
    return best;
  }

  /** Every area of this number takes its color, one after another. How many of them there were. */
  fill(n) {
    let k = 0;
    for (const a of this.areas) {
      if (a.n !== n || a.done) continue;
      a.done = true;
      a.wait = k * P.flood * P.floodStagger;
      k++;
    }
    return k;
  }

  /** Advances the areas flooding with color. True while any of them moved. */
  step(dt) {
    let moved = false;
    for (const a of this.areas) {
      if (!a.done || a.fill >= 1) continue;
      moved = true;
      if (a.wait > 0) { a.wait = Math.max(0, a.wait - dt); continue; }
      a.fill = Math.min(1, a.fill + dt / P.flood);
    }
    return moved;
  }

  /** The drawing, onto a cleared canvas `w` by `h` pixels: its areas, their outlines, and the numbers still wanted. */
  paint(ctx, w, h) {
    const [bw, bh] = this.box, s = Math.min(w / bw, h / bh);
    ctx.setTransform(s, 0, 0, s, (w - bw * s) / 2, (h - bh * s) / 2);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = P.lineWidth;
    ctx.strokeStyle = P.line;
    for (const a of this.areas) {
      const path = (a.path ||= new Path2D(a.d));
      ctx.globalAlpha = 1;
      ctx.fillStyle = P.blank;
      ctx.fill(path);
      if (a.fill > 0) {
        ctx.globalAlpha = smooth(a.fill);
        ctx.fillStyle = this.color(a.n).hex;
        ctx.fill(path);
        ctx.globalAlpha = 1;
      }
      ctx.stroke(path);
    }
    // The numbers go on last, so no outline runs through one, and they fade out as their area takes its color.
    ctx.font = `600 ${P.numberSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = P.numberInk;
    for (const a of this.areas) {
      if (!a.at || a.fill > 0.45) continue;
      ctx.globalAlpha = 1 - Math.max(0, (a.fill - 0.15) / 0.3);
      ctx.fillText(String(a.n), a.at[0], a.at[1]);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
