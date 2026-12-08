// The color cube floats over a frosted-glass tray (tray.js), turned to face you; either hand carries the tray by
// pinching, gripping, or pointing at it, so nothing has to be held up. The right hand picks:
// pinch on the cube and slide the ring, over an edge onto the next face, and the cube rolls to bring that face round;
// or touch it with a fingertip, or point a controller and hold the trigger. The left hand spins it: brush a finger
// across the cube and it rolls under your fingertip, and a flick leaves it spinning. Without a headset, the mouse
// does both — drag on the cube to pick, anywhere else to spin it.
// In a headset a color-by-number drawing opens in front of you (panel.js), one number at a time, and what the cube
// picks colors it in; whatever there is to say about the color you hold is said over the cube (toast.js).
// Its look and feel are in settings.js; ?tune edits them live (tune.js).
import * as THREE from 'three';
import { XRButton } from 'three/addons/webxr/XRButton.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ColorCube, faceAt, clamp01 } from './cube.js';
import { FaceGrid } from './grid.js';
import { LOOK, FEEL, PANEL } from './settings.js';
import { Panel } from './panel.js';
import { Tray } from './tray.js';
import { Toast } from './toast.js';
import { fontsReady } from './type.js';
import { sfx, rumble, wake } from './sfx.js';

const L = LOOK, F = FEEL;
const START = [1, 0.2, 0.15]; // on the red face
const GRID_MAX = 7;           // the most tiles each way the meshes have room for

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const fromTo = (a, b) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const deg = THREE.MathUtils.degToRad;
/** A box with its edges rounded off, `roundness` of its edge (0 square, 0.5 a pill all round). */
const roundBox = (size) => L.roundness > 0
  ? new RoundedBoxGeometry(size, size, size, 5, Math.min(0.5, L.roundness) * size)
  : new THREE.BoxGeometry(size, size, size);

// ---- Scene -------------------------------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
// The cube paints itself; the light is for the hand models.
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8076, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(0.5, 1, 0.8); scene.add(sun);
const camera = new THREE.PerspectiveCamera(L.fov, innerWidth / innerHeight, 0.01, 20);

// The color-by-number drawing, in front of you in a headset, the glass tray the cube floats over, and the toast that
// hangs over the cube with every tip and every piece of news on it.
const panel = new Panel(scene);
const tray = new Tray(scene);
const toast = new Toast(scene);

// The palette faces you (+Z toward the viewer); the cube inside it turns.
const palette = new THREE.Group();
scene.add(palette);

// Every point its own color: a fragment's color is just where it is in the cube.
const cubeMaterial = new THREE.ShaderMaterial({
  uniforms: { uSize: { value: L.size } },
  vertexShader: `uniform float uSize; varying vec3 vColor; void main() { vColor = position / uSize + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vColor; void main() { gl_FragColor = vec4(clamp(vColor, 0.0, 1.0), 1.0); }`
});
const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), cubeMaterial);
palette.add(cube);
const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ transparent: true }));
cube.add(edges);
const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }));
cube.add(ring);
// A number going in: a ring of its color bursts out from under the ring.
const burst = new THREE.Mesh(ring.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }));
burst.visible = false;
cube.add(burst);
let burstT = 9, kickT = 9; // seconds since a burst, and since the ring went onto another tile

// On a number's color, a circle round the ring fills as you hold it: when it closes, the number is locked in. A faint
// track shows the whole circle; the arc runs clockwise from the top, brightening to the number's own color.
const lockMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uProgress: { value: 0 }, uShow: { value: 0 }, uColor: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uProgress, uShow; uniform vec3 uColor; varying vec2 vP;
    void main() {
      float a = atan(vP.x, vP.y);                          // 0 at the top, growing clockwise
      float t = (a < 0.0 ? a + 6.2831853 : a) / 6.2831853;
      float on = step(t, uProgress);
      vec3 c = mix(vec3(1.0), uColor, smoothstep(0.0, 1.0, uProgress));
      gl_FragColor = vec4(mix(vec3(0.08), c, on), mix(0.35, 1.0, on) * uShow);
      #include <colorspace_fragment>
    }`
});
const lock = new THREE.Mesh(new THREE.BufferGeometry(), lockMaterial);
lock.renderOrder = 4;
cube.add(lock);
let lockShow = 0;

// ---- The cube's turn ---------------------------------------------------------------------------------------------
// It stands with an edge toward you, tipped back so its top shows too. The ring's face turns to the right-hand side
// face, the one nearest the hand that picks.
let DISPLAY, SLOT;
let picked = new ColorCube(START, 0, true);
const ringNormal = () => { const n = v3(0, 0, 0); n.setComponent(picked.axis, picked.high ? 1 : -1); return n; };
let rollFrom = new THREE.Quaternion(), rollTo = new THREE.Quaternion(), roll = 1;

// Turned by hand (grabbed in a headset, dragged round in the browser), the cube stays as it's put: from then on the
// ring's face no longer rolls round to the hand.
let handTurned = false;
/** Turns the cube by this rotation, in the world, about its middle. */
function turnCubeBy(worldTurn) {
  const pw = palette.getWorldQuaternion(new THREE.Quaternion());
  const cw = worldTurn.clone().multiply(pw.clone().multiply(cube.quaternion));
  cube.quaternion.copy(pw.invert().multiply(cw)).normalize();
  rollTo.copy(cube.quaternion);
  roll = 1;
  handTurned = true;
}

/** Stands the cube as `tilt` and `yaw` say, the ring's face in its slot. */
function standCube() {
  handTurned = false;
  DISPLAY = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), -deg(L.tilt)).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), deg(L.yaw)));
  SLOT = v3(1, 0, 0).applyQuaternion(DISPLAY);
  rollTo = fromTo(ringNormal().applyQuaternion(DISPLAY), SLOT).multiply(DISPLAY);
  cube.quaternion.copy(rollTo);
  roll = 1;
}

/** The ring went onto another face: from where it is now, the cube turns the ring's face into its slot, and only that. */
function turnTo() {
  if (handTurned) return; // turned by hand, it stays as it was put
  rollFrom.copy(cube.quaternion);
  rollTo = fromTo(ringNormal().applyQuaternion(rollTo), SLOT).multiply(rollTo);
  roll = 0;
}

// ---- Spinning it by hand -----------------------------------------------------------------------------------------
// Lay a finger on the cube and slide: it rolls under the fingertip, as far as the finger went across it, whichever
// side you touch. Take your hand away while it's still moving and it keeps going, slowing to a stop, so one flick
// sends it right round. Anything that takes hold of it stops it dead.
const spin = { axis: v3(0, 1, 0), rate: 0 };

/** Turns the cube as something at `contact` (in the world) dragging by `move` across it would roll it. */
function rollBy(contact, move, dt) {
  const middle = cube.getWorldPosition(new THREE.Vector3());
  const radius = (L.size / 2) * palette.scale.x;
  const out = contact.clone().sub(middle);
  const n = out.lengthSq() > 1e-9 ? out.normalize() : v3(0, 0, 1);
  // Only what went across the surface rolls it; pressing in or pulling away does nothing.
  const across = move.clone().addScaledVector(n, -move.dot(n));
  const angle = (across.length() / Math.max(1e-5, radius)) * F.spinGain;
  if (angle < 1e-5) return;
  const axis = n.cross(across).normalize();
  turnCubeBy(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  keepSpinning(axis, angle / Math.max(dt, 1e-3));
}

/** What it would carry on at, eased so a single jittery frame can't fling it. */
function keepSpinning(axis, rate) {
  spin.axis.copy(axis);
  spin.rate += (Math.min(rate, F.spinMax) - spin.rate) * 0.7;
}

/** Nothing has hold of it: the spin a flick left behind carries on, slowing to a stop. */
function coast(dt) {
  if (spin.rate <= F.spinMin) { spin.rate = 0; return; }
  turnCubeBy(new THREE.Quaternion().setFromAxisAngle(spin.axis, spin.rate * dt));
  spin.rate *= Math.exp(-F.spinDrag * dt);
}

function showRing() {
  const n = ringNormal();
  // On the tiles, the ring rides on top of them where it is across them, and shows its tile's color.
  const at = grid ? grid.p : picked.color, color = grid ? grid.color : picked.color;
  const lift = shown ? smooth(shatter) * L.tileLift * L.size : 0;
  ring.position.fromArray(at).subScalar(0.5).multiplyScalar(L.size).addScaledVector(n, L.ringLift + lift);
  ring.quaternion.copy(fromTo(v3(0, 0, 1), n));
  const hex = '#' + new THREE.Color().setRGB(...color, THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);
  swatch.style.background = hex;
  swatchHex.textContent = hex.toUpperCase();
}

// ---- The face breaking off into tiles ----------------------------------------------------------------------------
// The cube is gridN blocks each way. Held still, the layer under the ring stays where it is and the rest of the cube
// falls away from behind it; then that layer parts into blocks, which take on the colors around the ring's.
// Going back, they close up into the face again and the rest of the cube grows back behind them.
let grid = null;    // the tiles the ring is on, or null on the whole face
let shown = null;   // the tiles showing, still while they go back into the face
let shatter = 0, shatterTo = 0; // 0 the whole face, 1 parted into tiles
const smooth = (t) => t * t * (3 - 2 * t);
let tileWobble = [];  // each tile's own delay and the way it tips as it parts

// Blocks paint themselves like the big cube: each carries the colors of where it came from (`home`, the color at its
// middle, and `span` across it), so at first it looks just like that bit of the cube. `mix` fades that into a solid
// color, and `shade` darkens its sides so it reads as a block of its own. Colors go out as they are, as the cube's do.
const BLOCK_ATTRIBUTES = [['aHome', 3], ['aSolid', 3], ['aSpan', 1], ['aMix', 1], ['aShade', 1]];
function blockMesh(count) {
  const geometry = roundBox(1);
  for (const [name, size] of BLOCK_ATTRIBUTES) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: { uPaint: { value: new THREE.Matrix3() } }, // the block's own way round, in the cube
    vertexShader: `
      attribute vec3 aHome; attribute vec3 aSolid; attribute float aSpan; attribute float aMix; attribute float aShade;
      uniform mat3 uPaint; varying vec3 vColor;
      void main() {
        vec3 paint = aHome + uPaint * position * aSpan;
        float side = normal.z > 0.5 ? 1.0 : (normal.z < -0.5 ? 0.45 : 0.7);
        vColor = clamp(mix(paint, aSolid, aMix), 0.0, 1.0) * clamp(mix(1.0, side, aShade), 0.0, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}
function paintBlock(mesh, k, n, { home, solid = home, span = 1 / n, mix = 0, shade = mix }) {
  const a = mesh.geometry.attributes;
  a.aHome.setXYZ(k, ...home); a.aSolid.setXYZ(k, ...solid); a.aSpan.setX(k, span); a.aMix.setX(k, mix); a.aShade.setX(k, shade * L.tileShade);
}
/** Rounds a block mesh's blocks anew, keeping each block's paint. */
function reshapeBlocks(mesh) {
  const old = mesh.geometry, geometry = roundBox(1);
  for (const [name] of BLOCK_ATTRIBUTES) geometry.setAttribute(name, old.attributes[name]);
  mesh.geometry = geometry;
  old.dispose();
}
function blocksChanged(mesh) {
  for (const [name] of BLOCK_ATTRIBUTES) mesh.geometry.attributes[name].needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
}

/** Block c (three indices, 0 to n - 1): its middle as a color, and as a place in the cube. */
const cellColor = (c, n) => c.map((k) => (k + 0.5) / n);
const cellPlace = (c, n) => v3(...cellColor(c, n)).subScalar(0.5).multiplyScalar(L.size);
/** Every block but those in the layer under the ring. */
function behind(axis, high, n) {
  const out = [];
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) {
    const c = [x, y, z];
    if (c[axis] !== (high ? n - 1 : 0)) out.push(c);
  }
  return out;
}

const tiles = blockMesh(GRID_MAX ** 2);
cube.add(tiles);
const body = blockMesh(GRID_MAX ** 3);  // the rest of the cube, growing back behind the face
cube.add(body);

// ---- What falls away ---------------------------------------------------------------------------------------------
// In the palette, not the cube, so it falls straight down whichever way the cube is turned.
const CRUMBS = GRID_MAX ** 3, CRUMB_WAIT = 0.08; // s
const crumbs = blockMesh(CRUMBS);
crumbs.count = 0;
crumbs.visible = true;
palette.add(crumbs);
const bits = [];

/** Block c of the cube comes away, backward from the face that stays (`away`, in the palette), and falls. */
function fallAway(c, n, away) {
  if (bits.length >= CRUMBS) bits.shift();
  bits.push({
    c, n, home: cellColor(c, n),
    pos: cellPlace(c, n).applyQuaternion(cube.quaternion).add(cube.position),
    vel: away.clone().multiplyScalar(L.crumbPush * (0.5 + Math.random())).add(v3(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(L.crumbPush * 0.5)),
    turn: cube.quaternion.clone(),
    spin: new THREE.Quaternion().setFromAxisAngle(v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), 0.5 + Math.random()),
    wait: Math.random() * CRUMB_WAIT, age: 0, life: L.crumbLife * (0.8 + Math.random() * 0.4)
  });
}

const crumbMatrix = new THREE.Matrix4(), crumbScale = new THREE.Vector3(), crumbStep = new THREE.Quaternion(), still = new THREE.Quaternion();
function updateCrumbs(dt) {
  for (let k = bits.length - 1; k >= 0; k--) {
    const b = bits[k];
    if (b.wait > 0) { b.wait -= dt; continue; }
    b.age += dt;
    if (b.age >= b.life) { bits.splice(k, 1); continue; }
    b.vel.y -= L.crumbFall * dt;
    b.pos.addScaledVector(b.vel, dt);
    crumbStep.slerpQuaternions(still, b.spin, dt);
    b.turn.premultiply(crumbStep);
  }
  bits.forEach((b, k) => {
    const life = b.age / b.life, left = 1 - smooth(Math.min(1, Math.max(0, (life - 0.5) / 0.5)));
    crumbs.setMatrixAt(k, crumbMatrix.compose(b.pos, b.turn, crumbScale.setScalar((L.size / b.n) * left)));
    paintBlock(crumbs, k, b.n, { home: b.home, shade: Math.min(1, life * 3) * 0.8 });
  });
  crumbs.count = bits.length;
  blocksChanged(crumbs);
}

/** Held still: the rest of the cube falls away behind the ring's face, and the face parts into tiles. */
function openGrid() {
  const n = L.gridN;
  grid = shown = new FaceGrid(picked.color, picked.axis, picked.high, n, L.gridSpan);
  tileWobble = Array.from({ length: n * n }, () => ({
    delay: Math.random() * F.tileStagger,
    tip: v3(Math.random() - 0.5, Math.random() - 0.5, 0).normalize(),
    angle: (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.1)
  }));
  const away = v3(0, 0, 0);
  away.setComponent(grid.axis, grid.high ? -1 : 1);
  away.applyQuaternion(cube.quaternion);
  for (const c of behind(grid.axis, grid.high, n)) fallAway(c, n, away);
  body.visible = false;
  cubeMaterial.visible = false;
  edges.visible = false;
  tiles.visible = true;
  tiles.count = n * n;
  shatterTo = 1;
  updateTiles(0);
  lastTile = grid.tile.join();
  tileFor = 0;
  rested = grid.color; // it opens on the color you held still on
  sfx.open();
  rumble(sources.right && sources.right.source, 0.3, 30);
}

/** Off the tiles, or let go: the tiles close up into the face, the cube grows back, and the ring is on this color. */
function closeGrid(color) {
  picked = new ColorCube(color, grid.axis, grid.high);
  grid = null;
  shatterTo = 0;
  body.visible = true;
  stillFor = 0;
  anchor = picked.color;
  showRing();
}
const commitGrid = (color = grid.color) => closeGrid(color);
const exitGrid = () => { sfx.close(); closedAt = performance.now(); closeGrid(grid.actual()); };
let closedAt = 0; // when the tiles last closed without a choice: they wait a moment before opening again

// Onto another tile: a click, a tick on the controller, and the ring kicks. A tile the ring has rested on for a moment
// is the one letting go takes, whatever the last instant of letting go did.
let lastTile = '', tileFor = 0, rested = null;
function tileTicks(dt) {
  if (!grid) { rested = null; return; }
  const t = grid.tile, key = t.join();
  if (key === lastTile) {
    if ((tileFor += dt) >= F.rest) rested = grid.color;
    return;
  }
  lastTile = key;
  tileFor = 0;
  sfx.tick(t[0] + t[1]);
  rumble(sources.right && sources.right.source, 0.12, 10);
  kickT = 0;
}

/** The ring: it swells as a number's color is held, kicks on a new tile, and bursts when a number goes in. */
function animateRing(dt) {
  kickT += dt; burstT += dt;
  ring.scale.setScalar((1 + 0.15 * panel.dwell) * (1 + 0.35 * Math.exp(-12 * kickT)));
  // The lock-in circle: in while a number's color is held, out as soon as it isn't (or once it has gone in).
  const holdingNumber = panel.dwellOn > 0;
  lockShow += ((holdingNumber ? 1 : 0) - lockShow) * Math.min(1, dt / 0.08);
  lock.visible = lockShow > 0.01;
  if (lock.visible) {
    lock.position.copy(ring.position);
    lock.quaternion.copy(ring.quaternion);
    lock.scale.setScalar(0.85 + 0.15 * lockShow);
    lockMaterial.uniforms.uShow.value = lockShow;
    if (holdingNumber) {
      lockMaterial.uniforms.uProgress.value = panel.dwell;
      lockMaterial.uniforms.uColor.value.setRGB(...panel.drawing.color(panel.dwellOn).rgb, THREE.SRGBColorSpace);
    }
  }
  const b = Math.min(1, burstT / 0.5);
  burst.visible = b < 1;
  if (burst.visible) {
    burst.position.copy(ring.position);
    burst.quaternion.copy(ring.quaternion);
    burst.scale.setScalar(1 + 3.5 * (1 - (1 - b) ** 3));
    burst.material.opacity = 1 - b;
  }
}
panel.onFill = (rgb) => {
  burst.material.color.setRGB(...rgb, THREE.SRGBColorSpace);
  burstT = 0;
};

const tileMatrix = new THREE.Matrix4(), tilePos = new THREE.Vector3(), tileScale = new THREE.Vector3(), tileTurn = new THREE.Quaternion(), tileTip = new THREE.Quaternion();
function updateTiles(dt) {
  if (!shown) return;
  // Toward where it's going, and no further: once there it stays (the tiles count as open only at exactly 1).
  if (shatterTo > shatter) shatter = Math.min(shatterTo, shatter + dt / F.shatter);
  else if (shatterTo < shatter) shatter = Math.max(shatterTo, shatter - dt / F.shatter);
  if (shatter === 0 && shatterTo === 0) { // back together: the big cube again
    tiles.visible = body.visible = false;
    cubeMaterial.visible = true;
    edges.visible = L.edgeOpacity > 0;
    shown = null;
    showRing();
    return;
  }
  const N = shown.n, cell = L.size / N, normal = v3(0, 0, 0), layer = shown.high ? N - 1 : 0;
  normal.setComponent(shown.axis, shown.high ? 1 : -1);
  const turn = fromTo(v3(0, 0, 1), normal), [i, j] = shown.free;
  tiles.material.uniforms.uPaint.value.setFromMatrix4(tileMatrix.makeRotationFromQuaternion(turn));
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const k = a * N + b, w = tileWobble[k], c = [0, 0, 0];
    c[shown.axis] = layer; c[i] = a; c[j] = b;
    // Each in its own time: from its place in the face, it parts from the others, lifts, and takes its own color.
    const t = Math.min(1, Math.max(0, (shatter - w.delay) / (1 - F.tileStagger))), e = smooth(t);
    const size = cell * (1 - L.tileGap * e);
    tilePos.copy(cellPlace(c, N)).addScaledVector(normal, cell / 2 - size / 2 + L.tileLift * L.size * e);
    tileTip.setFromAxisAngle(w.tip, w.angle * L.tileTip * Math.sin(Math.PI * t));
    tileTurn.copy(turn).multiply(tileTip);
    tiles.setMatrixAt(k, tileMatrix.compose(tilePos, tileTurn, tileScale.setScalar(size)));
    paintBlock(tiles, k, N, { home: cellColor(c, N), solid: shown.colorAt(a, b), mix: e });
  }
  blocksChanged(tiles);
  // Going back, the rest of the cube grows in behind the face as the tiles close up.
  if (body.visible) {
    const grow = 1 - smooth(shatter);
    behind(shown.axis, shown.high, N).forEach((c, k) => {
      body.setMatrixAt(k, tileMatrix.compose(cellPlace(c, N), still, tileScale.setScalar(cell * Math.max(0.001, grow))));
      paintBlock(body, k, N, { home: cellColor(c, N) });
    });
    body.count = N ** 3 - N * N;
    blocksChanged(body);
  }
  showRing();
}

// Still for long enough while picking, it breaks up.
let stillFor = 0, anchor = null;
function updateLinger(dt, active) {
  if (!active || grid || roll < 1) { stillFor = 0; anchor = null; return; }
  if (!anchor || Math.hypot(...picked.color.map((c, i) => c - anchor[i])) > F.lingerStill) { anchor = picked.color; stillFor = 0; return; }
  stillFor += dt;
  if (stillFor >= F.linger && performance.now() - closedAt > F.reopen * 1000) openGrid();
}

/** A point in or on the cube, 0 to 1 each way: the ring goes there, on the face it's nearest. */
function pickAt(p) {
  if (grid) {
    const face = faceAt(p, grid, F.faceStick);
    if (face.axis === grid.axis && face.high === grid.high) { grid.set(p); showRing(); return; }
    exitGrid(); // onto another face: the tiles go back, and it picks there as ever
  }
  const { axis, high } = faceAt(p, picked, F.faceStick);
  const turned = axis !== picked.axis || high !== picked.high;
  picked = new ColorCube(p.map(clamp01), axis, high);
  if (turned) turnTo();
  showRing();
}

/** A world point as 0 to 1 each way across the cube. */
function cubePoint(world) {
  const local = cube.worldToLocal(world.clone());
  return [local.x, local.y, local.z].map((c) => c / L.size + 0.5);
}

/** How far a world point is outside the cube (0 inside). */
function boxDistance(world) {
  const local = cube.worldToLocal(world.clone()), h = L.size / 2;
  return Math.hypot(...[local.x, local.y, local.z].map((c) => Math.max(0, Math.abs(c) - h)));
}

const raycaster = new THREE.Raycaster();
/** A ray's hit on the cube, as a world point, or null. */
function hit(origin, direction) {
  raycaster.set(origin, direction);
  const h = raycaster.intersectObject(cube, false)[0];
  return h ? h.point : null;
}

// ---- Hands and controllers ---------------------------------------------------------------------------------------
const handModels = new XRHandModelFactory();
const sources = { left: null, right: null }; // { hand, controller, grip, source }
for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i), hand = renderer.xr.getHand(i);
  scene.add(controller, grip, hand);
  const model = handModels.createHandModel(hand, 'mesh');
  hand.add(model);
  const rayLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
  rayLine.visible = false;
  controller.add(rayLine);
  const entry = { controller, grip, hand, model, rayLine, source: null, selecting: false };
  controller.addEventListener('connected', (e) => { entry.source = e.data; sources[e.data.handedness] = entry; });
  controller.addEventListener('disconnected', () => { if (sources.left === entry) sources.left = null; if (sources.right === entry) sources.right = null; entry.source = null; });
  controller.addEventListener('selectstart', () => { entry.selecting = true; });
  controller.addEventListener('selectend', () => { entry.selecting = false; });
  controller.addEventListener('squeezestart', () => { entry.squeezing = true; });
  controller.addEventListener('squeezeend', () => { entry.squeezing = false; });
}

const joint = (entry, name) => { const j = entry.hand.joints[name]; return j && j.visible !== false ? j.getWorldPosition(new THREE.Vector3()) : null; };

/** Half the cube's height as it stands, so its lowest corner can float just over the tray. */
function halfHeight() {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(rollTo).elements; // column-major: row y is 1, 5, 9
  return (L.size / 2) * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
}

// The right hand's pinch, sliding the ring.
let pinching = false, holding = false, touching = false, aiming = false, closedGap = 0;
const last = new THREE.Vector3(), eased = new THREE.Vector3();

function updateRight(dt) {
  const touched = touching; // a fingertip already on the cube may stray a little further before it has let go
  touching = aiming = false;
  const e = sources.right;
  if (!e || !e.source) { holding = pinching = false; return; }
  e.rayLine.visible = !e.source.hand;
  if (panel.uses(e) || tray.uses(e)) { holding = pinching = false; return; } // carrying the drawing or the tray, or on an arrow

  if (e.source.hand) {
    const thumb = joint(e, 'thumb-tip'), index = joint(e, 'index-finger-tip');
    if (!thumb || !index) { holding = pinching = false; return; }
    // A pinch is the headset's own (it sends select for a hand's pinch) or thumb and index tips close enough.
    const gap = thumb.distanceTo(index), point = thumb.clone().lerp(index, 0.5);
    const closed = e.selecting || gap < F.pinchOn;
    const fresh = !pinching && closed;
    pinching = pinching ? e.selecting || gap < F.pinchOff : closed;
    if (fresh && boxDistance(point) <= F.reach) { holding = true; last.copy(point); eased.copy(point); closedGap = gap; }
    if (holding && !pinching) holding = false;
    if (holding) {
      eased.lerp(point, 1 - Math.exp(-dt / F.ringEase));
      // Fingers opening to let go move the point between them: once they part a little from their closest, the ring
      // stays where it is, so letting go takes the tile it was on and doesn't slide it onto another, or off the tiles.
      closedGap = Math.min(closedGap, gap);
      const parting = gap > closedGap + F.letGo;
      // Against where the cube is turning to, so the ring's way doesn't swing while it rolls.
      const turn = palette.getWorldQuaternion(new THREE.Quaternion()).multiply(rollTo).invert();
      const move = eased.clone().sub(last).applyQuaternion(turn).multiplyScalar(F.drag / (L.size * palette.scale.x));
      last.copy(eased);
      if (!parting) {
        if (grid) { if (!grid.move([move.x, move.y, move.z])) exitGrid(); }
        else if (picked.move(move.x, move.y, move.z)) turnTo();
      }
      showRing();
    } else if (!pinching && boxDistance(index) <= (touched ? F.touch * 3 : F.touch)) {
      touching = true;
      if (grid) { pickAt(cubePoint(index).map(clamp01)); return; }
      // A fingertip on the cube: the ring eases toward where it touches on its face, and goes straight to another face.
      const to = cubePoint(index).map(clamp01), from = picked.color;
      const onFace = Math.abs(to[picked.axis] - (picked.high ? 1 : 0)) <= F.faceStick;
      const k = 1 - Math.exp(-dt / F.ringEase);
      pickAt(onFace ? from.map((c, i) => c + (to[i] - c) * k) : to);
    }
    return;
  }

  // A controller (or a hand without joints, as a pointer): the ray, and the trigger or pinch picks where it lands.
  if (!e.controller.visible) { aiming = false; return; }
  const origin = e.controller.getWorldPosition(new THREE.Vector3());
  const direction = v3(0, 0, -1).applyQuaternion(e.controller.getWorldQuaternion(new THREE.Quaternion()));
  const at = hit(origin, direction);
  e.rayLine.scale.z = at ? origin.distanceTo(at) : 0.5;
  aiming = !!at && e.selecting;
  if (aiming) pickAt(cubePoint(at));
  else if (grid && e.selecting) exitGrid(); // pointed off the cube
}

// ---- The drawing ----------------------------------------------------------------------------------------------------
/** Each hand or controller as the panel sees it: fingertips, buttons, grip, and its ray. */
function panelInputs() {
  return [sources.left, sources.right].filter((e) => e && e.source).map((e) => {
    const thumb = e.source.hand ? joint(e, 'thumb-tip') : null, index = e.source.hand ? joint(e, 'index-finger-tip') : null;
    const ray = e.controller.visible ? {
      origin: e.controller.getWorldPosition(new THREE.Vector3()),
      direction: v3(0, 0, -1).applyQuaternion(e.controller.getWorldQuaternion(new THREE.Quaternion()))
    } : null;
    return {
      id: e, source: e.source, hand: !!(thumb && index), thumb, index, ray,
      select: e.selecting, squeeze: !!e.squeezing,
      grip: !e.source.hand && e.grip.visible ? e.grip.getWorldPosition(new THREE.Vector3()) : null
    };
  });
}
/** The cube has this input (the right hand picking with it, or a hand turning or spinning it). */
const cubeHas = (e) => (e === sources.right && (holding || touching || aiming)) || turner.entry === e || finger.entry === e;

// ---- Grabbing the cube --------------------------------------------------------------------------------------------
// Take the cube as you would a real one and turn it in your fingers: the left hand's pinch at it, or either
// controller's grip (squeeze) at it, turns it with the hand and carries it (and the tray it floats over) along. A
// controller pointing at it from further off turns it without carrying it. The right hand's pinch is for picking.
const turner = { entry: null, q: new THREE.Quaternion(), p: new THREE.Vector3(), carry: false };
function grabFrame(e) {
  if (e.source.hand) {
    if (e === sources.right) return null;
    const thumb = joint(e, 'thumb-tip'), index = joint(e, 'index-finger-tip'), wrist = e.hand.joints.wrist;
    if (!thumb || !index || !wrist) return null;
    const gap = thumb.distanceTo(index);
    e.turnPinch = e.turnPinch ? e.selecting || gap < F.pinchOff : e.selecting || gap < F.pinchOn;
    return { closed: e.turnPinch, p: thumb.clone().lerp(index, 0.5), q: wrist.getWorldQuaternion(new THREE.Quaternion()), ray: null };
  }
  if (!e.grip.visible) return null;
  const ray = e.controller.visible ? { origin: e.controller.getWorldPosition(v3()), direction: v3(0, 0, -1).applyQuaternion(e.controller.getWorldQuaternion(new THREE.Quaternion())) } : null;
  return { closed: !!e.squeezing, p: e.grip.getWorldPosition(v3()), q: e.grip.getWorldQuaternion(new THREE.Quaternion()), ray };
}
// The hand that isn't picking spins it: a fingertip brushed across the cube, no pinch and nothing to hold down. The
// index or the middle tip, whichever is nearer, so simply dragging your hand over it works.
const finger = { entry: null, last: new THREE.Vector3() };
const SPIN_TIPS = ['index-finger-tip', 'middle-finger-tip'];
function updateSpin(dt) {
  const e = sources.left;
  const free = e && e.source && e.source.hand && turner.entry !== e && !panel.uses(e) && !tray.uses(e);
  const tips = free ? SPIN_TIPS.map((j) => joint(e, j)).filter(Boolean) : [];
  const tip = tips.length ? tips.reduce((a, b) => (boxDistance(b) < boxDistance(a) ? b : a)) : null;
  // A finger already spinning it may stray a little further before it counts as off.
  const on = !!tip && boxDistance(tip) <= (finger.entry ? F.spinTouch * 2.5 : F.spinTouch);
  if (on && finger.entry === e) {
    const move = tip.clone().sub(finger.last);
    if (move.lengthSq() > 1e-10) rollBy(finger.last.clone().lerp(tip, 0.5), move, dt);
  } else if (on) {   // a finger landing on it stops it where it is
    spin.rate = 0;
    sfx.grab();
    rumble(e.source, 0.15, 12);
  }
  finger.entry = on ? e : null;
  if (on) finger.last.copy(tip);
}

function updateTurn() {
  for (const e of [sources.left, sources.right]) {
    if (!e || !e.source) continue;
    const f = grabFrame(e), fresh = !!f && f.closed && !e.wasClosed;
    e.wasClosed = !!f && f.closed;
    if (turner.entry === e) {
      if (!f || !f.closed) { turner.entry = null; sfx.drop(); continue; }
      turnCubeBy(f.q.clone().multiply(turner.q.clone().invert()));
      if (turner.carry) tray.root.position.add(f.p.clone().sub(turner.p));
      turner.q.copy(f.q); turner.p.copy(f.p);
    } else if (!turner.entry && fresh && !panel.uses(e) && !tray.uses(e)) {
      const near = boxDistance(f.p) <= F.grabCube * palette.scale.x, far = !near && f.ray && hit(f.ray.origin, f.ray.direction);
      if (!near && !far) continue;
      Object.assign(turner, { entry: e, carry: near });
      turner.q.copy(f.q); turner.p.copy(f.p);
      spin.rate = 0; // taken hold of, it stops where it is
      sfx.grab();
      rumble(e.source, 0.3, 25);
    }
  }
}

// ---- In the browser -----------------------------------------------------------------------------------------------
// Without a headset it all plays on the page: the drawing on the left and the cube, larger, on its right (or, on a
// tall screen, the cube under the drawing), framed by the camera to fit.
const DESK = { panel: v3(-0.17, 0, 0), cube: v3(0.24, -0.02, 0.04), cubeScale: 2.6, turn: new THREE.Quaternion(), look: v3() };
function fitDesk() {
  const tall = innerWidth / innerHeight < 1.1;
  const side = 0; // the page's text is a line in the corner: the scene has the screen
  if (tall) { DESK.panel.set(0, 0.12, 0); DESK.cube.set(0, -0.2, 0.04); DESK.look.set(0, -0.03, 0); }
  else { DESK.panel.set(-0.13, 0.01, 0); DESK.cube.set(0.25, -0.01, 0.04); DESK.look.set(0, -0.035, 0); }
  // The ring's face is the cube's right side (the picking hand's, in a headset): turned toward the camera here.
  DESK.turn.setFromAxisAngle(v3(0, 1, 0), deg(tall ? -50 : -62));
  const [w, h] = tall ? [0.64, 0.74] : [0.84, 0.5]; // what has to fit, in meters
  camera.fov = L.fov;
  camera.aspect = innerWidth / innerHeight;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), room = (innerWidth - side) / innerWidth;
  const d = Math.max(h / 2 / half, w / 2 / (half * camera.aspect * room)) * 1.12; // a margin for the corner text
  camera.position.set(DESK.look.x, DESK.look.y, d);
  camera.lookAt(DESK.look);
  if (side) camera.setViewOffset(innerWidth, innerHeight, -side / 2, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

// ---- Where the palette goes --------------------------------------------------------------------------------------
const head = new THREE.Vector3();
function placePalette(dt, inXR) {
  if (!inXR) { palette.position.copy(DESK.cube); palette.quaternion.copy(DESK.turn); palette.scale.setScalar(DESK.cubeScale); return; }
  const xrCamera = renderer.xr.getCamera();
  xrCamera.getWorldPosition(head);
  // It floats over the tray, its lowest corner just above the pane, wherever the tray has been carried.
  if (!tray.opened) tray.open(head, xrCamera.getWorldQuaternion(new THREE.Quaternion()));
  // Scaled with the tray (two hands on it), the cube grows or shrinks with it.
  palette.scale.setScalar(tray.scale);
  const at = tray.top.add(v3(0, halfHeight() * tray.scale, 0));
  const toward = head.clone().sub(at).setY(0);
  const turn = toward.lengthSq() > 1e-6 ? new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), Math.atan2(toward.x, toward.z)) : palette.quaternion.clone();
  const k = placed ? 1 - Math.exp(-dt / F.paletteEase) : 1;
  palette.position.lerp(at, k);
  palette.quaternion.slerp(turn, k);
  placed = true;
}
let placed = false;

// ---- Mouse (no headset) -------------------------------------------------------------------------------------------
let mouseDown = false;
const pointer = new THREE.Vector2();
function mousePick(e) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const h = raycaster.intersectObject(cube, false)[0];
  if (h) pickAt(cubePoint(h.point));
  else if (grid) exitGrid(); // dragged off the cube
  return !!h;
}
/** The arrow on the drawing under the mouse, or -1. */
function arrowUnder(e) {
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const h = panel.root.visible ? panel.rayHit(raycaster.ray) : null;
  return h ? h.arrow : -1;
}
// Dragging on the cube picks; dragging anywhere else spins it, as if rolling it under your hand, and letting go of a
// flick leaves it spinning, as a finger would in a headset.
let orbit = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  if (mousePick(e)) { mouseDown = true; spin.rate = 0; return; }
  const k = arrowUnder(e);
  if (k >= 0) { panel.press(k); return; }
  orbit = { x: e.clientX, y: e.clientY, t: performance.now() };
  spin.rate = 0;
  renderer.domElement.style.cursor = 'grabbing';
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (mouseDown) { mousePick(e); return; }
  if (orbit) {
    const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y, len = Math.hypot(dx, dy), t = performance.now();
    const gap = Math.max(0.008, (t - orbit.t) / 1000);
    orbit = { x: e.clientX, y: e.clientY, t };
    if (len > 0) {
      // About the axis across the drag, in the camera's own space: the cube rolls the way the pointer goes.
      const axis = v3(dy / len, dx / len, 0).applyQuaternion(camera.quaternion).normalize();
      const angle = len * F.mouseSpin;
      turnCubeBy(new THREE.Quaternion().setFromAxisAngle(axis, angle));
      keepSpinning(axis, angle / gap);
    }
    return;
  }
  pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  renderer.domElement.style.cursor = raycaster.intersectObject(cube, false).length ? 'crosshair' : arrowUnder(e) >= 0 ? 'pointer' : 'grab';
});
addEventListener('pointerup', () => { mouseDown = false; orbit = null; panel.press(-1); renderer.domElement.style.cursor = ''; });

// ---- Applying the settings -----------------------------------------------------------------------------------------
// Most settings are read where they're used, every frame. These need the scene rebuilt, and only when they change.
const swatch = document.querySelector('.swatch'), swatchHex = document.querySelector('.swatch__hex');
let built = {};
const changed = (...keys) => keys.some((k) => built[k] !== L[k]);
let holdOpen = false; // the tuner's "Hold tiles open": let go, the tiles stay
function applyLook() {
  const remake = (grid || shown) && changed('size', 'gridN', 'gridSpan');
  if (remake) { // the tiles are made for the old settings: put the face back together at once
    if (grid) commitGrid();
    shatter = 0; updateTiles(0);
  }
  if (changed('size', 'roundness')) {
    cube.geometry.dispose();
    cube.geometry = roundBox(L.size);
    cubeMaterial.uniforms.uSize.value = L.size;
  }
  if (changed('size', 'edgeOpacity')) {
    edges.geometry.dispose();
    edges.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(L.size * 1.002, L.size * 1.002, L.size * 1.002));
  }
  edges.material.color.set(L.edgeColor);
  edges.material.opacity = L.edgeOpacity;
  edges.visible = L.edgeOpacity > 0 && !shown;
  if (changed('ringRadius', 'ringWidth')) {
    ring.geometry.dispose();
    ring.geometry = burst.geometry = new THREE.RingGeometry(Math.max(0, L.ringRadius - L.ringWidth / 2), L.ringRadius + L.ringWidth / 2, 48);
    lock.geometry.dispose();
    lock.geometry = new THREE.RingGeometry(L.ringRadius * 1.75, L.ringRadius * 1.75 + L.ringWidth * 1.6, 64);
  }
  ring.material.color.set(L.ringColor);
  ring.material.opacity = L.ringOpacity;
  if (changed('roundness')) for (const m of [tiles, body, crumbs]) reshapeBlocks(m);
  if (changed('tilt', 'yaw')) standCube();
  fitDesk();
  panel.applySettings();
  tray.applySettings();
  toast.applySettings();
  document.documentElement.style.setProperty('--bg-inner', L.bgInner);
  document.documentElement.style.setProperty('--bg', L.bgOuter);
  built = { ...L };
  if (remake && holdOpen) openGrid();
  showRing();
}
function holdTiles(on) {
  holdOpen = on;
  if (on && !grid) openGrid();
  if (!on && grid && !mouseDown) commitGrid();
}

// ?tune opens the customizer: it edits LOOK and FEEL in place and calls applyLook.
const DEFAULTS = { LOOK: { ...LOOK }, FEEL: { ...FEEL }, PANEL: { ...PANEL } };
if (new URLSearchParams(location.search).has('tune')) {
  import('./tune.js').then(({ openTuner }) => openTuner({ sets: { LOOK: [LOOK, DEFAULTS.LOOK], FEEL: [FEEL, DEFAULTS.FEEL], PANEL: [PANEL, DEFAULTS.PANEL] }, apply: applyLook, holdTiles }));
}
applyLook();
// The panel paints its text on canvases, which can only use Inter once it has loaded: paint it again then.
fontsReady().then(() => { panel.applySettings(); toast.applySettings(); });

// ---- Session, loop -------------------------------------------------------------------------------------------------
const button = XRButton.createButton(renderer, { optionalFeatures: ['hand-tracking', 'local-floor'] });
document.querySelector('.xr').append(button);
// Sound may only start from a click or a key: the first one (the XR button's included) wakes it.
for (const ev of ['pointerdown', 'keydown', 'click']) addEventListener(ev, wake, { capture: true });

renderer.xr.addEventListener('sessionstart', () => {
  placed = false;
  panel.opened = tray.opened = false; // they open in front of you each time
  document.body.classList.add('in-xr');
  const session = renderer.xr.getSession();
  if (!(session.enabledFeatures || []).includes('hand-tracking')) console.warn('Hand tracking was not granted: hands work only as pointers.');
});
renderer.xr.addEventListener('sessionend', () => document.body.classList.remove('in-xr'));

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  fitDesk();
});

let idleFor = 0, frames = 0;

// ?debug: a hook for scripted checks (holding the cube on an exact color, as a still mouse would, and letting go).
if (new URLSearchParams(location.search).has('debug')) {
  window.cubeDebug = {
    hold(rgb) { pickAt(rgb.map(clamp01)); mouseDown = true; },
    release() { mouseDown = false; },
    next() { panel.step(1); },
    colors: () => panel.drawing.colors.map((c) => c.rgb),
    filled: () => panel.drawing.areas.map((a) => a.hex || null),
    trace: null,
    state: () => ({ frames, spin: +spin.rate.toFixed(2), tip: panel.tipNow && panel.tipNow.line, rgb: (grid ? grid.color : picked.color).map((v) => +v.toFixed(3)), num: panel.drawing.numberFor(grid ? grid.color : picked.color, PANEL.match), near: panel.drawing.nearest(grid ? grid.color : picked.color).slice(0, 2).map((x) => [x.c.n, +x.away.toFixed(3)]), mouseDown, idleFor: +idleFor.toFixed(2), grid: !!grid, shatter, dwellOn: panel.dwellOn, dwell: panel.dwell, lock: lock.visible, lockShow, at: panel.at, left: panel.drawing.colors.map((c) => panel.drawing.left(c.n)) })
  };
}

// Idle, the cube floats slowly up and down; picking, it settles still under your fingers.
let floatTime = 0, floating = 1;
function levitate(dt, active) {
  floating += ((active || grid ? 0 : 1) - floating) * (1 - Math.exp(-dt / 0.3));
  floatTime += dt;
  cube.position.y = Math.sin((floatTime / L.floatPeriod) * Math.PI * 2) * L.floatHeight * floating;
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), inXR = renderer.xr.isPresenting;
  frames++;
  placePalette(dt, inXR);
  const xrCamera = inXR ? renderer.xr.getCamera() : null;
  const eye = inXR ? xrCamera.getWorldPosition(new THREE.Vector3()) : camera.position.clone();
  if (inXR) {
    const inputs = panelInputs();
    updateTurn();
    panel.update(dt, {
      head: eye, headQuat: xrCamera.getWorldQuaternion(new THREE.Quaternion()),
      inputs, busy: (e) => cubeHas(e) || tray.uses(e), rgb: grid ? grid.color : picked.color, onTiles: !!grid && shatter === 1,
      picking: holding || touching || aiming, feel: sources.right && sources.right.source, pinchOn: F.pinchOn, pinchOff: F.pinchOff
    });
    tray.update(dt, {
      head: eye, inputs, busy: (e) => cubeHas(e) || panel.uses(e),
      onCube: (p) => boxDistance(p) <= F.reach, rayOnCube: (r) => !!hit(r.origin, r.direction),
      pinchOn: F.pinchOn, pinchOff: F.pinchOff
    });
    updateRight(dt);
    updateSpin(dt);
  } else {
    // In the browser: the drawing on the left, the cube on the right, the mouse for a hand.
    holding = touching = aiming = false;
    finger.entry = null;
    tray.hide();
    panel.place(DESK.panel, camera.quaternion);
    panel.update(dt, {
      head: eye, headQuat: camera.quaternion, inputs: [], busy: () => false,
      rgb: grid ? grid.color : picked.color, onTiles: !!grid && shatter === 1, picking: mouseDown, feel: null,
      pinchOn: F.pinchOn, pinchOff: F.pinchOff
    });
  }
  // Every tip and every piece of news, over the cube where the eyes are, and never on the painting.
  toast.say(panel.tipNow);
  toast.update(dt, {
    at: cube.getWorldPosition(new THREE.Vector3()), head: eye, scale: palette.scale.x,
    headQuat: inXR ? xrCamera.getWorldQuaternion(new THREE.Quaternion()) : camera.quaternion
  });
  const active = mouseDown || holding || touching || aiming;
  // Letting go counts once it has lasted a moment, so a fingertip lifting a hair off the cube doesn't take a tile
  // (or miss one) before the lock-in circle could fill.
  idleFor = active ? 0 : idleFor + dt;
  if (grid && !active && !holdOpen && idleFor >= F.release) { // let go on a tile: that's the color, and a number's color goes in
    const take = rested || grid.color; // the tile it rested on, not wherever letting go nudged it
    if (shatter === 1) panel.release(take);
    sfx.close();
    commitGrid(take);
  }
  // The spin: picking stops it; a hand on it keeps only what that hand is giving it just now, so slowing to a stop
  // before letting go leaves it where it is; and with nothing on it, it coasts.
  if (active) spin.rate = 0;
  else if (turner.entry || finger.entry || orbit) spin.rate *= Math.exp(-F.spinGrip * dt);
  else coast(dt);
  tileTicks(dt);
  animateRing(dt);
  updateLinger(dt, active);
  levitate(dt, active);
  updateTiles(dt);
  updateCrumbs(dt);
  if (roll < 1) {
    roll = Math.min(1, roll + dt / F.roll);
    const s = roll * roll * (3 - 2 * roll);
    cube.quaternion.slerpQuaternions(rollFrom, rollTo, s);
  }
  renderer.render(scene, camera);
});
