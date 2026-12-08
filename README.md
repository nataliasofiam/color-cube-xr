# Color cube

A WebXR color-by-number. An RGB cube, every point on it its own color, floats over a pane of frosted glass in front of you, low and to the right, so no hand has to hold it up; what it picks colors in the drawing in front of you. Pinch the glass, grip it, or point at it and pull the trigger to carry it anywhere (either hand); it turns to face you and stays where you let go. With both hands on it, move it and scale it, and the cube scales with it. The tray is clear frosted glass that shows only when a hand or a pointer comes near it. Your right hand picks:

- **Pinch** the cube and slide: the ring follows at a third of your hand's movement, so a calm hand finds a fine color. Past an edge it goes over onto the next face, and the cube rolls to bring that face round (until you've turned it yourself: then it stays as you put it).
- **Touch** it with your index fingertip: the ring goes where you touch.
- **Controller**: point at the cube and hold the trigger.
- **Grab** it with your left hand's pinch, or either controller's grip, and turn it as you would a real one: it turns with your hand and comes along with it, tray and all. A controller pointing at it from further off turns it where it is.
- **Hold still** while picking (a tenth of a second): the rest of the cube falls away behind the ring's face, and the face parts into 3×3 blocks of the colors around yours, a step of 0.15 per channel apart. Keep sliding across them and let go to take one; slide off them and the cube comes back together. The tiles and a number's color are both a little sticky, so a hand's tremor on an edge doesn't flick between two; and as your fingers part to let go the ring stays put, so letting go takes the tile you were resting on.

The tray is in `tray.js`, its settings in `settings.js` under `FEEL` (`tray…`). Without a headset it all plays in the browser: the painting faces you on the left and the cube is on the right. Drag on the cube to pick, hold still for the tiles and till the circle fills; drag anywhere else to turn the cube; click the arrows to change paintings. `?debug` adds a `window.cubeDebug` hook for scripted checks.

## The drawing

In a headset a painting to color by number opens in front of you, on a pane of frosted glass (only its lines, its numbers and the colors you fill in are solid; light lines edged in a dark halo, so they read over any room). As you color it in, the glass turns to a matte ground, and the paint has a matte grain. There are four, each with more areas than the last: *Girl with a Pearl Earring* (after Vermeer), *The Great Wave* (after Hokusai), *Sunflowers* and *The Starry Night* (after Van Gogh). Wherever you put it, it turns to face you, tilting up or down to you too.

They are generated from public-domain scans of the paintings on Wikimedia Commons, into `paintings.js`. Each painting's colors come down to a few the cube can show, far enough apart that close is good enough. Its patches are merged until every area can hold a number that's readable, and traced into smooth outlines. To make them again, or add one:

```
python -I tools/prepare-paintings.py <folder of the scans as <key>.jpg> <raw folder>   # Pillow
node tools/paint-by-number.mjs <raw folder>                                          # writes paintings.js
```

The paintings, their names, credits and how many colors and areas to aim for are listed at the top of `tools/paint-by-number.mjs`. The scans used were the 960 px versions of `1665_Girl_with_a_Pearl_Earring.jpg`, `Tsunami_by_hokusai_19th_century.jpg`, `Vincent_Willem_van_Gogh_127.jpg` and `VanGogh-starry_night_ballance1.jpg`; the scans aren't kept in the repo.

Everything else is on one slab over it, so the painting has the room: the number to pick now on a badge of its color, the color you're holding on the cube beside it, the number's name and how many areas still want it, and a line that says what to do next (at rest, the painting's name and painter). At its right end, an arrow each way for the painting before and after: press one with a fingertip, or point at it and pull the trigger. Each painting keeps however far you colored it in.

Nothing is touched to color it in. Find a number's color on the cube and hold still till the face parts into tiles; then hold that number's tile: a circle round the ring fills in about two thirds of a second, and when it closes the number is locked in. Only the tiles count: on the whole face the color shows beside the banner but fills nothing. Or just let go on it. Then every area with that number floods with the color you picked (not the number's exact one: the painting ends up in your colors), one after another, and the number fades off them. Any number will do, not only the one the banner asks for; the banner follows whichever you are holding. The colors all sit on the cube's surface, so every one of them can be reached.

You needn't be exact, though you need to be close: a color counts for the nearest number within 0.2 of it (in RGB, 0 to 1 a channel), as long as it is clearly nearer that number than any other (`PANEL.match` and `PANEL.margin`). Off every number, the banner says which one you seem to be going for, how near (almost, close, far) and which way to move: lighter or darker, warmer or cooler, more vivid or grayer, greener or pinker. Let go on a miss and it says what was off ("close to 3 — too dark & too cool").

## Feedback

Everything answers, in sight, in sound (made on the spot in `sfx.js`, no files) and with a pulse on a controller: the tiles parting and each new tile under the ring; finding a number, with a tone that climbs as you hold it; a number going in (a chord, the banner pops, the ring bursts in its color, and sparks fly off each area as it floods, each with its own pop); a miss (the banner shakes); a number already done; the arrows; taking and letting go of the drawing or the tray; and confetti and a fanfare when the drawing is done. `PANEL.volume` sets the sound.

It opens at 0.72 of its full size (`PANEL.openScale`), 55 cm ahead. Every piece of text on it meets WCAG AA (4.5:1) even with a white room behind the glass: the slab's dark wash is 90% opaque, with a rim of frosted glass left showing round it, its bevelled edge catching the light as you move. A frosted frame runs round the lot: pinch it, grip it, or point at it and pull the trigger to carry it; with two hands, move, turn and scale it. The drawings are in `art.js` (`node art.test.mjs` tests them), the panel in `panel.js` and its glass in `slab.js`, their settings in `settings.js` under `PANEL`.

## Building it

Text is set in Inter (loaded from jsDelivr) on one small type scale, in `type.js`: display, title, heading, body, caption and label, a 1.25 step apart.

Passthrough (immersive AR) is used where the browser offers it, otherwise VR. Built with three.js, no build step: `index.html`, `main.js`, and the cube's rules in `cube.js` (`node cube.test.mjs` tests them), the tiles' in `grid.js`. Its look and feel (sizes, colors, the tiles, how picking responds, how near a color must be to count as a number) are in `settings.js`; open the page with `?tune` to change them live in a panel, then **Copy values** and paste the changes back into `settings.js`. Changes are kept in that browser, so you can tune in a headset's browser and then enter XR to try them. Embedded in an iframe, the iframe needs `allow="xr-spatial-tracking"`.

Ported from the color cube in a Unity Quest prototype.
