// A color-by-number drawing in front of you, with frosted-glass slabs round it: over the drawing, the number to pick
// on the cube now; down its right, the legend — every number and the color it stands for; at the drawing's bottom
// corners, arrows for the drawing before and after.
//
// Nothing is touched to color it in. Pick a number's color on the cube, hold still till the face parts into tiles, and
// hold that number's tile a moment: every area with that number floods with it. The whole face only shows the color. Only the arrows are pressed: with a fingertip, or by pointing and pulling the trigger.
//
// A frosted frame runs round it all: pinch it, grip it, or point at it and pull the trigger to carry the lot. One hand
// carries it, turning it to face you; two move, turn and scale it.
import * as THREE from 'three';
import { PANEL as P } from './settings.js';
import { Slab, PX, px, roundRect, roundedShape, glassMaterial, INK, inkOn } from './slab.js';
import { DRAWINGS, Drawing } from './art.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const ART_PX = 1500;    // the drawing's canvas, pixels to the meter: its lines are broad, and it repaints as areas fill
const ART_HZ = 32;      // and no faster than this while they do
const BP = 0.011;       // the banner's padding
const YOURS = 0.052;    // and the width of the column on its right that shows the color you hold

export class Panel {
  constructor(scene) {
    this.root = new THREE.Group();     // where it is and which way it faces; never scaled
    this.root.visible = false;
    scene.add(this.root);
    this.scale = 1;                    // of its opening size
    this.opened = false;

    this.sheet = new THREE.Group();    // the drawing and its slabs, scaled together
    this.root.add(this.sheet);

    // The paper, its grain painted once, with the drawing on a layer over it.
    this.paper = document.createElement('canvas');
    this.paperCtx = this.paper.getContext('2d');
    this.paperTexture = new THREE.CanvasTexture(this.paper);
    this.paperTexture.colorSpace = THREE.SRGBColorSpace;
    this.draw = document.createElement('canvas');
    this.drawCtx = this.draw.getContext('2d');
    this.drawTexture = new THREE.CanvasTexture(this.draw);
    this.drawTexture.colorSpace = THREE.SRGBColorSpace;
    for (const t of [this.paperTexture, this.drawTexture]) t.anisotropy = 8;
    this.art = new THREE.Group();
    this.sheet.add(this.art);
    const plane = () => new THREE.PlaneGeometry(1, 1);
    this.sheetMesh = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: this.paperTexture }));
    this.drawMesh = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ map: this.drawTexture, transparent: true }));
    this.drawMesh.position.z = 0.0004;
    this.backMesh = new THREE.Mesh(plane(), new THREE.MeshBasicMaterial({ color: 0xe4dfd3, side: THREE.BackSide }));
    this.backMesh.position.z = -0.0008;
    this.art.add(this.sheetMesh, this.drawMesh, this.backMesh);

    // The slabs: the banner over the drawing, the legend down its right, an arrow at each bottom corner.
    this.banner = new Slab(this.sheet);
    this.legend = new Slab(this.sheet);
    this.arrows = [new Slab(this.sheet, { corner: 0.01 }), new Slab(this.sheet, { corner: 0.01 })];

    // The two live things on the banner: the color you hold just now, and how long you have held a number's color.
    this.yours = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(YOURS / 2, 0.014, 0.006)), new THREE.MeshBasicMaterial());
    this.yours.position.z = 0.0012;
    this.banner.group.add(this.yours);
    this.bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: 0xf8f4ec }));
    this.bar.position.z = 0.0012;
    this.banner.group.add(this.bar);

    // The frame: frosted glass round it all, kept at its real size whatever the drawing's.
    this.frameMaterial = glassMaterial();
    this.frame = new THREE.Mesh(new THREE.BufferGeometry(), this.frameMaterial);
    this.frame.visible = false;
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

    this.inputs = new Map();  // per input: pinch state, last button states, which arrow it presses
    this.grabs = new Map();   // input -> { kind: 'point' | 'ray', local, dist }
    this.pair = null;         // two hands' starting state

    this.applySettings();
  }

  get drawing() { return this.drawings[this.at]; }

  // ---- Where everything sits ---------------------------------------------------------------------------------------
  /** Lays the drawing and its slabs out, in the sheet's own space (meters, before the sheet's scale). */
  layout() {
    const W = P.width, H = P.height, BH = P.bannerHeight, LW = P.legendWidth, G = P.gap;
    this.TW = W + G + LW;
    this.TH = BH + G + H;
    const ax = -this.TW / 2 + W / 2, ay = -this.TH / 2 + H / 2;

    this.art.position.set(ax, ay, 0);
    for (const m of [this.sheetMesh, this.drawMesh, this.backMesh]) m.scale.set(W, H, 1);
    const aw = Math.round(W * ART_PX), ah = Math.round(H * ART_PX);
    if (this.draw.width !== aw || this.draw.height !== ah) {
      this.draw.width = this.paper.width = aw;
      this.draw.height = this.paper.height = ah;
      this.paintPaper();
    }

    this.banner.size(W, BH);
    this.banner.place(ax, this.TH / 2 - BH / 2);
    this.yours.position.set(W / 2 - BP - YOURS / 2, BH / 2 - 0.046, 0.0012);
    this.barAt = [W / 2 - BP - YOURS, BH / 2 - 0.069];
    this.bar.position.set(this.barAt[0], this.barAt[1], 0.0012);

    this.legend.size(LW, this.TH);
    this.legend.place(this.TW / 2 - LW / 2, 0);

    const dx = W / 2 - P.arrowWidth / 2 - P.arrowInset, dy = -H / 2 + P.arrowHeight / 2 + P.arrowInset;
    this.rects = { arrows: [] };
    this.arrows.forEach((slab, k) => {
      const x = ax + (k ? dx : -dx), y = ay + dy;
      slab.size(P.arrowWidth, P.arrowHeight);
      slab.place(x, y, P.arrowLift);
      this.rects.arrows.push({ x, y, w: P.arrowWidth, h: P.arrowHeight });
    });
  }

  /** Settings changed (the tuner): everything is laid out and painted again. */
  applySettings() {
    this.layout();
    this.rebuildFrame();
    this.paintArt();
    this.bannerKey = null;
    this.syncBanner();
    this.paintLegend();
    this.paintArrows();
  }

  get halfW() { return (this.TW * this.scale) / 2; }
  get halfH() { return (this.TH * this.scale) / 2; }

  /** Straight ahead of the head, a little below the eyes, leaning back toward them. */
  open(head, headQuat) {
    const forward = v3(0, 0, -1).applyQuaternion(headQuat).setY(0);
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    this.root.position.copy(head).addScaledVector(forward, P.distance).add(v3(0, -P.below, 0));
    const yaw = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-forward.x, -forward.z));
    this.root.quaternion.copy(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), -THREE.MathUtils.degToRad(P.lean)));
    this.opened = true;
  }

  // ---- Painting ----------------------------------------------------------------------------------------------------
  paintPaper() {
    const { paperCtx: ctx, paper: { width: w, height: h } } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = P.paper;
    ctx.fillRect(0, 0, w, h);
    // Grain: specks a shade lighter and darker, and a few faint fibers.
    for (let k = 0; k < 40000; k++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.045)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
    }
    ctx.strokeStyle = 'rgba(120,100,70,0.04)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 300; k++) {
      const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI, l = 5 + Math.random() * 14;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    this.paperTexture.needsUpdate = true;
  }

  paintArt() {
    const ctx = this.drawCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.draw.width, this.draw.height);
    this.drawing.paint(ctx, this.draw.width, this.draw.height);
    this.drawTexture.needsUpdate = true;
  }

  /** The banner shows the number being held, if one is, and otherwise the lowest number still wanted. */
  syncBanner() {
    const d = this.drawing, held = this.dwellOn, n = held || d.target;
    const key = `${this.at}:${n}:${d.left(n)}:${held ? 1 : 0}`;
    if (key === this.bannerKey) return;
    this.bannerKey = key;
    this.paintBanner(n, !!held);
  }

  /** The slab over the drawing: that number, and room for the color you hold. */
  paintBanner(n = this.drawing.target, holding = false) {
    const d = this.drawing, W = P.width, BH = P.bannerHeight, c = n ? d.color(n) : null;
    this.banner.paint((ctx) => {
      const u = (m) => m * PX;   // the canvas is exactly W by BH meters across
      const badge = BH - 2 * BP;
      roundRect(ctx, u(BP), u(BP), u(badge), u(badge), u(0.01));
      ctx.fillStyle = c ? c.hex : 'rgba(248,244,236,0.18)';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${u(badge * 0.56)}px system-ui, sans-serif`;
      ctx.fillStyle = c ? inkOn(c.hex) : INK.text;
      ctx.fillText(c ? String(n) : '✓', u(BP + badge / 2), u(BP + badge / 2));

      const x = u(BP + badge + 0.016);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.letterSpacing = `${u(0.0018)}px`;
      ctx.font = `600 ${u(0.0135)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.dim;
      ctx.fillText(!c ? 'EVERY AREA HAS ITS COLOR' : holding ? `HOLDING NUMBER ${n} — KEEP IT THERE` : `NOW PICK NUMBER ${n} ON THE CUBE`, x, u(0.031));
      ctx.letterSpacing = '0px';

      const title = c ? c.name : 'Done — the arrows bring another';
      ctx.font = `700 ${u(c ? 0.027 : 0.021)}px system-ui, sans-serif`;
      const wide = ctx.measureText(title).width;
      ctx.fillStyle = INK.text;
      ctx.fillText(title, x, u(0.067));
      if (c) {
        const k = d.left(n);
        ctx.font = `500 ${u(0.0145)}px system-ui, sans-serif`;
        ctx.fillStyle = INK.faint;
        ctx.fillText(`${k} area${k === 1 ? '' : 's'}`, x + wide + u(0.013), u(0.067));
      }

      // The column on the right: a bed for the color you hold, and the track its dwell runs along.
      const rx = W - BP - YOURS;
      ctx.textAlign = 'center';
      ctx.letterSpacing = `${u(0.0012)}px`;
      ctx.font = `600 ${u(0.0115)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.dim;
      ctx.fillText('YOURS', u(rx + YOURS / 2), u(0.026));
      ctx.letterSpacing = '0px';
      roundRect(ctx, u(rx), u(0.032), u(YOURS), u(0.028), u(0.006));
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();
      roundRect(ctx, u(rx), u(0.066), u(YOURS), u(0.006), u(0.003));
      ctx.fillStyle = INK.faint;
      ctx.fill();
    });
  }

  /** The slab down the right: this drawing's name, then every number, its color, and how much of it is left. */
  paintLegend() {
    const d = this.drawing, LW = P.legendWidth, TH = this.TH;
    this.legend.paint((ctx) => {
      const u = (m) => m * PX;
      const pad = 0.014, sw = 0.036;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.letterSpacing = `${u(0.0016)}px`;
      ctx.font = `600 ${u(0.0115)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.faint;
      ctx.fillText('COLOR BY NUMBER', u(pad), u(0.028));
      ctx.letterSpacing = '0px';
      ctx.font = `700 ${u(0.023)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.text;
      ctx.fillText(d.name, u(pad), u(0.061));
      ctx.fillStyle = INK.edge;
      ctx.fillRect(u(pad), u(0.075), u(LW - 2 * pad), Math.max(1, u(0.0007)));

      const above = 0.092, foot = 0.058, room = TH - above - foot;
      const pitch = Math.min(0.058, room / d.colors.length);
      const top = above + (room - pitch * d.colors.length) * 0.35;   // a few colors sit a little below the rule
      d.colors.forEach((c, i) => {
        const y = top + i * pitch, mid = y + sw / 2, left = d.left(c.n);
        roundRect(ctx, u(pad), u(y), u(sw), u(sw), u(0.008));
        ctx.fillStyle = c.hex;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${u(0.019)}px system-ui, sans-serif`;
        ctx.fillStyle = inkOn(c.hex);
        ctx.fillText(String(c.n), u(pad + sw / 2), u(mid));

        const tx = pad + sw + 0.012;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `600 ${u(0.0185)}px system-ui, sans-serif`;
        ctx.fillStyle = left ? INK.text : INK.faint;
        ctx.fillText(c.name, u(tx), u(mid - 0.001));
        ctx.font = `500 ${u(0.012)}px system-ui, sans-serif`;
        ctx.fillStyle = left ? INK.dim : INK.faint;
        ctx.fillText(left ? `${left} left` : 'done ✓', u(tx), u(mid + 0.0165));
      });

      ctx.font = `600 ${u(0.0135)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.dim;
      ctx.fillText(`Drawing ${this.at + 1} of ${this.drawings.length}`, u(pad), u(TH - 0.034));
      ctx.font = `500 ${u(0.0115)}px system-ui, sans-serif`;
      ctx.fillStyle = INK.faint;
      ctx.fillText('the arrows change it', u(pad), u(TH - 0.015));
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
    this.paintArt();
    this.syncBanner();
    this.paintLegend();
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
   * `onTiles`: the face has parted into tiles; only a tile's color fills a number.
   */
  update(dt, { head, headQuat, inputs, busy, rgb, onTiles, pinchOn, pinchOff }) {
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
        if (grab) { this.grabs.set(id, grab); this.regrip(inputs); }
      }
      // Letting go.
      const g = this.grabs.get(id);
      if (g) {
        const holding = g.kind === 'ray' ? input.select || s.pinching : input.hand ? s.pinching : input.squeeze;
        if (!holding) { this.grabs.delete(id); this.regrip(inputs); }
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
        if (!s.press) this.step(on.k === 0 ? -1 : 1);
      }
      s.press = on;
    }
    for (const id of [...this.inputs.keys()]) if (!seen.has(id)) { this.inputs.delete(id); if (this.grabs.delete(id)) this.regrip(inputs); }

    this.carry(dt, inputs, head);
    this.sheet.scale.setScalar(this.scale);

    // Holding a number's color on the tiles: once it has been held long enough, every area with that number takes it.
    // On the whole face it doesn't count: you go down to the tiles to choose.
    const n = onTiles ? d.numberFor(rgb, P.match) : 0;
    if (n && n === this.dwellOn) this.dwelt += dt;
    else { this.dwellOn = n; this.dwelt = 0; }
    this.dwell = n ? Math.min(1, this.dwelt / P.dwell) : 0;
    if (n && this.dwelt >= P.dwell) {
      d.fill(n);
      this.dwellOn = this.dwelt = this.dwell = 0;
      this.paintLegend();
    }
    this.syncBanner();

    // The areas flooding with their color, repainted no faster than ART_HZ while they do.
    if (d.step(dt)) this.artDirty = true;
    this.artWait = Math.min(this.artWait + dt, 1);
    if (this.artDirty && this.artWait >= 1 / ART_HZ) { this.paintArt(); this.artWait = 0; this.artDirty = false; }

    // The color you hold, and how far along holding it you are.
    this.yours.material.color.setRGB(...rgb, THREE.SRGBColorSpace);
    this.bar.visible = this.dwell > 0.02;
    this.bar.position.set(this.barAt[0], this.barAt[1], 0.0012);
    this.bar.scale.set(YOURS * this.dwell, 0.006, 1);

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
    this.banner.update(dt, false, headSheet);
    this.legend.update(dt, false, headSheet);
    this.arrows.forEach((slab, k) => slab.update(dt, pressing.has(k), headSheet));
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

    if (held.length === 1) {
      const [input, g] = held[0], p = this.handlePoint(input, g);
      if (!p || !g.local) return;
      // Turns round the hand to face you, easing; its lean stays as it is.
      const n = v3(0, 0, 1).applyQuaternion(root.quaternion), flat = Math.hypot(n.x, n.z);
      const to = head.clone().sub(root.position);
      if (flat > 0.1 && Math.hypot(to.x, to.z) > 0.05) {
        let turn = Math.atan2(to.x, to.z) - Math.atan2(n.x, n.z);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, turn * (1 - Math.exp(-dt / P.faceEase))));
      }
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

  hide() { this.root.visible = false; }
}
