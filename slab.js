// Frosted glass: the frame round the drawing, the tray, and the slabs the arrows are made of. A slab is a sheet of
// that glass with a canvas painted onto its face, so text and swatches sit in the glass itself.
//
// A slab can also go edgeless (`edge: false`): no sheet of glass at all, only the painted face on its dark wash. The
// slabs that are read rather than touched — the banner over the drawing, the toast over the cube — are made that way,
// so what you see is the words and nothing round them.
import * as THREE from 'three';
import { PANEL as P } from './settings.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Canvas pixels to the meter, at the drawing's full size. It opens smaller (PANEL.openScale): this keeps about 30
// pixels to a degree for the text there.
export const PX = 4400;
export const px = (m) => Math.max(1, Math.round(m * PX));

// Light ink on a dark wash: it reads over whatever the glass is in front of, a bright room or a dark one. Every ink
// here meets WCAG AA (4.5:1) in the worst case, the wash (PANEL.scrim, 0.9) in front of a white room: the plain text
// about 6.2:1, `dim` 5.4:1, `faint` 4.9:1. On a slab of glass the wash leaves a rim of it showing round the edge; on
// an edgeless slab the wash runs right out to its corners, with no rim and no line.
export const INK = {
  text: '#f8f4ec',
  dim: 'rgba(248,244,236,0.86)',
  faint: 'rgba(248,244,236,0.76)',
  scrim: () => `rgba(17,15,13,${P.scrim})`,
  edge: 'rgba(255,255,255,0.22)'
};

/** WCAG relative luminance of a #rrggbb color. */
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => {
    const c = parseInt(hex.slice(k, k + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Near-black or white, whichever has more contrast on this color (by WCAG's measure). */
export function inkOn(hex) {
  const L = luminance(hex), dark = luminance('#1b1813');
  return (L + 0.05) / (dark + 0.05) >= 1.05 / (L + 0.05) ? '#1b1813' : '#ffffff';
}

/** A rounded rectangle path, from its top-left corner, in canvas pixels. */
export function roundRect(ctx, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

/** A rounded rectangle round the origin, as a shape to extrude or fill. */
export function roundedShape(hw, hh, r) {
  const k = Math.min(r, hw, hh), s = new THREE.Shape();
  s.moveTo(-hw + k, -hh);
  s.lineTo(hw - k, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + k);
  s.lineTo(hw, hh - k); s.quadraticCurveTo(hw, hh, hw - k, hh);
  s.lineTo(-hw + k, hh); s.quadraticCurveTo(-hw, hh, -hw, hh - k);
  s.lineTo(-hw, -hh + k); s.quadraticCurveTo(-hw, -hh, -hw + k, -hh);
  return s;
}

/**
 * Frosted glass: milky and clouded, with a fine grain like sandblasting, lit a little from above, and its cut edge
 * bevelled, catching two lights as specular glints that slide along it as you move, brighter at a glancing angle.
 * `uInner` is where its edge band starts and `uBand` how wide that band is, both in the mesh's own space; `uCam` is
 * the head there. `uFrost` is how grainy and clouded it is. `uMatte`, 0 to 1, takes it from glass to a matte ground:
 * no glints, no sheen, no grain, and more solid — a wall of matte paint rather than frosted glass.
 */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uInner: { value: new THREE.Vector2() }, uBand: { value: P.band }, uShow: { value: 0 }, uHeld: { value: 0 },
      uGlass: { value: P.glass }, uFrost: { value: P.frost }, uCam: { value: v3() }, uMatte: { value: 0 }
    },
    vertexShader: `varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec2 uInner; uniform float uBand, uShow, uHeld, uGlass, uFrost, uMatte; uniform vec3 uCam; varying vec3 vLocal;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 a = abs(vLocal.xy), p = vLocal.xy;
        vec2 out2 = max(a - uInner, 0.0);
        float t = clamp(length(out2) / uBand, 0.0, 1.0);                         // 0 inside the band, 1 at the outer edge
        float cloud = 0.5 * noise(p * 90.0) + 0.3 * noise(p * 260.0 + 7.0) + 0.2 * noise(p * 420.0 + 3.0);
        float grain = hash(floor(p * 900.0)) - 0.5;                              // the sandblasted sparkle
        float lit = 0.5 + 0.5 * clamp(vLocal.y / (uInner.y + uBand), -1.0, 1.0);   // a little brighter at the top
        float body = uGlass * (1.0 + uHeld * 0.6) * (1.0 - 0.5 * uFrost + uFrost * cloud) * (0.85 + 0.3 * lit);
        body += uGlass * uFrost * grain * 0.5;

        // The bevel: across the band the surface turns outward, so the edge catches the lights.
        vec2 dir = length(out2) > 0.0 ? normalize(out2) * sign(p) : vec2(0.0);
        vec3 n = normalize(vec3(dir * t * 1.6, 1.0));
        vec3 v = normalize(uCam - vLocal);
        vec3 r = reflect(-v, n);
        float spec = pow(max(dot(r, normalize(vec3(-0.35, 0.85, 0.6))), 0.0), 40.0)
                   + 0.6 * pow(max(dot(r, normalize(vec3(0.7, -0.25, 0.65))), 0.0), 28.0);
        spec *= smoothstep(0.35, 0.95, t);
        float fresnel = pow(1.0 - clamp(v.z, 0.0, 1.0), 3.0) * 0.18;              // brighter seen edge-on
        float line = smoothstep(0.86, 0.96, t) * 0.32;                            // the bright line of the cut edge
        float u = (vLocal.x + vLocal.y) / (uInner.x + uInner.y + 2.0 * uBand);
        float sheen = exp(-pow((u - dot(v.xy, vec2(1.2))) * 4.0, 2.0)) * 0.08;      // drifts across as the head moves
        float shine = (spec * 0.9 + fresnel + line + sheen + pow(t, 2.5) * 0.1) * (1.0 - uMatte);

        // Matte: a warm grey ground, smooth as latex and lit only by the same soft fall from the top, more solid the
        // more it's colored in. No grain and no glint: what is painted should look like paint, not sandblasted glass.
        float ground = uMatte * 0.5;
        vec3 glassTint = mix(vec3(0.93, 0.95, 1.0), vec3(1.0), lit * 0.5);
        vec3 matteTint = vec3(0.34, 0.32, 0.30) * (0.94 + 0.12 * lit);
        float alpha = clamp(body * (1.0 - uMatte) + ground + shine, 0.0, 0.97);
        vec3 base = mix(glassTint, matteTint, clamp(ground / max(alpha, 1e-3), 0.0, 1.0));
        vec3 color = mix(base, vec3(1.0), clamp(spec * 0.9 * (1.0 - uMatte) / max(alpha, 1e-3), 0.0, 1.0));
        gl_FragColor = vec4(color, alpha * uShow);
      }`
  });
}

/**
 * The wash behind a slab's ink: over its face, short of a thin rim where the frosted glass shows, and lined where the
 * two meet. `rimmed` false (an edgeless slab, with no glass behind it) fills the whole face instead, bare of both.
 */
export function scrim(ctx, w, h, radius = 0.012, rimmed = true) {
  if (!rimmed) {
    roundRect(ctx, 0, 0, w, h, px(radius));
    ctx.fillStyle = INK.scrim();
    ctx.fill();
    return;
  }
  const line = Math.max(1, px(0.0008)), rim = px(0.005), r = Math.max(1, px(radius) - rim);
  roundRect(ctx, rim + line / 2, rim + line / 2, w - 2 * rim - line, h - 2 * rim - line, r);
  ctx.fillStyle = INK.scrim();
  ctx.fill();
  ctx.strokeStyle = INK.edge;
  ctx.lineWidth = line;
  ctx.stroke();
}

/**
 * A canvas on a sheet of frosted glass — or on nothing at all (`edge: false`), which is only the canvas. Its own
 * space is meters, the origin at its middle.
 */
export class Slab {
  /**
   * `wash`: a dark wash behind the ink (slabs with text); without it the glass is clear frosted glass. `edge`: the
   * sheet of glass itself, its bevelled edge and its glints; false leaves the painted face on its own. `order`: when
   * it's drawn among the see-through things (its face just after its glass).
   */
  constructor(parent, { band = 0.012, corner = 0.012, glass = () => P.slabGlass, wash = true, edge = true, order = 1, thickness = () => P.thickness } = {}) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.band = band;
    this.corner = corner;
    this.glassOf = glass;
    this.wash = wash;
    this.edge = edge;
    this.thicknessOf = thickness;
    if (edge) {
      this.material = glassMaterial();
      this.glass = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
      // Drawn in a fixed order after the paper, glass then its face: sorted by distance instead, the drawing's layer
      // could be drawn after a slab lying over it (the arrows) and paint it out, as neither writes depth.
      this.glass.renderOrder = order;
      this.group.add(this.glass);
    }

    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.face.position.z = 0.0006;
    this.face.renderOrder = order + 1;
    this.group.add(this.face);

    this.w = this.h = 0;
    this.held = 0;
  }

  /** Its size in meters. The glass is cut and the canvas made anew when it changes; true then, so it can be repainted. */
  size(w, h) {
    if (w === this.w && h === this.h) return false;
    this.w = w; this.h = h;
    if (this.edge) {
      const band = Math.min(this.band, w / 2, h / 2);
      const depth = this.thicknessOf();
      const g = new THREE.ExtrudeGeometry(roundedShape(w / 2, h / 2, this.corner), { depth, bevelEnabled: false, curveSegments: 6 });
      g.translate(0, 0, -depth);   // its face flush with z = 0
      this.glass.geometry.dispose();
      this.glass.geometry = g;
      this.material.uniforms.uInner.value.set(w / 2 - band, h / 2 - band);
      this.material.uniforms.uBand.value = band;
    }
    this.face.scale.set(w, h, 1);
    this.canvas.width = px(w);
    this.canvas.height = px(h);
    return true;
  }

  place(x, y, z = 0) { this.group.position.set(x, y, z); }

  /** Paints its face: `fn(ctx, w, h)` in canvas pixels, over a cleared canvas. */
  paint(fn) {
    const { ctx, canvas } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this.wash) scrim(ctx, canvas.width, canvas.height, this.corner, this.edge);
    fn(ctx, canvas.width, canvas.height);
    this.texture.needsUpdate = true;
  }

  /** Every frame: whether it's being pressed, where the head is in its parent's space, and how shown it is (0 to 1). */
  update(dt, pressed, head, show = 1) {
    this.face.material.opacity = show;
    this.group.visible = show > 0;
    this.held += ((pressed ? 1 : 0) - this.held) * Math.min(1, dt / P.fade);
    if (!this.edge) return;   // nothing to light: there is no glass
    const u = this.material.uniforms;
    u.uShow.value = show;
    u.uHeld.value = this.held;
    u.uGlass.value = this.glassOf();
    u.uFrost.value = P.frost;
    u.uCam.value.copy(head).sub(this.group.position);
  }
}
