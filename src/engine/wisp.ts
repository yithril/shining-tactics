/** Across and down, in the same pixels as the people on a map. */
export const WISP_SIZE = 32;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (hex: string, to: number, by: number) => `rgb(${rgb(hex).map((v) => Math.round(v + (to - v) * by)).join(',')})`;

/** Paints a small flame of light that sways and bobs. Dark colours keep a dark heart, with a paler edge so they still show. */
export function drawWisp(g: CanvasRenderingContext2D, colour: string, now: number) {
  g.clearRect(0, 0, WISP_SIZE, WISP_SIZE);
  const [r, gr, b] = rgb(colour);
  const dark = r * 0.3 + gr * 0.59 + b * 0.11 < 90;
  const [edge, body, heart] = dark ? [mix(colour, 255, 0.45), colour, mix(colour, 0, 0.45)] : [colour, mix(colour, 255, 0.35), mix(colour, 255, 0.85)];
  const t = now / 1000;
  const cy = 18 + Math.round(Math.sin(t * 2.2) * 2);
  for (let y = 0; y < WISP_SIZE; y++) {
    for (let x = 0; x < WISP_SIZE; x++) {
      const up = cy - y;
      // A round belly with a tail that narrows upwards and sways more towards its tip.
      const sway = up > 0 ? Math.sin(t * 5 + up * 0.45) * (up / 13) * 2.6 : 0;
      const wide = up > 0 ? 7 * (1 - up / 15) : Math.sqrt(Math.max(0, 49 - up * up));
      const off = Math.abs(x + 0.5 - 16 - sway);
      const far = wide <= 0 ? 2 : off / wide;
      if (far <= 1) {
        g.fillStyle = far < 0.45 && up < 5 && up > -5 ? heart : far < 0.78 ? body : edge;
        g.fillRect(x, y, 1, 1);
      } else if (Math.hypot(x + 0.5 - 16, up) < 11 + Math.sin(t * 3)) {
        g.globalAlpha = 0.2;
        g.fillStyle = edge;
        g.fillRect(x, y, 1, 1);
        g.globalAlpha = 1;
      }
    }
  }
}
