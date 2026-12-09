// A painting to color in by number, in front of you, and one slab over it: the banner, with the number to pick on the
// cube now, the color you hold beside it, whose painting it is, and the arrows to the painting before and after. The
// banner is its words on a dark wash, no glass round them. Everything else is the painting.
//
// One number at a time, the lowest still wanted: there is no getting ahead of the painting, and the banner always
// shows the one color it is after. Nothing is touched to color it in. Pick that number's color on the cube, hold
// still till the face parts into tiles, and hold its tile a moment, or let go on it: every area with that number
// floods with the color you picked. As it fills, the glass under it turns matte. Only the arrows are pressed: with a
// fingertip, or by pointing and pulling the trigger.
//
// Everything answers: the toast over the cube (toast.js) says what to do next, the banner pops when a number goes in,
// sparks fly off each area as it fills, and confetti when the painting is done; and each of those has its sound, and
// a pulse on a controller (sfx.js).
//
// A frosted frame runs round it all: pinch it, grip it, or point at it and pull the trigger to carry the lot. One hand
// carries it; two move, turn and scale it. Wherever it is, it turns to face you, tilting up or down to. It opens at
// PANEL.openScale of its full size.
import * as THREE from 'three';
import { PANEL as P } from './settings.js';
import { Slab, PX, px, roundRect, roundedShape, glassMaterial, INK, inkOn } from './slab.js';
import { DRAWINGS, Drawing, nudge, apart } from './art.js';
import { sfx, rumble } from './sfx.js';
import { setType } from './type.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const ART_PX = 2800;    // the drawing's canvas, pixels to the meter at full size: it opens at about a third of that
// The banner's top line: good news, bad, a hint, or plain. Each is AA on the slabs' wash (slab.js): good 5.1:1, bad 4.9:1.
const TONE = { good: '#a6f0b4', bad: '#ffcfc8', hint: '#f8f4ec', '': INK.dim };

/** Bits of colored paper: the sparks off an area as it fills, and the confetti when a drawing is done. */
class Sparks {
  constructor(parent, max = 260) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthWrite: false, transparent: true }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
    this.max = max;
    this.bits = [];
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.s = v3(); this.c = new THREE.Color();
  }

  /** `count` bits from (x, y) on the sheet, in these colors. Sizes and speeds are at the drawing's full size. */
  burst(x, y, colors, { count = 10, speed = 0.3, size = 0.012, life = 0.8, up = 0.12, gravity = 0.7, spread = 0 } = {}) {
    for (let k = 0; k < count && this.bits.length < this.max; k++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.8);
      this.bits.push({
        p: v3(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread * 0.4, 0.004),
        v: v3(Math.cos(a) * s, Math.sin(a) * s + up, 0.03 + Math.random() * 0.08),
        r: v3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        w: v3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
        age: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8),
        color: colors[k % colors.length], gravity
      });
    }
  }

  update(dt) {
    this.bits = this.bits.filter((b) => (b.age += dt) < b.life);
    this.bits.forEach((b, i) => {
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(Math.exp(-dt * 1.8));
      b.p.addScaledVector(b.v, dt);
      b.r.addScaledVector(b.w, dt);
      const left = 1 - b.age / b.life, size = b.size * Math.min(1, left * 3, b.age * 30);
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q.setFromEuler(this.e.set(b.r.x, b.r.y, b.r.z)), this.s.set(size, size * 0.62, 1)));
      this.mesh.setColorAt(i, this.c.set(b.color));
    });
    this.mesh.count = this.bits.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
const ART_HZ = 32;      // and no faster than this while they do
const BP = 0.011;       // the banner's padding
const YOURS = 0.026;    // the width of the chip beside the number's badge that shows the color you hold
const toHex = (rgb) => '#' + new THREE.Color().setRGB(...rgb, THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);

export class Panel {
  constructor(scene) {
    this.root = new THREE.Group();     // where it is and which way it faces; never scaled
    this.root.visible = false;
    scene.add(this.root);
    this.scale = this.openScale = P.openScale;   // of its full size
    this.opened = false;

    this.sheet = new THREE.Group();    // the drawing and its slabs, scaled together
    this.root.add(this.sheet);

    // The drawing lies on a pane of clear glass: only its lines, its numbers and the colors filled in are solid. The
    // glass is drawn first of the see-through things, the drawing next, and every slab after both (slab.js), so a
    // slab lying over the drawing (the arrows) is never painted out by it.
    this.draw = document.createElement('canvas');
    this.drawCtx = this.draw.getContext('2d');
    this.drawTexture = new THREE.CanvasTexture(this.draw);
    this.drawTexture.colorSpace = THREE.SRGBColorSpace;
    this.drawTexture.anisotropy = 8;
    this.art = new THREE.Group();
    this.sheet.add(this.art);
    this.pane = new Slab(this.art, { wash: false, glass: () => P.artGlass, order: -2 });
    this.drawMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.drawTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.drawMesh.position.z = 0.0012;
    this.drawMesh.renderOrder = 0;
    this.art.add(this.drawMesh);

    // The one slab, over the drawing, and the arrows lying on its right end. The banner carries no glass of its own:
    // only its wash and its ink, so the arrows are the one thing on it that looks touchable.
    this.banner = new Slab(this.sheet, { edge: false });
    this.arrows = [new Slab(this.banner.group, { corner: 0.008, band: 0.008 }), new Slab(this.banner.group, { corner: 0.008, band: 0.008 })];

    // The live thing on the banner: the color you hold just now, beside the number's.
    this.yours = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(YOURS / 2, (P.bannerHeight - 2 * BP) / 2, 0.008)), new THREE.MeshBasicMaterial());
    this.yours.position.z = 0.0012;
    this.banner.group.add(this.yours);
    this.matte = 0;     // how matte the drawing's glass has turned, as it's colored in

    // The frame: frosted glass round it all, kept at its real size whatever the drawing's.
    this.frameMaterial = glassMaterial();
    this.frame = new THREE.Mesh(new THREE.BufferGeometry(), this.frameMaterial);
    this.frame.visible = false;
    this.frame.renderOrder = 1;
    this.root.add(this.frame);
    this.frameScale = 0;
    this.show = 0;
    this.shown = false;

    this.drawings = DRAWINGS.map((spec) => new Drawing(spec));
    this.at = 0;
    this.dwellOn = 0;   // the number whose color is being held
    this.dwelt = 0;     // for how long
    this.dwell = 0;     // of the time it takes
    this.artDirty = false;
    this.artWait = 0;

    // Feedback.
    this.sparks = new Sparks(this.sheet);
    this.note = null;       // a passing message for the toast: { n, line, kind, t } (t: seconds left)
    this.tipNow = null;     // what the toast over the cube says this frame
    this.popT = 9;          // seconds since a number went in (the banner pops)
    this.pops = 0;          // areas that have started flooding since the last number went in
    this.celebrate = 0;     // counting down to the confetti
    this.tookHere = false;  // a number went in since the tiles opened (letting go then takes nothing more)
    this.wasOnTiles = false;
    this.feel = null;       // the cube's input, for a pulse
    this.pointerArrow = -1; // the arrow the mouse is pressing, in the browser
    this.onFill = null;     // called with the color of a number that went in

    this.inputs = new Map();  // per input: pinch state, last button states, which arrow it presses
    this.grabs = new Map();   // input -> { kind: 'point' | 'ray', local, dist }
    this.pair = null;         // two hands' starting state

    this.applySettings();
  }

  get drawing() { return this.drawings[this.at]; }

  // ---- Where everything sits ---------------------------------------------------------------------------------------
  /** Lays the drawing and its slabs out, in the sheet's own space (meters, before the sheet's scale). */
  layout() {
    const W = P.width, H = P.height, BH = P.bannerHeight, G = P.gap;
    this.TW = W;
    this.TH = BH + G + H;

    this.art.position.set(0, -this.TH / 2 + H / 2, 0);
    this.drawMesh.scale.set(W, H, 1);
    this.pane.size(W, H);
    const aw = Math.round(W * ART_PX), ah = Math.round(H * ART_PX);
    if (this.draw.width !== aw || this.draw.height !== ah) { this.draw.width = aw; this.draw.height = ah; }

    this.banner.size(W, BH);
    this.bannerAt = [0, this.TH / 2 - BH / 2];
    this.banner.place(...this.bannerAt);
    if (this.yours.geometry.parameters?.shapes) { // its height follows the banner's
      this.yours.geometry.dispose();
      this.yours.geometry = new THREE.ShapeGeometry(roundedShape(YOURS / 2, (BH - 2 * BP) / 2, 0.008));
    }
    this.yours.position.set(-W / 2 + BP + (BH - 2 * BP) + 0.008 + YOURS / 2, 0, 0.0012);

    // The arrows, in the banner's own space; their rectangles for pressing in the sheet's. What is pressed reaches
    // `arrowSlop` past the glass each way, so a fingertip landing just off one still counts as on it.
    const aW = P.arrowWidth, aH = Math.min(P.arrowHeight, BH - 2 * BP), slop = P.arrowSlop;
    this.rects = { arrows: [] };
    this.arrows.forEach((slab, k) => {
      const x = W / 2 - BP - aW / 2 - (k ? 0 : aW + P.arrowGap);
      slab.size(aW, aH);
      slab.place(x, 0, P.arrowLift);
      // Half the gap each way at most, so the two never share a point.
      const near = Math.min(slop, P.arrowGap / 2);
      this.rects.arrows.push({ x: this.bannerAt[0] + x + (k ? slop - near : near - slop) / 2, y: this.bannerAt[1], w: aW + slop + near, h: aH + 2 * slop });
    });
  }

  /** Settings changed (the tuner): everything is laid out and painted again. */
  applySettings() {
    if (P.openScale !== this.openScale) this.scale = this.openScale = P.openScale;
    this.layout();
    this.rebuildFrame();
    this.paintArt();
    this.bannerKey = null;
    this.syncBanner();
    this.paintArrows();
  }

  get halfW() { return (this.TW * this.scale) / 2; }
  get halfH() { return (this.TH * this.scale) / 2; }

  /** Put at this point, facing this way (in the browser, facing the camera). */
  place(position, quaternion) {
    this.root.position.copy(position);
    this.root.quaternion.copy(quaternion);
    this.opened = true;
  }

  /** The mouse on an arrow (0 back, 1 on), or off them (-1). The drawing changes as it goes down. */
  press(k) {
    if (k >= 0 && this.pointerArrow !== k) { sfx.press(); this.step(k === 0 ? -1 : 1); }
    this.pointerArrow = k;
  }

  /** Straight ahead of the head, a little below the eyes, facing them. */
  open(head, headQuat) {
    const forward = v3(0, 0, -1).applyQuaternion(headQuat).setY(0);
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    this.root.position.copy(head).addScaledVector(forward, P.distance).add(v3(0, -P.below, 0));
    this.root.quaternion.copy(this.facing(head));
    this.opened = true;
  }

  /** The way it faces the head from where it is: its face square on to the eyes, upright, tilted up or down to them. */
  facing(head) {
    const m = new THREE.Matrix4().lookAt(head, this.root.position, UP);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }

  // ---- Painting ----------------------------------------------------------------------------------------------------
  paintArt() {
    const ctx = this.drawCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.draw.width, this.draw.height);
    this.drawing.paint(ctx, this.draw.width, this.draw.height);
    this.drawTexture.needsUpdate = true;
  }

  /**
   * What the banner says: the one number the painting wants now, and whose painting it is. Only that. Everything
   * that passes — the tips, the news, the misses — goes on the toast over the cube (toast.js), where your eyes are
   * while your hand moves.
   */
  plaque() {
    const d = this.drawing;
    if (!d.target) return { n: 0, line: 'EVERY AREA HAS ITS COLOR', kind: 'good' };
    return { n: d.target, line: `${d.name} · ${d.credit.replace(/^After /, '')}`.toUpperCase(), kind: '' };
  }

  /**
   * What the toast says, as { n, line, kind, hex }, or null for nothing to say. Holding the number's color comes
   * first, then a passing message, then a tip from wherever the cube is. `n` is always the number wanted now, so the
   * dot of color on the toast is the color being hunted.
   */
  tip({ onTiles = false, picking = false, rgb = null } = {}) {
    const d = this.drawing, n = d.target;
    if (!n) return null;
    const dress = (t) => ({ ...t, hex: d.color(t.n || n).hex });
    if (this.dwellOn) return dress({ n, line: `THAT'S ${n} — KEEP IT THERE`, kind: 'good' });
    if (this.note) return dress(this.note);
    if (picking && rgb) {
      if (d.numberFor(rgb, P.match) === n && !onTiles) return dress({ n, line: `${n} IS HERE — HOLD STILL FOR THE TILES`, kind: 'hint' });
      return dress(this.guide(rgb));
    }
    return null;
  }

  /**
   * Off the number the painting wants: how far off this color is and which way to move it. Only that one number is
   * ever named, so there is no getting ahead: a color that is plainly another number's says which comes first.
   */
  guide(rgb) {
    const d = this.drawing, n = d.target, nd = nudge(rgb, d.color(n).rgb, P.match);
    const other = d.numberFor(rgb, P.match);
    if (other && other !== n) return { n, line: `THAT'S ${other} — ${n} COMES FIRST`, kind: 'hint' };
    if (nd.how === 'ON IT') { // near enough to its color, but nearly as near another: between the two
      const near = d.nearest(rgb).find((x) => x.c.n !== n);
      return { n, line: near ? `NEARLY ${n} — TOO NEAR ${near.c.n}` : `THAT'S ${n}`, kind: 'hint' };
    }
    const lead = nd.how === 'ALMOST' ? `ALMOST ${n}` : nd.how === 'CLOSE' ? `CLOSE TO ${n}` : `FAR FROM ${n}`;
    return { n, line: `${lead} — GO ${nd.go.join(' & ')}`, kind: 'hint' };
  }

  /** Repaints the banner when what it says changed. */
  syncBanner() {
    const d = this.drawing, s = this.plaque();
    const key = `${this.at}:${s.n}:${s.n ? d.left(s.n) : 0}:${s.line}:${s.kind}`;
    if (key === this.bannerKey) return;
    this.bannerKey = key;
    this.paintBanner(s);
  }

  /** A message on the toast for a moment (PANEL.note seconds). */
  tell(note) { this.note = { ...note, t: P.note }; }

  /**
   * The slab over the drawing: the number to pick on its badge, a bed for the chip of the color you hold beside it,
   * what to do about it over the color's name, and the arrows (slabs of their own) at its right end.
   */
  paintBanner({ n = this.drawing.target, line = '', kind = '' } = {}) {
    const d = this.drawing, W = P.width, BH = P.bannerHeight, c = n ? d.color(n) : null;
    this.banner.paint((ctx) => {
      const u = (m) => m * PX;   // the canvas is exactly W by BH meters across
      const badge = BH - 2 * BP;
      roundRect(ctx, u(BP), u(BP), u(badge), u(badge), u(0.01));
      ctx.fillStyle = c ? c.hex : 'rgba(248,244,236,0.18)';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      setType(ctx, 'display', PX);
      ctx.fillStyle = c ? inkOn(c.hex) : INK.text;
      ctx.fillText(c ? String(n) : '✓', u(BP + badge / 2), u(BP + badge / 2));
      // The bed the chip of your color sits in.
      const cx = BP + badge + 0.008;
      roundRect(ctx, u(cx), u(BP), u(YOURS), u(badge), u(0.008));
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();

      const x = u(cx + YOURS + 0.016), room = u(W - BP - 2 * P.arrowWidth - P.arrowGap - 0.016) - x;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      setType(ctx, 'label', PX);
      ctx.fillStyle = TONE[kind] || TONE[''];
      const wideLine = ctx.measureText(line).width;
      if (wideLine > room) setType(ctx, 'label', PX, room / wideLine); // a long line shrinks to fit
      ctx.fillText(line, x, u(0.033));

      const title = c ? c.name : 'Done';
      setType(ctx, c ? 'title' : 'heading', PX);
      const wide = ctx.measureText(title).width;
      ctx.fillStyle = INK.text;
      ctx.fillText(title, x, u(0.069));
      if (c) {
        const k = d.left(n);
        setType(ctx, 'caption', PX);
        ctx.fillStyle = INK.dim;
        ctx.fillText(k ? `${k} area${k === 1 ? '' : 's'}` : 'all in ✓', x + wide + u(0.013), u(0.069));
      }
    });
  }

  paintArrows() {
    this.arrows.forEach((slab, k) => slab.paint((ctx, w, h) => {
      const s = Math.min(w, h) * 0.34, cx = w / 2, cy = h / 2, way = k ? 1 : -1;
      ctx.strokeStyle = INK.text;
      ctx.lineWidth = Math.max(2, px(0.0038));
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - way * s * 0.4, cy - s * 0.72);
      ctx.lineTo(cx + way * s * 0.45, cy);
      ctx.lineTo(cx - way * s * 0.4, cy + s * 0.72);
      ctx.stroke();
    }));
  }

  /** The drawing before (-1) or after (+1) this one. Each keeps however far it was colored in. */
  step(delta) {
    const n = this.drawings.length;
    this.at = (this.at + delta + n) % n;
    this.dwellOn = this.dwelt = this.dwell = 0;
    this.note = this.tipNow = null;
    sfx.charge(0);
    sfx.turn(delta);
    this.paintArt();
    this.syncBanner();
  }

  // ---- Coloring in -------------------------------------------------------------------------------------------------
  /** Number `n` goes in, in the color it was picked as (`rgb`): its areas flood with it, and everything says so. */
  take(n, rgb) {
    const d = this.drawing;
    d.fill(n, toHex(rgb));
    this.tookHere = true;
    this.pops = 0;
    this.dwellOn = this.dwelt = this.dwell = 0;
    sfx.charge(0);
    sfx.fill(n);
    rumble(this.feel, 0.6, 60);
    this.popT = 0;
    if (d.complete) {
      this.note = null;
      sfx.done();
      this.celebrate = P.flood * 0.8;
    } else this.tell({ n, line: `NUMBER ${n} IS IN — NICE!`, kind: 'good' });
    if (this.onFill) this.onFill(rgb);
  }

  /**
   * Let go on the tiles with this color. The painting takes one number at a time, the lowest still wanted: its color
   * goes in at once, and anything else says what was wrong with it (unless that number already went in while the
   * tiles were open — letting go then just closes them).
   */
  release(rgb) {
    const d = this.drawing, want = d.target;
    if (!this.opened || this.tookHere || !want) return;
    const n = d.numberFor(rgb, P.match);
    if (n === want) { this.take(want, rgb); return; }
    if (n) { // another number's color, plainly: that one has its turn later
      this.tell({ n: want, line: `THAT'S ${n} — ${want} COMES FIRST`, kind: 'bad' });
      sfx.already();
      rumble(this.feel, 0.2, 30);
    } else {
      const [first] = d.nearest(rgb);
      if (first && first.away <= P.match && !d.left(first.c.n)) {
        this.tell({ n: want, line: `${first.c.n} IS ALREADY IN — ${want} NOW`, kind: 'bad' });
        sfx.already();
        rumble(this.feel, 0.2, 30);
      } else {
        // A miss: how far off the number it wants, and what was wrong with the color.
        const nd = nudge(rgb, d.color(want).rgb, P.match);
        const why = nd.how === 'ON IT' || !nd.was.length ? 'TOO NEAR ANOTHER NUMBER' : nd.was.join(' & ');
        const lead = nd.how === 'FAR' ? `FAR FROM ${want}` : nd.how === 'CLOSE' ? `CLOSE TO ${want}` : `SO CLOSE TO ${want}`;
        this.tell({ n: want, line: `${lead} — ${why}`, kind: 'bad' });
        sfx.wrong();
        rumble(this.feel, 0.45, 80);
      }
    }
  }

  /** Where an area's number sits, on the sheet (meters at full size), or null for an area without one. */
  areaPoint(a) {
    if (!a.at) return null;
    const d = this.drawing, [bw, bh] = d.box, W = P.width, H = P.height, s = Math.min(W / bw, H / bh);
    return {
      x: this.art.position.x - W / 2 + (W - bw * s) / 2 + a.at[0] * s,
      y: this.art.position.y + H / 2 - (H - bh * s) / 2 - a.at[1] * s
    };
  }

  // ---- Reaching it -------------------------------------------------------------------------------------------------
  /** Is this input the panel's just now (carrying it, or on an arrow)? The cube leaves it alone then. */
  uses(id) { const s = this.inputs.get(id); return this.grabs.has(id) || !!(s && s.press); }

  toLocal(world) { return this.root.worldToLocal(world.clone()); }

  /** How far a world point is from the frame (0 on it). */
  frameDistance(world) {
    const l = this.toLocal(world), ax = Math.abs(l.x), ay = Math.abs(l.y), hw = this.halfW, hh = this.halfH, B = P.band;
    const across = ax <= hw && ay <= hh ? Math.min(hw - ax, hh - ay) : Math.hypot(Math.max(0, ax - hw - B), Math.max(0, ay - hh - B));
    const depth = l.z > 0 ? l.z : Math.max(0, -l.z - P.thickness);
    return Math.hypot(across, depth);
  }

  /** The arrow a point in the root's space is over, across the face, or -1. */
  arrowAt(local) {
    const s = this.scale;
    for (let k = 0; k < this.rects.arrows.length; k++) {
      const r = this.rects.arrows[k];
      if (Math.abs(local.x / s - r.x) <= r.w / 2 && Math.abs(local.y / s - r.y) <= r.h / 2) return k;
    }
    return -1;
  }

  /** Where a ray meets the face's plane: { local, dist, on: 'face' | 'frame' | null, arrow }, or null. */
  rayHit(ray) {
    const inv = this.root.quaternion.clone().invert();
    const o = this.toLocal(ray.origin), d = ray.direction.clone().applyQuaternion(inv);
    if (Math.abs(d.z) < 1e-6) return null;
    const dist = -o.z / d.z;
    if (dist <= 0) return null;
    const local = o.addScaledVector(d, dist), ax = Math.abs(local.x), ay = Math.abs(local.y);
    const on = ax <= this.halfW && ay <= this.halfH ? 'face' : ax <= this.halfW + P.band && ay <= this.halfH + P.band ? 'frame' : null;
    return { local, dist, on, arrow: on === 'face' ? this.arrowAt(local) : -1 };
  }

  /** The point an input holds the panel by, in the world, now. */
  handlePoint(input, grab) {
    if (grab.kind === 'ray') return input.ray ? input.ray.origin.clone().addScaledVector(input.ray.direction, grab.dist) : null;
    return input.hand ? input.thumb.clone().lerp(input.index, 0.5) : input.grip;
  }

  rebuildFrame() {
    const hw = this.halfW, hh = this.halfH, B = P.band, r = Math.min(P.corner, B);
    const s = roundedShape(hw + B, hh + B, r);
    const hole = new THREE.Path();
    hole.moveTo(-hw, -hh); hole.lineTo(-hw, hh); hole.lineTo(hw, hh); hole.lineTo(hw, -hh); hole.lineTo(-hw, -hh);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: P.thickness, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -P.thickness); // its top flush with the drawing's face
    this.frame.geometry.dispose();
    this.frame.geometry = g;
    this.frameMaterial.uniforms.uInner.value.set(hw, hh);
    this.frameMaterial.uniforms.uBand.value = B;
    this.frameScale = this.scale;
  }

  // ---- One frame ---------------------------------------------------------------------------------------------------
  /**
   * `inputs`: [{ id, hand, thumb, index, select, squeeze, grip, ray: { origin, direction } }] (hands with joints have
   * thumb and index; a controller has grip). `busy(id)`: the cube has that input. `rgb`: the color the cube has picked.
   * `onTiles`: the face has parted into tiles; only a tile's color fills a number. `picking`: the cube is in use.
   * `feel`: the cube's XR input source, for a pulse.
   */
  update(dt, { head, headQuat, inputs, busy, rgb, onTiles, picking, feel, pinchOn, pinchOff }) {
    this.feel = feel;
    this.root.visible = true;
    if (!this.opened) this.open(head, headQuat);
    const d = this.drawing;
    const seen = new Set(), pressing = new Set();
    let near = Infinity;

    for (const input of inputs) {
      const id = input.id;
      seen.add(id);
      const s = this.inputs.get(id) || { pinching: false, select: false, squeeze: false, press: null };
      this.inputs.set(id, s);

      // Pinch (hands with joints): the headset's own, or thumb and index tips close.
      const fresh = { pinch: false, select: input.select && !s.select, squeeze: input.squeeze && !s.squeeze };
      if (input.hand) {
        const gap = input.thumb.distanceTo(input.index), was = s.pinching;
        s.pinching = was ? input.select || gap < pinchOff : input.select || gap < pinchOn;
        fresh.pinch = s.pinching && !was;
      }
      s.select = input.select; s.squeeze = input.squeeze;

      const hit = input.ray ? this.rayHit(input.ray) : null;
      // How near the frame: fingertips or the controller, or a pointer on the frame itself.
      for (const p of input.hand ? [input.index, input.thumb] : input.grip ? [input.grip] : []) near = Math.min(near, this.frameDistance(p));
      if (hit && hit.on === 'frame' && !input.hand) near = 0;

      // Taking the frame.
      if (!this.grabs.has(id) && !busy(id) && !s.press) {
        let grab = null;
        // A hand: as the pinch closes (by the tips' distance, or when the headset counts it, fingers together), with
        // the fingers within reach of the frame. The tips' midpoint moves as they close, so the nearer tip counts too.
        const reach = input.hand && Math.min(...[input.thumb, input.index, input.thumb.clone().lerp(input.index, 0.5)].map((q) => this.frameDistance(q)));
        if (input.hand && (fresh.pinch || (fresh.select && s.pinching)) && reach <= P.grabHand) grab = { kind: 'point' };
        else if (!input.hand && input.grip && fresh.squeeze && this.frameDistance(input.grip) <= P.grabGrip) grab = { kind: 'point' };
        // Pointing: a controller's trigger, or a hand's pinch from further off than the frame shows (close up, a hand
        // takes it by the fingers, not its ray).
        else if (hit && hit.on === 'frame' && (input.hand ? fresh.pinch && reach > P.showNear : fresh.select)) grab = { kind: 'ray', dist: hit.dist };
        if (grab) { this.grabs.set(id, grab); this.regrip(inputs); sfx.grab(); rumble(input.source, 0.35, 25); }
      }
      // Letting go.
      const g = this.grabs.get(id);
      if (g) {
        const holding = g.kind === 'ray' ? input.select || s.pinching : input.hand ? s.pinching : input.squeeze;
        if (!holding) { this.grabs.delete(id); this.regrip(inputs); sfx.drop(); }
      }

      // The arrows: a fingertip on one, or a pointer on one with the trigger or pinch held. A press counts once, so
      // the drawing changes on the way in and not again until the finger lifts.
      let on = null;
      if (!this.grabs.has(id) && !busy(id)) {
        if (input.hand) {
          const l = this.toLocal(input.index), k = this.arrowAt(l);
          const deep = s.press && s.press.mode === 'finger' ? P.release : P.press;
          const z = l.z - P.arrowLift * this.scale;
          if (k >= 0 && z < deep && z > -0.05) on = { k, mode: 'finger' };
        }
        if (!on && hit && hit.arrow >= 0) {
          const down = input.hand ? s.pinching : input.select;
          const start = input.hand ? fresh.pinch : fresh.select;
          if (down && ((s.press && s.press.mode === 'ray') || start)) on = { k: hit.arrow, mode: 'ray' };
        }
      }
      if (on) {
        pressing.add(on.k);
        if (!s.press) { sfx.press(); rumble(input.source, 0.5, 30); this.step(on.k === 0 ? -1 : 1); }
      }
      s.press = on;
    }
    for (const id of [...this.inputs.keys()]) if (!seen.has(id)) { this.inputs.delete(id); if (this.grabs.delete(id)) this.regrip(inputs); }

    if (this.pointerArrow >= 0) pressing.add(this.pointerArrow);
    this.carry(dt, inputs, head);
    this.sheet.scale.setScalar(this.scale);

    // Holding a number's color on the tiles: once it has been held long enough, every area with that number takes it.
    // On the whole face it doesn't count: you go down to the tiles to choose.
    if (onTiles && !this.wasOnTiles) this.tookHere = false;
    this.wasOnTiles = onTiles;
    // One number at a time: only the lowest still wanted can be held, so there is no getting ahead of the painting.
    // A held number is sticky, so a hand's tremor at the edge of its color doesn't start the hold over and over (and
    // ping each time): it keeps its hold a little past its match distance, and through a slip of a quarter second
    // off it, which pauses the hold rather than restarting it. The ping sounds once for a number, not on every return.
    let n = onTiles && d.numberFor(rgb, P.match) === d.target ? d.target : 0;
    const keep = this.dwellOn;
    if (onTiles && keep && n !== keep && d.left(keep) && apart(rgb, d.color(keep).rgb) <= P.match * 1.25) n = keep;
    if (n && n === keep) { this.dwelt += dt; this.slip = 0; }
    else if (onTiles && keep && !n && (this.slip = (this.slip || 0) + dt) < 0.25) n = keep;
    else {
      const t = performance.now();
      if (n && (n !== this.foundN || t - this.foundAt > 1500)) { sfx.found(n); rumble(feel, 0.25, 20); }
      if (n) { this.foundN = n; this.foundAt = t; }
      this.dwellOn = n; this.dwelt = 0; this.slip = 0;
    }
    this.dwell = n ? Math.min(1, this.dwelt / P.dwell) : 0;
    sfx.charge(this.dwell);
    if (n && this.dwelt >= P.dwell) this.take(n, rgb);
    if (this.note && (this.note.t -= dt) <= 0) this.note = null;
    this.syncBanner();
    this.tipNow = this.tip({ onTiles, picking, rgb });  // the toast over the cube says this (main.js)

    // The areas flooding with their color, repainted no faster than ART_HZ while they do. Each one that starts pops,
    // a little higher than the one before, and throws sparks of its color.
    const waiting = d.areas.filter((a) => a.done && a.fill === 0);
    if (d.step(dt)) this.artDirty = true;
    for (const a of waiting) {
      if (a.fill === 0) continue;
      sfx.pop(this.pops++);
      const at = this.areaPoint(a);
      if (at) this.sparks.burst(at.x, at.y, [a.hex, '#ffffff'], { count: 9 });
    }
    this.artWait = Math.min(this.artWait + dt, 1);
    if (this.artDirty && this.artWait >= 1 / ART_HZ) { this.paintArt(); this.artWait = 0; this.artDirty = false; }

    // The drawing done: confetti of all its colors, once the last areas have started to fill.
    if (this.celebrate > 0 && (this.celebrate -= dt) <= 0) {
      const W = P.width, H = P.height, ax = this.art.position.x, ay = this.art.position.y, hexes = [...new Set(d.areas.map((a) => a.hex))];
      for (let k = 0; k < 5; k++) this.sparks.burst(ax - W / 2 + (k + 0.5) * (W / 5), ay + H / 2, hexes, { count: 30, speed: 0.55, up: 0.35, size: 0.016, life: 1.8, gravity: 0.9, spread: W / 5 });
      rumble(feel, 0.8, 120);
    }
    this.sparks.update(dt);

    // The banner pops when a number goes in; a miss is the toast's to shake off, not the painting's.
    this.popT += dt;
    this.banner.group.scale.setScalar(1 + 0.07 * Math.exp(-7 * this.popT) * Math.sin(this.popT * 24 + 0.5));

    // The color you hold, beside the number's, swelling a little as you hold a number's.
    this.yours.material.color.setRGB(...rgb, THREE.SRGBColorSpace);
    this.yours.scale.setScalar(1 + 0.12 * this.dwell + 0.15 * Math.exp(-6 * this.popT));

    // The frame: shown near, hidden far, held always.
    const held = this.grabs.size > 0;
    if (held || near <= P.showNear) this.shown = true;
    else if (near > P.hideFar) this.shown = false;
    this.show = THREE.MathUtils.clamp(this.show + (this.shown ? 1 : -1) * (dt / P.fade), 0, 1);
    const headLocal = this.toLocal(head);
    const u = this.frameMaterial.uniforms;
    u.uShow.value = this.show;
    u.uHeld.value += ((held ? 1 : 0) - u.uHeld.value) * Math.min(1, dt / P.fade);
    u.uGlass.value = P.glass;
    u.uCam.value.copy(headLocal);
    this.frame.visible = this.show > 0;
    if (this.frameScale !== this.scale) this.rebuildFrame();

    const headSheet = headLocal.divideScalar(this.scale);
    this.pane.update(dt, false, headSheet.clone().sub(this.art.position));
    // The glass under the drawing turns matte as it's colored in.
    this.matte += (d.filled / d.areas.length - this.matte) * Math.min(1, dt / 0.6);
    this.pane.material.uniforms.uMatte.value = this.matte;
    this.banner.update(dt, false, headSheet);
    const headBanner = headSheet.clone().sub(this.banner.group.position);
    this.arrows.forEach((slab, k) => slab.update(dt, pressing.has(k), headBanner));
  }

  /** The hands on it changed: each keeps the point it holds, and two hands start from where the panel is now. */
  regrip(inputs) {
    const byId = new Map(inputs.map((i) => [i.id, i]));
    for (const [id, g] of this.grabs) {
      const input = byId.get(id), p = input && this.handlePoint(input, g);
      if (p) g.local = this.toLocal(p);
    }
    this.pair = null;
  }

  carry(dt, inputs, head) {
    const byId = new Map(inputs.map((i) => [i.id, i]));
    const held = [...this.grabs].map(([id, g]) => [byId.get(id), g]).filter(([i]) => i);
    const root = this.root;
    // Left where it is, it keeps turning to face you, slowly, wherever you go.
    if (!held.length && head.distanceToSquared(root.position) > 1e-4) root.quaternion.slerp(this.facing(head), 1 - Math.exp(-dt / P.faceIdle));

    if (held.length === 1) {
      const [input, g] = held[0], p = this.handlePoint(input, g);
      if (!p || !g.local) return;
      // Turns round the hand to face you, easing, tilting up or down to you as well.
      root.quaternion.slerp(this.facing(head), 1 - Math.exp(-dt / P.faceEase));
      // The point taken stays under the fingers.
      root.position.copy(p).sub(g.local.clone().applyQuaternion(root.quaternion));
    } else if (held.length >= 2) {
      const [[ia, ga], [ib, gb]] = held, a = this.handlePoint(ia, ga), b = this.handlePoint(ib, gb);
      if (!a || !b) return;
      if (!this.pair) this.pair = { a: a.clone(), b: b.clone(), q: root.quaternion.clone(), p: root.position.clone(), s: this.scale };
      const o = this.pair, mid0 = o.a.clone().lerp(o.b, 0.5), mid = a.clone().lerp(b, 0.5);
      const span0 = o.b.clone().sub(o.a), span = b.clone().sub(a);
      // Scale by how far apart the hands are, within the limits in the settings.
      this.scale = THREE.MathUtils.clamp(o.s * (span.length() / Math.max(1e-4, span0.length())), P.scaleMin, P.scaleMax);
      const k = this.scale / o.s;
      // Turn as the hands turn, past a small dead zone so holding still doesn't wobble.
      const turn = new THREE.Quaternion().setFromUnitVectors(span0.normalize(), span.normalize());
      const angle = 2 * Math.acos(THREE.MathUtils.clamp(turn.w, -1, 1)), dead = THREE.MathUtils.degToRad(P.deadZone);
      const axis = v3(turn.x, turn.y, turn.z);
      if (angle <= dead || axis.lengthSq() < 1e-12) turn.identity();
      else turn.setFromAxisAngle(axis.normalize(), angle - dead);
      root.quaternion.copy(turn).multiply(o.q);
      root.position.copy(mid).add(o.p.clone().sub(mid0).multiplyScalar(k).applyQuaternion(turn));
    }
  }

  hide() { this.root.visible = false; sfx.charge(0); }
}
