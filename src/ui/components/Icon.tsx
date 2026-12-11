import type { CSSProperties } from 'react';

/** Custom line icon set for ALPINE EMPIRE (24×24, stroke based). */
const PATHS: Record<string, string> = {
  lift: 'M3 5 L21 3 M8 4.4 V12 M5.5 12 H10.5 M16 3.6 V9 M14 9 H18 M8 12 l-1.5 6 M8 12 l1.8 6 M4 20 H12',
  groomer: 'M3 16 H19 a2 2 0 0 1 0 4 H5 a2 2 0 0 1 -2 -2 Z M5 16 V11 H12 L14 7 H17 V16 M19 13 L22 15 M7 18 h.01 M11 18 h.01 M15 18 h.01',
  snowcannon: 'M6 21 L9 12 L12 21 M9 12 L16 6 L18.5 9 L11 13 Z M19 4 h.01 M21 7 h.01 M20 10 h.01 M17 3 h.01',
  ticket: 'M3 8 a2 2 0 0 0 2 -2 H19 a2 2 0 0 0 2 2 V10 a2 2 0 0 0 0 4 V16 a2 2 0 0 0 -2 2 H5 a2 2 0 0 0 -2 -2 V14 a2 2 0 0 0 0 -4 Z M14 6 V18',
  kiosk: 'M3 10 L5 5 H19 L21 10 Z M3 10 q2.25 2 4.5 0 q2.25 2 4.5 0 q2.25 2 4.5 0 q2.25 2 4.5 0 M5 12 V20 H19 V12 M9 20 V15 H15 V20',
  marketing: 'M3 10 V14 H6 L13 18 V6 L6 10 Z M16 9 a4 4 0 0 1 0 6 M18.5 6.5 a7.5 7.5 0 0 1 0 11 M7 14 L8.5 20 H11 L9.8 15',
  parking: 'M5 3 H19 a2 2 0 0 1 2 2 V19 a2 2 0 0 1 -2 2 H5 a2 2 0 0 1 -2 -2 V5 a2 2 0 0 1 2 -2 Z M9.5 17 V7 H13 a3 3 0 0 1 0 6 H9.5',
  coins: 'M12 4 c4.4 0 8 1.3 8 3 s-3.6 3 -8 3 s-8 -1.3 -8 -3 s3.6 -3 8 -3 Z M4 7 V12 c0 1.7 3.6 3 8 3 s8 -1.3 8 -3 V7 M4 12 V17 c0 1.7 3.6 3 8 3 s8 -1.3 8 -3 V12',
  trend: 'M3 17 L9 11 L13 15 L21 7 M15 7 H21 V13',
  users: 'M9 11 a4 4 0 1 0 0 -8 a4 4 0 0 0 0 8 Z M2 21 c0 -4 3 -7 7 -7 s7 3 7 7 M16 3.5 a4 4 0 0 1 0 7.5 M18 14.5 c2.4 1 4 3.4 4 6.5',
  gauge: 'M4 17 a8 8 0 1 1 16 0 M12 17 L16 10 M12 17 h.01 M7 17 H4 M20 17 H17',
  snow: 'M12 2 V22 M3.3 7 L20.7 17 M3.3 17 L20.7 7 M9.5 3.5 L12 6 L14.5 3.5 M9.5 20.5 L12 18 L14.5 20.5',
  star: 'M12 3 L14.7 8.6 L20.8 9.4 L16.4 13.6 L17.5 19.7 L12 16.8 L6.5 19.7 L7.6 13.6 L3.2 9.4 L9.3 8.6 Z',
  mountain: 'M2 20 L9 7 L13 14 L16 10 L22 20 Z M7.2 10.4 L9 12 L10.6 10',
  build: 'M3 21 H21 M5 21 V10 L12 4 L19 10 V21 M9 21 V14 H15 V21',
  finance: 'M4 20 V4 M4 20 H20 M8 16 V12 M12 16 V8 M16 16 V11',
  settings: 'M4 6 H14 M18 6 H20 M4 12 H8 M12 12 H20 M4 18 H12 M16 18 H20 M16 4 V8 M10 10 V14 M14 16 V20',
  lock: 'M6 11 H18 V21 H6 Z M8.5 11 V7.5 a3.5 3.5 0 0 1 7 0 V11',
  check: 'M4 12.5 L9.5 18 L20 6',
  close: 'M5 5 L19 19 M19 5 L5 19',
  up: 'M12 19 V5 M6 11 L12 5 L18 11',
  camera: 'M4 8 V4 H8 M16 4 H20 V8 M20 16 V20 H16 M8 20 H4 V16 M12 9 a3 3 0 1 0 0 6 a3 3 0 0 0 0 -6',
  clock: 'M12 21 a9 9 0 1 0 0 -18 a9 9 0 0 0 0 18 Z M12 7 V12 L15.5 14',
  save: 'M5 3 H16 L21 8 V21 H5 Z M8 3 V8 H15 V3 M8 21 V14 H16 V21',
  upload: 'M12 16 V4 M7 9 L12 4 L17 9 M4 16 V20 H20 V16',
  download: 'M12 4 V16 M7 11 L12 16 L17 11 M4 16 V20 H20 V16',
  reset: 'M4 4 V9 H9 M4.6 9 A8 8 0 1 1 4 13',
  warning: 'M12 3 L22 20 H2 Z M12 10 V14 M12 17 h.01',
  info: 'M12 21 a9 9 0 1 0 0 -18 a9 9 0 0 0 0 18 Z M12 11 V16 M12 8 h.01',
  chairlift: 'M2 4 L22 2 M12 3 V9 M7 9 H17 M7 9 V15 H17 V9 M7 13 H17 M9 15 V18 M15 15 V18 M5 21 H19',
  piste: 'M5 3 C12 6 6 11 12 14 S 10 20 19 21 M8 4 l-2 -1 M16 20 l2 1 M14 8 h.01 M10 17 h.01',
  sun: 'M12 16 a4 4 0 1 0 0 -8 a4 4 0 0 0 0 8 Z M12 2 V4 M12 20 V22 M4.9 4.9 L6.3 6.3 M17.7 17.7 L19.1 19.1 M2 12 H4 M20 12 H22 M4.9 19.1 L6.3 17.7 M17.7 6.3 L19.1 4.9',
  moon: 'M20 14.5 A8.5 8.5 0 1 1 9.5 4 A7 7 0 0 0 20 14.5 Z',
  view: 'M2 18 L8 9 L12 14 L15 10 L22 18 Z M4 21 H20',
  bolt: 'M13 2 L4 14 H11 L10 22 L20 9 H13 Z',
  crane: 'M5 21 V4 M3 21 H9 M5 4 H21 M5 8 L9 4 M17 4 V9 M15.5 9 H18.5 V12 H15.5 Z M5 12 L9 8 M5 16 L9 12',
  restaurant: 'M7 3 V21 M4.5 3 V8 a2.5 2.5 0 0 0 5 0 V3 M17 21 V3 c-2.5 1 -3.5 4 -3.5 7 c0 2 1.2 3 3.5 3',
  hotel: 'M3 21 V5 H15 V21 M15 10 H21 V21 M2 21 H22 M6 8 h2 M10 8 h2 M6 12 h2 M10 12 h2 M6 16 h2 M10 16 h2 M18 13 v.01 M18 17 v.01',
  gondola: 'M2 4 L22 2 M12 3 V7 M7 7 H17 L16 18 H8 Z M7.6 11 H16.4 M12 11 V18',
  workshop: 'M14.5 4.5 a4 4 0 0 0 -5 5 L3.5 15.5 a2.1 2.1 0 0 0 3 3 L12.5 12.5 a4 4 0 0 0 5 -5 L15 10 L13 9 L12 7 Z',
  garage: 'M3 21 V9 L12 4 L21 9 V21 M6.5 21 V12 H17.5 V21 M6.5 15 H17.5 M6.5 18 H17.5',
  rental: 'M7 21 L17 3 M10 21 L20 3 M4 18 L9 19 M13 5 L18 6',
  school: 'M2 9 L12 4 L22 9 L12 14 Z M6 11 V16 c2 2 10 2 12 0 V11 M22 9 V15',
  shop: 'M4 8 H20 L19 21 H5 Z M8.5 8 V6 a3.5 3.5 0 0 1 7 0 V8',
  service: 'M2 16 V9 H13 L16 5 H19 L22 10 V16 Z M6 19 a2 2 0 1 0 0 -4 a2 2 0 0 0 0 4 M17 19 a2 2 0 1 0 0 -4 a2 2 0 0 0 0 4 M13 9 V16',
  snowmobile: 'M2 18 H20 L22 16 M4 18 L5 21 H19 M6 15 H16 L18 11 H13 L11 8 H8 L6 12 Z M12 11 h1',
  trail: 'M4 21 C8 18 6 14 10 12 S 14 6 19 4 M15 21 V15 L18 13 L21 15 V21 M4 7 L7 4 L10 7 M7 4 V10',
  bike: 'M6 18 a3.5 3.5 0 1 0 0 -7 a3.5 3.5 0 0 0 0 7 Z M18 18 a3.5 3.5 0 1 0 0 -7 a3.5 3.5 0 0 0 0 7 Z M6 14.5 L10 8 H16 L18 14.5 M10 8 L13 14.5 H6 M15 5 H17.5 L16 8',
  viewpoint: 'M2 20 L8 11 L11 15 L15 9 L22 20 M9 6 H15 V8 H9 Z M12 8 V11 M5 4 l1.5 1.5 M19 4 l-1.5 1.5',
  toboggan: 'M3 15 H17 a3 3 0 0 0 3 -3 M5 15 L4 19 H20 a2 2 0 0 0 2 -2 M9 15 V11 a2 2 0 0 1 4 0 V15 M11 7 a1.6 1.6 0 1 0 0 -3.2 a1.6 1.6 0 0 0 0 3.2',
  weather: 'M12 21 V11 M8 21 H16 M12 11 L17 6 M17 6 a1.8 1.8 0 1 0 0.01 0 M12 11 L6 8 M5 3 L5 13 M5 3 L9 5 L5 7',
  reservoir: 'M2 14 c2 -1.5 4 1.5 6 0 s4 1.5 6 0 s4 1.5 6 0 M2 18 c2 -1.5 4 1.5 6 0 s4 1.5 6 0 s4 1.5 6 0 M5 11 L9 4 L13 10 L16 6 L20 11',
  wind: 'M3 8 H15 a3 3 0 1 0 -3 -3 M3 12 H19 a3 3 0 1 1 -3 3 M3 16 H10',
  avalanche: 'M2 21 L10 6 L14 12 L16 9 L22 21 Z M7 15 h.01 M11 17 h.01 M14 15 h.01 M9 12 l-1 2 M17 16 h.01',
  rescue: 'M12 21 a9 9 0 1 0 0 -18 a9 9 0 0 0 0 18 Z M12 7.5 V16.5 M7.5 12 H16.5',
  cloud: 'M7 18 H17 a4 4 0 0 0 0 -8 a5.5 5.5 0 0 0 -10.6 1.5 A3.3 3.3 0 0 0 7 18 Z',
  fog: 'M3 8 H21 M5 12 H19 M3 16 H21 M7 20 H17',
  rain: 'M7 14 H17 a3.5 3.5 0 0 0 0 -7 a5 5 0 0 0 -9.6 1.3 A2.9 2.9 0 0 0 7 14 Z M8 17 L7 20 M12 17 L11 20 M16 17 L15 20',
  storm: 'M7 14 H17 a3.5 3.5 0 0 0 0 -7 a5 5 0 0 0 -9.6 1.3 A2.9 2.9 0 0 0 7 14 Z M12 14 L10 18 H14 L12 22',
  calendar: 'M4 6 H20 V21 H4 Z M4 10 H20 M8 3 V7 M16 3 V7 M8 14 h.01 M12 14 h.01 M16 14 h.01 M8 17 h.01 M12 17 h.01',
  event: 'M5 21 V4 M5 4 H17 L15 7.5 L17 11 H5 M12 15 l1.2 2.4 L16 18 l-2 1.8 0.5 2.7 -2.5 -1.3 -2.5 1.3 0.5 -2.7 -2 -1.8 2.8 -0.6 Z',
  thermo: 'M10 14 V5 a2 2 0 0 1 4 0 V14 a4 4 0 1 1 -4 0 Z M12 11 V17',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className, style, strokeWidth = 1.8 }: { name: string; size?: number; className?: string; style?: CSSProperties; strokeWidth?: number }) {
  const d = PATHS[name] ?? PATHS.info;
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

/** ALPINE EMPIRE emblem: stylised peak with gold sun and crest frame. */
export function Emblem({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 3 L58 14 V34 C58 48 46 58 32 61 C18 58 6 48 6 34 V14 Z" fill="#0f2341" stroke="#d6ae5b" strokeWidth="2.4" />
      <circle cx="42" cy="22" r="5" fill="#d6ae5b" />
      <path d="M10 46 L25 24 L32 34 L38 27 L54 46 Z" fill="#e9f2fa" />
      <path d="M25 24 L29.5 30.5 L26.5 29 L23 32 L21 30 Z M38 27 L41.5 31.5 L38.5 30.5 L35.5 32.5 Z" fill="#9fd6f5" />
      <path d="M10 46 L54 46 C50 52 42 56.5 32 58.5 C22 56.5 14 52 10 46 Z" fill="#17325c" />
    </svg>
  );
}
