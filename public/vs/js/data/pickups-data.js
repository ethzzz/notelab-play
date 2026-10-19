/**
 * 拾取物数值表（新增掉落类型，独立于宝石/金币/宝箱）
 * ------------------------------------------------------------------
 * 掉落：敌人死亡时按 DROP_RULE 掷一次，再按 weights 选具体种类；
 *       精英与 BOSS 掉率大幅提高（BOSS 必掉），保证每局都能见到。
 * 效果统一在 js/pickups.js 内结算：
 *   magnet 磁球 —— g.magnetT = dur，期间全屏宝石自动吸附（复用既有 homing 通道）
 *   bomb   炸弹 —— 对全屏（视野内）所有敌人走 damageEnemy 造成 flat 伤害 + 震屏
 */
export const PICKUPS = {
  magnet: {
    id: 'magnet', name: '磁球', icon: '🧲', kind: 'magnet',
    dur: 10, dmg: 0,
    desc: '10 秒内吸取全屏经验宝石',
    banner: '🧲 磁球！全屏宝石吸附 10 秒',
    color: '#ff5c8a',
  },
  bomb: {
    id: 'bomb', name: '炸弹', icon: '💣', kind: 'bomb',
    dur: 0, dmg: 40, shake: 15, radius: 0,
    desc: '立刻对全屏敌人造成 40 点伤害并震屏',
    banner: '💣 炸弹！全屏 40 伤害',
    color: '#ffb74d',
  },
};

export const PICKUP_IDS = Object.keys(PICKUPS);

/** 掉落规则：普通怪 / 精英 / BOSS 的拾取物掉率与种类权重 */
export const DROP_RULE = {
  normal: 0.0040,          // 普通敌人：0.40%
  elite: 0.16,             // 精英：16%
  boss: 1,                 // BOSS：必掉（额外再掉一枚磁球）
  bossExtra: 'magnet',
  weights: { magnet: 0.58, bomb: 0.42 },
  magnetRadius: 132,       // 拾取判定：玩家半径 + 该值
};

/** 按权重随机一种拾取物 id（权重表全部为 0 时回退第一个） */
export function rollPickup(rule) {
  const w = (rule || DROP_RULE).weights || DROP_RULE.weights;
  let total = 0;
  for (const k in w) total += w[k];
  if (total <= 0) return PICKUP_IDS[0];
  let r = Math.random() * total;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return PICKUP_IDS[0];
}
