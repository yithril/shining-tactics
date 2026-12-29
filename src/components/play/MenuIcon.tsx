import type { ReactNode } from 'react';
import type { MenuIconKind } from '../../game/menuIcons';

const INK = '#0a1130';
/** A shape with the dark outline every picture has. */
const P = ({ d, f }: { d: string; f: string }) => <path d={d} fill={f} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />;
/** A line with a dark edge around it. */
const L = ({ d, c, w = 2.6 }: { d: string; c: string; w?: number }) => (
  <><path d={d} fill="none" stroke={INK} strokeWidth={w + 2.4} strokeLinejoin="round" strokeLinecap="round" /><path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" /></>
);

const FLAKE = 'M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22M12.5 6l3.5 3 3.5-3M12.5 26l3.5-3 3.5 3M5.5 14.2l4.3-1.7-.8-4.5M26.5 17.8l-4.3 1.7.8 4.5M26.5 14.2l-4.3-1.7.8-4.5M5.5 17.8l4.3 1.7-.8 4.5';
const HAFT = 'M7 27L21.5 9.5';

const At = ({ x = 0, y = 0, s = 1, r = 0, children }: { x?: number; y?: number; s?: number; r?: number; children: ReactNode }) => <g transform={`translate(${x} ${y}) scale(${s}) rotate(${r} 16 16)`}>{children}</g>;
const drop = (f: string, light: string) => <><P f={f} d="M16 3c5 7 8.5 11 8.5 16.5a8.5 8.5 0 0 1-17 0C7.5 14 11 10 16 3z" /><path fill={light} d="M11.5 16c-1.5 3-1 7 2 8.5-1-3-1-5.5-2-8.5z" /></>;
const heart = (f: string, light: string) => <><P f={f} d="M16 28C7 21 3.5 16.5 3.5 11.5 3.5 7 6.8 4.5 10 4.5c2.7 0 4.7 1.5 6 4 1.3-2.5 3.3-4 6-4 3.2 0 6.5 2.5 6.5 7 0 5-3.5 9.5-12.5 16.5z" /><path fill={light} d="M9.5 7c-2.5.3-4 2.3-3.7 5 1-2 2-3.5 3.7-5z" /></>;
const skull = (f: string, eyes: string) => <><P f={f} d="M16 3c7 0 11.5 4.5 11.5 11 0 4-1.8 6.5-4.5 8v6H9v-6c-2.7-1.5-4.5-4-4.5-8C4.5 7.5 9 3 16 3z" /><circle cx="11" cy="14.5" r="3" fill={eyes} /><circle cx="21" cy="14.5" r="3" fill={eyes} /><path d="M16 18l-1.5 3h3zM13 24.5V28M16 24.5V28M19 24.5V28" stroke={INK} strokeWidth="1.3" fill={INK} /></>;
const cloud = (f: string, light: string) => <><P f={f} d="M8.5 23a5.8 5.8 0 0 1-.5-11.5A7.8 7.8 0 0 1 22.7 9.7 6.7 6.7 0 0 1 23 23z" /><path fill={light} d="M10 12.5c1-3.5 4-5.3 7-5-2.5 1-4.3 2.8-5 5.5z" /></>;
const shield = (f: string, light: string) => <><P f={f} d="M16 2.8c3.6 2.6 7 3.6 11 3.7.4 10.5-2.5 18.5-11 22.7C7.5 25 4.6 17 5 6.5c4-.1 7.4-1.1 11-3.7z" /><path fill={light} d="M16 5.7v20.6C9.7 22.7 7.5 16.7 7.5 8.8c3-.2 5.9-1.2 8.5-3.1z" /></>;
const bolt = (f = '#ffd93b', light = '#fff6c2') => <><P f={f} d="M18.5 2.5L6.5 18h7.3l-2.6 11.5L25 13h-7.5l4.5-10.5z" /><path fill={light} d="M17.8 4.8L9.8 16.3h5.3l5-11.5z" /></>;
/** A white sparkle. */
const shine = (x: number, y: number, s = 1, f = '#fff') => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-5.5L1.5-1.5 5.5 0 1.5 1.5 0 5.5-1.5 1.5-5.5 0-1.5-1.5z" fill={f} stroke={INK} strokeWidth="0.7" />;
const flake = <><L d={FLAKE} c="#9fe3ff" /><circle cx="16" cy="16" r="2.6" fill="#fff" /></>;
const blade = (f = '#e9f1ff', dark = '#9fb6df', grip = '#9a5a2c') => <><P f={f} d="M27.5 3.5l.6 5.2L13.6 23.2 9 18.6 22.8 4.2z" /><path fill={dark} d="M28 4l.1 4.7L13.6 23.2l-2.3-2.3z" /><P f="#f5c542" d="M6.3 17.2l2.2-2.1 8.5 8.5-2.2 2.1z" /><P f={grip} d="M8.6 20.6l2.9 2.9-4 4-2.9-2.9z" /></>;
const knife = (f = '#e9f1ff', dark = '#9fb6df') => <><P f={f} d="M25 5l-1 7-7.5 7.5-4-4L20 8z" /><path fill={dark} d="M25 5l-1 7-7.5 7.5-1.8-1.8z" /><P f="#f5c542" d="M9.5 14.5l2-2 8 8-2 2z" /><P f="#5b3a7a" d="M11.5 18l2.5 2.5-5.5 6-3-3z" /></>;
const flame = <><P f="#ff5b2e" d="M16.5 2.5c1 5 8.5 8 8.5 16.2C25 25 21 29.5 16 29.5S7 25.3 7 19.5c0-4 2.4-6.3 3.6-9.5 1.6 1 2.3 2.4 2.5 4 2.4-2.8 3.9-6.5 3.4-11.5z" /><path fill="#ffb52e" d="M16.7 12.5c.6 3.3 4.8 4.6 4.8 9.2 0 3.6-2.4 6-5.5 6s-5.5-2.3-5.5-5.6c0-2.3 1.3-3.4 2-4.9 1 .5 1.5 1.2 1.7 2 1.3-1.7 2.5-3.8 2.5-6.7z" /></>;
const star = (f: string, light: string) => <><P f={f} d="M16 2.8l3.9 8.6 9.3 1-7 6.3 2 9.2-8.2-4.7-8.2 4.7 2-9.2-7-6.3 9.3-1z" /><path fill={light} d="M16 6.5l2.8 6.2-2.8 9.5-6 3.4 1.5-7-5.3-4.8 7-.8z" /></>;
const burst = (f: string) => <P f={f} d="M16 1.5l3 7 6.5-4-1.5 7.5 7 1.5-6 4.5 4.5 6-7.5-.5-1 7-5-5.5-5 5.5-1-7-7.5.5L7 18 1 13.5 8 12 6.5 4.5l6.5 4z" />;
const arrowUp = (f: string) => <P f={f} d="M16 3l11 12h-6v13H11V15H5z" />;
const arrow = <><L d="M5 27L22 10" c="#b9783f" w={2.2} /><P f="#e9f1ff" d="M28 4l-2.5 10-7.5-7.5z" /><P f="#e04658" d="M4 23l5 5-5.5 1z" /></>;
const bomb = <><P f="#39415f" d="M14 9.5a10 10 0 1 0 .1 0z" /><path fill="#7d8bb5" d="M8 18c.5-3 2.5-5 5-5.5-1.5 1.5-3 3-3 5.5z" /><L d="M20 11c1-4 3-5.5 6-5.5" c="#d9a066" w={2} /><circle cx="27" cy="5.5" r="2.8" fill="#ffb52e" stroke={INK} strokeWidth="1.2" /></>;
const axe = <><L d={HAFT} c="#a4683a" w={3} /><P f="#dfe9fb" d="M17 5c5-3.5 10.5-1.5 12 3.5-.5 4-3.5 7.5-8 8.5.5-3-.5-4.5-2-6s-3-2.5-5-2.5c1-1.5 1.8-2.5 3-3.5z" /></>;
const breath = (f: string, light: string) => <><P f={f} d="M14 15c4-6 9-9 17-10-2 3-2 4.5-1.5 6.5L32 14l-3 2 2.5 4-4 .5 1 5.5C22 25 17 20 14 15z" /><path fill={light} d="M16.5 15c3-3 6-4.5 9.5-5.5-1 2-.5 3 .5 4.5-1.5 1-2 2.5-1.5 5-3-.5-6-2-8.5-4z" /><P f="#3f9f5a" d="M1.5 29C1 20 3 13 7.5 9.5L4 2.5l7.5 4c3.5-.3 6.5 1.5 8.5 5l-6 3.5 4 4.5c-2 2-4.5 2.5-7 2-1 2.5-1 5 .5 7.5z" /><path fill="#8fdc7a" d="M3.5 27.5c0-6 1.5-10 4-12.5-.5 4-.5 8 1 12.5z" /><circle cx="11.5" cy="11.5" r="1.7" fill="#ffe040" /></>;
const ghost = (f: string) => <><P f={f} d="M6 28V14C6 7.5 10 3 16 3s10 4.5 10 11v14l-3.5-3-3 3-3.5-3-3.5 3-3-3z" /><ellipse cx="12.5" cy="13" rx="1.8" ry="2.6" fill={INK} /><ellipse cx="19.5" cy="13" rx="1.8" ry="2.6" fill={INK} /></>;

const ICONS: Record<MenuIconKind, ReactNode> = {
  blaze: flame,
  inferno: <><At x={-2} y={8} s={0.72}>{flame}</At><At x={11} y={8} s={0.72}>{flame}</At><At x={3.5} s={0.8}>{flame}</At></>,
  combustion: <>{burst('#ffb52e')}<At x={6} y={5.5} s={0.63}>{flame}</At></>,
  blizzard: flake,
  freeze_spray: <>{[-26, 0, 26].map((r) => <g key={r} transform={`rotate(${r} 3 16)`}><P f="#7fd4ff" d="M4 16l15-3.5 9 3.5-9 3.5z" /><path fill="#e8fbff" d="M6 16l13-2.5 6 2.5z" /></g>)}{shine(28, 4, 0.7)}{shine(28.5, 28, 0.7)}</>,
  ice_shield: <>{shield('#3f9fe0', '#9fe3ff')}<At x={6} y={5} s={0.63}>{flake}</At></>,
  deep_freeze: <><P f="#5fc4f5" d="M5 9l11-6 11 6v14l-11 6-11-6z" /><path fill="#c9f3ff" d="M6 9.5l10-5.3 10 5.3-10 5.3z" /><path fill="#3f9fe0" d="M16.8 16l9.2-5v11.5L16.8 27.5z" /><path d="M9 14v7M12 17v3" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" /></>,
  shock: <>{burst('#4a90ff')}<At x={5} y={4.5} s={0.7}>{bolt()}</At>{shine(5, 5, 0.6)}{shine(27, 27, 0.6)}</>,
  lightning_bolt: bolt(),
  storm: <><At x={7} y={12} s={0.62}>{bolt()}</At><At y={-3}>{cloud('#6f7fae', '#b5c2e6')}</At></>,
  lightning_form: <><P f="#ffd93b" d="M16 11c5 0 8 3 9 9l1 9H6l1-9c1-6 4-9 9-9z" /><circle cx="16" cy="8" r="5.5" fill="#fff6c2" stroke={INK} strokeWidth="1.6" /><L d="M4 5l3 3-3 3 3 3M28 5l-3 3 3 3-3 3" c="#ffffff" w={1.6} /><At x={9} y={13} s={0.44}>{bolt('#fff')}</At></>,
  shadow_bolt: <><P f="#5a2a94" d="M2 27c4-3 6-7 7-11 1.5-6 5.5-9.5 10.5-9.5A9.5 9.5 0 0 1 20 25.5C15 26 9 25 2 27z" /><circle cx="20" cy="16" r="6" fill="#9a55e0" /><circle cx="21.5" cy="14.5" r="2.8" fill="#f0d5ff" /></>,
  life_drain: <><At x={-1} y={1} s={0.8}>{heart('#e04658', '#ffb0b8')}</At><L d="M29 8c-5-3-9 0-10 5M19 13l-2-4M19 13l4-2.5" c="#c78bff" w={2.2} /><At x={17} y={16} s={0.45}>{drop('#e04658', '#ffb0b8')}</At></>,
  weakness: <><At x={0} y={0} s={0.85}>{blade('#a9a4bb', '#77718f')}</At><At x={14} y={13} s={0.56} r={180}>{arrowUp('#b05bff')}</At></>,
  shadow_step: <><path d="M1 12h7M1 18h5M3 24h6" stroke="#b98bff" strokeWidth="2" strokeLinecap="round" /><P f="#a56bf0" d="M13 3h8v14c3 1 7 2 8.5 4.5.7 1.5.5 3 .5 4.5H12.5c-.5-7 1-15 .5-23z" /><path fill="#dcbcff" d="M15 5h2v13l-2 3z" /><P f="#5a2a94" d="M12.5 24H30v4H12.5z" /></>,
  sleep: <><P f="#ffe08a" d="M19 27C10 28 4 22 4 15 4 9 8 4.5 13 3c-2.5 9 1 16 11 18-1 3-2.5 5-5 6z" /><L d="M17 5h5l-5 6h5M24 13h4l-4 5h4" c="#cfe0ff" w={1.8} /></>,
  confusion: <><L d="M16 16c0-2 3-2 3 .5 0 3.5-6.5 3.5-6.5-1C12.5 10 23 10 23 17c0 7.5-14 7.5-14-1.5C9 5.5 27.5 5 27.5 17" c="#ff8be0" w={2.6} />{shine(5, 7, 0.85, '#ffe040')}{shine(27, 27, 0.85, '#ffe040')}{shine(6, 26, 0.6, '#ffe040')}</>,
  charm: <>{heart('#ff6fae', '#ffd0e5')}<P f="#fff" d="M22 14l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" /></>,
  fear: ghost('#cbb8ff'),
  poison: <><At x={-3} y={3} s={0.92}>{drop('#5bbf3a', '#c9f5a5')}</At><circle cx="24" cy="6" r="3.3" fill="#8fe06a" stroke={INK} strokeWidth="1.5" /><circle cx="28" cy="14" r="2.2" fill="#8fe06a" stroke={INK} strokeWidth="1.3" /><circle cx="23.2" cy="5" r="1" fill="#fff" /></>,
  miasma: <><At x={0} y={2} s={0.98}>{cloud('#7fbf3a', '#cdf08a')}</At><circle cx="12" cy="17" r="2.3" fill={INK} /><circle cx="19" cy="17" r="2.3" fill={INK} /><path d="M12 21.5l1.8-1.3 1.7 1.3 1.8-1.3 1.7 1.3" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" /><circle cx="6" cy="6" r="2.4" fill="#a8e05a" stroke={INK} strokeWidth="1.3" /><circle cx="28" cy="5" r="1.8" fill="#a8e05a" stroke={INK} strokeWidth="1.3" /></>,
  plague: skull('#b5dd6a', '#33501a'),
  corrode: <>{shield('#7d8bb5', '#b5c2e6')}<P f="#7fdc3a" d="M4 6c6 1 9-1 12-3 4 3 7 3.5 11.5 3.5 0 4-1 5.5-3 5.5s-1 6-3.5 6-1-5-3-5-.5 9-3.5 9-1-8-3.5-8-1 3.5-3.5 3-3.5-6-3.5-11z" /></>,
  antidote: <><P f="#7fdc8a" d="M12.5 9h7v4c4 2 6.5 5 6.5 9 0 5-4 7-10 7S6 27 6 22c0-4 2.5-7 6.5-9z" /><P f="#a4683a" d="M11.5 4h9v5h-9z" /><path d="M16 16v9M11.5 20.5h9" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></>,
  dispel: <><circle cx="16" cy="16" r="11" fill="none" stroke={INK} strokeWidth="5" /><circle cx="16" cy="16" r="11" fill="none" stroke="#b05bff" strokeWidth="2.6" strokeDasharray="9 5" /><P f="#fff" d="M16 7l2.5 6.5L25 16l-6.5 2.5L16 25l-2.5-6.5L7 16l6.5-2.5z" /></>,
  resurrect: <><P f="#fff" d="M13 15C10 9 6 7 2 7c0 7 3 12 11 13zM19 15c3-6 7-8 11-8 0 7-3 12-11 13z" /><P f="#ffd93b" d="M16 3c3.5 0 5 2.5 5 5s-1.5 4.5-3.2 6.5H23v4h-5V29h-4V18.5H9v-4h5.2C12.5 12.5 11 10.5 11 8s1.5-5 5-5zm0 3.5c-1 0-1.6.8-1.6 1.8s.8 2 1.6 3c.8-1 1.6-2 1.6-3s-.6-1.8-1.6-1.8z" /></>,
  shield: <>{shield('#4a90e8', '#8fc2ff')}<P f="#ffe040" d="M16 9l1.8 4.2 4.7.4-3.6 3 1.1 4.6-4-2.5-4 2.5 1.1-4.6-3.6-3 4.7-.4z" />{shine(26, 5, 0.8)}</>,
  boost: <><P f="#ffb87a" d="M4 27C2.5 21 3.5 13 6.5 6.5 8 3.5 13 3 14.5 5.5c1 2-.5 4-3 4.2L10.5 16c4-3.5 10-3.5 13 .5 2.5 3.5 2 8-1.5 10.5-5 2.5-13 2.5-18 0z" /><path d="M6 24c0-5 .5-10 2.5-15M13 16.5c3-2 7-1.5 8.8 1" fill="none" stroke="#ffe0bd" strokeWidth="1.8" strokeLinecap="round" /><path d="M11 9.7l-3-.5M12 21c2 2 5 2 7 .5" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" /><At x={17} y={0} s={0.45}>{arrowUp('#ffe040')}</At></>,
  elemental_shield: <><P f="#ff5b2e" d="M16 2.8c-3.6 2.6-7 3.6-11 3.7-.1 3.5.1 6.7.8 9.5H16z" /><P f="#ffd93b" d="M16 2.8c3.6 2.6 7 3.6 11 3.7.1 3.5-.1 6.7-.8 9.5H16z" /><P f="#5fc4f5" d="M5.8 16c1.3 6 4.5 10.5 10.2 13.2V16z" /><P f="#8a55d0" d="M26.2 16c-1.3 6-4.5 10.5-10.2 13.2V16z" /></>,
  smite_undead: <><At x={0} y={7} s={0.76}>{skull('#e3e6ef', '#33304a')}</At><P f="#ffe040" d="M20 1h9L24 9h5L14 24l4-11h-5z" /></>,
  divine_protection: <><At x={2} y={4} s={0.86}>{shield('#f0b83a', '#ffe9a0')}</At><path d="M16 11v12M11.5 16h9" stroke="#fff" strokeWidth="3" /><ellipse cx="16" cy="4" rx="8" ry="2.5" fill="none" stroke={INK} strokeWidth="4" /><ellipse cx="16" cy="4" rx="8" ry="2.5" fill="none" stroke="#fff6c2" strokeWidth="2" /></>,
  divine_favor: <>{[0, 60, 120, 180, 240, 300].map((r) => <path key={r} transform={`rotate(${r + 30} 16 16)`} d="M16 0l2.5 9h-5z" fill="#fff6c2" />)}<At x={2} y={2} s={0.88}>{star('#ffd020', '#fffbd9')}</At>{shine(27, 6, 0.7)}{shine(5, 26, 0.6)}</>,
  trample: <><P f="#8a5a34" d="M8 28C3 20 4 6 16 4c12 2 13 16 8 24h-5c4-7 4-16-3-17-7 1-7 10-3 17z" /><path d="M7.5 14v0M9 9.5v0M23 9.5v0M24.5 14v0M8 19v0M24 19v0" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></>,
  meditation: <><P f="#ff9dcf" d="M16 6c4 4 5 11 0 19-5-8-4-15 0-19z" /><P f="#ffc6e3" d="M4 12c6 0 10 4 12 13C9 26 4 21 4 12zM28 12c-6 0-10 4-12 13 7 1 12-4 12-13z" /><P f="#4cc46a" d="M5 25c7-1 15-1 22 0-5 5-17 5-22 0z" /></>,
  taunt: <><P f="#fff" d="M3 4h26v18H15l-7 7v-7H3z" /><path d="M16 7.5v7" stroke="#e02a3a" strokeWidth="4" strokeLinecap="round" /><circle cx="16" cy="18.7" r="2.1" fill="#e02a3a" /></>,
  cleave: <><path d="M3 20C6 8 14 2 27 3" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M3 20C6 8 14 2 27 3" fill="none" stroke="#ffe9a0" strokeWidth="3" strokeLinecap="round" /><At x={3} y={4} s={0.88}>{axe}</At></>,
  backstab: <>{knife()}<P f="#e02a3a" d="M25 14c2 3 3.5 4.5 3.5 6.5a3.5 3.5 0 0 1-7 0c0-2 1.5-3.5 3.5-6.5z" /></>,
  poison_weapon: <>{knife('#a8e06a', '#5bbf3a')}<P f="#5bbf3a" d="M25 14c2 3 3.5 4.5 3.5 6.5a3.5 3.5 0 0 1-7 0c0-2 1.5-3.5 3.5-6.5z" /></>,
  vanish: <><path d="M16 12c5 0 8 3 9 9l1 7H6l1-7c1-6 4-9 9-9z" fill="#39415f" fillOpacity="0.6" stroke="#cfe0ff" strokeWidth="1.8" strokeDasharray="3 2.5" /><circle cx="16" cy="8" r="5" fill="#39415f" fillOpacity="0.6" stroke="#cfe0ff" strokeWidth="1.8" strokeDasharray="3 2.5" /></>,
  execute: <><At x={-1} y={9} s={0.72}>{skull('#e3e6ef', '#a01525')}</At><At x={5} y={-1} s={0.85}>{axe}</At></>,
  shadow_strike: <><path d="M2 29C3 17 9 7 21 2 13 11 13 18 17 27c-5-1-10-1-15 2z" fill="#a56bf0" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" /><At x={6} y={1} s={0.82}>{knife('#f0e2ff', '#c39bff')}</At>{shine(27, 5, 0.7)}</>,
  soul_rend: <>{ghost('#7fe0d0')}<L d="M20 2l-6 9 5 4-7 14" c="#e02a3a" w={2} /></>,
  blood_pact: <>{drop('#d0203a', '#ff9aa5')}<P f="#ffe040" d="M16 14l1.5 3.5 3.8.3-2.9 2.5.9 3.7-3.3-2-3.3 2 .9-3.7-2.9-2.5 3.8-.3z" /></>,
  sacrifice: <><At x={-1} y={6} s={0.8}>{heart('#e04658', '#ffb0b8')}</At><At x={15} y={-1} s={0.52}>{arrowUp('#6fe08a')}</At></>,
  cataclysm: <><P f="#ffb52e" d="M30 2c-3 8-5 14-9 19L11 11C17 7 22 4 30 2z" /><P f="#ff5b2e" d="M27 5c-3 5-5 10-8 14l-6-6c4-3 9-5 14-8z" /><P f="#6b4a5e" d="M12 11a8.5 8.5 0 1 0 .1 0z" /><circle cx="9.5" cy="18" r="2" fill="#402838" /><circle cx="14.5" cy="22" r="1.6" fill="#402838" /></>,
  pin_shot: <><P f="#5f3f8a" d="M2 26c3-3 25-3 28 0-3 4.5-25 4.5-28 0z" /><L d="M16 25V8" c="#d9a066" w={2.6} /><P f="#e04658" d="M16 9l-5-3V1l5 3 5-3v5z" /><P f="#e9f1ff" d="M11.5 19h9L16 27z" /><path d="M6 21l-3-3M26 21l3-3M8 15l-3-1M24 15l3-1" stroke="#ffe040" strokeWidth="2" strokeLinecap="round" /></>,
  long_shot: <><At x={-3} y={2} s={0.88}><path d="M9 4v24" stroke="#e9f1ff" strokeWidth="1.4" /><L d="M9 4c10 1 14 6 14 12s-4 11-14 12" c="#b9783f" w={3} /></At><L d="M2 16h24" c="#e9f1ff" w={1.6} /><P f="#ffd93b" d="M31 16l-7-3.5v7z" /></>,
  volley: <><At x={-1} y={-1} s={0.72}>{arrow}</At><At x={5} y={5} s={0.72}>{arrow}</At><At x={11} y={11} s={0.66}>{arrow}</At></>,
  bomb: bomb,
  grappling_hook: <><L d="M4 29c6-1 2-8 8-10l4-4" c="#d9a066" w={2.2} /><L d="M15 16L24 7M19 2c6 0 10 4 10 10M13 9c1-4 3-6 6-7M29 12c-1 3-3 5-7 6" c="#c3cfe6" w={2.8} /></>,
  smoke_screen: <><At x={-2} y={8} s={0.72}>{cloud('#8a90a5', '#c5cad8')}</At><At x={10} y={9} s={0.7}>{cloud('#767c92', '#b5bac9')}</At><At x={3} y={-1} s={0.82}>{cloud('#a9afc2', '#e3e6ef')}</At></>,
  lunge: <><path d="M2 5l7 5M1 13l5 3M8 27l5 1" stroke="#ffe9a0" strokeWidth="2" strokeLinecap="round" /><P f="#e9f1ff" d="M30 3l-4 8.5L15 22l-5-5L21.5 6.5z" /><path fill="#9fb6df" d="M30 3l-4 8.5L15 22l-2.5-2.5z" /><P f="#f5c542" d="M8.5 15.5c3-1 8 4 7 7-3 .5-7.5-4-7-7z" /><P f="#9a5a2c" d="M9.5 20.5l2 2L6 28l-2-2z" />{shine(27, 6, 0.95)}</>,
  disarm: <><At x={9} y={2} r={-25} s={0.66}>{blade()}</At><path d="M8 5c-3 2-4.5 5-4 9M27 20c0 3-1.5 5-4 6.5" fill="none" stroke="#ffe9a0" strokeWidth="2" strokeLinecap="round" /><P f="#ffcf9e" d="M3 29v-7c0-1.5 2-1.5 2.2 0l.3-3c.2-1.5 2.3-1.5 2.5 0l.3 2.5.7-1.5c1-1 2.5 0 2 1.5l-.5 2.5 2-1c1.5-.5 2.3 1 1 2L11 29z" /></>,
  dive: <><path d="M12 2v5M16 1v7M20 2v5" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><P f="#b5342c" d="M14 17C12 10 7 6 1 5c1 3 1 4 3 5.5C3.5 13 5 14 7 14.5 7.5 17 10 18.5 14 20zM18 17c2-7 7-11 13-12-1 3-1 4-3 5.5.5 2.5-1 3.5-3 4-.5 2.5-3 4-7 5.5z" /><P f="#e8553a" d="M16 9c3.5 3 4 8 3 12l1.5 3L16 31l-4.5-7 1.5-3c-1-4-.5-9 3-12z" /><circle cx="14" cy="23.5" r="1.2" fill="#ffe040" /><circle cx="18" cy="23.5" r="1.2" fill="#ffe040" /></>,
  thrash: <><P f="#6f93c4" d="M6 23C9 13 15 5 25 3c-3 6-2 13 2 20z" /><path fill="#b5d0f0" d="M9.5 21C12 14 16 9 21 6.5 15 12 13 16 13 21z" /><P f="#4ab4ff" d="M1 22c3-3 5-3 7.5 0 2.5-3 5-3 7.5 0 2.5-3 5-3 7.5 0 2.5-3 4.5-3 7.5 0v7H1z" /><path d="M3 26c2-1.5 4-1.5 6 0M14 26c2-1.5 4-1.5 6 0" fill="none" stroke="#e8fbff" strokeWidth="1.6" strokeLinecap="round" /><circle cx="5" cy="14" r="2" fill="#c9f0ff" stroke={INK} strokeWidth="1.2" /><circle cx="29" cy="13" r="2" fill="#c9f0ff" stroke={INK} strokeWidth="1.2" /></>,
  devour: <><P f="#6f93c4" d="M16 2c8 0 14 6 14 14s-6 14-14 14S2 24 2 16 8 2 16 2z" /><P f="#8a1525" d="M16 6.5c6 0 10 4 10 9.5s-4 9.5-10 9.5S6 21.5 6 16s4-9.5 10-9.5z" /><path fill="#ff7a8a" d="M10 22c1-4 11-4 12 0-3.5 3-8.5 3-12 0z" /><P f="#fff" d="M7 11.5C9 8 12 6.5 16 6.5s7 1.5 9 5l-3 3.5-3-4.5-3 5-3-5-3 4.5z" /><P f="#fff" d="M8 21.5l2.5-4 2.5 7.5zM24 21.5l-2.5-4L19 25z" /></>,
  angry_charge: <><path d="M1 9h6M1 16h4M1 23h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><circle cx="18" cy="17" r="11" fill="#e8553a" stroke={INK} strokeWidth="1.6" /><path d="M11 11l5 3M25 11l-5 3" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /><circle cx="14" cy="16.5" r="1.8" fill={INK} /><circle cx="22" cy="16.5" r="1.8" fill={INK} /><path d="M13 23c3-2.5 7-2.5 10 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" /></>,
  spine_burst: <>{[0, 45, 90, 135, 180, 225, 270, 315].map((r) => <g key={r} transform={`rotate(${r} 16 16)`}><P f="#fff3d0" d="M16 1l2.5 10h-5z" /></g>)}<circle cx="16" cy="16" r="6.5" fill="#e0a040" stroke={INK} strokeWidth="1.6" /><circle cx="14" cy="14" r="2" fill="#ffdf9a" /></>,
  feast: <><P f="#fff3e0" d="M20 18l6 6c2-1 4 1 3 3-1 .5-1.5 1-2 2-2 1-4-1-3-3l-6-6z" /><P f="#c26a32" d="M5 5C10 1 19 4 22 10c2 5 0 10-4 11C11 23 3 18 3 11c0-2.5.5-4.5 2-6z" /><path fill="#f0a868" d="M7 7c3-2 7-1.5 10 .5-4 0-8 1.5-10.5 5C5.5 10 5.5 8.5 7 7z" /></>,
  the_big_one: <>{burst('#ff8a2e')}<At x={4.5} y={3} s={0.75}>{bomb}</At></>,
  into_the_shell: <><P f="#3f9f5a" d="M3 21C3 11 9 5 16 5s13 6 13 16z" /><P f="#8fdc7a" d="M16 8l5 4-2 6h-6l-2-6z" /><path d="M11 12l-5 2M21 12l5 2M13 18l-2 3M19 18l2 3" stroke={INK} strokeWidth="1.6" /><P f="#d9c07a" d="M2 21h28v3.5c-8 2.5-20 2.5-28 0z" /></>,
  blood_price: <>{axe}<At x={13} y={14} s={0.56}>{drop('#d0203a', '#ff9aa5')}</At></>,
  rally: <><L d="M7 3v26" c="#a4683a" w={2.6} /><P f="#e02a3a" d="M8.5 4c7-3 12 3 20 0v13c-8 3-13-3-20 0z" /><At x={12} y={4.5} s={0.4}>{star('#ffe040', '#fff6c2')}</At></>,
  breath_fire: breath('#ff5b2e', '#ffd93b'),
  breath_ice: breath('#3fa8f0', '#d9f6ff'),
  breath_lightning: breath('#ffd020', '#fffbd9'),
  attack: <><P f="#e9f1ff" d="M27.5 3.5l.6 5.2L13.6 23.2 9 18.6 22.8 4.2z" /><path fill="#9fb6df" d="M28 4l.1 4.7L13.6 23.2l-2.3-2.3z" /><P f="#f5c542" d="M6.3 17.2l2.2-2.1 8.5 8.5-2.2 2.1z" /><P f="#9a5a2c" d="M8.6 20.6l2.9 2.9-4 4-2.9-2.9z" /></>,
  magic: <><P f="#ff5b2e" d="M16.5 2.5c1 5 8.5 8 8.5 16.2C25 25 21 29.5 16 29.5S7 25.3 7 19.5c0-4 2.4-6.3 3.6-9.5 1.6 1 2.3 2.4 2.5 4 2.4-2.8 3.9-6.5 3.4-11.5z" /><path fill="#ffb52e" d="M16.7 12.5c.6 3.3 4.8 4.6 4.8 9.2 0 3.6-2.4 6-5.5 6s-5.5-2.3-5.5-5.6c0-2.3 1.3-3.4 2-4.9 1 .5 1.5 1.2 1.7 2 1.3-1.7 2.5-3.8 2.5-6.7z" /><path fill="#fff3c4" d="M16.3 20c.4 1.7 2.3 2.3 2.3 4.5 0 1.7-1.2 2.8-2.7 2.8s-2.7-1.1-2.7-2.7c0-1.7 2.3-2.5 3.1-4.6z" /></>,
  item: <><P f="#b9783f" d="M11 10.5h10c4 3.5 6.5 8 6.5 12.3 0 4.3-3.3 6.2-11.5 6.2S4.5 27.1 4.5 22.8C4.5 18.5 7 14 11 10.5z" /><path fill="#d9a066" d="M11.5 13c-2.8 2.7-4.3 6-4.3 9 0 1.5.6 2.5 1.8 3.2-.4-4.5.8-8.5 4-12.2z" /><P f="#d9a066" d="M9.5 4.5c2 1.3 3 1 4.3-.6 1.3 1.5 3 1.5 4.4 0 1.3 1.6 2.3 1.9 4.3.6l-2.3 6h-8.4z" /><P f="#f5c542" d="M9.8 9.4h12.4v2.8H9.8z" /><circle cx="16" cy="20.5" r="3.6" fill="#f5c542" stroke={INK} strokeWidth="1.6" /></>,
  stay: <><P f="#4a90e8" d="M16 2.8c3.6 2.6 7 3.6 11 3.7.4 10.5-2.5 18.5-11 22.7C7.5 25 4.6 17 5 6.5c4-.1 7.4-1.1 11-3.7z" /><path fill="#8fc2ff" d="M16 5.7v20.6C9.7 22.7 7.5 16.7 7.5 8.8c3-.2 5.9-1.2 8.5-3.1z" /><P f="#f7f9ff" d="M14.3 9.5h3.4v4.3H22v3.4h-4.3v6.3h-3.4v-6.3H10v-3.4h4.3z" /></>,
  skills: <><P f="#f5c542" d="M16 2.8l3.9 8.6 9.3 1-7 6.3 2 9.2-8.2-4.7-8.2 4.7 2-9.2-7-6.3 9.3-1z" /><path fill="#ffe9a0" d="M16 6.5l2.8 6.2-2.8 9.5-6 3.4 1.5-7-5.3-4.8 7-.8z" /></>,
  charge: <><path d="M2 7h8M1 13h6M12 28h7M18 23h6" stroke="#ffe9a0" strokeWidth="2" strokeLinecap="round" /><P f="#a4683a" d="M3 27l16-16 2 2L5 29z" /><P f="#f5c542" d="M13 12l7 7-3 1.5-5.5-5.5z" /><P f="#e9f1ff" d="M30 2l-4 13-9-9z" /><path fill="#9fb6df" d="M30 2l-4 13-4.5-4.5z" /></>,
  ice: <><L d={FLAKE} c="#9fe3ff" /><circle cx="16" cy="16" r="2.6" fill="#fff" /></>,
  fire: null,
  lightning: <><P f="#ffd93b" d="M18.5 2.5L6.5 18h7.3l-2.6 11.5L25 13h-7.5l4.5-10.5z" /><path fill="#fff6c2" d="M17.8 4.8L9.8 16.3h5.3l5-11.5z" /></>,
  earth: <><P f="#8a6747" d="M3.5 27l5-13 6-3 4-7 6 6.5 4 16.5z" /><path fill="#c59b6d" d="M9.3 15.2l5.5-2.7 3.7-5.8 1 7.3-5 3.5-2.5 7.5H6z" /></>,
  heal: <>{[0, 45, 90, 135, 180, 225, 270, 315].map((r) => <path key={r} transform={`rotate(${r} 16 16)`} d="M16 0l3 9h-6z" fill="#ffe75a" />)}<circle cx="16" cy="16" r="11.5" fill="#ffe75a" /><circle cx="16" cy="16" r="9.8" fill="#fffbd6" /><P f="#1fc45c" d="M12.5 7h7v5.5H25v7h-5.5V25h-7v-5.5H7v-7h5.5z" /><path fill="#9bffbd" d="M13.7 8.2h2.3v5.5H8.2v3h2v-1.5h5.8V8.2z" />{[[26, 5, 1], [5, 25.5, 0.8], [27, 25, 0.6]].map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-5.5L1.5-1.5 5.5 0 1.5 1.5 0 5.5-1.5 1.5-5.5 0-1.5-1.5z" fill="#fff" stroke={INK} strokeWidth="0.7" />)}</>,
  haste: <><path d="M1.5 9h6M1 15h5M2 21h5" stroke="#ffd93b" strokeWidth="2" strokeLinecap="round" /><L d="M17 18l-4 4.5-6 1" c="#2f6fd0" w={3.4} /><L d="M18.5 11.5l-5.5-.5-2.5 4" c="#ffcf9e" w={2.6} /><L d="M17.5 18l5 3-1.5 7" c="#4a90e8" w={3.4} /><L d="M19.5 11.5L17 18" c="#e04658" w={5} /><L d="M20 12l3 4 4.5-1.5" c="#ffcf9e" w={2.6} /><circle cx="22" cy="6" r="3.7" fill="#ffcf9e" stroke={INK} strokeWidth="1.6" /><path d="M18.3 6.5c-.5-4 4-5.5 7-3-2.5 0-4.500.5-5.5 3z" fill="#8a4a22" stroke={INK} strokeWidth="1" strokeLinejoin="round" /></>,
  slow: <><P f="#c9f0ff" d="M8 6.5h16c0 5-3 7-5.5 9.5C21 18.5 24 20.5 24 25.5H8c0-5 3-7 5.5-9.5C11 13.5 8 11.5 8 6.5z" /><path fill="#ffc23c" d="M11.5 10.5h9c-1 1.8-2.7 3.2-4.5 5-1.8-1.8-3.5-3.2-4.5-5zM16 19.5c2.3 1.5 4 2.8 4.6 4.5h-9.2c.6-1.7 2.3-3 4.6-4.5z" /><P f="#a4683a" d="M6 3.5h20v3H6zM6 25.5h20v3H6z" /></>,
  steal: <><P f="#6e4aa8" d="M5 15.5C5 8 9.5 3 16 3s11 5 11 12.5z" /><P f="#ffd9b0" d="M6 14.5h20v5c0 5-4.5 9.5-10 9.5S6 24.5 6 19.5z" /><P f="#2b2350" d="M4.5 13.8h23v6.7c-4.3 1.2-8 .8-11.5-1.2-3.5 2-7.2 2.4-11.5 1.2z" /><ellipse cx="11" cy="17" rx="2.3" ry="1.6" fill="#fff" /><ellipse cx="21" cy="17" rx="2.3" ry="1.6" fill="#fff" /></>,
  egress: <><P f="#7d8bb5" d="M6 29V13.5C6 7.5 10 3 16 3s10 4.5 10 10.5V29z" /><P f="#7fe0ff" d="M10 29V14c0-4 2.5-7 6-7s6 3 6 7v15z" /><P f="#fff" d="M16 11.5l5 6h-3V24h-4v-6.5h-3z" /></>,
  more: <>{[7, 16, 25].map((x) => <circle key={x} cx={x} cy="16" r="3.2" fill="#fff" stroke={INK} strokeWidth="1.6" />)}</>,
  herb: <><P f="#4cc46a" d="M15.5 27C5 25 3.5 16 5.5 8c8 .5 12.5 6 11.5 14z" /><P f="#86e59a" d="M16 27c-1.5-9 3-15.5 11-17 1.5 8.5-2.5 15.5-11 17z" /><path fill="none" stroke="#1d7a3a" strokeWidth="1.5" strokeLinecap="round" d="M15.8 29c-.5-6-3.5-11.5-6.8-15M16.3 25c1.5-5 4-8.5 7.5-11.5" /></>,
  drink: <><P f="#4a7dff" d="M12.5 9h7v4c4 2 6.5 5 6.5 9 0 5-4 7-10 7S6 27 6 22c0-4 2.5-7 6.5-9z" /><path fill="#a9c5ff" d="M12.5 15c-2.7 1.7-4 4-4 6.5 0 1.5.5 2.5 1.5 3.2 0-4 1-7 4-9.7z" /><P f="#a4683a" d="M11.5 4h9v5h-9z" /></>,
  axe: <><L d={HAFT} c="#a4683a" w={3} /><P f="#dfe9fb" d="M17 5c5-3.5 10.5-1.5 12 3.5-.5 4-3.5 7.5-8 8.5.5-3-.5-4.5-2-6s-3-2.5-5-2.5c1-1.5 1.8-2.5 3-3.5z" /></>,
  spear: <><P f="#a4683a" d="M4 26l17-17 2 2L6 28z" /><P f="#e9f1ff" d="M28.5 3.5l-2 10-8-8z" /></>,
  bow: <><path d="M9 4l0 24" fill="none" stroke="#e9f1ff" strokeWidth="1.4" /><L d="M9 4c10 1 14 6 14 12s-4 11-14 12" c="#b9783f" w={3} /><L d="M5 16h20" c="#e9f1ff" w={1.6} /><P f="#e9f1ff" d="M29.5 16l-6-3.2v6.4z" /></>,
  staff: <><L d="M8 28L20 11" c="#a4683a" w={3} /><circle cx="22" cy="8.5" r="5.5" fill="#46d9c8" stroke={INK} strokeWidth="1.6" /><circle cx="20.5" cy="7" r="1.8" fill="#d9fffa" /></>,
  gem: <><P f="#46d9c8" d="M10 6h12l6 7-12 15L4 13z" /><path fill="#a8fff2" d="M10.5 7.5h5L12 13H6z" /><path fill="#1f9c93" d="M20 13h6L16.5 25.5z" /></>,
};
ICONS.fire = ICONS.magic;

/** A small picture drawn from shapes, so it is sharp at any size. */
export const MenuIcon = ({ kind }: { kind: MenuIconKind }) => <svg className="menu-icon" viewBox="0 0 32 32" aria-hidden="true">{ICONS[kind]}</svg>;
