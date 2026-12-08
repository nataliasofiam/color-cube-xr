// node tools/paint-by-number.mjs <raw folder> [out file]
//
// Turns paintings into color-by-number drawings for art.js, written to paintings.js. The raw folder holds what
// prepare-paintings.py makes of the scans: <key>.rgb and <key>.json for each painting below.
//
// For each painting:
//  1. Its colors come down to a few that can be picked: every one on (or just under) the cube's surface, where the
//     cube can show it, and each far enough from the others that close is good enough and no two are confused.
//  2. Every pixel takes the nearest of those, and a few passes of a majority filter clear away the speckle.
//  3. Patches of one color are areas; the smallest merge into the neighbor they share most edge with, until there are
//     about as many as the painting is meant to have, and any too small to hold a readable number. They're written
//     out fewest areas first.
//  4. Each area's outline is traced round the outside (its holes are other areas, drawn after it on top), grown a
//     hair so neighbors overlap instead of leaving glass between them, simplified and smoothed. Its number goes at
//     the point furthest inside it, as big as fits there, and not at all where it can't be read.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apart } from '../art.js';

const PAINTINGS = [
  { key: 'wave', name: 'The Great Wave', credit: 'After Katsushika Hokusai, c. 1831', colors: 6, areas: 90 },
  { key: 'sunflowers', name: 'Sunflowers', credit: 'After Vincent van Gogh, 1888', colors: 7, areas: 130 },
  { key: 'pearl', name: 'Girl with a Pearl Earring', credit: 'After Johannes Vermeer, c. 1665', colors: 7, areas: 170 },
  { key: 'starry', name: 'The Starry Night', credit: 'After Vincent van Gogh, 1889', colors: 8, areas: 230 }
].map((p) => ({ numbers: 0.62, lines: 0.6, ...p })); // numbers and outlines a little finer than the hand-drawn ones

const BOX_W = 140;      // drawings are this wide in art.js's units, as the hand-drawn ones are
const INSIDE = 0.12;    // how far under the cube's surface a color may be (art.test.mjs allows under 0.15)
const SEPARATE = 0.27;  // how far apart any two colors are (art.test.mjs wants more than 0.24)
const SMALLEST = 2.1;   // the smallest number worth writing, in box units

const [rawDir, outFile = new URL('../paintings.js', import.meta.url)] = process.argv.slice(2);
if (!rawDir) { console.error('usage: node tools/paint-by-number.mjs <raw folder> [out file]'); process.exit(1); }

// ---- Colors -------------------------------------------------------------------------------------------------------
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const depth = (c) => Math.min(...c.map((v) => Math.min(v, 1 - v)));
/**
 * The color the cube shows for one inside it: made more saturated (away from the grey of its own lightness, so its hue
 * and lightness stay) until it's no deeper than INSIDE under the surface. A grey with no hue to bring out goes toward
 * black or white instead.
 */
function toSurface(c) {
  c = c.map(clamp01);
  if (depth(c) <= INSIDE) return c;
  const l = (c[0] + c[1] + c[2]) / 3, dir = c.map((v) => v - l);
  if (Math.hypot(...dir) > 0.015) {
    for (let k = 1.05; k <= 8; k += 0.05) {
      const q = dir.map((v) => clamp01(l + v * k));
      if (depth(q) <= INSIDE) return q;
    }
  }
  if (l < 0.5) { const k = INSIDE / Math.min(...c); return c.map((v) => v * k); }
  const k = INSIDE / Math.min(...c.map((v) => 1 - v));
  return c.map((v) => 1 - (1 - v) * k);
}

/** A seeded random, so the drawings come out the same every run. */
function random(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

/**
 * The few colors a painting comes down to. The most common ones first, taking each only if it's far enough from those
 * already taken (on pixels pushed onto the cube's surface, where the colors will be); then k-means, kept on the
 * surface; then any two too close merged.
 */
function palette(px, k) {
  const bins = new Map();
  for (const p of px) {
    const q = toSurface(p), key = q.map((v) => Math.min(11, Math.floor(v * 12))).join();
    const b = bins.get(key) || bins.set(key, { n: 0, sum: [0, 0, 0] }).get(key);
    b.n++; b.sum[0] += q[0]; b.sum[1] += q[1]; b.sum[2] += q[2];
  }
  // Ranked by how much of the painting has the color and how vivid it is: a few yellow stars count against a sky.
  const vivid = (c) => Math.max(...c) - Math.min(...c);
  const ranked = [...bins.values()].map((b) => ({ c: toSurface(b.sum.map((v) => v / b.n)), n: b.n }))
    .map((b) => ({ ...b, score: b.n * (0.2 + vivid(b.c)) })).sort((a, b) => b.score - a.score).map((b) => b.c);
  let centers = [];
  for (const c of ranked) {
    if (centers.length >= k) break;
    if (centers.every((d) => apart(c, d) > SEPARATE + 0.04)) centers.push(c);
  }
  centers = centers.map(toSurface);
  let counts = [];
  const settle = (rounds) => {
    for (let round = 0; round < rounds; round++) {
      const sums = centers.map(() => [0, 0, 0]);
      counts = centers.map(() => 0);
      for (const p of px) {
        const j = nearestIndex(p, centers);
        sums[j][0] += p[0]; sums[j][1] += p[1]; sums[j][2] += p[2]; counts[j]++;
      }
      centers = centers.map((c, j) => (counts[j] ? toSurface(sums[j].map((s) => s / counts[j])) : c));
    }
  };
  settle(20);
  // Too close to tell apart: the pair merges, weighted by how much of the painting each covers.
  for (;;) {
    let best = null;
    for (let a = 0; a < centers.length; a++) for (let b = a + 1; b < centers.length; b++) {
      const d = apart(centers[a], centers[b]);
      if (d <= SEPARATE && (!best || d < best.d)) best = { a, b, d };
    }
    if (!best) break;
    const { a, b } = best, wa = counts[a] || 1, wb = counts[b] || 1;
    centers[a] = toSurface(centers[a].map((v, i) => (v * wa + centers[b][i] * wb) / (wa + wb)));
    counts[a] = wa + wb;
    centers.splice(b, 1); counts.splice(b, 1);
    settle(4);
  }
  // Settling can bring two back within reach of each other: push the pair apart along their difference.
  for (let pass = 0; pass < 50; pass++) {
    let moved = false;
    for (let a = 0; a < centers.length; a++) for (let b = a + 1; b < centers.length; b++) {
      const d = apart(centers[a], centers[b]);
      if (d > SEPARATE + 0.005) continue;
      const dir = centers[b].map((v, i) => (v - centers[a][i]) / (d || 1)), push = (SEPARATE + 0.01 - d) / 2 + 0.005;
      centers[a] = toSurface(centers[a].map((v, i) => v - dir[i] * push));
      centers[b] = toSurface(centers[b].map((v, i) => v + dir[i] * push));
      moved = true;
    }
    if (!moved) break;
  }
  return centers;
}

function nearestIndex(p, centers) {
  let j = 0, best = Infinity;
  for (let i = 0; i < centers.length; i++) {
    const d = (p[0] - centers[i][0]) ** 2 + (p[1] - centers[i][1]) ** 2 + (p[2] - centers[i][2]) ** 2;
    if (d < best) { best = d; j = i; }
  }
  return j;
}

const hex = (c) => '#' + c.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');

/** A name for a color, the way the legend says it: a hue, made deep, dark, light or pale as it is. */
function nameOf(c) {
  const [r, g, b] = c, max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, ch = max - min;
  if (ch < 0.12) return l < 0.2 ? 'Black' : l > 0.85 ? 'White' : l < 0.5 ? 'Charcoal' : 'Silver';
  let h = max === r ? ((g - b) / ch) % 6 : max === g ? (b - r) / ch + 2 : (r - g) / ch + 4;
  h = (h * 60 + 360) % 360;
  const hues = [[12, 'Red'], [35, 'Orange'], [48, 'Amber'], [64, 'Yellow'], [90, 'Lime'], [150, 'Green'], [175, 'Teal'],
    [195, 'Cyan'], [215, 'Sky'], [245, 'Blue'], [275, 'Indigo'], [300, 'Violet'], [330, 'Magenta'], [350, 'Pink'], [361, 'Red']];
  let hue = hues.find(([to]) => h < to)[1];
  if (hue === 'Orange' && l < 0.35) hue = 'Brown';
  if (hue === 'Amber' && l < 0.35) hue = 'Ochre';
  if (hue === 'Yellow' && l < 0.35) hue = 'Olive';
  if (hue === 'Brown' || hue === 'Ochre' || hue === 'Olive') return l < 0.18 ? `Dark ${hue.toLowerCase()}` : hue;
  if (l < 0.22) return `Deep ${hue.toLowerCase()}`;
  if (l < 0.38) return `Dark ${hue.toLowerCase()}`;
  if (l > 0.82) return `Pale ${hue.toLowerCase()}`;
  if (l > 0.66) return `Light ${hue.toLowerCase()}`;
  return hue;
}
/** Every color's name, two of one name told apart as the lighter and the deeper. */
function names(colors) {
  const out = colors.map(nameOf), light = (c) => Math.max(...c) + Math.min(...c);
  for (const n of new Set(out)) {
    const same = out.map((m, i) => (m === n ? i : -1)).filter((i) => i >= 0);
    if (same.length < 2) continue;
    same.sort((a, b) => light(colors[a]) - light(colors[b]));
    const base = n.replace(/^(Deep|Dark|Light|Pale) /, '').toLowerCase();
    const darker = out.some((m) => m === `Deep ${base}` || m === `Dark ${base}`) ? 'Bright' : 'Deep'; // the darker name may be taken
    same.forEach((i, k) => { out[i] = k === 0 ? `${darker} ${base}` : k === same.length - 1 ? `Light ${base}` : n; });
  }
  const seen = {};
  return out.map((n) => (seen[n] = (seen[n] || 0) + 1) > 1 ? `${n} ${seen[n]}` : n);
}

/**
 * Paintings are muted and the cube is vivid: the painting's light and dark are stretched to the full range, and its
 * colors made richer, before it comes down to the cube's.
 */
function stretch(px, saturate) {
  const lum = px.map((p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]).sort((a, b) => a - b);
  const lo = lum[Math.floor(lum.length * 0.01)], hi = lum[Math.floor(lum.length * 0.99)], span = Math.max(0.05, hi - lo);
  for (const p of px) {
    const l = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2], L = (l - lo) / span;
    for (let i = 0; i < 3; i++) p[i] = clamp01(L + (p[i] - l) / span * saturate);
  }
}

// ---- Areas --------------------------------------------------------------------------------------------------------
/** A few passes of a 3×3 majority vote: lone pixels and ragged edges go to the color around them. */
function majority(label, w, h, k, passes) {
  for (let p = 0; p < passes; p++) {
    const next = label.slice(), votes = new Int32Array(k);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      votes.fill(0);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) votes[label[yy * w + xx]] += dx || dy ? 1 : 2;
      }
      let best = label[y * w + x];
      for (let j = 0; j < k; j++) if (votes[j] > votes[best]) best = j;
      next[y * w + x] = best;
    }
    label.set(next);
  }
}

/** The patches of one color, 4-connected: an id per pixel, and each patch's color, size and pixels. */
function patches(label, w, h) {
  const id = new Int32Array(w * h).fill(-1), list = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (id[s] >= 0) continue;
    const c = list.length, px = [];
    id[s] = c; stack.push(s);
    while (stack.length) {
      const i = stack.pop(); px.push(i);
      const x = i % w, y = (i - x) / w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && id[j] < 0 && label[j] === label[s]) { id[j] = c; stack.push(j); }
      }
    }
    list.push({ color: label[s], px });
  }
  return { id, list };
}

/** Merges the smallest patches into their neighbors until there are no more than `target`. */
function mergeDown(label, w, h, target, centers) {
  let floor = 4;
  for (let guard = 0; guard < 400; guard++) {
    const { id, list } = patches(label, w, h);
    // A patch that stands out from what's round it (a star on the sky) counts as bigger than it is, so it stays.
    for (const p of list) {
      const shared = new Map();
      for (const i of p.px) {
        const x = i % w, y = (i - x) / w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && id[j] !== id[i]) shared.set(label[j], (shared.get(label[j]) || 0) + 1);
        }
      }
      let around = -1, most = 0;
      for (const [c, k] of shared) if (k > most) { most = k; around = c; }
      p.weight = p.px.length * (around < 0 ? 1 : 1 + 2.5 * apart(centers[p.color], centers[around]));
    }
    const small = list.filter((p) => p.weight < floor).sort((a, b) => a.weight - b.weight);
    if (!small.length) {
      if (list.length <= target) return;
      floor = Math.ceil(floor * 1.15) + 1;
      continue;
    }
    // Each small patch takes the color it shares most edge with, as things stand when its turn comes.
    for (const p of small) {
      const shared = new Map();
      for (const i of p.px) {
        const x = i % w, y = (i - x) / w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && id[j] !== id[i]) shared.set(label[j], (shared.get(label[j]) || 0) + 1);
        }
      }
      let to = -1, most = 0;
      for (const [c, k] of shared) if (c !== p.color && k > most) { most = k; to = c; }
      if (to >= 0) for (const i of p.px) label[i] = to;
    }
  }
}

/** Merges slivers (patches with no point `thin` pixels from their edge: too thin to hold a number) into their neighbors. */
function mergeSlivers(label, w, h, thin) {
  for (let round = 0; round < 6; round++) {
    const { id, list } = patches(label, w, h);
    let merged = 0;
    for (const p of list) {
      if (p.px.length > 600 || pole(p, w).r >= thin) continue;
      const shared = new Map();
      for (const i of p.px) {
        const x = i % w, y = (i - x) / w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && id[j] !== id[i]) shared.set(label[j], (shared.get(label[j]) || 0) + 1);
        }
      }
      let to = -1, most = 0;
      for (const [c, k] of shared) if (c !== p.color && k > most) { most = k; to = c; }
      if (to >= 0) { for (const i of p.px) label[i] = to; merged++; }
    }
    if (!merged) return;
  }
}

/** A patch's pixels with its holes filled, grown by `grow` pixels: what its outline goes round. */
function outlineMask(p, w, h, grow) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const i of p.px) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pad = grow + 1, bx = x0 - pad, by = y0 - pad, bw = x1 - x0 + 1 + 2 * pad, bh = y1 - y0 + 1 + 2 * pad;
  const m = new Uint8Array(bw * bh);
  for (const i of p.px) { const x = i % w, y = (i - x) / w; m[(y - by) * bw + (x - bx)] = 1; }
  // Holes: whatever the outside can't reach.
  const out = new Uint8Array(bw * bh), stack = [0];
  out[0] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % bw, y = (i - x) / bw;
    for (const j of [x > 0 ? i - 1 : -1, x < bw - 1 ? i + 1 : -1, y > 0 ? i - bw : -1, y < bh - 1 ? i + bw : -1]) {
      if (j >= 0 && !out[j] && !m[j]) { out[j] = 1; stack.push(j); }
    }
  }
  for (let i = 0; i < m.length; i++) if (!out[i]) m[i] = 1;
  for (let g = 0; g < grow; g++) {
    const next = m.slice();
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      if (m[y * bw + x]) continue;
      if ((x > 0 && m[y * bw + x - 1]) || (x < bw - 1 && m[y * bw + x + 1]) || (y > 0 && m[(y - 1) * bw + x]) || (y < bh - 1 && m[(y + 1) * bw + x])) next[y * bw + x] = 1;
    }
    m.set(next);
  }
  return { m, bx, by, bw, bh };
}

/** The outer loop round a mask, along the pixels' edges, as corner points. */
function trace({ m, bx, by, bw, bh }) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && m[y * bw + x];
  const from = new Map(); // corner -> the edges leaving it, clockwise round the mask
  const add = (ax, ay, cx, cy) => { const k = ax + ',' + ay; (from.get(k) || from.set(k, []).get(k)).push([cx, cy, ax, ay]); };
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!m[y * bw + x]) continue;
    if (!inside(x, y - 1)) add(x, y, x + 1, y);
    if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!inside(x - 1, y)) add(x, y + 1, x, y);
  }
  let best = [];
  const used = new Set();
  for (const [k, edges] of from) for (const e0 of edges) {
    if (used.has(e0)) continue;
    const loop = [];
    let e = e0;
    for (let guard = 0; guard < 1e6; guard++) {
      used.add(e);
      loop.push([e[2], e[3]]);
      const next = (from.get(e[0] + ',' + e[1]) || []).filter((f) => !used.has(f));
      if (!next.length) break;
      // At a corner two diagonal pixels share, turn right, so each loop keeps to its own side.
      const dx = e[0] - e[2], dy = e[1] - e[3];
      next.sort((f, g) => turn(dx, dy, f) - turn(dx, dy, g));
      e = next[0];
    }
    if (loop.length > best.length) best = loop;
  }
  return best.map(([x, y]) => [x + bx, y + by]);
}
const turn = (dx, dy, f) => { const ex = f[0] - f[2], ey = f[1] - f[3], c = dx * ey - dy * ex; return c > 0 ? 0 : c === 0 ? 1 : 2; };

/** Douglas–Peucker on a closed loop. */
function simplify(pts, eps) {
  if (pts.length < 8) return pts;
  // Split at the two points furthest apart, then simplify each half.
  let a = 0, b = 0, far = -1;
  for (let i = 0; i < pts.length; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > far) { far = d; b = i; } }
  const run = (s) => {
    if (s.length < 3) return s;
    const [p, q] = [s[0], s.at(-1)], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9;
    let k = 0, dmax = 0;
    for (let i = 1; i < s.length - 1; i++) {
      const d = Math.abs((q[0] - p[0]) * (p[1] - s[i][1]) - (p[0] - s[i][0]) * (q[1] - p[1])) / L;
      if (d > dmax) { dmax = d; k = i; }
    }
    return dmax > eps ? [...run(s.slice(0, k + 1)).slice(0, -1), ...run(s.slice(k))] : [p, q];
  };
  const one = run(pts.slice(a, b + 1)), two = run([...pts.slice(b), pts[0]]);
  return [...one.slice(0, -1), ...two.slice(0, -1)];
}

/**
 * The point furthest inside a patch, and how far that is (in pixels): where its number goes, and how big. With `h`,
 * not under the arrows in the drawing's bottom corners, if anywhere else in the patch will do.
 */
const underArrow = (x, y, w, h) => y > h * 0.76 && (x < w * 0.17 || x > w * 0.83);
function pole(p, w, h = 0) {
  const set = new Set(p.px);
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const i of p.px) { const x = i % w, y = (i - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const bw = x1 - x0 + 3, bh = y1 - y0 + 3, d = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const X = x + x0 - 1, Y = y + y0 - 1;
    d[y * bw + x] = X >= x0 && Y >= y0 && X <= x1 && Y <= y1 && set.has(Y * w + X) ? 1e9 : 0;
  }
  // Two-pass chamfer distance (3 straight, 4 diagonal).
  const at = (x, y) => (x < 0 || y < 0 || x >= bw || y >= bh ? 0 : d[y * bw + x]);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  }
  let best = { x: 0, y: 0, r: -1 }, clear = { x: 0, y: 0, r: -1 };
  for (let y = bh - 1; y >= 0; y--) for (let x = bw - 1; x >= 0; x--) {
    const i = y * bw + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    const X = x + x0 - 1 + 0.5, Y = y + y0 - 1 + 0.5;
    if (d[i] / 3 > best.r) best = { x: X, y: Y, r: d[i] / 3 };
    if (h && d[i] / 3 > clear.r && !underArrow(X, Y, w, h)) clear = { x: X, y: Y, r: d[i] / 3 };
  }
  // Out from under the arrows, unless that leaves too little room for a number.
  return h && clear.r >= Math.min(best.r, 2.5) ? clear : best;
}

// ---- Each painting ------------------------------------------------------------------------------------------------
const r1 = (v) => Math.round(v * 10) / 10;
/** A closed outline as a smooth path: curves from midpoint to midpoint, each bending toward the corner between. */
function curve(pts) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = ([x, y]) => `${r1(x)} ${r1(y)}`;
  let d = 'M' + f(mid(pts.at(-1), pts[0]));
  for (let i = 0; i < pts.length; i++) d += 'Q' + f(pts[i]) + ' ' + f(mid(pts[i], pts[(i + 1) % pts.length]));
  return d + 'Z';
}
const out = [];
for (const spec of PAINTINGS) {
  const { w, h } = JSON.parse(readFileSync(join(rawDir, spec.key + '.json'), 'utf8'));
  const bytes = readFileSync(join(rawDir, spec.key + '.rgb'));
  const px = [];
  for (let i = 0; i < w * h; i++) px.push([bytes[i * 3] / 255, bytes[i * 3 + 1] / 255, bytes[i * 3 + 2] / 255]);

  stretch(px, spec.saturate ?? 1.35);
  const centers = palette(px, spec.colors);
  const label = new Int32Array(w * h);
  for (let i = 0; i < px.length; i++) label[i] = nearestIndex(px[i], centers);
  majority(label, w, h, centers.length, 3);
  mergeDown(label, w, h, spec.areas, centers);
  mergeSlivers(label, w, h, SMALLEST / ((BOX_W / w) * 1.7)); // every area keeps room for its number

  // Number the colors by how much of the painting each covers, most first; drop any no area kept.
  const { list } = patches(label, w, h);
  const cover = centers.map((_, j) => list.filter((p) => p.color === j).reduce((s, p) => s + p.px.length, 0));
  const order = centers.map((_, j) => j).filter((j) => cover[j] > 0).sort((a, b) => cover[b] - cover[a]);
  const number = new Map(order.map((j, i) => [j, i + 1]));
  const colors = order.map((j) => centers[j]);

  const s = BOX_W / w, numberSize = 7 * spec.numbers;
  const areas = [];
  for (const p of list) {
    const mask = outlineMask(p, w, h, 1);
    let loop = trace(mask);
    loop = simplify(loop, 0.75);
    const d = curve(loop.map(([x, y]) => [x * s, y * s]));
    const c = pole(p, w, h);
    const size = Math.min(numberSize, c.r * s * 1.7);
    const area = { n: number.get(p.color), d, filled: mask.m.reduce((k, v) => k + v, 0) };
    if (size >= SMALLEST) {
      area.at = [r1(Math.min(BOX_W - 2.2, Math.max(2.2, c.x * s))), r1(Math.min(h * s - 2.2, Math.max(2.2, c.y * s)))];
      if (size < numberSize - 0.05) area.s = r1(size);
    }
    areas.push(area);
  }
  // Outer areas first: each one after is drawn over it, its holes among them.
  areas.sort((a, b) => b.filled - a.filled);
  for (const a of areas) delete a.filled;
  out.push({
    name: spec.name, credit: spec.credit, box: [BOX_W, r1(h * s)], numbers: spec.numbers, lines: spec.lines,
    colors: colors.map((c, i) => [hex(c), names(colors)[i]]), areas
  });
  const shown = areas.filter((a) => a.at).length;
  console.log(`${spec.name}: ${colors.length} colors (${colors.map(hex).join(' ')}), ${areas.length} areas, ${shown} numbered`);
}

out.sort((a, b) => a.areas.length - b.areas.length); // each one busier than the one before
const body = out.map((p) => {
  const head = `  {\n    name: ${JSON.stringify(p.name)}, credit: ${JSON.stringify(p.credit)}, box: ${JSON.stringify(p.box)}, numbers: ${p.numbers}, lines: ${p.lines},\n    colors: ${JSON.stringify(p.colors)},\n    areas: [\n`;
  return head + p.areas.map((a) => '      ' + JSON.stringify(a)).join(',\n') + '\n    ]\n  }';
}).join(',\n');
writeFileSync(outFile, `// Generated by tools/paint-by-number.mjs from public-domain scans on Wikimedia Commons: don't edit by hand.\n// Each painting brought down to colors the cube can show, traced into areas: more of them in each than the last.\nexport const PAINTINGS = [\n${body}\n];\n`);
console.log('wrote', String(outFile));
