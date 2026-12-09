// The cube's look and feel. Open the page with ?tune to edit these live (tune.js): "Copy values" puts what changed on
// the clipboard, to paste back here. Sizes in meters unless noted, times in seconds, angles in degrees.

export const LOOK = {
  size: 0.0615,           // the cube's edge
  roundness: 0.15,        // of the edge, how round the cube's and tiles' edges are (0.5: a pill)
  tilt: -8,               // how far it tips back (top showing), or forward when negative
  yaw: -42,               // how far it turns, so an edge points at you
  edgeColor: '#ffffff',   // lines along the cube's edges
  edgeOpacity: 0,
  ringColor: '#ffffff',
  ringOpacity: 1,
  ringRadius: 0.00675,
  ringWidth: 0.00225,
  ringLift: 0.00045,      // off the face, so it doesn't sink into it
  gridN: 3,               // held still, the face breaks into this many tiles each way
  gridSpan: 0.53,         // of each color channel, all the tiles together
  tileGap: 0.19,          // of a tile, the gap between tiles
  tileLift: 0.08,         // of the cube's edge, how far the tiles lift off the face
  tileTip: 1,             // how much the tiles tip as they part
  tileShade: 1,           // how much darker a block's sides are than its face
  crumbLife: 3,           // the rest of the cube falling away: how long a block lasts
  crumbFall: 0.75,        // m/s², how fast it falls
  crumbPush: 0.03,        // m/s, how hard it's pushed back off the face
  bgInner: '#2a241e',     // the page without a headset
  bgOuter: '#15120f',
  fov: 40,
  distance: 0.24,         // the camera, from the cube
  height: 0.0525,         // and above it
  floatHeight: 0.003,     // idle, how far it drifts up and down
  floatPeriod: 3          // and how long one rise and fall takes
};

export const FEEL = {
  trayWidth: 0.11,        // the frosted pane the cube floats over (tray.js): small, thin and faint
  trayDepth: 0.08,
  trayThickness: 0.0012,
  trayGlass: 0.07,        // how milky it is, when a hand brings it into view
  trayAhead: 0.34,        // where it opens: this far ahead of you
  trayRight: 0.17,        // this far to the right
  trayBelow: 0.34,        // and this far under eye height
  trayTilt: 12,           // degrees its far edge tips up toward you
  trayHover: 0.03,        // how far over it the cube's lowest corner floats
  trayScaleMin: 0.5,      // two hands on the tray scale it, and the cube with it, between these
  trayScaleMax: 3,
  paletteEase: 0.06,      // the cube eases after the tray as it's carried
  reach: 0.045,           // a pinch this close to the cube takes the ring
  touch: 0.016,           // a fingertip this close to the cube picks where it touches
  drag: 0.45,             // of the hand's movement, the ring's: a calm hand for a fine color
  ringEase: 0.1,          // the ring and the hand moving it ease after where they're going, like friction
  roll: 0.9,              // rolling onto the face the ring went over to
  faceStick: 0.12,        // of the cube's size, a touch can stray off the ring's face before it goes to the next
  pinchOn: 0.025,         // thumb to index tip, to pinch
  pinchOff: 0.045,        // and to let go
  linger: 0.1,            // held still this long while picking, the face breaks into tiles
  reopen: 0.5,            // after sliding off the tiles, how long before they can open again
  rest: 0.12,             // the ring on a tile this long: that's the tile letting go takes
  grabCube: 0.05,         // the left hand's pinch, or a controller's grip, this near the cube takes it to turn and carry
  letGo: 0.006,           // pinching, the fingers parting this much from their closest freezes the ring, to let go
  release: 0.12,          // and letting go counts once it has lasted this long
  lingerStill: 0.012,     // of the cube's size, the ring can drift and still be still
  shatter: 0.45,          // the face parting into tiles, and closing up again
  tileStagger: 0.2,       // of that, how far apart the tiles start

  // Spinning it: a fingertip laid on the cube and slid across rolls it under the finger, and a flick keeps it going.
  spinTouch: 0.025,       // a fingertip this close to the cube can roll it
  spinGain: 1.1,          // of the roll a finger dragged that far would make, how far it actually turns
  mouseSpin: 0.009,       // radians a pixel, dragging it round in the browser
  spinDrag: 2.2,          // per second, how fast a spin dies away once it's let go (bigger stops sooner)
  spinGrip: 9,            // and how fast while a hand is still on it, so stopping before letting go leaves it put
  spinMax: 14,            // rad/s, as fast as a flick can set it going
  spinMin: 0.25           // and below this it comes to rest
};

// The color-by-number drawing in front of you, the frosted-glass slabs round it, and the frame that carries the lot.
export const PANEL = {
  width: 0.56,            // the drawing, at full size
  height: 0.4,
  openScale: 0.72,        // of full size, how big it all opens
  distance: 0.55,         // straight ahead of you
  below: 0.12,            // under eye height
  artGlass: 0.08,         // the frosted glass the drawing lies on: only its lines and colors are solid; it turns matte as it's colored in
  line: '#f8f4ec',        // the outlines, light
  lineHalo: 'rgba(17,15,13,0.7)', // and a dark edge round them and the numbers, so they read on any background
  lineWidth: 0.55,        // of the drawing's own 140 units across, so about 2mm at full size
  numberInk: '#f8f4ec',   // light, on that dark edge
  numberSize: 7,          // likewise: the numbers in the areas, about 3cm at full size

  match: 0.2,             // the cube's color this near a number's counts as that number
  margin: 0.08,           // as long as it is at least this much nearer that number than any other
  dwell: 0.7,             // and held there this long (the circle round the ring fills), every area with that number takes it
  flood: 0.45,            // one area filling with its color
  floodStagger: 0.7,      // of that, how far apart the areas of a number start

  bannerHeight: 0.104,    // the one slab over the drawing (no glass round it): which number to pick now, and the arrows
  gap: 0.016,             // between it and the drawing
  // The arrows at the banner's right end: the painting before and after. Everything here is pressed by hand in a
  // headset, so they are 45 by 54 mm as the panel opens, with a margin of slop round each one, and far enough apart
  // that a fingertip never lands on both.
  arrowWidth: 0.062,
  arrowHeight: 0.075,
  arrowGap: 0.013,        // between the two
  arrowSlop: 0.011,       // reaching past each one's edge, where a press still counts
  arrowLift: 0.006,       // off the banner's face, so they read as panes of glass over it
  press: 0.014,           // a fingertip this close to an arrow presses it
  release: 0.03,          // and lifts off this far

  band: 0.01,             // the frame round it all, across (at its real size, whatever the drawing's)
  thickness: 0.004,
  corner: 0.012,          // the frame's and the slabs' outer corners' rounding
  glass: 0.16,            // how milky the frame's frosted glass is
  slabGlass: 0.3,         // and the arrows', the one slab left with glass round it
  frost: 0.8,             // how grainy and clouded the frosting is
  scrim: 0.9,             // the dark wash behind the slabs' ink: at 0.9 their text is AA even against a white room
  showNear: 0.15,         // a hand or controller this close shows the frame
  hideFar: 0.2,           // and nothing within this hides it
  fade: 0.15,             // seconds to fade in or out
  grabHand: 0.042,        // a pinch this close to the frame takes it
  grabGrip: 0.12,         // a controller's grip this close
  faceEase: 0.1,          // seconds: carried, it turns to face you (tilting up or down too), most of the way in a quarter second
  faceIdle: 0.5,          // and left anywhere, it keeps turning to face you, more slowly
  deadZone: 4,            // degrees two hands turn before it does
  scaleMin: 0.2,          // two hands scale it, of its full size
  scaleMax: 1.2,

  // The toast over the cube (toast.js): every tip and every piece of news, where your eyes already are.
  toastWide: 1.7,         // of the cube's edge, how wide it hangs
  toastLift: 0.018,       // over the cube's top corner, at the cube's own scale
  toastFade: 0.12,        // seconds to fade in or out

  volume: 0.6,            // the sounds, 0 for none
  note: 1.6               // seconds a "well done" or "not that one" stays on the toast
};
