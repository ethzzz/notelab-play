/**
 * Boss 数据：3 关 ×（关中小 Boss 2 阶段 + 关底 Boss 3/3/4 阶段）= 6 个
 * ------------------------------------------------------------------
 * 结构（全部数据驱动，bosses.js 只解释字段，不为某个 Boss 写特例代码）：
 *   id/name/en/kind/stage  标识与演出文案
 *   hp/r/score/shape       血量、判定基准半径、击破分、外观（art.bossSprite 的 shape 键）
 *   color/color2/accent    机体色（阶段可覆写）
 *   enterY/enterTime       登场演出（自屏外下压到 enterY，期间无敌）
 *   parts                  命中判定圆数组（相对机体中心偏移）：多部位 Boss 用多个圆拼轮廓
 *   drops                  击破掉落道具 key 列表（items.spawnItem 逐个撒出）
 *   phases[]               阶段状态机（血条分段刻度即由此生成）：
 *     at      HP 比例阈值：hp/maxHp ≤ at 时切入本阶段（phases[0].at 恒为 1）
 *     name/color/color2    演出文案与变色
 *     transit 切换演出时长（期间无敌 + 消弹 + 冲击环 + 横幅）
 *     move    运动模式：hold|sweep|track|strafe|dive（+ y/amp/freq/spd/x0/x1/pause/y2）
 *     loop    弹幕时间轴循环长度（秒）
 *     attacks 弹幕事件表（t 为循环内时刻；repeat/every 展开成等间隔连发）
 *
 * 弹幕 id 由 bosses.js 的 PATTERNS 解释（模式库组合，见文件头注释）：
 *   ring 环弹 / spiral 螺旋臂 / aim 瞄准单发 / fan 瞄准扇形 / down 下压扇形 /
 *   wall 横向弹墙 / spray 散射 / curve 弧线弹流 / shell 重炮 / nova 多层扩散环 /
 *   mine 布雷（延时炸开成环）/ summon 召唤小怪 / laser 激光扫射（纵扫 v / 旋扫 rot）
 * 弹体字段：n 数量 · bs 弹速 · r 半径 · dmg 伤害 · kind orb|shell|shard|mine ·
 *           mov linear|accel|curve|homing · accel/curve · spread 张角(弧度) ·
 *           color/color2 · mz 出弹口 center|all|sides|alt · mx/my 出弹偏移
 */

/* ------------------------------------------------------------------ */
/*  第 1 关 · 太空前哨                                                 */
/* ------------------------------------------------------------------ */

/** 小 Boss：双炮台（2 阶段） */
const st1_mid = {
  id: 'st1_mid', name: '双炮台', en: 'TWIN TURRET', kind: 'mid', stage: 1,
  hp: 250, r: 34, score: 3000, shape: 'turret',
  color: '#ff7043', color2: '#ffccbc', accent: '#bf360c',
  enterY: 118, enterTime: 1.5,
  parts: [{ dx: 0, dy: 4, r: 22 }, { dx: -30, dy: -4, r: 15 }, { dx: 30, dy: -4, r: 15 }],
  drops: ['P', 'P', 'B', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 炮门展开', color: '#ff7043', color2: '#ffccbc', transit: 1.0,
      move: { mode: 'sweep', y: 118, amp: 78, freq: 0.30 },
      loop: 4.8,
      attacks: [
        { t: 0.4, id: 'fan', mz: 'sides', n: 3, spread: 0.44, bs: 232, r: 5.5, dmg: 1, kind: 'orb', color: '#ff7043', color2: '#ffe0b2', repeat: 2, every: 0.42 },
        { t: 1.9, id: 'ring', n: 12, bs: 146, r: 6, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#ffe082', spinPhase: 0.26 },
        { t: 3.2, id: 'aim', bs: 268, r: 5, dmg: 1, kind: 'shard', color: '#ff6e40', color2: '#ffd0c0', repeat: 3, every: 0.34 },
      ],
    },
    {
      at: 0.5, name: 'PHASE 2 · 双联速射', color: '#ff1744', color2: '#ff8a80', transit: 1.15,
      move: { mode: 'sweep', y: 132, amp: 138, freq: 0.46 },
      loop: 4.2,
      attacks: [
        { t: 0.3, id: 'fan', mz: 'sides', n: 5, spread: 0.86, bs: 248, r: 5.5, dmg: 1, kind: 'orb', color: '#ff1744', color2: '#ffcdd2' },
        { t: 1.3, id: 'ring', n: 16, bs: 162, r: 6, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffebee', spinPhase: 0.2 },
        { t: 2.4, id: 'aim', mz: 'alt', bs: 292, r: 5, dmg: 1, kind: 'shard', color: '#ff8a80', color2: '#ffffff', repeat: 4, every: 0.28 },
        { t: 3.6, id: 'down', n: 7, spread: 1.5, bs: 196, r: 5.5, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#fff3e0' },
      ],
    },
  ],
};

/** 关底 Boss：母舰核心（3 阶段） */
const st1_boss = {
  id: 'st1_boss', name: '母舰核心', en: 'MOTHERSHIP CORE', kind: 'boss', stage: 1,
  hp: 880, r: 54, score: 12000, shape: 'carrier',
  color: '#42a5f5', color2: '#bbdefb', accent: '#0d47a1',
  enterY: 126, enterTime: 2.0,
  parts: [{ dx: 0, dy: 0, r: 34 }, { dx: -52, dy: 16, r: 19 }, { dx: 52, dy: 16, r: 19 }],
  drops: ['P', 'P', 'S', 'B', 'H', 'D', 'STAR', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 装甲完好', color: '#42a5f5', color2: '#bbdefb', transit: 1.2,
      move: { mode: 'sweep', y: 126, amp: 96, freq: 0.22 },
      loop: 6.0,
      attacks: [
        { t: 0.4, id: 'ring', n: 18, bs: 150, r: 6.5, dmg: 1, kind: 'orb', color: '#42a5f5', color2: '#e3f2fd', spinPhase: 0.17 },
        { t: 1.8, id: 'fan', mz: 'all', n: 3, spread: 0.40, bs: 236, r: 5.5, dmg: 1, kind: 'orb', color: '#29b6f6', color2: '#e1f5fe' },
        { t: 3.0, id: 'summon', ref: 'grunt', n: 3, form: 'line', gap: 74, spd: 1.15 },
        { t: 4.0, id: 'aim', bs: 274, r: 5.5, dmg: 1, kind: 'shard', color: '#80d8ff', color2: '#ffffff', repeat: 3, every: 0.36 },
        { t: 5.1, id: 'shell', mz: 'sides', n: 1, bs: 178, r: 10, dmg: 2, kind: 'shell', color: '#ffab40', color2: '#fff3e0', spread: 0.3 },
      ],
    },
    {
      at: 0.66, name: 'PHASE 2 · 副炮解放', color: '#ab47bc', color2: '#e1bee7', transit: 1.3,
      move: { mode: 'sweep', y: 138, amp: 150, freq: 0.33 },
      loop: 5.6,
      attacks: [
        { t: 0.3, id: 'spiral', arms: 3, bs: 158, r: 6, dmg: 1, kind: 'orb', color: '#ab47bc', color2: '#f3e5f5', spinRate: 1.5, repeat: 5, every: 0.22 },
        { t: 2.0, id: 'wall', n: 11, bs: 186, r: 6.5, dmg: 1, kind: 'shell', color: '#7e57c2', color2: '#d1c4e9', gap: 'random' },
        { t: 3.3, id: 'fan', mz: 'sides', n: 5, spread: 0.9, bs: 246, r: 5.5, dmg: 1, kind: 'orb', color: '#ce93d8', color2: '#f8e6ff' },
        { t: 4.4, id: 'summon', ref: 'dive', n: 4, form: 'sides', gap: 120, spd: 1.1 },
      ],
    },
    {
      at: 0.33, name: 'PHASE 3 · 核心裸露', color: '#ff1744', color2: '#ff8a80', transit: 1.4,
      move: { mode: 'track', y: 150, spd: 92 },
      loop: 6.4,
      attacks: [
        { t: 0.2, id: 'laser', kind: 'v', charge: 0.85, dur: 1.9, x0: 70, x1: 410, width: 34, dmg: 2, color: '#ff1744', color2: '#ffd7d7' },
        { t: 3.0, id: 'nova', rings: 3, gap: 0.34, n: 20, bs: 150, r: 6, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffcdd2' },
        { t: 4.6, id: 'spiral', arms: 4, bs: 176, r: 5.5, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#fff8e1', spinRate: -2.0, repeat: 6, every: 0.18 },
        { t: 5.6, id: 'aim', bs: 300, r: 5, dmg: 1, kind: 'shard', color: '#ffffff', color2: '#ffebee', repeat: 3, every: 0.3 },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ */
/*  第 2 关 · 星云带                                                   */
/* ------------------------------------------------------------------ */

/** 小 Boss：布雷艇（2 阶段） */
const st2_mid = {
  id: 'st2_mid', name: '布雷艇', en: 'MINELAYER', kind: 'mid', stage: 2,
  hp: 420, r: 38, score: 5200, shape: 'miner',
  color: '#26a69a', color2: '#b2dfdb', accent: '#004d40',
  enterY: 124, enterTime: 1.6,
  parts: [{ dx: 0, dy: 2, r: 26 }, { dx: -34, dy: 12, r: 15 }, { dx: 34, dy: 12, r: 15 }],
  drops: ['P', 'P', 'S', 'B', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 布雷开始', color: '#26a69a', color2: '#b2dfdb', transit: 1.1,
      move: { mode: 'strafe', y: 124, x0: 110, x1: 370, spd: 74, pause: 0.7 },
      loop: 5.0,
      attacks: [
        { t: 0.4, id: 'mine', n: 3, spread: 0.7, bs: 96, r: 9, dmg: 1, kind: 'mine', color: '#26a69a', color2: '#a7ffeb', life: 2.8, burstN: 12, burstBs: 152, burstR: 5.5 },
        { t: 2.0, id: 'fan', n: 4, spread: 0.62, bs: 244, r: 5.5, dmg: 1, kind: 'orb', color: '#4db6ac', color2: '#e0f2f1', repeat: 2, every: 0.5 },
        { t: 3.6, id: 'curve', n: 9, spread: 1.5, bs: 178, r: 6, dmg: 1, kind: 'orb', color: '#80cbc4', color2: '#ffffff', curve: 1.1 },
      ],
    },
    {
      at: 0.5, name: 'PHASE 2 · 雷区扩散', color: '#00e5ff', color2: '#e0f7fa', transit: 1.2,
      move: { mode: 'strafe', y: 138, x0: 80, x1: 400, spd: 104, pause: 0.45 },
      loop: 5.0,
      attacks: [
        { t: 0.3, id: 'mine', mz: 'sides', n: 2, spread: 0.34, bs: 104, r: 9, dmg: 1, kind: 'mine', color: '#00e5ff', color2: '#e0f7fa', life: 2.5, burstN: 14, burstBs: 164, burstR: 5.5, repeat: 2, every: 0.8 },
        { t: 2.2, id: 'ring', n: 18, bs: 158, r: 6, dmg: 1, kind: 'orb', color: '#18ffff', color2: '#e0ffff', spinPhase: 0.17 },
        { t: 3.2, id: 'summon', ref: 'dive', n: 3, form: 'sides', gap: 110, spd: 1.18 },
        { t: 4.0, id: 'aim', bs: 286, r: 5, dmg: 1, kind: 'shard', color: '#a7ffeb', color2: '#ffffff', repeat: 3, every: 0.3 },
      ],
    },
  ],
};

/** 关底 Boss：双头驱逐舰（3 阶段） */
const st2_boss = {
  id: 'st2_boss', name: '双头驱逐舰', en: 'TWIN-HEAD DESTROYER', kind: 'boss', stage: 2,
  hp: 1500, r: 58, score: 20000, shape: 'destroyer',
  color: '#7e57c2', color2: '#d1c4e9', accent: '#311b92',
  enterY: 132, enterTime: 2.1,
  parts: [{ dx: 0, dy: -4, r: 30 }, { dx: -62, dy: 14, r: 22 }, { dx: 62, dy: 14, r: 22 }],
  drops: ['P', 'P', 'S', 'B', 'H', 'D', 'STAR', 'STAR', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 双头交替', color: '#7e57c2', color2: '#d1c4e9', transit: 1.25,
      move: { mode: 'sweep', y: 132, amp: 88, freq: 0.24 },
      loop: 5.8,
      attacks: [
        { t: 0.4, id: 'fan', mz: 'alt', n: 5, spread: 0.78, bs: 248, r: 6, dmg: 1, kind: 'orb', color: '#7e57c2', color2: '#ede7f6', repeat: 4, every: 0.44 },
        { t: 2.4, id: 'ring', mz: 'sides', n: 12, bs: 156, r: 6, dmg: 1, kind: 'orb', color: '#9575cd', color2: '#f3e5f5', spinPhase: 0.26 },
        { t: 3.8, id: 'shell', n: 2, spread: 0.24, bs: 190, r: 11, dmg: 2, kind: 'shell', color: '#ffab40', color2: '#fff8e1' },
        { t: 4.8, id: 'summon', ref: 'sine', n: 3, form: 'line', gap: 86, spd: 1.12 },
      ],
    },
    {
      at: 0.66, name: 'PHASE 2 · 双螺旋绞杀', color: '#ec407a', color2: '#f8bbd0', transit: 1.35,
      move: { mode: 'sweep', y: 142, amp: 146, freq: 0.34 },
      loop: 5.4,
      attacks: [
        { t: 0.3, id: 'spiral', mz: 'sides', arms: 2, bs: 164, r: 6, dmg: 1, kind: 'orb', color: '#ec407a', color2: '#fce4ec', spinRate: 1.8, mirror: true, repeat: 6, every: 0.2 },
        { t: 2.2, id: 'wall', n: 12, bs: 192, r: 6.5, dmg: 1, kind: 'shell', color: '#ba68c8', color2: '#f3e5f5', gap: 'random' },
        { t: 3.4, id: 'aim', mz: 'alt', bs: 296, r: 5.5, dmg: 1, kind: 'shard', color: '#ffffff', color2: '#ffd0e0', repeat: 4, every: 0.3 },
        { t: 4.6, id: 'curve', n: 12, spread: 2.0, bs: 172, r: 6, dmg: 1, kind: 'orb', color: '#f48fb1', color2: '#ffffff', curve: -1.25 },
      ],
    },
    {
      at: 0.33, name: 'PHASE 3 · 主炮解禁', color: '#ff1744', color2: '#ff8a80', transit: 1.45,
      move: { mode: 'dive', y: 128, y2: 196, amp: 120, freq: 0.28, spd: 1 },
      loop: 6.6,
      attacks: [
        { t: 0.2, id: 'laser', kind: 'rot', charge: 0.9, dur: 2.4, a0: 1.02, a1: 2.12, width: 30, dmg: 2, color: '#ff1744', color2: '#ffe0e0' },
        { t: 3.2, id: 'nova', rings: 3, gap: 0.3, n: 22, bs: 158, r: 6, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffcdd2' },
        { t: 4.8, id: 'spiral', arms: 5, bs: 180, r: 5.5, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#fff3e0', spinRate: -2.3, repeat: 6, every: 0.17 },
        { t: 6.0, id: 'mine', mz: 'sides', n: 2, spread: 0.3, bs: 108, r: 9, dmg: 1, kind: 'mine', color: '#ff6e40', color2: '#ffe0b2', life: 2.4, burstN: 12, burstBs: 160, burstR: 5.5 },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ */
/*  第 3 关 · 敌母星                                                   */
/* ------------------------------------------------------------------ */

/** 小 Boss：门禁守卫（2 阶段） */
const st3_mid = {
  id: 'st3_mid', name: '门禁守卫', en: 'GATE GUARDIAN', kind: 'mid', stage: 3,
  hp: 700, r: 42, score: 9000, shape: 'gate',
  color: '#78909c', color2: '#cfd8dc', accent: '#263238',
  enterY: 128, enterTime: 1.7,
  parts: [{ dx: 0, dy: 0, r: 26 }, { dx: -40, dy: 6, r: 18 }, { dx: 40, dy: 6, r: 18 }],
  drops: ['P', 'P', 'S', 'B', 'D', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 门禁封锁', color: '#78909c', color2: '#cfd8dc', transit: 1.15,
      move: { mode: 'hold', y: 128, amp: 44, freq: 0.36 },
      loop: 5.2,
      attacks: [
        { t: 0.3, id: 'wall', n: 13, bs: 194, r: 6.5, dmg: 1, kind: 'shell', color: '#90a4ae', color2: '#eceff1', gap: 'random' },
        { t: 1.8, id: 'fan', mz: 'all', n: 4, spread: 0.56, bs: 256, r: 5.5, dmg: 1, kind: 'orb', color: '#b0bec5', color2: '#ffffff' },
        { t: 3.2, id: 'ring', n: 20, bs: 160, r: 6, dmg: 1, kind: 'orb', color: '#607d8b', color2: '#cfd8dc', spinPhase: 0.15 },
        { t: 4.4, id: 'aim', bs: 300, r: 5.5, dmg: 1, kind: 'shard', color: '#ffab40', color2: '#fff8e1', repeat: 3, every: 0.32 },
      ],
    },
    {
      at: 0.5, name: 'PHASE 2 · 守卫过载', color: '#ff6d00', color2: '#ffab40', transit: 1.3,
      move: { mode: 'track', y: 140, spd: 108 },
      loop: 5.0,
      attacks: [
        { t: 0.2, id: 'laser', kind: 'v', charge: 0.8, dur: 1.7, x0: 90, x1: 390, width: 32, dmg: 2, color: '#ff6d00', color2: '#ffe0b2' },
        { t: 2.6, id: 'spiral', arms: 4, bs: 176, r: 6, dmg: 1, kind: 'orb', color: '#ff9100', color2: '#fff3e0', spinRate: 2.1, repeat: 5, every: 0.2 },
        { t: 4.0, id: 'summon', ref: 'elite', n: 1, form: 'center', x: 240, hp: 0.7 },
      ],
    },
  ],
};

/** 关底 Boss：旗舰·雷霆（4 阶段） */
const st3_boss = {
  id: 'st3_boss', name: '旗舰·雷霆', en: 'FLAGSHIP THUNDER', kind: 'boss', stage: 3,
  hp: 2400, r: 64, score: 40000, shape: 'flagship',
  color: '#ffd600', color2: '#fff9c4', accent: '#b71c1c',
  enterY: 136, enterTime: 2.2,
  parts: [{ dx: 0, dy: -6, r: 34 }, { dx: -66, dy: 12, r: 24 }, { dx: 66, dy: 12, r: 24 }, { dx: 0, dy: 34, r: 20 }],
  drops: ['P', 'P', 'S', 'S', 'B', 'H', 'H', 'D', 'STAR', 'STAR', 'STAR'],
  phases: [
    {
      at: 1.0, name: 'PHASE 1 · 旗舰压境', color: '#ffd600', color2: '#fff9c4', transit: 1.3,
      move: { mode: 'sweep', y: 136, amp: 84, freq: 0.20 },
      loop: 6.2,
      attacks: [
        { t: 0.4, id: 'ring', n: 22, bs: 154, r: 6.5, dmg: 1, kind: 'orb', color: '#ffd600', color2: '#fffde7', spinPhase: 0.14 },
        { t: 1.8, id: 'fan', mz: 'all', n: 4, spread: 0.5, bs: 250, r: 6, dmg: 1, kind: 'orb', color: '#ffab00', color2: '#fff8e1' },
        { t: 3.2, id: 'shell', mz: 'sides', n: 2, spread: 0.26, bs: 196, r: 11, dmg: 2, kind: 'shell', color: '#ff6d00', color2: '#ffe0b2' },
        { t: 4.4, id: 'summon', ref: 'aim', n: 2, form: 'sides', gap: 140, spd: 1.0 },
        { t: 5.2, id: 'aim', bs: 306, r: 5.5, dmg: 1, kind: 'shard', color: '#ffffff', color2: '#fff59d', repeat: 3, every: 0.34 },
      ],
    },
    {
      at: 0.75, name: 'PHASE 2 · 雷霆回旋', color: '#ff6d00', color2: '#ffab40', transit: 1.35,
      move: { mode: 'sweep', y: 146, amp: 140, freq: 0.30 },
      loop: 5.8,
      attacks: [
        { t: 0.3, id: 'spiral', arms: 4, bs: 168, r: 6, dmg: 1, kind: 'orb', color: '#ff6d00', color2: '#fff3e0', spinRate: 1.9, repeat: 7, every: 0.19 },
        { t: 2.4, id: 'wall', n: 13, bs: 198, r: 6.5, dmg: 1, kind: 'shell', color: '#ffd600', color2: '#fffde7', gap: 'random' },
        { t: 3.6, id: 'curve', mz: 'sides', n: 10, spread: 1.7, bs: 180, r: 6, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#ffffff', curve: 1.35 },
        { t: 4.8, id: 'summon', ref: 'grunt', n: 4, form: 'line', gap: 66, spd: 1.24 },
      ],
    },
    {
      at: 0.5, name: 'PHASE 3 · 主炮齐射', color: '#ff1744', color2: '#ff8a80', transit: 1.45,
      move: { mode: 'dive', y: 130, y2: 206, amp: 128, freq: 0.26 },
      loop: 6.8,
      attacks: [
        { t: 0.2, id: 'laser', kind: 'rot', charge: 0.85, dur: 2.6, a0: 0.95, a1: 2.19, width: 32, dmg: 2, color: '#ff1744', color2: '#ffd7d7' },
        { t: 3.2, id: 'nova', rings: 4, gap: 0.28, n: 24, bs: 162, r: 6, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffcdd2' },
        { t: 5.0, id: 'mine', mz: 'sides', n: 3, spread: 0.5, bs: 112, r: 9, dmg: 1, kind: 'mine', color: '#ff6e40', color2: '#ffe0b2', life: 2.4, burstN: 14, burstBs: 166, burstR: 5.5 },
        { t: 5.8, id: 'aim', mz: 'alt', bs: 316, r: 5.5, dmg: 1, kind: 'shard', color: '#ffffff', color2: '#ffcdd2', repeat: 3, every: 0.28 },
      ],
    },
    {
      at: 0.25, name: 'FINAL · 雷霆崩坏', color: '#d500f9', color2: '#ea80fc', transit: 1.6,
      move: { mode: 'track', y: 158, spd: 124 },
      loop: 6.0,
      attacks: [
        { t: 0.2, id: 'spiral', arms: 6, bs: 184, r: 6, dmg: 1, kind: 'orb', color: '#d500f9', color2: '#f3e5f5', spinRate: -2.6, repeat: 8, every: 0.16 },
        { t: 1.8, id: 'laser', kind: 'v', charge: 0.7, dur: 2.0, x0: 60, x1: 420, width: 38, dmg: 2, color: '#ea80fc', color2: '#ffffff' },
        { t: 4.0, id: 'ring', n: 26, bs: 168, r: 6.5, dmg: 1, kind: 'orb', color: '#ff1744', color2: '#ffd7d7', spinPhase: 0.12 },
        { t: 5.0, id: 'summon', ref: 'elite', n: 1, form: 'center', x: 240, hp: 0.8 },
        { t: 5.4, id: 'fan', mz: 'sides', n: 6, spread: 1.0, bs: 262, r: 5.5, dmg: 1, kind: 'orb', color: '#ffab40', color2: '#fff8e1' },
      ],
    },
  ],
};

/* ------------------------------------------------------------------ */
/*  装配：展开 repeat → 定长调度表；生成血条分段刻度                    */
/* ------------------------------------------------------------------ */
function buildSched(phase) {
  const out = [];
  const atk = phase.attacks || [];
  for (let i = 0; i < atk.length; i++) {
    const a = atk[i];
    const rep = Math.max(1, a.repeat || 1);
    const ev = a.every || 0.5;
    for (let k = 0; k < rep; k++) out.push({ at: (a.t || 0) + k * ev, a: a });
  }
  out.sort((p, q) => p.at - q.at);           // 仅加载期分配，运行期只读
  return out;
}

function build(def) {
  const marks = [];
  for (let i = 1; i < def.phases.length; i++) marks.push(def.phases[i].at);
  def.phaseMarks = marks;
  def.phaseCount = def.phases.length;
  for (let i = 0; i < def.phases.length; i++) {
    const p = def.phases[i];
    p._sched = buildSched(p);
    p._idx = i;
  }
  return def;
}

const ALL = [st1_mid, st1_boss, st2_mid, st2_boss, st3_mid, st3_boss];
for (let i = 0; i < ALL.length; i++) build(ALL[i]);

export const BOSS_LIST = ALL;
export const BOSSES = {
  st1_mid, st1_boss, st2_mid, st2_boss, st3_mid, st3_boss,
};

/** id → Boss 定义；缺失时按关卡回退到该关小 Boss（保证时间轴异常也不卡关） */
export function resolveBoss(id, stage) {
  if (id && BOSSES[id]) return BOSSES[id];
  const st = stage || 1;
  return BOSSES['st' + st + '_boss'] || BOSSES['st' + Math.min(3, Math.max(1, st)) + '_mid'] || null;
}

/** 每关的 Boss id（stages 数据引用同一套） */
export function stageBossIds(stage) {
  const st = Math.min(3, Math.max(1, stage || 1));
  return { mid: 'st' + st + '_mid', boss: 'st' + st + '_boss' };
}

export default BOSSES;
