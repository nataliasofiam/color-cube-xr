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
  // For the masterpieces.
  peach:   ['#ffd9a8', 'Peach'],
  prussian:['#0b2f8a', 'Prussian blue'],
  cobalt:  ['#1a5cff', 'Cobalt'],
  wave:    ['#3d8bff', 'Wave'],
  gold:    ['#ffb000', 'Gold'],
  lemon:   ['#fff23a', 'Lemon'],
  ochre:   ['#b36b00', 'Ochre'],
  umber:   ['#6b3300', 'Umber'],
  blood:   ['#e0101a', 'Blood red'],
  fjord:   ['#0f3d5c', 'Fjord'],
  cypress: ['#0f3d1a', 'Cypress'],
  olive:   ['#5a7a00', 'Olive'],
  halo:    ['#8ad0ff', 'Halo'],
  ruby:    ['#e0001a', 'Ruby'],
  emerald: ['#00a84a', 'Emerald']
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

/** A point `r` out from (cx, cy) at `deg` degrees (0 to the right, 90 down). */
const at = (cx, cy, r, deg) => { const t = (deg * Math.PI) / 180; return [r2(cx + Math.cos(t) * r), r2(cy + Math.sin(t) * r)]; };

/** A slice of a ring round (cx, cy), from radius r0 out to r1, between two angles. */
const sector = (cx, cy, r0, r1, a0, a1) => {
  const [p, q, s, u] = [at(cx, cy, r1, a0), at(cx, cy, r1, a1), at(cx, cy, r0, a1), at(cx, cy, r0, a0)];
  const big = a1 - a0 > 180 ? 1 : 0;
  return `M${p[0]} ${p[1]}A${r1} ${r1} 0 ${big} 1 ${q[0]} ${q[1]}L${s[0]} ${s[1]}A${r0} ${r0} 0 ${big} 0 ${u[0]} ${u[1]}Z`;
};

/** A flower head: `k` pointed petals round (cx, cy), their tips `r1` out and the dips between them `r0` out. */
const star = (cx, cy, r0, r1, k, turn = 0) => {
  let d = '';
  for (let i = 0; i < k; i++) {
    const a = turn + (360 / k) * i, tip = at(cx, cy, r1, a), dip = at(cx, cy, r0, a + 180 / k);
    const c1 = at(cx, cy, r1 * 0.9, a - 90 / k), c2 = at(cx, cy, r1 * 0.9, a + 90 / k);
    d += `${i ? 'L' : 'M'}${at(cx, cy, r0, a - 180 / k).join(' ')}Q${c1.join(' ')} ${tip.join(' ')}Q${c2.join(' ')} ${dip.join(' ')}`;
  }
  return `${d}Z`;
};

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

  // ---- Masterpieces, each more involved than the one before. Our own drawings after paintings in the public domain.
  {
    name: 'The Great Wave',
    credit: 'After Katsushika Hokusai, c. 1831',
    box: [140, 100],
    colors: ['peach', 'prussian', 'wave', 'snow', 'gold'],
    areas: [
      { n: 1, d: 'M0 0H140V100H0Z', at: [112, 16] },
      { n: 2, d: 'M74 76L86 58L98 76Z', at: [86, 70] },
      { n: 4, d: 'M82 61L86 58L90 61Q86 64 82 61Z' },
      { n: 3, d: 'M0 76Q20 70 40 76Q60 82 80 76Q100 70 120 76Q130 79 140 76V100H0Z', at: [133, 82] },
      { n: 2, d: 'M84 100Q90 84 106 82Q122 82 130 92Q122 88 116 92Q112 96 116 100Z', at: [104, 92] },
      { n: 2, d: 'M0 100V60Q4 30 30 16Q52 6 70 16Q80 24 76 36Q70 30 62 32Q50 36 48 50Q46 66 60 78Q70 86 86 100Z', at: [12, 78] },
      { n: 3, d: 'M14 100Q10 70 22 48Q34 30 54 26Q42 36 40 52Q38 70 54 86Q62 94 70 100Z', at: [30, 72] },
      { n: 4, d: 'M22 24Q46 6 70 16Q80 24 76 36Q72 26 62 24Q50 22 40 28Q30 32 22 24Z', at: [54, 19] },
      { n: 4, d: petal(76, 34, 110, 9, 3) },
      { n: 4, d: petal(73, 36, 140, 8, 3) },
      { n: 4, d: petal(70, 35, 165, 7, 2.5) },
      { n: 5, d: 'M38 84Q60 92 86 80L85 87Q60 98 40 90Z', at: [62, 88] },
      { n: 5, d: 'M96 70Q110 75 126 68L125 72Q110 80 97 74Z' },
      { n: 4, d: 'M0 100Q8 92 18 96Q26 99 32 100Z' }
    ]
  },
  {
    name: 'The Scream',
    credit: 'After Edvard Munch, 1893',
    box: [140, 100],
    numbers: 0.85,
    colors: ['flame', 'blood', 'cobalt', 'fjord', 'umber', 'cream'],
    areas: [
      { n: 2, d: 'M0 0H140V16Q100 22 70 14Q40 6 0 16Z', at: [24, 7] },
      { n: 1, d: 'M0 16Q40 6 70 14Q100 22 140 16V30Q100 38 70 30Q40 22 0 32Z', at: [104, 25] },
      { n: 2, d: 'M0 32Q40 22 70 30Q100 38 140 30V42Q104 48 76 42Q44 36 0 46Z', at: [34, 37] },
      { n: 1, d: 'M0 46Q44 36 76 42Q104 48 140 42V54H0Z', at: [132, 48] },
      { n: 3, d: 'M24 54Q60 50 100 54L140 52V72Q110 66 80 72Q56 76 40 68Z', at: [88, 57] },
      { n: 4, d: 'M0 46Q18 44 30 52Q42 64 40 68Q56 76 80 72Q110 66 140 72V100H0Z', at: [14, 62] },
      { n: 5, d: 'M0 100L0 88L140 54L140 62L42 100Z', at: [84, 76] },
      { n: 4, d: 'M0 82L140 48L140 51L0 86Z' },
      { n: 4, d: 'M110 49h3v8h-3z' },
      { n: 4, d: 'M118 47h3v8h-3z' },
      { n: 4, d: 'M40 100Q42 82 50 74Q58 68 66 74Q74 82 76 100Z', at: [58, 90] },
      { n: 6, d: petal(50.5, 68, -100, 17, 3.6) },
      { n: 6, d: petal(65.5, 68, -80, 17, 3.6) },
      { n: 6, d: 'M49 52Q49 36 58 36Q67 36 67 52Q67 62 58 67Q49 62 49 52Z', at: [58, 44] },
      { n: 4, d: disc(54.5, 50, 1.8) },
      { n: 4, d: disc(61.5, 50, 1.8) },
      { n: 4, d: 'M58 54Q60.5 54 60.5 58Q60.5 62 58 62Q55.5 62 55.5 58Q55.5 54 58 54Z' }
    ]
  },
  {
    name: 'Sunflowers',
    credit: 'After Vincent van Gogh, 1888',
    box: [140, 100],
    numbers: 0.8,
    colors: ['halo', 'ochre', 'gold', 'umber', 'cream', 'leaf'],
    areas: [
      { n: 1, d: 'M0 0H140V72H0Z', at: [12, 10] },
      { n: 2, d: 'M0 72H140V100H0Z', at: [16, 90] },
      { n: 6, d: 'M66 64L48 40L50 39L68 63Z' },
      { n: 6, d: 'M74 64L96 44L98 46L76 66Z' },
      { n: 6, d: 'M70 62L76 22L78 22L72 62Z' },
      { n: 6, d: petal(62, 62, 200, 22, 6), at: [50, 58] },
      { n: 6, d: petal(78, 62, -20, 20, 5.5) },
      { n: 5, d: 'M54 92Q47 80 52 68L56 60H84L88 68Q93 80 86 92Z', at: [70, 80] },
      { n: 2, d: 'M52.5 66H87.5L88.5 70H51.5Z' },
      { n: 3, d: star(46, 34, 8, 16, 12), at: [46, 20.5] },
      { n: 4, d: disc(46, 34, 7.5), at: [46, 34] },
      { n: 3, d: star(78, 20, 9, 17, 13, 8), at: [78, 6] },
      { n: 4, d: disc(78, 20, 8.5), at: [78, 20] },
      { n: 3, d: star(104, 38, 7, 14, 11, 4), at: [116, 38] },
      { n: 4, d: disc(104, 38, 6.5), at: [104, 38] },
      { n: 3, d: star(28, 56, 6, 12, 10, 12) },
      { n: 4, d: disc(28, 56, 5.5) },
      { n: 3, d: star(112, 62, 5.5, 11, 10, 2) },
      { n: 4, d: disc(112, 62, 5) },
      { n: 6, d: petal(36, 48, 220, 10, 3) },
      { n: 6, d: petal(108, 54, -40, 10, 3) }
    ]
  },
  {
    name: 'The Starry Night',
    credit: 'After Vincent van Gogh, 1889',
    box: [140, 100],
    numbers: 0.7,
    colors: ['cobalt', 'prussian', 'lemon', 'halo', 'gold', 'cypress', 'olive'],
    areas: [
      { n: 1, d: 'M0 0H140V100H0Z', at: [126, 40] },
      { n: 2, d: 'M10 30Q24 16 42 22Q30 22 22 30Q16 36 10 30Z' },
      { n: 2, d: 'M30 50Q38 34 60 36Q80 40 92 34Q106 26 124 34Q112 34 102 42Q88 54 68 48Q48 42 36 54Q30 58 30 50Z', at: [74, 44] },
      { n: 4, d: disc(98, 38, 8), at: [98, 31.5] },
      { n: 2, d: 'M98 32Q104 32 104 38Q104 44 98 44Q94 44 94 40Q94 36 98 36Q101 36 101 38', at: [98, 39] },
      { n: 2, d: 'M44 66Q60 56 80 60Q100 64 120 56Q110 62 96 66Q76 72 60 66Q50 64 44 66Z' },
      { n: 4, d: disc(22, 14, 8), at: [22, 7.8] },
      { n: 3, d: disc(22, 14, 3.6), at: [22, 14] },
      { n: 4, d: disc(52, 12, 6.5) },
      { n: 3, d: disc(52, 12, 3), at: [52, 12] },
      { n: 4, d: disc(70, 24, 5) },
      { n: 3, d: disc(70, 24, 2.4) },
      { n: 4, d: disc(42, 44, 5) },
      { n: 3, d: disc(42, 44, 2.4) },
      { n: 4, d: disc(110, 18, 6) },
      { n: 3, d: disc(110, 18, 2.8) },
      { n: 3, d: disc(84, 12, 4.4) },
      { n: 4, d: disc(127, 15, 10.5), at: [127, 27] },
      { n: 5, d: 'M127 6.5A8.5 8.5 0 1 1 120 21Q129 19 131 10Q130 7.5 127 6.5Z', at: [128, 15] },
      { n: 7, d: 'M0 72Q30 62 60 68Q90 74 120 64Q132 60 140 62V100H0Z', at: [126, 76] },
      { n: 2, d: 'M40 100V84L60 78L84 82L110 76L140 80V100Z', at: [116, 92] },
      { n: 4, d: 'M54 88h8v7h-8z' },
      { n: 2, d: 'M53 88L58 83L63 88Z' },
      { n: 4, d: 'M70 86h9v7h-9z' },
      { n: 2, d: 'M69 86L74.5 81L80 86Z' },
      { n: 4, d: 'M90 84h8v8h-8z' },
      { n: 2, d: 'M89 84L94 79L99 84Z' },
      { n: 2, d: 'M80 82h3v-20l-1.5 -6l-1.5 6z' },
      { n: 3, d: 'M56 90h2v2h-2z' },
      { n: 3, d: 'M74 88h2v2h-2z' },
      { n: 3, d: 'M93 87h2v2h-2z' },
      { n: 6, d: 'M10 100Q6 82 12 66Q18 48 24 24Q30 48 34 66Q40 84 36 100Z', at: [23, 82] },
      { n: 7, d: 'M20 98Q18 80 22 64Q24 52 25 40Q26 54 28 66Q30 82 28 98Z' }
    ]
  },
  {
    name: 'Rose Window',
    credit: 'After Gothic rose windows, 13th c.',
    box: [140, 100],
    numbers: 0.6,
    colors: ['night', 'ruby', 'cobalt', 'gold', 'emerald', 'plum', 'halo'],
    areas: [
      { n: 1, d: 'M0 0H140V100H0Z', at: [8, 8] },
      ...Array.from({ length: 16 }, (_, k) => {
        const a0 = -90 + k * 22.5, a1 = a0 + 22.5;
        return { n: k % 2 ? 2 : 3, d: sector(70, 50, 37, 47, a0 + 1, a1 - 1), at: at(70, 50, 42, (a0 + a1) / 2) };
      }),
      { n: 7, d: disc(70, 50, 36), at: at(70, 50, 31, -79) },
      ...Array.from({ length: 8 }, (_, k) => {
        const deg = -90 + k * 45, base = at(70, 50, 13, deg);
        return { n: k % 2 ? 5 : 4, d: petal(base[0], base[1], deg, 22, 7.5), at: at(70, 50, 23, deg) };
      }),
      ...Array.from({ length: 8 }, (_, k) => ({ n: 6, d: disc(...at(70, 50, 30, -67.5 + k * 45), 3.6) })),
      ...Array.from({ length: 4 }, (_, k) => ({ n: k % 2 ? 2 : 3, d: disc(...[[16, 16], [124, 16], [124, 84], [16, 84]][k], 7), at: [[16, 16], [124, 16], [124, 84], [16, 84]][k] })),
      { n: 2, d: disc(70, 50, 13), at: [70, 43] },
      { n: 4, d: star(70, 50, 4, 8, 8, -90), at: [70, 50] }
    ]
  }
];

/** One drawing, and how far it has been colored in. */
export class Drawing {
  constructor({ name, credit = '', box, colors, areas, numbers = 1 }) {
    this.name = name;
    this.credit = credit;      // the painting a masterpiece is after
    this.numberScale = numbers; // busier drawings write their area numbers smaller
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
      ctx.lineWidth = P.lineWidth * 2.6;
      ctx.stroke(path);
      ctx.strokeStyle = P.line;
      ctx.lineWidth = P.lineWidth;
      ctx.stroke(path);
    }
    // The numbers go on last, so no outline runs through one, and they fade out as their area takes its color.
    const size = P.numberSize * this.numberScale;
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size * 0.32;
    ctx.strokeStyle = P.lineHalo;
    ctx.fillStyle = P.numberInk;
    for (const a of this.areas) {
      if (!a.at || a.fill > 0.45) continue;
      ctx.globalAlpha = 1 - Math.max(0, (a.fill - 0.15) / 0.3);
      ctx.strokeText(String(a.n), a.at[0], a.at[1]);
      ctx.fillText(String(a.n), a.at[0], a.at[1]);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
