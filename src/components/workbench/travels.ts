import type { HitLook, Travel } from '../../schemas/gameSchemas';

export const TRAVELS: Array<{ value: Travel; label: string; says: string; path: string }> = [
  { value: 'leap', label: 'Leap', says: 'Jumps over', path: 'M36 56Q78 8 116 52' },
  { value: 'swoop', label: 'Swoop', says: 'Dives past, then circles back', path: 'M28 54Q30 18 52 22Q90 40 122 62Q146 66 152 32' },
  { value: 'glide', label: 'Glide', says: 'Drifts over slowly', path: 'M40 68q9 -14 18 0t18 0t18 0t16 -4' },
  { value: 'charge', label: 'Charge', says: 'Runs straight in', path: 'M42 68H108' },
  { value: 'stay', label: 'Stay put', says: 'Reaches them from there', path: 'M38 66Q80 40 114 62' },
];
export const HIT_LOOKS: Array<{ value: HitLook; label: string }> = [
  { value: 'slash', label: 'Slash' }, { value: 'claw', label: 'Claw' }, { value: 'bite', label: 'Bite' }, { value: 'slap', label: 'Slap' }, { value: 'sting', label: 'Sting' },
];
