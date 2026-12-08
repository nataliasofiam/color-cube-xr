// The drawings to color in by number. Each lives in its own 140 by 100 frame as a list of areas, every area carrying
// the number of the color it wants. Three simple ones come first, then a series of masterpieces, each busier than the
// last: our own drawings after paintings in the public domain, each crediting the painting it's after.
//
// Two rules hold for every drawing, and art.test.mjs keeps them: each of its colors is on the cube's surface, where one
// channel is 0 or 1, so each of them can actually be picked; and picking any one of them exactly is always read as
// that one. A pick counts for the nearest number within a generous distance, as long as it is clearly nearer that one
// than any other (PANEL.margin), so a hand needn't be exact and a color between two numbers is neither.
import { PANEL as P } from './settings.js';
import { FONT } from './type.js';
import { PAINTINGS } from './paintings.js';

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
  ice:   ['#00c2ff', 'Ice'],
};

export const hexRgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
export const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// How a color differs from another, the way a person would say it. Each reading is a number that grows with the
// quality, and how much of a difference in it is worth mentioning.
const READINGS = [
  { of: ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, step: 0.06, more: 'LIGHTER', less: 'DARKER', tooLow: 'TOO DARK', tooHigh: 'TOO LIGHT' },
  { of: ([r, , b]) => r - b, step: 0.12, more: 'WARMER', less: 'COOLER', tooLow: 'TOO COOL', tooHigh: 'TOO WARM' },
  { of: (c) => Math.max(...c) - Math.min(...c), step: 0.12, more: 'MORE VIVID', less: 'GRAYER', tooLow: 'TOO GRAY', tooHigh: 'TOO VIVID' },
  { of: ([r, g, b]) => g - (r + b) / 2, step: 0.12, more: 'GREENER', less: 'PINKER', tooLow: 'TOO PINK', tooHigh: 'TOO GREEN' }
];

/**
 * How `picked` would have to change to become `goal`: { away, how, go, was }. `away` is the distance between them,
 * `how` a word for it against `match` (ON IT, ALMOST, CLOSE, FAR); `go` up to two ways to move it (LIGHTER, WARMER,
 * ...) and `was` the same said of the color picked (TOO DARK, TOO COOL, ...), biggest first.
 */
export function nudge(picked, goal, match) {
  const away = apart(picked, goal);
  const how = away <= match ? 'ON IT' : away <= match * 1.6 ? 'ALMOST' : away <= match * 2.6 ? 'CLOSE' : 'FAR';
  const ways = READINGS
    .map((r) => ({ r, d: (r.of(goal) - r.of(picked)) / r.step }))
    .filter((x) => Math.abs(x.d) >= 1)
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
    .slice(0, 2);
  let go = ways.map((x) => (x.d > 0 ? x.r.more : x.r.less));
  let was = ways.map((x) => (x.d > 0 ? x.r.tooLow : x.r.tooHigh));
  if (!go.length && away > match) { // none of those says it: name the cube's own channel that is furthest off
    const NAMES = ['RED', 'GREEN', 'BLUE'];
    const i = [0, 1, 2].reduce((k, j) => (Math.abs(goal[j] - picked[j]) > Math.abs(goal[k] - picked[k]) ? j : k), 0);
    const up = goal[i] > picked[i];
    go = [`${up ? 'MORE' : 'LESS'} ${NAMES[i]}`];
    was = [`${up ? 'TOO LITTLE' : 'TOO MUCH'} ${NAMES[i]}`];
  }
  return { away, how, go, was };
}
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
      { n: 2, d: 'M0 56H140V100H0Z', at: [70, 95] },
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
  },

  // ---- Masterpieces, each with more areas than the one before: generated from public-domain scans of the paintings
  // by tools/paint-by-number.mjs, into paintings.js.
  ...PAINTINGS
];

/** One drawing, and how far it has been colored in. */
export class Drawing {
  constructor({ name, credit = '', box, colors, areas, numbers = 1, lines = 1 }) {
    this.name = name;
    this.credit = credit;      // the painting a masterpiece is after
    this.numberScale = numbers; // busier drawings write their area numbers smaller
    this.lineScale = lines;     // and draw their outlines finer
    this.box = box;
    this.colors = colors.map((key, i) => {
      const [hex, label] = Array.isArray(key) ? key : COLORS[key]; // a name in COLORS, or [hex, name] of its own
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

  /**
   * The number `rgb` counts as: the one whose color is nearest, if it is within `match`, still wanted somewhere, and
   * nearer than every other color in the drawing by at least `margin` (so a color between two is neither). 0 for none.
   */
  numberFor(rgb, match, margin = P.margin) {
    const [a, b] = this.nearest(rgb);
    if (!a || a.away > match || !this.left(a.c.n)) return 0;
    return !b || b.away - a.away >= margin ? a.c.n : 0;
  }

  /** Every color in the drawing as { c, away }, nearest `rgb` first. */
  nearest(rgb) {
    return this.colors.map((c) => ({ c, away: apart(rgb, c.rgb) })).sort((x, y) => x.away - y.away);
  }

  /** The number `rgb` was going for: the nearest one still wanted, within `reach`; failing that, the one to pick now. */
  aimedAt(rgb, reach) {
    const hit = this.nearest(rgb).find((x) => this.left(x.c.n));
    return hit && hit.away <= reach ? hit.c.n : this.target;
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

  /**
   * The drawing, onto a cleared canvas `w` by `h` pixels, to lie on clear glass: nothing but its outlines, the colors
   * filled in so far, and the numbers still wanted. Each area first clears what's under it, so an area in front hides
   * the outlines of those behind it, as it would if it were opaque, and the rest stays see-through. Lines and numbers
   * are light, edged in a dark halo, so they read over a bright room or a dark one.
   */
  paint(ctx, w, h) {
    const [bw, bh] = this.box, s = Math.min(w / bw, h / bh);
    ctx.setTransform(s, 0, 0, s, (w - bw * s) / 2, (h - bh * s) / 2);
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const a of this.areas) {
      const path = (a.path ||= new Path2D(a.d));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill(path);
      ctx.globalCompositeOperation = 'source-over';
      if (a.fill > 0) {
        ctx.globalAlpha = smooth(a.fill);
        ctx.fillStyle = this.color(a.n).hex;
        ctx.fill(path);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = P.lineHalo;
      ctx.lineWidth = P.lineWidth * this.lineScale * 2.6;
      ctx.stroke(path);
      ctx.strokeStyle = P.line;
      ctx.lineWidth = P.lineWidth * this.lineScale;
      ctx.stroke(path);
    }
    // The numbers go on last, so no outline runs through one, and they fade out as their area takes its color.
    // An area too small for the drawing's size of number has its own, `s`, as big as fits in it.
    const size = P.numberSize * this.numberScale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = P.lineHalo;
    ctx.fillStyle = P.numberInk;
    let set = 0;
    for (const a of this.areas) {
      if (!a.at || a.fill > 0.45) continue;
      const px = a.s || size;
      if (px !== set) { ctx.font = `600 ${px}px ${FONT}`; ctx.lineWidth = px * 0.32; set = px; }
      ctx.globalAlpha = 1 - Math.max(0, (a.fill - 0.15) / 0.3);
      ctx.strokeText(String(a.n), a.at[0], a.at[1]);
      ctx.fillText(String(a.n), a.at[0], a.at[1]);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
