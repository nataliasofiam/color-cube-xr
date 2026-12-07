// The tray: a pane of frosted glass the cube floats over, so no hand has to hold it up. It opens in front of you, low
// and to the right, where the hand that picks can reach the cube without holding anything up. Pinch it, grip it, or
// point at it and pull the trigger to carry it anywhere; it turns to face you as it goes, and stays where it's let go.
// Either hand can carry it. A pinch on the cube itself picks a color, not the tray.
import * as THREE from 'three';
import { FEEL as F, PANEL as P } from './settings.js';
import { Slab, px, roundRect, INK } from './slab.js';
import { sfx, rumble } from './sfx.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);

export class Tray {
  constructor(scene) {
    this.root = new THREE.Group();   // on the floor plan: where it is, turned so +Z faces you
    this.root.visible = false;
    scene.add(this.root);
    this.tip = new THREE.Group();    // tipped toward you
    this.root.add(this.tip);
    this.slab = new Slab(this.tip, { corner: 0.016, glass: () => P.slabGlass });
    this.slab.group.rotation.x = -Math.PI / 2; // its face up; the canvas's bottom edge is the edge nearest you
    this.opened = false;
    this.inputs = new Map();         // per input: pinch and button states
    this.grab = null;                // { id, kind: 'point' | 'ray', offset, dist }
    this.hover = false;
    this.applySettings();
  }

  applySettings() {
    this.slab.size(F.trayWidth, F.trayDepth);
    this.tip.rotation.x = THREE.MathUtils.degToRad(F.trayTilt);
    // A handle along the near edge, to say it can be taken.
    this.slab.paint((ctx, w, h) => {
      const bw = px(0.045), bh = px(0.005);
      roundRect(ctx, w / 2 - bw / 2, h - px(0.012) - bh, bw, bh, bh / 2);
      ctx.fillStyle = INK.dim;
      ctx.fill();
    });
  }

  /** In front of you, low and to the right. */
  open(head, headQuat) {
    const forward = v3(0, 0, -1).applyQuaternion(headQuat).setY(0);
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    const right = forward.clone().cross(UP);
    this.root.position.copy(head).addScaledVector(forward, F.trayAhead).addScaledVector(right, F.trayRight).add(v3(0, -F.trayBelow, 0));
    this.face(head, 1);
    this.opened = true;
  }

  /** Turns toward the head, `k` of the way. */
  face(head, k) {
    const to = head.clone().sub(this.root.position).setY(0);
    if (to.lengthSq() < 1e-6) return;
    this.root.quaternion.slerp(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(to.x, to.z)), k);
  }

  /** Where the cube's lowest corner rests: over the middle of the pane. */
  get top() { return this.slab.group.getWorldPosition(v3()).add(v3(0, F.trayHover, 0)); }

  /** Is this input carrying the tray? The cube and the drawing leave it alone then. */
  uses(id) { return !!this.grab && this.grab.id === id; }

  /** How far a world point is from the pane (0 on it). */
  distance(world) {
    const l = this.slab.group.worldToLocal(world.clone()), hw = F.trayWidth / 2, hh = F.trayDepth / 2;
    const across = Math.hypot(Math.max(0, Math.abs(l.x) - hw), Math.max(0, Math.abs(l.y) - hh));
    const depth = l.z > 0 ? l.z : Math.max(0, -l.z - P.thickness);
    return Math.hypot(across, depth);
  }

  /** How far along a ray it meets the pane, or null. */
  rayHit(ray) {
    const g = this.slab.group, inv = g.getWorldQuaternion(new THREE.Quaternion()).invert();
    const o = g.worldToLocal(ray.origin.clone()), d = ray.direction.clone().applyQuaternion(inv);
    if (Math.abs(d.z) < 1e-6) return null;
    const dist = -o.z / d.z;
    if (dist <= 0) return null;
    const p = o.addScaledVector(d, dist);
    return Math.abs(p.x) <= F.trayWidth / 2 && Math.abs(p.y) <= F.trayDepth / 2 ? dist : null;
  }

  handPoint(input, grab) {
    if (grab.kind === 'ray') return input.ray ? input.ray.origin.clone().addScaledVector(input.ray.direction, grab.dist) : null;
    return input.hand ? input.thumb.clone().lerp(input.index, 0.5) : input.grip;
  }

  /**
   * Every frame in a headset. `inputs` as the panel takes them; `busy(id)`: the cube or the drawing has that input;
   * `onCube(point)` / `rayOnCube(ray)`: a pinch there or a ray that way is for the cube, not the tray.
   */
  update(dt, { head, inputs, busy, onCube, rayOnCube, pinchOn, pinchOff }) {
    this.root.visible = true;
    const seen = new Set();
    this.hover = false;
    for (const input of inputs) {
      const id = input.id;
      seen.add(id);
      const s = this.inputs.get(id) || { pinching: false, select: false, squeeze: false };
      this.inputs.set(id, s);
      const fresh = { pinch: false, select: input.select && !s.select, squeeze: input.squeeze && !s.squeeze };
      if (input.hand) {
        const gap = input.thumb.distanceTo(input.index), was = s.pinching;
        s.pinching = was ? input.select || gap < pinchOff : input.select || gap < pinchOn;
        fresh.pinch = s.pinching && !was;
      }
      s.select = input.select; s.squeeze = input.squeeze;

      if (!this.grab && !busy(id)) {
        let grab = null;
        const rayDist = input.ray && !rayOnCube(input.ray) ? this.rayHit(input.ray) : null;
        if (input.hand) {
          const mid = input.thumb.clone().lerp(input.index, 0.5);
          const reach = Math.min(this.distance(input.thumb), this.distance(input.index), this.distance(mid));
          if (reach <= P.showNear) this.hover = true;
          if ((fresh.pinch || (fresh.select && s.pinching)) && reach <= P.grabHand && !onCube(mid)) grab = { kind: 'point' };
          else if (fresh.pinch && rayDist !== null && reach > P.showNear) grab = { kind: 'ray', dist: rayDist };
        } else {
          if (rayDist !== null || (input.grip && this.distance(input.grip) <= P.grabGrip)) this.hover = true;
          if (input.grip && fresh.squeeze && this.distance(input.grip) <= P.grabGrip) grab = { kind: 'point' };
          else if (fresh.select && rayDist !== null) grab = { kind: 'ray', dist: rayDist };
        }
        if (grab) {
          const p = this.handPoint(input, grab);
          if (p) {
            this.grab = { ...grab, id, offset: this.root.position.clone().sub(p) };
            sfx.grab();
            rumble(input.source, 0.35, 25);
          }
        }
      }

      if (this.uses(id)) {
        const g = this.grab;
        const holding = g.kind === 'ray' ? input.select || s.pinching : input.hand ? s.pinching : input.squeeze;
        const p = holding && this.handPoint(input, g);
        if (!p) { this.grab = null; sfx.drop(); continue; }
        this.root.position.copy(p).add(g.offset);
        this.face(head, 1 - Math.exp(-dt / P.faceEase));
      }
    }
    for (const id of [...this.inputs.keys()]) if (!seen.has(id)) { this.inputs.delete(id); if (this.uses(id)) this.grab = null; }

    this.slab.update(dt, !!this.grab || this.hover, this.tip.worldToLocal(head.clone()));
  }

  hide() { this.root.visible = false; this.grab = null; }
}
