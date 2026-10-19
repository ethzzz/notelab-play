/**
 * 道具数据（6 种）
 * ------------------------------------------------------------------
 * P(红) 主武器+1级 · S(蓝) 副武器强化 · B(黄) 保险+1 · ♥(绿) 命+1 ·
 * ◇(紫) 护盾+1 · ★(白) 分数（100/500/1000 三档）
 * 掉落：普通敌按敌型 8%~12% 单发判定，精英必掉（见 enemies-data.js drop 字段）。
 */
export const ITEMS = {
  P: { id: 'P', key: 'P', color: '#ff5252', glow: '#ff8a80', label: 'P', name: '主武器强化', desc: '主武器 +1 级（上限 5）', effect: 'weapon', score: 50, weight: 30 },
  S: { id: 'S', key: 'S', color: '#40c4ff', glow: '#80d8ff', label: 'S', name: '副武器强化', desc: '副武器提升一档（上限 3）', effect: 'sub', score: 50, weight: 18 },
  B: { id: 'B', key: 'B', color: '#ffd740', glow: '#ffe57f', label: 'B', name: '保险 +1', desc: '清屏大招 +1（上限 5）', effect: 'bomb', score: 50, weight: 14 },
  H: { id: 'H', key: 'H', color: '#69f0ae', glow: '#b9f6ca', label: '♥', name: '命 +1', desc: '残机 +1（上限 5）', effect: 'life', score: 100, weight: 9 },
  D: { id: 'D', key: 'D', color: '#e040fb', glow: '#ea80fc', label: '◇', name: '护盾 +1', desc: '抵挡一次伤害（上限 3）', effect: 'shield', score: 80, weight: 13 },
  STAR: { id: 'STAR', key: 'STAR', color: '#ffffff', glow: '#fffde7', label: '★', name: '分数', desc: '100 / 500 / 1000 三档', effect: 'score', score: 0, weight: 16 },
};

/** 掉落类型权重表（用于单次掉落判定后选类型） */
export const DROP_KEYS = ['P', 'S', 'B', 'H', 'D', 'STAR'];
export const DROP_WEIGHTS = [
  ITEMS.P.weight, ITEMS.S.weight, ITEMS.B.weight,
  ITEMS.H.weight, ITEMS.D.weight, ITEMS.STAR.weight,
];

/** ★ 三档分数：值 + 权重（高档低掉率） */
export const STAR_VALUES = [100, 500, 1000];
export const STAR_WEIGHTS = [62, 30, 8];

export function itemOf(id) { return ITEMS[id] || null; }
