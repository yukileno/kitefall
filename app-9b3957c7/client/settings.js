const KEY = 'kitefall.settings', BEST = 'kitefall.best';
export const DEFAULTS = { sens: 2.2, adsSens: 1, fov: 92, volume: 0.8, music: 0.5, quality: 'auto', flashes: 1, shake: 1, difficulty: 1, hero: 'hibari', autoSprint: true, adsToggle: false, crouchToggle: false, invertY: false, showFps: false, fullscreen: true, dev: 'auto', padSens: 5, keySens: 1, touchSens: 5, assist: 2, autoFire: true, autoPad: false, autoMouse: false, btn: 1, tracer: 'ammo', v: 2 };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) ?? {}; } catch { return {}; } };
export function loadSettings() { const old = read(KEY); if ((old.v ?? 1) < 2) { delete old.fullscreen; old.v = 2; } /* 版2: 全画面を「する」が初めの設定 */ const s = { ...DEFAULTS, ...old }; if (read(KEY).shake === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) { s.shake = 0.3; s.flashes = 0.4; } return s; }
export const saveSettings = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない設定のブラウザ */ } };
export const loadBest = () => read(BEST);
export const saveBest = (b) => { try { localStorage.setItem(BEST, JSON.stringify(b)); } catch { /* 同上 */ } };
