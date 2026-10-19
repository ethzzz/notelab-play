/**
 * 第 1 关「太空前哨」波次时间轴（数据驱动）
 * ------------------------------------------------------------------
 * 事件字段：
 *   t        触发时刻（秒，相对关卡开始；Boss 存活期间时间轴暂停推进）
 *   e        敌型引用（可用简写 'grunt' → 自动映射当前关换皮 s1_grunt）
 *   n        数量     form  队形：line|v|sides|column|arc|random|center
 *   x/gap    队形中心与间距   delay 逐个出场的间隔（秒）   spd 速度倍率
 *   lead     false = 该波不触发「领队必掉道具」（蜂群波用，控制道具经济）
 *   midboss/boss  Boss 事件（驱动层遇 Boss 暂停时间轴 + WARNING 预警）
 * 结构：教学段(0~22) → 蜂群压制段(22~70，同屏峰值 ≥50 敌) → 小 Boss 双炮台(74)
 *       → 加压段(B 轨) → 关底 Boss 母舰核心(118→B54)
 * 阶段 4 密度调优：蜂群波用「慢速纵队/弧队 + lead:false」堆同屏数量，
 *   实测同屏敌机峰值 50+（见 PROGRESS.md 性能表），逻辑帧仍 <1ms。
 */
export const stage1 = {
  id: 1,
  name: '太空前哨',
  en: 'ORBITAL OUTPOST',
  subtitle: 'SECTOR 01 — 敌军前哨站已锁定你的战机，突破封锁线！',
  hint: '拖动 / WASD 移动 · 自动射击 · X 或点击 BOMB 放保险',
  duration: 168,                 // 含 Boss 战的整体上限（超时不再刷新小怪）
  theme: {
    bg: '#04070f',
    nebula: ['rgba(20,60,120,0.30)', 'rgba(80,20,110,0.22)'],
    starHue: 205,
    planet: { color: '#1b3a63', rim: '#4fc3f7', r: 210, x: 120, y: 240 },
  },
  midboss: 'st1_mid',
  boss: 'st1_boss',
  events: [
    // ---- 段落 A：教学（移动 / 火力 / 走位） ----
    { t: 1.2, e: 'grunt', n: 5, form: 'line', x: 240, gap: 62, delay: 0.10 },
    { t: 5.0, e: 'grunt', n: 4, form: 'v', x: 170, gap: 46, delay: 0.12 },
    { t: 8.6, e: 'dive', n: 3, form: 'sides', x: 240, gap: 96, delay: 0.20 },
    { t: 12.0, e: 'grunt', n: 6, form: 'column', x: 330, gap: 44, delay: 0.16 },
    { t: 16.0, e: 'sine', n: 3, form: 'line', x: 240, gap: 110, delay: 0.14 },
    { t: 19.5, e: 'dive', n: 4, form: 'random', delay: 0.18 },
    // ---- 段落 B：蜂群压制（七层悬停舰队 + 流动纵队，同屏 ≥50 敌） ----
    { t: 23.0, e: 'swarm', n: 16, form: 'arc', x: 170, gap: 26, delay: 0.05, holdY: 96, lead: false },
    { t: 25.0, e: 'swarm', n: 16, form: 'arc', x: 310, gap: 26, delay: 0.05, holdY: 140, lead: false },
    { t: 26.5, e: 'grunt', n: 10, form: 'column', x: 350, gap: 38, delay: 0.10, spd: 0.55, lead: false },
    { t: 27.0, e: 'swarm', n: 16, form: 'line', x: 240, gap: 30, delay: 0.05, holdY: 184, lead: false },
    { t: 29.0, e: 'swarm', n: 16, form: 'arc', x: 200, gap: 24, delay: 0.05, holdY: 118, lead: false },
    { t: 31.0, e: 'swarm', n: 16, form: 'arc', x: 280, gap: 24, delay: 0.05, holdY: 162, lead: false },
    { t: 33.0, e: 'swarm', n: 16, form: 'line', x: 240, gap: 26, delay: 0.05, holdY: 206, lead: false },
    { t: 35.0, e: 'swarm', n: 16, form: 'arc', x: 220, gap: 26, delay: 0.05, holdY: 128, lead: false },
    { t: 36.6, e: 'swarm', n: 16, form: 'arc', x: 260, gap: 26, delay: 0.05, holdY: 104, lead: false },
    { t: 38.2, e: 'swarm', n: 16, form: 'line', x: 210, gap: 28, delay: 0.05, holdY: 148, lead: false },
    { t: 36.0, e: 'aim', n: 2, form: 'sides', x: 240, gap: 150, delay: 0.26 },
    { t: 39.0, e: 'gun', n: 2, form: 'sides', x: 240, gap: 160, delay: 0.3 },
    { t: 42.0, e: 'dive', n: 10, form: 'column', x: 140, gap: 36, delay: 0.09, spd: 0.7, lead: false },
    { t: 45.0, e: 'swarm', n: 14, form: 'arc', x: 200, gap: 26, delay: 0.05, holdY: 104, lead: false },
    { t: 47.5, e: 'swarm', n: 14, form: 'line', x: 280, gap: 28, delay: 0.05, holdY: 152, lead: false },
    { t: 50.0, e: 'sine', n: 12, form: 'arc', x: 240, gap: 34, delay: 0.08, spd: 0.6, lead: false },
    { t: 53.5, e: 'elite', n: 1, form: 'center', x: 200 },
    { t: 56.5, e: 'swarm', n: 16, form: 'arc', x: 240, gap: 24, delay: 0.05, holdY: 128, lead: false },
    { t: 59.5, e: 'aim', n: 3, form: 'line', x: 240, gap: 108, delay: 0.22 },
    { t: 62.5, e: 'gun', n: 2, form: 'line', x: 240, gap: 140, delay: 0.28 },
    { t: 65.0, e: 'swarm', n: 16, form: 'arc', x: 190, gap: 24, delay: 0.05, holdY: 100, lead: false },
    { t: 67.5, e: 'swarm', n: 14, form: 'line', x: 300, gap: 28, delay: 0.05, holdY: 172, lead: false },
    { t: 70.0, e: 'grunt', n: 12, form: 'column', x: 180, gap: 38, delay: 0.08, spd: 0.5, lead: false },
    { t: 73.0, e: 'dive', n: 6, form: 'random', delay: 0.14, spd: 1.1 },
    // ---- 小 Boss：双炮台（2 阶段） ----
    { t: 76.0, midboss: 'st1_mid', warning: 2.2 },

    // ---- 段落 C：Boss 后加压（B 轨，蜂群 + 炮台混编） ----
    { t: 6.0, e: 'sine', n: 6, form: 'line', x: 240, gap: 72, delay: 0.10, after: 'mid' },
    { t: 10.0, e: 'swarm', n: 14, form: 'arc', x: 200, gap: 26, delay: 0.06, holdY: 112, lead: false, after: 'mid' },
    { t: 13.5, e: 'grunt', n: 12, form: 'column', x: 300, gap: 38, delay: 0.09, spd: 0.55, lead: false, after: 'mid' },
    { t: 16.5, e: 'swarm', n: 12, form: 'line', x: 280, gap: 28, delay: 0.06, holdY: 168, lead: false, after: 'mid' },
    { t: 20.0, e: 'gun', n: 2, form: 'sides', x: 240, gap: 150, delay: 0.30, after: 'mid' },
    { t: 23.5, e: 'dive', n: 10, form: 'column', x: 120, gap: 36, delay: 0.10, spd: 0.75, lead: false, after: 'mid' },
    { t: 27.0, e: 'aim', n: 3, form: 'v', x: 240, gap: 62, delay: 0.18, after: 'mid' },
    { t: 30.5, e: 'swarm', n: 14, form: 'arc', x: 240, gap: 26, delay: 0.06, holdY: 132, lead: false, after: 'mid' },
    { t: 34.5, e: 'elite', n: 1, form: 'center', x: 170, after: 'mid' },
    { t: 37.5, e: 'sine', n: 10, form: 'random', delay: 0.10, spd: 0.7, lead: false, after: 'mid' },
    { t: 41.5, e: 'gun', n: 2, form: 'line', x: 240, gap: 130, delay: 0.26, after: 'mid' },
    { t: 45.0, e: 'swarm', n: 14, form: 'line', x: 220, gap: 28, delay: 0.06, holdY: 186, lead: false, after: 'mid' },
    { t: 48.5, e: 'aim', n: 3, form: 'line', x: 240, gap: 100, delay: 0.20, after: 'mid' },
    { t: 51.5, e: 'dive', n: 8, form: 'sides', x: 240, gap: 100, delay: 0.12, spd: 1.1, after: 'mid' },
    // ---- 关底 Boss：母舰核心（3 阶段） ----
    { t: 55.0, boss: 'st1_boss', warning: 2.6, after: 'mid' },
  ],
};

export default stage1;
