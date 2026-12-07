# Color cube

A WebXR color-by-number. An RGB cube, every point on it its own color, rides above your left hand; what it picks colors in the drawing in front of you. Your right hand picks:

- **Pinch** the cube and slide: the ring follows at a third of your hand's movement, so a calm hand finds a fine color. Past an edge it goes over onto the next face, and the cube rolls to bring that face round.
- **Touch** it with your index fingertip: the ring goes where you touch.
- **Controller**: point at the cube and hold the trigger.
- **Hold still** while picking (a tenth of a second): the rest of the cube falls away behind the ring's face, and the face parts into 3×3 blocks of the colors around yours, a step of 0.15 per channel apart. Keep sliding across them and let go to take one; slide off them and the cube comes back together.

Without a left hand (or controller) the cube waits in front of you. Without a headset, drag on it with the mouse.

## The drawing

In a headset a color-by-number drawing opens in front of you, on paper, with frosted-glass slabs round it:

- **Over it**, the number to pick now: its color, its name, and how many areas still want it. Beside that, the color you are holding on the cube, and a bar that runs as you hold it.
- **Down its right**, the legend: every number, the color it stands for, and how much of it is left.
- **At its bottom corners**, an arrow each way for the drawing before and after. Press one with a fingertip, or point at it and pull the trigger. Each drawing keeps however far you colored it in.

Nothing is touched to color it in. Find a number's color on the cube — the legend says which — and hold still till the face parts into tiles; then hold that number's tile for about a third of a second. Only the tiles count: on the whole face the color shows beside the banner but fills nothing. Then every area with that number floods with it, one after another, and the number fades off them. Any number will do, not only the one the banner asks for; the banner follows whichever you are holding. The colors all sit on the cube's surface, so every one of them can be reached, and no two in a drawing are near enough to be confused.

A frosted frame runs round the lot: pinch it, grip it, or point at it and pull the trigger to carry it, and it turns to face you; with two hands, move, turn and scale it. The drawings are in `art.js` (`node art.test.mjs` tests them), the panel in `panel.js` and its glass in `slab.js`, their settings in `settings.js` under `PANEL`.

## Building it

Passthrough (immersive AR) is used where the browser offers it, otherwise VR. Built with three.js, no build step: `index.html`, `main.js`, and the cube's rules in `cube.js` (`node cube.test.mjs` tests them), the tiles' in `grid.js`. Its look and feel (sizes, colors, the tiles, how picking responds, how near a color must be to count as a number) are in `settings.js`; open the page with `?tune` to change them live in a panel, then **Copy values** and paste the changes back into `settings.js`. Changes are kept in that browser, so you can tune in a headset's browser and then enter XR to try them. Embedded in an iframe, the iframe needs `allow="xr-spatial-tracking"`.

Ported from the color cube in a Unity Quest prototype.
