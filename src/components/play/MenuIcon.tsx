import type { ReactNode } from 'react';
import type { MenuIconKind } from '../../game/menuIcons';

const INK = '#0a1130';
/** A shape with the dark outline every picture has. */
const P = ({ d, f }: { d: string; f: string }) => <path d={d} fill={f} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />;
/** A line with a dark edge around it. */
const L = ({ d, c, w = 2.6 }: { d: string; c: string; w?: number }) => (
  <><path d={d} fill="none" stroke={INK} strokeWidth={w + 2.4} strokeLinejoin="round" strokeLinecap="round" /><path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" /></>
);

const FLAKE = 'M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22M12.5 6l3.5 3 3.5-3M12.5 26l3.5-3 3.5 3M5.5 14.200l4.3-1.7-.8-4.500M26.5 17.800l-4.3 1.7.8 4.500M26.5 14.200l-4.3-1.7.8-4.500M5.5 17.800l4.3 1.7-.8 4.5';
const HAFT = 'M7 27L21.5 9.5';

const ICONS: Record<MenuIconKind, ReactNode> = {
  attack: <><P f="#e9f1ff" d="M27.5 3.500l.6 5.200L13.6 23.2 9 18.6 22.8 4.200z" /><path fill="#9fb6df" d="M28 4l.1 4.700L13.6 23.200l-2.3-2.300z" /><P f="#f5c542" d="M6.3 17.200l2.2-2.1 8.5 8.5-2.2 2.100z" /><P f="#9a5a2c" d="M8.6 20.600l2.9 2.9-4 4-2.9-2.900z" /></>,
  magic: <><P f="#ff5b2e" d="M16.5 2.500c1 5 8.5 8 8.5 16.200C25 25 21 29.5 16 29.500S7 25.3 7 19.500c0-4 2.4-6.3 3.6-9.5 1.6 1 2.3 2.4 2.5 4 2.4-2.8 3.9-6.5 3.4-11.500z" /><path fill="#ffb52e" d="M16.7 12.500c.6 3.3 4.8 4.6 4.8 9.2 0 3.6-2.4 6-5.5 6s-5.5-2.3-5.5-5.600c0-2.3 1.3-3.4 2-4.9 1 .5 1.5 1.2 1.7 2 1.3-1.7 2.5-3.8 2.5-6.700z" /><path fill="#fff3c4" d="M16.3 20c.4 1.7 2.3 2.3 2.3 4.5 0 1.7-1.2 2.8-2.7 2.800s-2.7-1.1-2.7-2.700c0-1.7 2.3-2.5 3.1-4.600z" /></>,
  item: <><P f="#b9783f" d="M11 10.500h10c4 3.5 6.5 8 6.5 12.3 0 4.3-3.3 6.2-11.5 6.200S4.5 27.1 4.5 22.800C4.5 18.5 7 14 11 10.500z" /><path fill="#d9a066" d="M11.5 13c-2.8 2.7-4.3 6-4.3 9 0 1.5.6 2.5 1.8 3.2-.4-4.5.8-8.5 4-12.200z" /><P f="#d9a066" d="M9.5 4.500c2 1.3 3 1 4.3-.6 1.3 1.5 3 1.5 4.4 0 1.3 1.6 2.3 1.9 4.3.6l-2.3 6h-8.400z" /><P f="#f5c542" d="M9.8 9.400h12.400v2.800H9.800z" /><circle cx="16" cy="20.5" r="3.6" fill="#f5c542" stroke={INK} strokeWidth="1.6" /></>,
  stay: <><P f="#4a90e8" d="M16 2.800c3.6 2.6 7 3.6 11 3.7.4 10.5-2.5 18.5-11 22.700C7.5 25 4.6 17 5 6.500c4-.1 7.4-1.1 11-3.700z" /><path fill="#8fc2ff" d="M16 5.700v20.600C9.7 22.7 7.5 16.7 7.5 8.800c3-.2 5.9-1.2 8.5-3.100z" /><P f="#f7f9ff" d="M14.3 9.500h3.400v4.300H22v3.400h-4.300v6.300h-3.400v-6.300H10v-3.400h4.300z" /></>,
  skills: <><P f="#f5c542" d="M16 2.800l3.9 8.6 9.3 1-7 6.3 2 9.2-8.2-4.7-8.2 4.7 2-9.2-7-6.3 9.3-1z" /><path fill="#ffe9a0" d="M16 6.500l2.8 6.2-2.8 9.5-6 3.4 1.5-7-5.3-4.8 7-.8z" /></>,
  charge: <><P f="#a4683a" d="M4 26l17-17 2 2L6 28z" /><P f="#e9f1ff" d="M28.5 3.500l-2 10-8-8z" /><P f="#e04658" d="M17 11l4 4-3.5 1.5-2-2z" /></>,
  ice: <><L d={FLAKE} c="#9fe3ff" /><circle cx="16" cy="16" r="2.6" fill="#fff" /></>,
  fire: null,
  lightning: <><P f="#ffd93b" d="M18.5 2.500L6.5 18h7.300l-2.6 11.500L25 13h-7.500l4.5-10.500z" /><path fill="#fff6c2" d="M17.8 4.800L9.8 16.300h5.300l5-11.500z" /></>,
  earth: <><P f="#8a6747" d="M3.5 27l5-13 6-3 4-7 6 6.5 4 16.500z" /><path fill="#c59b6d" d="M9.3 15.200l5.5-2.7 3.7-5.8 1 7.3-5 3.5-2.5 7.500H6z" /></>,
  heal: <><P f="#39c46a" d="M12 3.500h8V12h8.500v8H20v8.500h-8V20H3.500v-8H12z" /><path fill="#b6f7c8" d="M13.5 5h3v8.500H5v3h11.500V27h-3v-8.500H5v-5h8.500z" /></>,
  haste: <><P f="#ffd93b" d="M4 5.500L15 16 4 26.500v-6.500L8.5 16 4 12z" /><P f="#ffd93b" d="M15 5.500L28.5 16 15 26.500v-6.500l5-4-5-4z" /></>,
  slow: <><P f="#c9f0ff" d="M8 6.500h16c0 5-3 7-5.5 9.500C21 18.5 24 20.5 24 25.500H8c0-5 3-7 5.5-9.500C11 13.5 8 11.5 8 6.500z" /><path fill="#ffc23c" d="M11.5 10.500h9c-1 1.8-2.7 3.2-4.5 5-1.8-1.8-3.5-3.2-4.5-5zM16 19.500c2.3 1.5 4 2.8 4.6 4.500h-9.200c.6-1.7 2.3-3 4.6-4.500z" /><P f="#a4683a" d="M6 3.500h20v3H6zM6 25.500h20v3H6z" /></>,
  steal: <><P f="#6e4aa8" d="M5 15.500C5 8 9.5 3 16 3s11 5 11 12.500z" /><P f="#ffd9b0" d="M6 14.500h20v5c0 5-4.5 9.5-10 9.500S6 24.5 6 19.500z" /><P f="#2b2350" d="M4.5 13.800h23v6.700c-4.3 1.2-8 .8-11.5-1.2-3.5 2-7.2 2.4-11.5 1.200z" /><ellipse cx="11" cy="17" rx="2.3" ry="1.6" fill="#fff" /><ellipse cx="21" cy="17" rx="2.3" ry="1.6" fill="#fff" /></>,
  egress: <><P f="#7d8bb5" d="M6 29V13.500C6 7.5 10 3 16 3s10 4.5 10 10.500V29z" /><P f="#7fe0ff" d="M10 29V14c0-4 2.5-7 6-7s6 3 6 7v15z" /><P f="#fff" d="M16 11.500l5 6h-3V24h-4v-6.500h-3z" /></>,
  more: <>{[7, 16, 25].map((x) => <circle key={x} cx={x} cy="16" r="3.2" fill="#fff" stroke={INK} strokeWidth="1.6" />)}</>,
  herb: <><P f="#4cc46a" d="M15.5 27C5 25 3.5 16 5.5 8c8 .5 12.5 6 11.5 14z" /><P f="#86e59a" d="M16 27c-1.5-9 3-15.5 11-17 1.5 8.5-2.5 15.5-11 17z" /><path fill="none" stroke="#1d7a3a" strokeWidth="1.5" strokeLinecap="round" d="M15.8 29c-.5-6-3.5-11.5-6.8-15M16.3 25c1.5-5 4-8.5 7.5-11.5" /></>,
  drink: <><P f="#4a7dff" d="M12.5 9h7v4c4 2 6.5 5 6.5 9 0 5-4 7-10 7S6 27 6 22c0-4 2.5-7 6.5-9z" /><path fill="#a9c5ff" d="M12.5 15c-2.7 1.7-4 4-4 6.5 0 1.5.5 2.5 1.5 3.2 0-4 1-7 4-9.700z" /><P f="#a4683a" d="M11.5 4h9v5h-9z" /></>,
  axe: <><L d={HAFT} c="#a4683a" w={3} /><P f="#dfe9fb" d="M17 5c5-3.5 10.5-1.5 12 3.5-.5 4-3.5 7.5-8 8.5.5-3-.5-4.5-2-6s-3-2.5-5-2.500c1-1.5 1.8-2.5 3-3.500z" /></>,
  spear: <><P f="#a4683a" d="M4 26l17-17 2 2L6 28z" /><P f="#e9f1ff" d="M28.5 3.500l-2 10-8-8z" /></>,
  bow: <><path d="M9 4l0 24" fill="none" stroke="#e9f1ff" strokeWidth="1.4" /><L d="M9 4c10 1 14 6 14 12s-4 11-14 12" c="#b9783f" w={3} /><L d="M5 16h20" c="#e9f1ff" w={1.6} /><P f="#e9f1ff" d="M29.5 16l-6-3.200v6.400z" /></>,
  staff: <><L d="M8 28L20 11" c="#a4683a" w={3} /><circle cx="22" cy="8.5" r="5.5" fill="#46d9c8" stroke={INK} strokeWidth="1.6" /><circle cx="20.5" cy="7" r="1.8" fill="#d9fffa" /></>,
  gem: <><P f="#46d9c8" d="M10 6h12l6 7-12 15L4 13z" /><path fill="#a8fff2" d="M10.5 7.500h5L12 13H6z" /><path fill="#1f9c93" d="M20 13h6L16.5 25.500z" /></>,
};
ICONS.fire = ICONS.magic;

/** A small picture drawn from shapes, so it is sharp at any size. */
export const MenuIcon = ({ kind }: { kind: MenuIconKind }) => <svg className="menu-icon" viewBox="0 0 32 32" aria-hidden="true">{ICONS[kind]}</svg>;
