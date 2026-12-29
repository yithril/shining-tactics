import { expect, it } from 'vitest';
import { bounce } from './looks';

it('a bouncy floater moves without jumps and never sinks below its cushion of air', () => {
  let last = bounce(0, 4, 30);
  for (let now = 16; now < 5000; now += 16) {
    const b = bounce(now, 4, 30);
    expect(b.y).toBeLessThanOrEqual(-4);
    expect(b.y).toBeGreaterThanOrEqual(-30);
    expect(Math.abs(b.y - last.y)).toBeLessThan(3);
    expect(Math.abs(b.tall - last.tall)).toBeLessThan(0.05);
    last = b;
  }
});
