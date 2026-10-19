/**
 * 敌人数值表（4 种基础 + 3 种第三轮新增 + 精英规则 + 3 个 BOSS）
 * hp 基础血量 / speed px/s / dmg 接触伤害 / r 碰撞半径 / xp 经验 / coinRate 掉金币率
 * dropRate 掉宝箱率 / wobble 移动摆动幅度 / shape 程序化绘制形状
 * ai       专属 AI：chase(默认追击) | spitter(保持距离吐毒) | charger(蓄力冲锋) | bossSummon/bossCharge(BOSS)
 * spit     吐毒者参数：every 射击间隔 / charge 蓄力 s / dmg 毒弹直击伤害 / speed 弹速 /
 *          keepMin~keepMax 与玩家保持的距离带 / pool 落地毒圈 { r, life, dmg, tick }
 * charge   冲锋者参数：range 触发距离 / windup 蓄力 s（闪白+预警线）/ speedMul 冲锋速度倍率 /
 *          dur 冲锋时长 / dist 冲锋距离上限 / stun 冲毕硬直 s / every 两次冲锋最小间隔
 * split    分裂虫参数：count 分裂数量 / gen 允许分裂的最大代次 / hpFrac 子代血量占母体上限比例 /
 *          sizeMul 子代体型 / spread 分裂散开距离
 */
export const ENEMIES = {
  /* 蝙蝠：快速、低血、成群、走位飘忽 */
  bat: {
    id: 'bat', name: '蝙蝠', hp: 7, speed: 112, dmg: 6, r: 10, xp: 1,
    coinRate: 0.05, dropRate: 0.006, wobble: 0.34, shape: 'wing',
    color: '#9575cd', color2: '#5e35b1', eye: '#fff176',
  },
  /* 僵尸：慢速、中血、成群压迫 */
  zombie: {
    id: 'zombie', name: '僵尸', hp: 18, speed: 54, dmg: 10, r: 13, xp: 3,
    coinRate: 0.07, dropRate: 0.007, wobble: 0.06, shape: 'round',
    color: '#6d9c5a', color2: '#3f6b32', eye: '#ffeb3b',
  },
  /* 骷髅：中速、中血、掉落率高 */
  skeleton: {
    id: 'skeleton', name: '骷髅', hp: 14, speed: 82, dmg: 8, r: 12, xp: 3,
    coinRate: 0.10, dropRate: 0.020, wobble: 0.1, shape: 'skull',
    color: '#eceff1', color2: '#90a4ae', eye: '#263238',
  },
  /* 幽灵：缓慢追踪、高血、半透明 */
  ghost: {
    id: 'ghost', name: '幽灵', hp: 56, speed: 46, dmg: 14, r: 15, xp: 6,
    coinRate: 0.13, dropRate: 0.026, wobble: 0.16, shape: 'ghost', alpha: 0.78,
    color: '#80deea', color2: '#4dd0e1', eye: '#0d47a1',
  },

  /* ---------- 第三轮新增 1：吐毒者（3:00 起登场）保持 180~260px 距离，蓄力后吐毒弹留毒圈 ---------- */
  spitter: {
    id: 'spitter', name: '吐毒者', hp: 34, speed: 66, dmg: 10, r: 13, xp: 5,
    coinRate: 0.09, dropRate: 0.016, wobble: 0.08, shape: 'hood', ai: 'spitter',
    color: '#9ccc65', color2: '#4e6b28', eye: '#ffeb3b',
    spit: {
      every: 4.0, charge: 0.8, dmg: 8, speed: 235, keepMin: 180, keepMax: 260,
      pool: { r: 28, life: 2.0, dmg: 3, tick: 1.0, color: '#9ccc65' },
    },
  },
  /* ---------- 第三轮新增 2：冲锋者（4:00 起登场）220px 内蓄力 0.6s 后 2.2× 直线冲锋，冲毕硬直 ---------- */
  charger: {
    id: 'charger', name: '冲锋者', hp: 46, speed: 92, dmg: 13, r: 14, xp: 6,
    coinRate: 0.10, dropRate: 0.018, wobble: 0.04, shape: 'brute', ai: 'charger',
    color: '#ef5350', color2: '#8e2a26', eye: '#fff176',
    charge: { range: 220, windup: 0.6, speedMul: 2.2, dur: 0.90, dist: 340, stun: 0.8, every: 2.2 },
  },
  /* ---------- 第三轮新增 3：分裂虫（5:00 起登场）死亡分裂 2 只半血小虫（小虫不再分裂） ---------- */
  splitter: {
    id: 'splitter', name: '分裂虫', hp: 26, speed: 88, dmg: 9, r: 12, xp: 4,
    coinRate: 0.07, dropRate: 0.012, wobble: 0.22, shape: 'bug', ai: 'chase',
    color: '#ab47bc', color2: '#5e2570', eye: '#69f0ae',
    split: { count: 2, gen: 1, hpFrac: 0.5, sizeMul: 0.62, spread: 24 },
  },

  /* ---------- BOSS 1：骷髅王（5:00）召唤骷髅 + 骨矛弹幕 ---------- */
  skeletonKing: {
    id: 'skeletonKing', name: '骷髅王', hp: 1400, speed: 62, dmg: 22, r: 40, xp: 60,
    coinRate: 1, dropRate: 0, wobble: 0, shape: 'king', boss: true, ai: 'bossSummon',
    color: '#f5f5f5', color2: '#b0bec5', eye: '#ff1744',
    abilities: [
      { type: 'summon', every: 5.5, count: 5, enemy: 'skeleton' },
      { type: 'radial', every: 3.6, count: 10, speed: 190, dmg: 12 },
    ],
    chests: 2,
  },
  /* ---------- BOSS 2：巨型蝙蝠（9:00）俯冲 + 群蝠 ---------- */
  giantBat: {
    id: 'giantBat', name: '巨型蝙蝠', hp: 2600, speed: 98, dmg: 28, r: 46, xp: 95,
    coinRate: 1, dropRate: 0, wobble: 0.12, shape: 'bigwing', boss: true, ai: 'bossCharge',
    color: '#7e57c2', color2: '#4527a0', eye: '#ff1744',
    abilities: [
      { type: 'charge', every: 5.0, speedMul: 2.5, dur: 0.75 },
      { type: 'summon', every: 8.0, count: 6, enemy: 'bat' },
    ],
    chests: 3,
  },
  /* ---------- BOSS 3：死灵法师（6:30 中场，与 5:00 / 9:00 双 BOSS 错峰）
   *  环身骨弹轮射（spiral：每次投射相位递进）+ 周期召唤 4 骷髅 + 低血传送脱离近战（blink） ---------- */
  necromancer: {
    id: 'necromancer', name: '死灵法师', hp: 1900, speed: 70, dmg: 24, r: 38, xp: 78,
    coinRate: 1, dropRate: 0, wobble: 0.06, shape: 'necro', boss: true, ai: 'bossSummon',
    color: '#b388ff', color2: '#4a148c', eye: '#00e5ff',
    abilities: [
      { type: 'spiral', every: 3.0, count: 8, speed: 200, dmg: 10, phase: 0.42 },
      { type: 'summon', every: 7.0, count: 4, enemy: 'skeleton' },
      { type: 'blink', every: 4.0, hpBelow: 0.45, range: 175, dist: 380 },
    ],
    chests: 2,
  },
};

/** 精英规则：基础敌人放大版（体型×1.6、血×8、闪红光），必掉宝箱 */
export const ELITE_RULE = {
  sizeMul: 1.6, hpMul: 8, dmgMul: 1.5, speedMul: 1.06, xpMul: 6,
  alwaysChest: true, glow: '#ff3b30',
};

