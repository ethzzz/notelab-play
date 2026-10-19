/**
 * 偏好存档（第三轮新增，独立键名）
 * ------------------------------------------------------------------
 * 红线：既有 localStorage 键（vs-h5-save-v1 等）结构只增不改；
 *       难度选择与静音开关写入**新键** vs-h5-prefs-v1，旧存档进入新版不受影响。
 */
import { DIFFICULTIES } from './data/difficulty-data.js';

const KEY = 'vs-h5-prefs-v1';

export const DEFAULT_PREFS = {
  difficulty: 'normal',     // 上次选择的难度
  muted: false,             // 音效静音开关
};

/** 读取偏好（缺键 / 解析失败 / 非法难度 id 全部安全回退） */
export function loadPrefs() {
  const out = Object.assign({}, DEFAULT_PREFS);
  try {
    if (typeof localStorage === 'undefined') return out;
    const raw = localStorage.getItem(KEY);
    if (!raw) return out;
    const v = JSON.parse(raw);
    if (v && typeof v === 'object') {
      if (typeof v.muted === 'boolean') out.muted = v.muted;
      if (typeof v.difficulty === 'string' && DIFFICULTIES[v.difficulty]) out.difficulty = v.difficulty;
    }
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('[prefs] 读取失败，使用默认偏好', e);
  }
  return out;
}

export function writePrefs(p) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch (e) {
    if (typeof console !== 'undefined') console.warn('[prefs] 写入失败', e);
    return false;
  }
}

export const PREFS_KEY = KEY;
