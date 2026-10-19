/**
 * 第 2 关「星云带」波次时间轴
 * ------------------------------------------------------------------
 * 结构：小怪段(0~66) → 小 Boss 布雷艇(66，2 阶段) → 小怪段(B 轨 0~48)
 *       → WARNING(B48) → 关底 Boss 双头驱逐舰(3 阶段)
 * 目标节奏：整关 ≈3 分钟（时间轴 ~114s + 小 Boss ~25s + 关底 Boss ~50s）
 * 星云带：电磁干扰 → 敌机更耐打（enemies-data 的 STAGE_SCALE[2]），队形更密、
 * 布雷与弧线弹流开始出现（为小 Boss 的雷区做铺垫）。
 */
export const stage2 = {
  id: 2,
  name: '星云带',
  en: 'NEBULA BELT',
  subtitle: 'SECTOR 02 — 电离星云遮蔽雷达，布雷艇正在封锁航道，穿过去！',
  hint: '星云内敌弹偏多：善用走位与保险，前压可缩短交火时间',
  duration: 168,
  theme: {
    bg: '#07040f',
    nebula: ['rgba(96,32,150,0.34)', 'rgba(24,110,140,0.26)', 'rgba(190,40,120,0.18)'],
    starHue: 275,
    planet: { color: '#3b1f5e', rim: '#ce93d8', r: 250, x: 380, y: 300 },
  },
  midboss: 'st2_mid',
  boss: 'st2_boss',
  events: [
    { t: 0.5, label: '进入星云带 · 雷达受扰', life: 2.2 },
    // ---- 段落 A：编队突击 ----
    { t: 1.1, e: 'grunt', n: 6, form: 'line', x: 240, gap: 60, delay: 0.09 },
    { t: 4.1, e: 'sine', n: 4, form: 'v', x: 200, gap: 52, delay: 0.12 },
    { t: 6.9, e: 'dive', n: 5, form: 'sides', x: 240, gap: 100, delay: 0.14 },
    { t: 9.8, e: 'aim', n: 2, form: 'line', x: 240, gap: 160, delay: 0.26 },
    { t: 12.7, e: 'grunt', n: 6, form: 'column', x: 130, gap: 42, delay: 0.12, spd: 1.12 },
    { t: 15.6, e: 'gun', n: 2, form: 'sides', x: 240, gap: 150, delay: 0.3 },
    { t: 18.9, e: 'sine', n: 5, form: 'arc', x: 240, gap: 48, delay: 0.1 },
    { t: 19.0, e: 'swarm', n: 16, form: 'arc', x: 190, gap: 24, delay: 0.05, holdY: 100, lead: false },
    { t: 21.5, e: 'swarm', n: 16, form: 'line', x: 290, gap: 26, delay: 0.05, holdY: 148, lead: false },
    { t: 26.5, e: 'swarm', n: 16, form: 'line', x: 240, gap: 24, delay: 0.05, holdY: 226, lead: false },
    { t: 24.0, e: 'swarm', n: 14, form: 'arc', x: 240, gap: 26, delay: 0.05, holdY: 196, lead: false },
    { t: 22.1, e: 'dive', n: 6, form: 'random', delay: 0.12, spd: 1.15 },
    { t: 25.0, e: 'aim', n: 3, form: 'v', x: 250, gap: 60, delay: 0.2 },
    { t: 27.9, e: 'grunt', n: 7, form: 'line', x: 240, gap: 54, delay: 0.08, spd: 1.08 },
    // ---- 段落 B：雷区前奏 ----
    { t: 28.5, e: 'swarm', n: 16, form: 'arc', x: 250, gap: 26, delay: 0.05, holdY: 108, lead: false },
    { t: 30.5, e: 'swarm', n: 16, form: 'line', x: 220, gap: 28, delay: 0.05, holdY: 176, lead: false },
    { t: 31.2, e: 'gun', n: 2, form: 'line', x: 240, gap: 130, delay: 0.28 },
    { t: 34.0, e: 'sine', n: 4, form: 'sides', x: 240, gap: 118, delay: 0.14 },
    { t: 36.9, e: 'elite', n: 1, form: 'center', x: 180 },
    { t: 39.8, e: 'dive', n: 5, form: 'column', x: 360, gap: 40, delay: 0.11 },
    { t: 42.6, e: 'aim', n: 3, form: 'line', x: 240, gap: 110, delay: 0.2 },
    { t: 43.0, e: 'swarm', n: 14, form: 'arc', x: 210, gap: 26, delay: 0.05, holdY: 116, lead: false },
    { t: 45.5, e: 'swarm', n: 12, form: 'line', x: 290, gap: 28, delay: 0.05, holdY: 170, lead: false },
    { t: 48.0, e: 'swarm', n: 14, form: 'arc', x: 240, gap: 26, delay: 0.05, holdY: 128, lead: false },
    { t: 45.9, e: 'grunt', n: 6, form: 'arc', x: 240, gap: 46, delay: 0.09, spd: 1.18 },
    { t: 49.2, e: 'sine', n: 5, form: 'random', delay: 0.12 },
    { t: 52.5, e: 'gun', n: 2, form: 'sides', x: 240, gap: 170, delay: 0.3 },
    { t: 55.8, e: 'dive', n: 6, form: 'v', x: 240, gap: 50, delay: 0.1, spd: 1.2 },
    { t: 58.6, e: 'aim', n: 2, form: 'line', x: 240, gap: 140, delay: 0.24 },
    { t: 61.1, e: 'grunt', n: 4, form: 'sides', x: 240, gap: 96, delay: 0.16 },
    // ---- 小 Boss：布雷艇（2 阶段） ----
    { t: 66.0, midboss: 'st2_mid', warning: 2.4 },

    // ---- B 轨：突破雷区 ----
    { t: 1.6, label: '航道已开 · 驱逐舰接近', life: 2.2, after: 'mid' },
    { t: 4.8, e: 'sine', n: 5, form: 'line', x: 240, gap: 74, delay: 0.1, after: 'mid' },
    { t: 8.0, e: 'gun', n: 2, form: 'sides', x: 240, gap: 160, delay: 0.28, after: 'mid' },
    { t: 11.2, e: 'dive', n: 6, form: 'column', x: 110, gap: 38, delay: 0.1, after: 'mid', spd: 1.2 },
    { t: 14.4, e: 'aim', n: 3, form: 'v', x: 240, gap: 64, delay: 0.18, after: 'mid' },
    { t: 17.6, e: 'grunt', n: 8, form: 'arc', x: 240, gap: 44, delay: 0.08, after: 'mid', spd: 1.18 },
    { t: 20.8, e: 'elite', n: 1, form: 'center', x: 300, after: 'mid' },
    { t: 23.2, e: 'sine', n: 5, form: 'random', delay: 0.12, after: 'mid' },
    { t: 26.4, e: 'gun', n: 2, form: 'line', x: 240, gap: 140, delay: 0.26, after: 'mid' },
    { t: 29.6, e: 'dive', n: 6, form: 'sides', x: 240, gap: 108, delay: 0.12, after: 'mid', spd: 1.22 },
    { t: 32.8, e: 'aim', n: 3, form: 'line', x: 240, gap: 104, delay: 0.2, after: 'mid' },
    { t: 36.0, e: 'grunt', n: 7, form: 'line', x: 240, gap: 52, delay: 0.08, after: 'mid', spd: 1.15 },
    { t: 39.2, e: 'sine', n: 4, form: 'v', x: 240, gap: 56, delay: 0.12, after: 'mid' },
    { t: 42.4, e: 'elite', n: 1, form: 'center', x: 160, after: 'mid' },
    // ---- 关底 Boss：双头驱逐舰（3 阶段） ----
    { t: 48.0, boss: 'st2_boss', warning: 2.8, after: 'mid' },
  ],
};

export default stage2;
