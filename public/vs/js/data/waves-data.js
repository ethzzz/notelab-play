/**
 * 波次时间轴（一局 600 秒 = 10 分钟）
 * ------------------------------------------------------------------
 * WAVES : 按分钟的敌人组合 + 每秒生成数量（rate）+ 血量系数（hpMul）
 * EVENTS: 定点事件（精英 elite / BOSS boss / 成群 swarm）
 * 设计目标：前 3 分钟压力平缓可安心发育，5:00 首个 BOSS，9:00 终极 BOSS，10:00 胜利
 */
export const RUN_DURATION = 600;

export const WAVES = [
  { t: 0,   hpMul: 1.00, spawns: [{ id: 'zombie', rate: 0.62 }] },
  { t: 60,  hpMul: 1.15, spawns: [{ id: 'zombie', rate: 0.85 }, { id: 'bat', rate: 0.55 }] },
  { t: 120, hpMul: 1.35, spawns: [{ id: 'zombie', rate: 0.90 }, { id: 'bat', rate: 0.80 }, { id: 'skeleton', rate: 0.40 }] },
  { t: 180, hpMul: 1.60, spawns: [{ id: 'bat', rate: 1.35 }, { id: 'skeleton', rate: 0.80 }, { id: 'zombie', rate: 0.80 }] },
  { t: 240, hpMul: 1.90, spawns: [{ id: 'zombie', rate: 1.25 }, { id: 'skeleton', rate: 1.15 }, { id: 'ghost', rate: 0.32 }] },
  { t: 300, hpMul: 2.20, spawns: [{ id: 'bat', rate: 2.00 }, { id: 'skeleton', rate: 1.25 }, { id: 'ghost', rate: 0.48 }] },
  { t: 360, hpMul: 2.30, spawns: [{ id: 'skeleton', rate: 2.00 }, { id: 'zombie', rate: 1.70 }, { id: 'ghost', rate: 0.80 }] },
  { t: 420, hpMul: 2.60, spawns: [{ id: 'bat', rate: 3.40 }, { id: 'ghost', rate: 1.30 }, { id: 'skeleton', rate: 2.30 }] },
  { t: 480, hpMul: 2.95, spawns: [{ id: 'zombie', rate: 2.40 }, { id: 'bat', rate: 3.40 }, { id: 'skeleton', rate: 2.70 }, { id: 'ghost', rate: 1.60 }] },
  { t: 540, hpMul: 3.40, spawns: [{ id: 'bat', rate: 4.00 }, { id: 'ghost', rate: 1.90 }, { id: 'skeleton', rate: 3.10 }, { id: 'zombie', rate: 2.60 }] },
];

/** 定点事件时间轴 */
export const EVENTS = [
  { t: 180, type: 'elite', enemy: 'skeleton' },                 // 3:00 精英骷髅
  { t: 300, type: 'boss', enemy: 'skeletonKing' },              // 5:00 BOSS 骷髅王
  { t: 330, type: 'swarm', enemy: 'bat', count: 14 },           // 5:30 蝠群
  { t: 360, type: 'elite', enemy: 'zombie' },                   // 6:00 精英僵尸
  { t: 390, type: 'boss', enemy: 'necromancer' },               // 6:30 BOSS 死灵法师（第三轮，与 5:00/9:00 错峰）
  { t: 420, type: 'swarm', enemy: 'skeleton', count: 18 },      // 7:00 骷髅军团
  { t: 450, type: 'elite', enemy: 'ghost' },                    // 7:30 精英幽灵
  { t: 480, type: 'elite', enemy: 'bat' },                      // 8:00 精英蝙蝠
  { t: 510, type: 'swarm', enemy: 'bat', count: 22 },           // 8:30 蝠潮
  { t: 540, type: 'boss', enemy: 'giantBat' },                  // 9:00 BOSS 巨型蝙蝠
  { t: 495, type: 'swarm', enemy: 'ghost', count: 10 },            // 8:15 幽灵潮
  { t: 555, type: 'swarm', enemy: 'skeleton', count: 24 },         // 9:15 骷髅军团
  { t: 570, type: 'elite', enemy: 'skeleton' },                 // 9:30 精英骷髅
  { t: 580, type: 'elite', enemy: 'ghost' },                    // 9:40 精英幽灵
];


/**
 * 第三轮新增敌人的独立波次轨道（纯追加：既有 WAVES 各行一字未改）
 * ------------------------------------------------------------------
 * 与主波次同时生效：updateWaves 把当前 extra 段的 rate 并入总权重后统一掷怪，
 * 因此既有敌人的密度不变，新敌人在第 3 分钟后按下列节奏陆续登场。
 */
export const WAVES_EXTRA = [
  { t: 180, spawns: [{ id: 'spitter', rate: 0.09 }] },                                     // 3:00 吐毒者（试水）
  { t: 240, spawns: [{ id: 'spitter', rate: 0.12 }, { id: 'charger', rate: 0.10 }] },      // 4:00 + 冲锋者
  { t: 300, spawns: [{ id: 'spitter', rate: 0.14 }, { id: 'charger', rate: 0.15 }, { id: 'splitter', rate: 0.10 }] },  // 5:00 + 分裂虫
  { t: 360, spawns: [{ id: 'spitter', rate: 0.16 }, { id: 'charger', rate: 0.21 }, { id: 'splitter', rate: 0.15 }] },
  { t: 420, spawns: [{ id: 'spitter', rate: 0.18 }, { id: 'charger', rate: 0.26 }, { id: 'splitter', rate: 0.20 }] },
  { t: 480, spawns: [{ id: 'spitter', rate: 0.21 }, { id: 'charger', rate: 0.32 }, { id: 'splitter', rate: 0.26 }] },
  { t: 540, spawns: [{ id: 'spitter', rate: 0.24 }, { id: 'charger', rate: 0.38 }, { id: 'splitter', rate: 0.32 }] },
];

/** 查询某时刻所处的新增敌人波次段（t < 180 时无新增敌人） */
export function extraAt(t) {
  let seg = null;
  for (let i = 0; i < WAVES_EXTRA.length; i++) if (t >= WAVES_EXTRA[i].t) seg = WAVES_EXTRA[i];
  return seg;
}

/** 敌人血量随时间的全局成长（叠加在 WAVES.hpMul 之上） */
export function hpScale(t) { return 1 + (t / RUN_DURATION) * 1.0; }


/** 查询某时刻所处波次段 */
export function waveAt(t) {
  let seg = WAVES[0];
  for (let i = 0; i < WAVES.length; i++) if (t >= WAVES[i].t) seg = WAVES[i];
  return seg;
}
