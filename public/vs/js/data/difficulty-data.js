/**
 * 难度分档（第三轮新增）
 * ------------------------------------------------------------------
 * hp       敌人血量倍率（作用于 spawnEnemy 的每一次生成：波次/事件/召唤/分裂统一生效）
 * density  刷怪密度倍率（作用于 waves.js 的每秒生成累加器）
 * coin     金币倍率（作用于 spawnCoin 的掉落面额；宝箱固定奖励不变）
 * 三档均不改动任何既有敌人/波次的基础数值，只做整体缩放。
 */
export const DIFFICULTIES = {
  normal: {
    id: 'normal', name: '普通', icon: '🌙', order: 0,
    hp: 1.0, density: 1.00, coin: 1.0,
    color: '#8fe3d4', border: '#3aa796',
    desc: '标准暗夜节奏',
    detail: '敌 HP ×1.0 · 密度 ×1.00 · 金币 ×1.0',
  },
  hard: {
    id: 'hard', name: '困难', icon: '🔥', order: 1,
    hp: 1.4, density: 1.15, coin: 1.2,
    color: '#ffd54f', border: '#d8a93c',
    desc: '更耐打、更密集',
    detail: '敌 HP ×1.4 · 密度 ×1.15 · 金币 ×1.2',
  },
  hell: {
    id: 'hell', name: '地狱', icon: '💀', order: 2,
    hp: 1.9, density: 1.35, coin: 1.5,
    color: '#ff5252', border: '#c05050',
    desc: '极限压力，高回报',
    detail: '敌 HP ×1.9 · 密度 ×1.35 · 金币 ×1.5',
  },
};

export const DIFFICULTY_IDS = ['normal', 'hard', 'hell'];

export function difficultyOf(id) {
  return DIFFICULTIES[id] || DIFFICULTIES.normal;
}
