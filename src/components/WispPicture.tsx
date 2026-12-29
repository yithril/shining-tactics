import { useEffect, useRef } from 'react';
import { drawWisp, WISP_SIZE } from '../engine/wisp';

/** How a fallen hero looks until a priest brings them back. */
export function WispPicture({ color, size = 40 }: { color: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    drawWisp(g, color, 0);
    const timer = window.setInterval(() => drawWisp(g, color, performance.now()), 90);
    return () => window.clearInterval(timer);
  }, [color]);
  return <canvas ref={ref} className="wb-pixel" width={WISP_SIZE} height={WISP_SIZE} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true" />;
}
