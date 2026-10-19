/**
 * localStorage 存档模块
 * 结构：{ coins, meta:{atk,hp,spd,revive}, stats:{runs,wins,bestTime,totalKills} }
 */
const KEY = 'vs-h5-save-v1';

export const DEFAULT_SAVE = {
  coins: 0,
  meta: { atk: 0, hp: 0, spd: 0, revive: 0 },
  stats: { runs: 0, wins: 0, bestTime: 0, totalKills: 0 },
};

/** 深合并默认值，防止旧存档缺字段 */
function merge(def, val) {
  const out = Array.isArray(def) ? def.slice() : Object.assign({}, def);
  if (val && typeof val === 'object') {
    for (const k of Object.keys(out)) {
      if (val[k] === undefined) continue;
      out[k] = (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k]))
        ? merge(def[k], val[k]) : val[k];
    }
  }
  return out;
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return merge(DEFAULT_SAVE, {});
    return merge(DEFAULT_SAVE, JSON.parse(raw));
  } catch (e) {
    console.warn('[save] 读取失败，使用默认存档', e);
    return merge(DEFAULT_SAVE, {});
  }
}

export function writeSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; }
  catch (e) { console.warn('[save] 写入失败', e); return false; }
}

