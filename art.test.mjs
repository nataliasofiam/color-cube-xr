// node art.test.mjs — the drawings hold together, and coloring one in follows the color picked.
import assert from 'node:assert/strict';
import { DRAWINGS, Drawing, hexRgb, nudge, apart } from './art.js';
import { PANEL as P } from './settings.js';

/** How far a color is from the cube's surface: inside it, the nearest face; on it, 0. */
const toSurface = (rgb) => Math.min(...rgb.map((c) => Math.min(Math.max(0, c), Math.max(0, 1 - c))));

for (const spec of DRAWINGS) {
  const d = new Drawing(spec);
  const where = `${d.name}`;

  { // Every color can be picked: the cube only shows its surface, where a channel is 0 or 1.
    for (const c of d.colors) assert.ok(toSurface(c.rgb) < P.match / 2, `${where}: ${c.name} ${c.hex} is ${toSurface(c.rgb).toFixed(3)} inside the cube`);
  }
  { // And no two of them can be confused: each is far enough from the others that there is room to miss it a little.
    for (const a of d.colors) for (const b of d.colors) {
      if (a.n >= b.n) continue;
      assert.ok(apart(a.rgb, b.rgb) > 3 * P.margin, `${where}: ${a.name} and ${b.name} are only ${apart(a.rgb, b.rgb).toFixed(3)} apart`);
    }
  }
  { // Every area wants a color the legend has, every color in the legend is wanted, and every number is in the frame.
    const [bw, bh] = d.box;
    for (const a of d.areas) {
      assert.ok(a.n >= 1 && a.n <= d.colors.length, `${where}: an area asks for number ${a.n}`);
      assert.ok(typeof a.d === 'string' && a.d.length > 4, `${where}: an area has no shape`);
      if (!a.at) continue;
      assert.ok(a.at[0] > 2 && a.at[0] < bw - 2 && a.at[1] > 2 && a.at[1] < bh - 2, `${where}: a number sits at ${a.at}, off the paper`);
    }
    for (const c of d.colors) assert.ok(d.left(c.n) > 0, `${where}: nothing wants number ${c.n}`);
    assert.ok(d.areas.some((a) => a.at), `${where}: no area shows its number`);
  }
  { // The number to pick is the lowest one still wanted, and its exact color is what picking it looks like.
    assert.equal(d.target, 1, `${where}: starts on number 1`);
    for (const c of d.colors) assert.equal(d.numberFor(c.rgb, P.match), c.n, `${where}: ${c.hex} is number ${c.n}`);
  }
}

{ // Picking a number's color fills in every area with that number, and only those.
  const d = new Drawing(DRAWINGS[0]);
  const n = d.numberFor(d.color(3).rgb, P.match);
  assert.equal(n, 3);
  const want = d.left(3), other = d.left(1);
  assert.equal(d.fill(3), want);
  assert.equal(d.left(3), 0);
  assert.equal(d.left(1), other);
  assert.equal(d.filled, want);
  // That number is no longer wanted, so holding its color again does nothing.
  assert.equal(d.numberFor(d.color(3).rgb, P.match), 0);
  assert.equal(d.fill(3), 0);
  assert.equal(d.target, 1);
}

{ // A color between two numbers goes to the nearer one; one far from every number goes nowhere.
  const d = new Drawing(DRAWINGS[0]);
  const a = d.color(1).rgb, b = d.color(2).rgb;
  const near = (t) => a.map((c, i) => c + (b[i] - c) * t);
  assert.equal(d.numberFor(near(0.1), P.match), 1);
  assert.equal(d.numberFor(near(0.9), P.match), 2);
  assert.equal(d.numberFor(near(0.5), P.match), 0, 'halfway between two numbers is neither');
}

{ // The areas of a number flood with it one after another, and the drawing is done when none are left.
  const d = new Drawing(DRAWINGS[2]);
  d.fill(5);
  const flooding = d.areas.filter((a) => a.n === 5);
  assert.ok(flooding.length > 1, 'number 5 covers several areas');
  assert.ok(d.step(0.001), 'they start at once');
  assert.ok(flooding[0].fill > 0 && flooding[1].fill === 0, 'the first goes before the second');
  for (let t = 0; t < 10; t++) d.step(P.flood);  // long enough for them all
  assert.ok(flooding.every((a) => a.fill === 1), 'they all end up full');
  assert.equal(d.step(0.1), false, 'and then nothing moves');
  assert.equal(d.complete, false);
  for (const c of d.colors) d.fill(c.n);
  assert.equal(d.complete, true);
  assert.equal(d.target, 0);
}

{ // A hand needn't be exact: a color well off a number's, but plainly nearer it than any other, still counts.
  const d = new Drawing(DRAWINGS[1]);
  for (const c of d.colors) {
    const others = d.colors.filter((o) => o !== c);
    // A step away from every other color, as far as still keeps it clearly this one.
    const away = c.rgb.map((v, i) => v - others.reduce((s, o) => s + (o.rgb[i] - v), 0) / others.length);
    const dir = away.map((v, i) => v - c.rgb[i]), len = Math.hypot(...dir) || 1;
    const off = c.rgb.map((v, i) => v + (dir[i] / len) * 0.15);
    assert.equal(d.numberFor(off, P.match), c.n, `${c.name}, 0.15 off, still counts`);
  }
}

{ // nudge says which way a color must move: lighter or darker, warmer or cooler, more vivid or grayer.
  const n = nudge([0.3, 0.3, 0.3], [0.8, 0.8, 0.8], P.match);
  assert.equal(n.go[0], 'LIGHTER');
  assert.equal(n.was[0], 'TOO DARK');
  assert.equal(n.how, 'FAR');
  assert.ok(nudge([0.2, 0.3, 0.9], [0.9, 0.5, 0.1], P.match).go.includes('WARMER'));
  assert.ok(nudge([0.9, 0.4, 0.1], [0.2, 0.4, 0.9], P.match).go.includes('COOLER'));
  assert.ok(nudge([0.6, 0.55, 0.5], [1, 0.2, 0], P.match).go.includes('MORE VIVID'));
  assert.equal(nudge([1, 0.5, 0], [1, 0.5, 0], P.match).how, 'ON IT');
  assert.equal(nudge([1, 0.5, 0], [1, 0.5, 0], P.match).go.length, 0);
}

{ // hexRgb reads a color the way the cube hands one over: 0 to 1 a channel.
  assert.deepEqual(hexRgb('#000000'), [0, 0, 0]);
  assert.deepEqual(hexRgb('#ffffff'), [1, 1, 1]);
  assert.deepEqual(hexRgb('#ff8000').map((c) => Math.round(c * 255)), [255, 128, 0]);
}

console.log(`drawings: all passed (${DRAWINGS.length} drawings)`);
