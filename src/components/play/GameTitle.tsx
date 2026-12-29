import '@fontsource/cinzel-decorative/latin-900.css';
import { useEffect, useRef } from 'react';

/** The size it is drawn at. Shown larger, so it has pixels like the pictures around it. */
const [W, H] = [440, 80];
const FONT = '"Cinzel Decorative"';
const GOLD: Array<[number, string]> = [[0, '#fffbe0'], [0.35, '#ffe27a'], [0.55, '#f5a83a'], [0.6, '#c9661f'], [1, '#ffd45e']];

/** Draws the name of the game in carved gold letters, as large as fits. */
export async function drawTitle(canvas: HTMLCanvasElement, text: string) {
  await document.fonts.load(`900 40px ${FONT}`, text).catch(() => undefined);
  const g = canvas.getContext('2d');
  if (!g) return;
  [canvas.width, canvas.height] = [W, H];
  let size = 58;
  do { size -= 1; g.font = `900 ${size}px ${FONT}, serif`; } while (size > 12 && g.measureText(text).width > W - 24);
  const [x, y] = [W / 2, 56];
  g.textAlign = 'center';
  g.lineJoin = 'round';
  const edge = (color: string, width: number, down: number) => { g.strokeStyle = color; g.lineWidth = width; g.strokeText(text, x, y + down); };
  edge('#1a0a14', 10, 3);
  edge('#7a2a1c', 6, 0);
  edge('#2a1008', 2, 1);
  const gold = g.createLinearGradient(0, y - size * 0.72, 0, y + 4);
  for (const [at, color] of GOLD) gold.addColorStop(at, color);
  g.fillStyle = gold;
  g.fillText(text, x, y);
  // Hard edges, as if set pixel by pixel.
  const dots = g.getImageData(0, 0, W, H);
  for (let i = 3; i < dots.data.length; i += 4) dots.data[i] = dots.data[i] > 110 ? 255 : 0;
  g.putImageData(dots, 0, 0);
}

export function GameTitle({ text }: { text: string }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => { if (canvas.current) void drawTitle(canvas.current, text); }, [text]);
  return <h1 aria-label={text}><canvas ref={canvas} className="wb-pixel" width={W} height={H} /></h1>;
}
