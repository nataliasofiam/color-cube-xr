// The drawings to color in by number: masterpieces in the public domain, each with more areas than the one before,
// generated from scans of the paintings by tools/paint-by-number.mjs into paintings.js. Each lives in its own frame
// (box) as a list of areas, every area carrying the number of the color it wants, and credits the painting.
//
// Two rules hold for every drawing, and art.test.mjs keeps them: each of its colors is on the cube's surface, where one
// channel is 0 or 1, so each of them can actually be picked; and picking any one of them exactly is always read as
// that one. A pick counts for the nearest number within a set distance (PANEL.match), as long as it is clearly nearer that one
// than any other (PANEL.margin), so a hand needn't be exact and a color between two numbers is neither.
import { PANEL as P } from './settings.js';
import { FONT } from './type.js';
import { PAINTINGS } from './paintings.js';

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
const smooth = (t) => t * t * (3 - 2 * t);

// ---- The drawings --------------------------------------------------------------------------------------------------
// Back to front: an area later in the list covers one before it. `at` is where its number goes, and `s` its size where
// the drawing's own size of number wouldn't fit.
export const DRAWINGS = PAINTINGS;

/**
 * The grain of matte paint, as a pattern of light and dark specks a canvas pixel each (whatever the drawing's scale,
 * `s`): the specks made once, the pattern once a painting.
 */
let grainCanvas = null;
function grain(ctx, s) {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = grainCanvas.height = 128;
    const g = grainCanvas.getContext('2d'), img = g.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random();
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v < 0.5 ? 0 : 255;
      img.data[i + 3] = Math.round(Math.abs(v - 0.5) * 2 * 34);
    }
    g.putImageData(img, 0, 0);
  }
  const pattern = ctx.createPattern(grainCanvas, 'repeat');
  pattern.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0]));
  return pattern;
}

/** One drawing, and how far it has been colored in. */
export class Drawing {
  constructor({ name, credit = '', box, colors, areas, numbers = 1, lines = 1 }) {
    this.name = name;
    this.credit = credit;      // the painting a masterpiece is after
    this.numberScale = numbers; // busier drawings write their area numbers smaller
    this.lineScale = lines;     // and draw their outlines finer
    this.box = box;
    this.colors = colors.map(([hex, name], i) => ({ n: i + 1, hex, name, rgb: hexRgb(hex) }));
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
  /** Number `n` goes in, in the color it was picked as (`hex`; its own color if none): its areas start to flood. */
  fill(n, hex = this.color(n).hex) {
    let k = 0;
    for (const a of this.areas) {
      if (a.n !== n || a.done) continue;
      a.done = true;
      a.hex = hex;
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
    const tooth = this.areas.some((a) => a.fill > 0) ? grain(ctx, s) : null;
    for (const a of this.areas) {
      const path = (a.path ||= new Path2D(a.d));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill(path);
      ctx.globalCompositeOperation = 'source-over';
      if (a.fill > 0) {
        ctx.globalAlpha = smooth(a.fill);
        ctx.fillStyle = a.hex || this.color(a.n).hex;
        ctx.fill(path);
        // Paint, not glass: a fine grain over it, so a filled area reads as matte.
        ctx.globalAlpha = smooth(a.fill);
        ctx.fillStyle = tooth;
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
