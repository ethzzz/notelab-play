/**
 * 全局常量与调优参数
 * ------------------------------------------------------------------
 * 逻辑分辨率固定 480×800（竖屏），渲染时等比缩放 + letterbox；
 * 所有玩法数值集中在此，便于阶段4平衡调优（改一处即可，不散落在逻辑里）。
 * 热路径纪律：本文件只导出常量与查表数组，禁止在帧内被重新构造。
 */
export const W = 480;
export const H = 800;

/** 机体“速度”单位 → px/s（速 5.5 表示 5.5×60=330 px/s，横向穿屏约 1.45s） */
export const SPEED_UNIT = 60;

export const CFG = {
  player: {
    startX: W / 2,
    startY: H - 108,
    hitR: 4.6,          // 判定半径（弹幕游戏小判定点，比机体贴图小很多）
    bodyR: 15,          // 拾取吸附用体积半径
    margin: 14,         // 边界钳制内缩
    invulnSpawn: 2.2,   // 出生/重生无敌
    invulnHit: 1.15,    // 受击后无敌
    dragLerp: 22,       // 触控拖拽跟随平滑系数（越大越跟手）
  },
  lives:   { start: 3, max: 5 },
  bombs:   { start: 2, max: 5 },
  shields: { start: 0, max: 3 },
  weapon:  { start: 1, max: 5 },
  sub:     { start: 1, max: 3 },

  pool: {
    playerBullet: 320,   // 玩家弹池容量（超出后不再扩容，硬上限）
    enemyBullet: 720,
    enemy: 120,
    item: 48,
    particle: 520,
    spark: 96,
  },
  cap: {
    enemyBullet: 620,    // 同屏敌弹硬上限（性能保护）
    enemy: 96,
    playerBullet: 280,
  },
  grid: { cell: 48 },    // 空间网格边长：480/48=10 列，800/48≈17 行

  item: {
    fall: 104,           // 道具下落速度 px/s
    drift: 26,           // 横向正弦漂移幅度
    magnetR: 124,        // 磁吸半径（阶段2 上调：道具可得性直接影响火力成长）
    magnetAccel: 900,
    pickR: 24,           // 拾取半径（道具 r + 机体 bodyR 的等效）
    r: 12,
    eliteGuarantee: true,
  },

  bullet: {
    playerSpeed: 640,
    substepDist: 14,     // 单帧位移超过该值则分段子采样，防高速穿模
  },

  fx: {
    shakeDecay: 3.2,
    flashDecay: 3.4,
  },

  perf: {
    lowFps: 44,          // 低于此帧率累计 1.2s → 自动降质
    highFps: 57,
  },
};

/** ★ 分数道具三档：值 / 相对权重（高档低掉率） */
export const STAR_TIERS = [
  { score: 100,  w: 62 },
  { score: 500,  w: 30 },
  { score: 1000, w: 8 },
];

/** localStorage 键统一前缀（红线5：不得与 vs- 冲突） */
export const LS = {
  prefix: 'thunder-',
  prefs: 'thunder-prefs-v1',
  hiscore: 'thunder-hiscore-v1',
  progress: 'thunder-progress-v1',
  stats: 'thunder-stats-v1',
};
