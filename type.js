// The type: Inter, in one small hierarchy used everywhere text is painted (the panel's slabs, the numbers on the
// drawing). Six roles on a 1.25 scale up from the caption, in three weights; small sizes open their letterspacing a
// little and large ones close it, and labels are tracked-out capitals. Sizes are in meters at the drawing's full size.
//
//   display   38 mm   600  -2%     the number on the banner's badge
//   title     24.4    600  -1.5%   the color to pick now
//   heading   19.5    600  -1%     a drawing's name; "Done"
//   body      15.6    500   0      a color's name in the legend; the numbers on its swatches
//   caption   12.5    400  +1%     counts and notes: "3 areas", "2 left", "Drawing 1 of 3"
//   label     11.5    600  +8%     overlines, in capitals: what to do now, YOURS, COLOR BY NUMBER

export const FONT = `'Inter Variable', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif`;

export const TYPE = {
  display: { size: 0.038, weight: 600, track: -0.02 },
  title:   { size: 0.0244, weight: 600, track: -0.015 },
  heading: { size: 0.0195, weight: 600, track: -0.01 },
  body:    { size: 0.0156, weight: 500, track: 0 },
  caption: { size: 0.0125, weight: 400, track: 0.01 },
  label:   { size: 0.0115, weight: 600, track: 0.08 }
};

/**
 * Sets a canvas up to write in one of the roles: font and letterspacing. `px` is canvas pixels to the meter; `scale`
 * shrinks it (a line that has to fit). Returns the size in pixels.
 */
export function setType(ctx, role, px, scale = 1) {
  const t = TYPE[role], size = t.size * px * scale;
  ctx.font = `${t.weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${t.track * size}px`;
  return size;
}

/** Waits for Inter in each weight the roles use, so canvases don't paint in a fallback font (resolves either way). */
export function fontsReady() {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const weights = [...new Set(Object.values(TYPE).map((t) => t.weight))];
  return Promise.all(weights.map((w) => document.fonts.load(`${w} 16px 'Inter Variable'`, 'Aa09—'))).catch(() => {});
}
