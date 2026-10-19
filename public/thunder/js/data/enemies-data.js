/**
 * 敌机数据：3 基础型（直线下压 / 正弦摆动 / 瞄准射击）+ 精英，三关换皮增强
 * ------------------------------------------------------------------
 * 数据驱动：BASE 定义行为与数值骨架，per-stage 通过 skin/stat 缩放生成 18 个具体敌型，
 * stages/stageN.js 的时间轴只用 id 引用（换关=换皮+换数值，不改逻辑代码）。
 * 开火 pattern 由 bullets.js 的模式库解释：aim(瞄准单发) / spread(扇形) / ring(环弹) / spiral(螺旋)。
 */

/** 每关数值缩放（血量 / 速度 / 分数 / 弹速） */
const STAGE_SCALE = {
  1: { hp: 1.00, spd: 1.00, score: 1.0, bs: 1.00, drop: 1.00 },
  2: { hp: 1.70, spd: 1.10, score: 1.6, bs: 1.12, drop: 1.05 },
  3: { hp: 2.50, spd: 1.20, score: 2.4, bs: 1.24, drop: 1.12 },
};

/** 每关换皮（形状 + 主色 + 辅色 + 尺寸倍率） */
const STAGE_SKIN = {
  1: {
    swarm:  { shape: 'dart',  color: '#ffa726', color2: '#ffe0b2', size: 0.85 },
    grunt:  { shape: 'dart',  color: '#ff7043', color2: '#ffccbc', size: 1.00 },
    sine:   { shape: 'wing',  color: '#26c6da', color2: '#b2ebf2', size: 1.00 },
    aim:    { shape: 'pod',   color: '#ab47bc', color2: '#e1bee7', size: 1.00 },
    dive:   { shape: 'blade', color: '#ffee58', color2: '#fff9c4', size: 0.92 },
    gun:    { shape: 'turret', color: '#8d6e63', color2: '#d7ccc8', size: 1.05 },
    elite:  { shape: 'core',  color: '#ff1744', color2: '#ff8a80', size: 1.00 },
  },
  2: {
    swarm:  { shape: 'dart',  color: '#9575cd', color2: '#d1c4e9', size: 0.90 },
    grunt:  { shape: 'dart',  color: '#7e57c2', color2: '#d1c4e9', size: 1.06 },
    sine:   { shape: 'wing',  color: '#26a69a', color2: '#b2dfdb', size: 1.08 },
    aim:    { shape: 'pod',   color: '#ec407a', color2: '#f8bbd0', size: 1.06 },
    dive:   { shape: 'blade', color: '#66bb6a', color2: '#c8e6c9', size: 0.98 },
    gun:    { shape: 'turret', color: '#5c6bc0', color2: '#c5cae9', size: 1.10 },
    elite:  { shape: 'core',  color: '#ff6d00', color2: '#ffab40', size: 1.06 },
  },
  3: {
    swarm:  { shape: 'dart',  color: '#ff7043', color2: '#ffccbc', size: 0.95 },
    grunt:  { shape: 'dart',  color: '#ef5350', color2: '#ffcdd2', size: 1.12 },
    sine:   { shape: 'wing',  color: '#42a5f5', color2: '#bbdefb', size: 1.14 },
    aim:    { shape: 'pod',   color: '#d500f9', color2: '#ea80fc', size: 1.12 },
    dive:   { shape: 'blade', color: '#ffd600', color2: '#ffff8d', size: 1.04 },
    gun:    { shape: 'turret', color: '#78909c', color2: '#cfd8dc', size: 1.16 },
    elite:  { shape: 'core',  color: '#ff1744', color2: '#ff5252', size: 1.12 },
  },
};

/** 行为骨架：数值为第 1 关基准 */
const BASE = [
  {
    arch: 'grunt', name: '突击艇', behav: 'straight',
    hp: 2, speed: 158, r: 14, score: 100, drop: 0.085,
    move: { enter: 'top' }, fire: null,
  },
  {
    arch: 'dive', name: '俯冲刃', behav: 'straight',
    hp: 1, speed: 246, r: 12, score: 130, drop: 0.08,
    move: { enter: 'top', accel: 130 }, fire: null,
  },
  {
    arch: 'sine', name: '游荡者', behav: 'sine',
    hp: 3, speed: 122, r: 15, score: 160, drop: 0.095,
    move: { enter: 'top', amp: 74, freq: 2.1 }, fire: null,
  },
  {
    arch: 'aim', name: '狙击荚', behav: 'aimed',
    hp: 5, speed: 96, r: 16, score: 240, drop: 0.11,
    move: { enter: 'top', holdY: 190, holdTime: 5.2, drift: 34 },
    fire: { interval: 1.7, pattern: 'aim', count: 1, bs: 250, dmg: 1, delay: 0.9 },
  },
  {
    arch: 'gun', name: '炮台机', behav: 'aimed',
    hp: 8, speed: 72, r: 19, score: 320, drop: 0.12,
    move: { enter: 'top', holdY: 150, holdTime: 6.4, drift: 22 },
    fire: { interval: 2.3, pattern: 'spread', count: 3, spread: 0.42, bs: 215, dmg: 1, delay: 1.4 },
  },
  {
    // 蜂群艇：高速入场后在 y=118 悬停集结 ~5.5s 再撤离（不射击），
    // 用于「舰队集结」演出与同屏密度（阶段4 调优：第1关峰值 ≥50 敌）
    arch: 'swarm', name: '蜂群艇', behav: 'aimed',
    hp: 48, speed: 235, r: 12, score: 90, drop: 0.06,
    move: { enter: 'top', holdY: 118, holdTime: 14, drift: 26 }, fire: null,
  },
  {
    arch: 'elite', name: '精英哨卫', behav: 'elite', elite: true,
    hp: 46, speed: 58, r: 30, score: 1600, drop: 1.0, dropCount: 3,
    move: { enter: 'top', holdY: 165, holdTime: 999, drift: 46 },
    fire: { interval: 1.5, pattern: 'spread', count: 5, spread: 0.72, bs: 235, dmg: 1, delay: 1.2,
            extra: { interval: 3.4, pattern: 'ring', count: 14, bs: 165, dmg: 1 } },
  },
];

/** 生成三关全部敌型（模块加载期一次性构造，运行期只读） */
function build() {
  const out = {};
  const list = [];
  for (let stage = 1; stage <= 3; stage++) {
    const sc = STAGE_SCALE[stage];
    const skins = STAGE_SKIN[stage];
    for (let i = 0; i < BASE.length; i++) {
      const b = BASE[i];
      const skin = skins[b.arch];
      const id = 's' + stage + '_' + b.arch;
      const fire = b.fire ? Object.assign({}, b.fire, {
        bs: Math.round(b.fire.bs * sc.bs),
        extra: b.fire.extra ? Object.assign({}, b.fire.extra, { bs: Math.round(b.fire.extra.bs * sc.bs) }) : null,
      }) : null;
      const def = {
        id, arch: b.arch, name: b.name, stage, behav: b.behav,
        elite: !!b.elite,
        hp: Math.max(1, Math.round(b.hp * sc.hp)),
        speed: Math.round(b.speed * sc.spd),
        r: Math.round(b.r * skin.size),
        score: Math.round(b.score * sc.score),
        drop: Math.min(0.5, b.drop * sc.drop),
        dropCount: b.dropCount || 1,
        move: b.move ? Object.assign({}, b.move) : null,
        fire,
        shape: skin.shape, color: skin.color, color2: skin.color2,
        sizeMul: skin.size,
      };
      out[id] = def;
      list.push(def);
    }
  }
  return { map: out, list };
}

const built = build();

/** id → 敌型定义 */
export const ENEMIES = built.map;
export const ENEMY_LIST = built.list;

/** 按关卡 + 原型取 id（时间轴可用 'grunt' 这类简写，自动映射到当前关换皮） */
export function resolveEnemy(ref, stage) {
  if (!ref) return null;
  if (ENEMIES[ref]) return ENEMIES[ref];
  const id = 's' + stage + '_' + ref;
  return ENEMIES[id] || null;
}

/** 每关出场原型顺序（UI/调试展示用） */
export function stageArchetypes(stage) {
  const out = [];
  for (let i = 0; i < ENEMY_LIST.length; i++) {
    const e = ENEMY_LIST[i];
    if (e.stage === stage) out.push(e.id);
  }
  return out;
}
