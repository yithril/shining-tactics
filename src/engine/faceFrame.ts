/** Where the head is in a portrait, from 0 to 1: its middle, the top of it (ears and hats too) and the chin. */
export interface Head { x: number; top: number; bottom: number }
const USUAL: Head = { x: 0.5, top: 0.12, bottom: 0.58 };
/** Portraits are painted 3 wide and 4 high. */
const SHAPE = 3 / 4;

/** Which part of a portrait to show, from 0 to 1 of its width and height. `shape` is the width of the space divided by its height. */
export function faceFrame(head: Head = USUAL, shape: number, close: boolean): { x: number; y: number; w: number; h: number } {
  const tall = head.bottom - head.top;
  // Close up, the head fills the space. Otherwise it takes about half, with the shoulders and hands below it.
  let h = close ? tall * 1.14 : Math.max(0.8, tall / 0.49);
  const y = Math.max(0, head.top - h * (close ? 0.07 : 0.06));
  if (!close) h = Math.min(h, 1 - y);
  const w = (h * shape) / SHAPE;
  const middle = close ? head.x : head.x * 0.6 + 0.2;
  // Never past the sides, where the painting stops.
  return { x: w >= 1 ? (1 - w) / 2 : Math.min(1 - w, Math.max(0, middle - w / 2)), y, w, h };
}
