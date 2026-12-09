// The toast: one line hanging over the cube, facing you, where everything is said. While you hunt for a color it is
// the tip ("ALMOST 3 — GO WARMER", "TOO COOL"); when a number goes in it is the news. It lives over the cube and not
// on the painting, because that is where your eyes are while your hand moves.
//
// No glass round it: a dark wash under the line, enough for the words to read over a bright room or a dark one, and
// nothing more.
//
// It fades in when there is something to say and out when there isn't, pops on a new line, and shakes on bad news.
// Its size follows the cube's: PANEL.toastWide cube edges across, however big the cube has been scaled.
import * as THREE from 'three';
import { PANEL as P, LOOK as L } from './settings.js';
import { Slab, PX, INK } from './slab.js';
import { setType } from './type.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
// The toast's own canvas, in meters: it is scaled as a whole to sit over the cube, so these are only its proportions.
const W = 0.26, H = 0.05, PAD = 0.01;
// Good news, bad, a hint. The same inks as the banner's, AA on the slabs' wash (slab.js).
const TONE = { good: '#a6f0b4', bad: '#ffcfc8', hint: '#f8f4ec', '': INK.dim };

export class Toast {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.slab = new Slab(this.root, { corner: H / 2, edge: false, order: 6 });
    this.slab.size(W, H);
    this.tip = null;     // { n, line, kind }, or null for nothing to say
    this.key = null;     // what is painted now
    this.show = 0;       // how far it has faded in
    this.popT = 9;       // seconds since the line changed
    this.shakeT = 9;     // and since it last said no
  }

  /** Settings changed (the tuner), or Inter has loaded: paint it again. */
  applySettings() { this.key = null; if (this.tip) this.paint(this.tip); }

  /** Say this ({ n, line, kind, hex }), or nothing (null). A new line pops; bad news shakes. */
  say(tip) {
    const key = tip ? `${tip.hex}:${tip.line}:${tip.kind}` : null;
    if (key === this.key) return;
    this.key = key;
    this.tip = tip;
    if (tip) {
      this.popT = 0;
      if (tip.kind === 'bad') this.shakeT = 0;
      this.paint(tip);
    }
  }

  /** A dot of the number's color, then the line. */
  paint({ line = '', kind = '', hex = null }) {
    this.slab.paint((ctx) => {
      const u = (m) => m * PX, dot = (H - 2 * PAD) / 2;
      let x = PAD;
      if (hex) {
        ctx.beginPath();
        ctx.arc(u(PAD + dot), u(H / 2), u(dot), 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = INK.edge;   // a rim, so a dark color still reads as a dot and not a hole
        ctx.lineWidth = Math.max(1, u(0.0008));
        ctx.stroke();
        x = PAD + 2 * dot + 0.009;
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      setType(ctx, 'label', PX);
      ctx.fillStyle = TONE[kind] || TONE[''];
      const room = u(W - PAD) - u(x), wide = ctx.measureText(line).width;
      if (wide > room) setType(ctx, 'label', PX, room / wide);  // a long line shrinks to fit
      ctx.fillText(line, u(x), u(H / 2) * 1.04);
    });
  }

  /**
   * Every frame. `at`: the cube's middle in the world; `head` and `headQuat`: where the eyes are and which way they
   * look; `scale`: how big the cube has been scaled.
   */
  update(dt, { at, head, headQuat, scale = 1 }) {
    this.show = THREE.MathUtils.clamp(this.show + (this.tip ? 1 : -1) * (dt / P.toastFade), 0, 1);
    this.root.visible = this.show > 0.002;
    if (!this.root.visible) return;
    this.popT += dt; this.shakeT += dt;

    const size = (P.toastWide * L.size * scale) / W;
    this.root.position.copy(at).addScaledVector(UP, (L.size * 0.87 + P.toastLift) * scale);
    // Square on to the eyes, not merely turned toward them: over in the corner of the view, a plaque that faced the
    // point between the eyes would lean away and the line across it would read crooked. This one stays level.
    this.root.quaternion.copy(headQuat);
    // In on a rise and a swell; a new line pops, and a no shakes it.
    const rise = 1 - this.show;
    const pop = 1 + 0.08 * Math.exp(-7 * this.popT) * Math.sin(this.popT * 22 + 0.5);
    this.root.scale.setScalar(size * (1 - 0.12 * rise) * pop);
    this.slab.group.position.set(
      0.011 * Math.exp(-8 * this.shakeT) * Math.sin(this.shakeT * 55),
      -0.5 * H * rise, 0
    );
    this.root.updateMatrixWorld();
    this.slab.update(dt, false, this.root.worldToLocal(head.clone()), this.show);
  }

  hide() { this.root.visible = false; this.show = 0; this.tip = null; this.key = null; }
}
