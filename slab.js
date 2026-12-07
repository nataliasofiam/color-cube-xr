// Frosted glass: the frame round the drawing, and the slabs the banner, the legend and the arrows are made of. A slab
// is a sheet of that glass with a canvas painted onto its face, so text and swatches sit in the glass itself.
import * as THREE from 'three';
import { PANEL as P } from './settings.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const PX = 2800;                       // canvas pixels to the meter: about 30 to a degree, at arm's length
export const px = (m) => Math.max(1, Math.round(m * PX));

// Light ink on a dark wash: it reads over whatever the glass is in front of, a bright room or a dark one.
export const INK = {
  text: '#f8f4ec',
  dim: 'rgba(248,244,236,0.64)',
  faint: 'rgba(248,244,236,0.3)',
  scrim: 'rgba(17,15,13,0.52)',
  edge: 'rgba(255,255,255,0.16)'
};

/** Black or white, whichever reads on this color. */
export function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.62 ? '#1b1813' : '#ffffff';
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
 * Milky, softly clouded glass, brighter toward its cut edge, with a sheen that drifts across as you move. `uInner` is
 * where its edge band starts and `uBand` how wide that band is, both in the mesh's own space; `uCam` is the head there.
 */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uInner: { value: new THREE.Vector2() }, uBand: { value: P.band }, uShow: { value: 0 }, uHeld: { value: 0 }, uGlass: { value: P.glass }, uCam: { value: v3() } },
    vertexShader: `varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec2 uInner; uniform float uBand, uShow, uHeld, uGlass; uniform vec3 uCam; varying vec3 vLocal;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 a = abs(vLocal.xy);
        float t = clamp(max(a.x - uInner.x, a.y - uInner.y) / uBand, 0.0, 1.0);   // 0 inside, 1 at the outer edge
        float cloud = 0.6 * noise(vLocal.xy * 400.0) + 0.4 * noise(vLocal.xy * 120.0 + 7.0);
        float body = uGlass * (1.0 + uHeld * 0.8) * (0.7 + 0.6 * cloud);          // milky, softly clouded
        float glow = pow(t, 3.0) * 0.05;                                          // brighter toward the cut edge
        float line = smoothstep(0.9, 0.96, t) * 0.18;                             // the faint white line round it
        vec3 v = normalize(uCam - vLocal);
        float u = (vLocal.x + vLocal.y) / (uInner.x + uInner.y + 2.0 * uBand);
        float sheen = exp(-pow((u - dot(v.xy, vec2(1.2))) * 4.0, 2.0)) * 0.08;     // drifts across as the head moves
        gl_FragColor = vec4(vec3(0.96, 0.97, 1.0), (body + glow + line + sheen) * uShow);
      }`
  });
}

/** The wash behind a slab's ink, over its whole face. */
export function scrim(ctx, w, h, radius = 0.012) {
  const line = Math.max(1, px(0.0008)), r = px(radius);
  roundRect(ctx, line / 2, line / 2, w - line, h - line, r);
  ctx.fillStyle = INK.scrim;
  ctx.fill();
  ctx.strokeStyle = INK.edge;
  ctx.lineWidth = line;
  ctx.stroke();
}

/** A sheet of frosted glass with a canvas on its face. Its own space is meters, the origin at its middle. */
export class Slab {
  constructor(parent, { band = 0.012, corner = 0.012, glass = () => P.slabGlass } = {}) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.band = band;
    this.corner = corner;
    this.glassOf = glass;
    this.material = glassMaterial();
    this.glass = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.group.add(this.glass);

    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.face.position.z = 0.0006;
    this.group.add(this.face);

    this.w = this.h = 0;
    this.held = 0;
  }

  /** Its size in meters. The glass is cut and the canvas made anew when it changes; true then, so it can be repainted. */
  size(w, h) {
    if (w === this.w && h === this.h) return false;
    this.w = w; this.h = h;
    const band = Math.min(this.band, w / 2, h / 2);
    const g = new THREE.ExtrudeGeometry(roundedShape(w / 2, h / 2, this.corner), { depth: P.thickness, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -P.thickness);   // its face flush with z = 0
    this.glass.geometry.dispose();
    this.glass.geometry = g;
    this.material.uniforms.uInner.value.set(w / 2 - band, h / 2 - band);
    this.material.uniforms.uBand.value = band;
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
    scrim(ctx, canvas.width, canvas.height, this.corner);
    fn(ctx, canvas.width, canvas.height);
    this.texture.needsUpdate = true;
  }

  /** Every frame: whether it's being pressed, and where the head is in its parent's space. */
  update(dt, pressed, head) {
    const u = this.material.uniforms;
    u.uShow.value = 1;
    this.held += ((pressed ? 1 : 0) - this.held) * Math.min(1, dt / P.fade);
    u.uHeld.value = this.held;
    u.uGlass.value = this.glassOf();
    u.uCam.value.copy(head).sub(this.group.position);
  }
}
