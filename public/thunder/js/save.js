/**
 * 存档 / 偏好（localStorage 封装）
 * ------------------------------------------------------------------
 * 红线5：键统一 thunder- 前缀。
 * 红线4：无 localStorage（node 无头 / 隐私模式 / file:// 受限）→ 内存回退，绝不抛错。
 */
import { LS } from './config.js';

const mem = Object.create(null);
let backend = 'memory';
try {
  if (typeof localStorage !== 'undefined' && localStorage) {
    localStorage.setItem(LS.prefix + 'probe', '1');
    localStorage.removeItem(LS.prefix + 'probe');
    backend = 'localStorage';
  }
} catch (e) { backend = 'memory'; }

export function storageBackend() { return backend; }

export function readJSON(key, fallback) {
  let raw = null;
  try {
    raw = backend === 'localStorage' ? localStorage.getItem(key) : (key in mem ? mem[key] : null);
  } catch (e) { raw = null; }
  if (raw == null) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

export function writeJSON(key, value) {
  let raw;
  try { raw = JSON.stringify(value); } catch (e) { return false; }
  try {
    if (backend === 'localStorage') localStorage.setItem(key, raw);
    else mem[key] = raw;
    return true;
  } catch (e) { return false; }
}

/** 偏好：音量 / 自动射击 / BGM（默认值即“自动射击开”） */
export function defaultPrefs() {
  return { volume: 0.6, bgm: 0.35, muted: false, autoFire: true, lastShip: 'falcon' };
}

export function loadPrefs() {
  const p = defaultPrefs();
  const s = readJSON(LS.prefs, null);
  if (s && typeof s === 'object') {
    if (typeof s.volume === 'number') p.volume = Math.max(0, Math.min(1, s.volume));
    if (typeof s.bgm === 'number') p.bgm = Math.max(0, Math.min(1, s.bgm));
    if (typeof s.muted === 'boolean') p.muted = s.muted;
    if (typeof s.autoFire === 'boolean') p.autoFire = s.autoFire;
    if (typeof s.lastShip === 'string') p.lastShip = s.lastShip;
  }
  return p;
}

export function writePrefs(p) { return writeJSON(LS.prefs, p); }

/** 各机体最高分：{ falcon: 12345, bastion: 0, phantom: 0 } */
export function loadHiscores() {
  const h = { falcon: 0, bastion: 0, phantom: 0 };
  const s = readJSON(LS.hiscore, null);
  if (s && typeof s === 'object') for (const k in h) if (typeof s[k] === 'number') h[k] = s[k] | 0;
  return h;
}

export function saveHiscore(shipId, score) {
  const h = loadHiscores();
  if (!(shipId in h)) return false;
  if (score <= h[shipId]) return false;
  h[shipId] = score | 0;
  writeJSON(LS.hiscore, h);
  return true;
}

/** 关卡解锁进度：{ unlocked: 1..3, cleared: {1:true,...} } */
export function loadProgress() {
  const p = { unlocked: 1, cleared: {} };
  const s = readJSON(LS.progress, null);
  if (s && typeof s === 'object') {
    if (typeof s.unlocked === 'number') p.unlocked = Math.max(1, Math.min(3, s.unlocked | 0));
    if (s.cleared && typeof s.cleared === 'object') p.cleared = s.cleared;
  }
  return p;
}

export function unlockStage(n) {
  const p = loadProgress();
  let changed = false;
  if (n > p.unlocked) { p.unlocked = Math.min(3, n); changed = true; }
  if (changed) writeJSON(LS.progress, p);
  return p;
}

export function markCleared(stageId) {
  const p = loadProgress();
  p.cleared[String(stageId)] = true;
  if (stageId + 1 > p.unlocked) p.unlocked = Math.min(3, stageId + 1);
  writeJSON(LS.progress, p);
  return p;
}

/** 累计统计（自测/结算展示用） */
export function loadStats() {
  return readJSON(LS.stats, { runs: 0, kills: 0, bombs: 0, bestCombo: 0, playTime: 0 });
}

export function writeStats(s) { return writeJSON(LS.stats, s); }
