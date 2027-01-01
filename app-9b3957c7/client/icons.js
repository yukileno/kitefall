// 画面の記号。すべてこの作品用に描いたもの（ひし形が共通の印）
const svg = (d, extra = '') => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" ${extra}>${d}</svg>`;
export const ICONS = {
  nagi: svg('<path d="M24 5 39 21 24 43 9 21Z"/><path d="M24 5v38M9 21h30"/><path d="M24 43c4 2 4 4 8 3" stroke-width="2.4"/>'),
  gantetsu: svg('<path d="M10 8h28v18c0 8-6 13-14 16-8-3-14-8-14-16Z"/><path d="M10 20h28M24 8v34"/>'),
  hibari: svg('<path d="M5 28c10-2 14-8 19-18 2 8 8 12 19 12-8 3-12 7-15 16-4-6-11-9-23-10Z"/>'),
  nagi_t: svg('<path d="M17 20h14l3 7-10 7-10-7Z"/><path d="M17 20 9 13M31 20l8-7M4 13h10M34 13h10"/><circle cx="24" cy="27" r="3" fill="currentColor"/><path d="M14 40c6 4 14 4 20 0"/>'),
  nagi_u: svg('<path d="M27 4 11 27h11l-3 17 18-25H25Z"/><path d="M4 14h8M3 22h5M5 35h9"/>'),
  gantetsu_t: svg('<path d="M8 12h32v24H8Z"/><path d="M8 24h32M19 12v24M30 12v24"/><path d="M14 36v6M34 36v6"/>'),
  gantetsu_u: svg('<circle cx="24" cy="24" r="6"/><path d="M24 4v9M24 35v9M4 24h9M35 24h9M10 10l6 6M32 32l6 6M38 10l-6 6M10 38l6-6"/>'),
  hibari_t: svg('<path d="M8 12l14 12L8 36M24 12l14 12-14 12"/>'),
  hibari_u: svg('<path d="M24 42V12M13 22 24 10l11 12"/><path d="M10 42c4-4 24-4 28 0" />'),
  cell: svg('<path d="M24 7 37 24 24 41 11 24Z"/>'), battery: svg('<path d="M24 4 40 24 24 44 8 24Z"/><path d="M24 14 32 24 24 34 16 24Z" fill="currentColor"/>'),
  spray: svg('<path d="M17 18h14v24H17ZM20 18v-7h8v7M28 8h8"/>'), kit: svg('<path d="M7 15h34v25H7ZM17 15v-6h14v6M24 21v13M17.500 27.500h13"/>'),
  light: svg('<path d="M20 40V20c0-6 2-9 4-12 2 3 4 6 4 12v20Z"/>'), heavy: svg('<path d="M17 42V20c0-7 3-11 7-15 4 4 7 8 7 15v22ZM17 34h14"/>'), shell: svg('<path d="M15 8h18v32H15ZM15 32h18"/>'),
  shield: svg('<path d="M24 5 38 12v13c0 9-6 14-14 18-8-4-14-9-14-18V12Z"/>'), gun: svg('<path d="M5 18h36v7H26l-3 6h-6l1-6H5Z"/>'),
  ping: svg('<path d="M24 6 36 20 24 42 12 20Z" fill="currentColor"/>'), enemy: svg('<path d="M24 6 42 38H6Z"/><path d="M24 18v9M24 32v.5"/>'), down: svg('<path d="M24 8v24M14 24l10 10 10-10"/>'), dead: svg('<path d="M12 12 36 36M36 12 12 36"/>'), zip: svg('<path d="M4 12 44 22M24 17v12M18 29h12"/>'), hand: svg('<path d="M12 26l8 12h14V22l-6-3V9h-5v14"/>'),
  squad: svg('<circle cx="24" cy="15" r="7"/><path d="M10 41c1-10 7-14 14-14s13 4 14 14"/>'), kill: svg('<circle cx="24" cy="24" r="13"/><path d="M24 4v12M24 32v12M4 24h12M32 24h12"/>'), clock: svg('<circle cx="24" cy="24" r="17"/><path d="M24 14v11l8 5"/>'),
};
