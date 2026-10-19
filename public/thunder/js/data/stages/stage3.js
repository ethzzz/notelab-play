/**
 * 第 3 关「敌母星」波次时间轴
 * ------------------------------------------------------------------
 * 结构：小怪段(0~70) → 小 Boss 门禁守卫(70，2 阶段) → 小怪段(B 轨 0~50)
 *       → WARNING(B50) → 关底 Boss 旗舰·雷霆(4 阶段)
 * 目标节奏：整关 ≈3.2 分钟（时间轴 ~120s + 小 Boss ~30s + 关底 Boss ~65s）
 * 敌母星：数值最强（STAGE_SCALE[3]），精英密度提高，队形最密，
 * 为最终 4 阶段 Boss 战做火力与道具储备。
 */
export const stage3 = {
  id: 3,
  name: '敌母星',
  en: 'HOMEWORLD',
  subtitle: 'SECTOR 03 — 旗舰「雷霆」就在轨道上。这一战之后，战争就结束了。',
  hint: '最终关：敌机火力最猛，留好保险；Boss 有 4 个阶段',
  duration: 178,
  theme: {
    bg: '#0d0406',
    nebula: ['rgba(150,30,40,0.32)', 'rgba(190,90,20,0.24)', 'rgba(90,20,90,0.20)'],
    starHue: 14,
    planet: { color: '#6b1f1f', rim: '#ff8a65', r: 300, x: 240, y: 210 },
  },
  midboss: 'st3_mid',
  boss: 'st3_boss',
  events: [
    { t: 0.5, label: '敌母星轨道 · 最终防线', life: 2.4 },
    // ---- 段落 A：防线突破 ----
    { t: 1.1, e: 'grunt', n: 7, form: 'line', x: 240, gap: 54, delay: 0.08, spd: 1.1 },
    { t: 4.1, e: 'dive', n: 5, form: 'sides', x: 240, gap: 104, delay: 0.12, spd: 1.2 },
    { t: 7.0, e: 'aim', n: 3, form: 'v', x: 240, gap: 62, delay: 0.2 },
    { t: 9.7, e: 'sine', n: 5, form: 'arc', x: 240, gap: 48, delay: 0.1 },
    { t: 13.0, e: 'gun', n: 2, form: 'sides', x: 240, gap: 160, delay: 0.28 },
    { t: 16.2, e: 'grunt', n: 7, form: 'column', x: 360, gap: 40, delay: 0.1, spd: 1.2 },
    { t: 19.4, e: 'elite', n: 1, form: 'center', x: 200 },
    { t: 19.5, e: 'swarm', n: 16, form: 'arc', x: 200, gap: 24, delay: 0.05, holdY: 104, lead: false },
    { t: 22.0, e: 'swarm', n: 16, form: 'line', x: 280, gap: 26, delay: 0.05, holdY: 152, lead: false },
    { t: 27.0, e: 'swarm', n: 16, form: 'line', x: 240, gap: 24, delay: 0.05, holdY: 230, lead: false },
    { t: 24.5, e: 'swarm', n: 14, form: 'arc', x: 240, gap: 26, delay: 0.05, holdY: 200, lead: false },
    { t: 22.3, e: 'dive', n: 6, form: 'random', delay: 0.1, spd: 1.25 },
    { t: 25.1, e: 'aim', n: 3, form: 'line', x: 240, gap: 112, delay: 0.2 },
    { t: 28.4, e: 'sine', n: 5, form: 'line', x: 240, gap: 72, delay: 0.1 },
    // ---- 段落 B：门禁前哨 ----
    { t: 29.0, e: 'swarm', n: 16, form: 'arc', x: 250, gap: 26, delay: 0.05, holdY: 112, lead: false },
    { t: 31.0, e: 'swarm', n: 16, form: 'line', x: 220, gap: 28, delay: 0.05, holdY: 180, lead: false },
    { t: 31.6, e: 'gun', n: 3, form: 'line', x: 240, gap: 120, delay: 0.26 },
    { t: 33.0, e: 'swarm', n: 16, form: 'arc', x: 260, gap: 26, delay: 0.05, holdY: 100, lead: false },
    { t: 34.6, e: 'swarm', n: 16, form: 'line', x: 230, gap: 28, delay: 0.05, holdY: 208, lead: false },
    { t: 34.6, e: 'swarm', n: 16, form: 'line', x: 230, gap: 28, delay: 0.05, holdY: 208, lead: false },
    { t: 36.4, e: 'swarm', n: 16, form: 'arc', x: 260, gap: 26, delay: 0.05, holdY: 148, lead: false },
    { t: 34.8, e: 'grunt', n: 8, form: 'arc', x: 240, gap: 44, delay: 0.08, spd: 1.2 },
    { t: 38.1, e: 'dive', n: 6, form: 'v', x: 240, gap: 52, delay: 0.1, spd: 1.25 },
    { t: 41.3, e: 'aim', n: 4, form: 'sides', x: 240, gap: 100, delay: 0.18 },
    { t: 44.6, e: 'elite', n: 1, form: 'center', x: 300 },
    { t: 47.4, e: 'sine', n: 5, form: 'random', delay: 0.11 },
    { t: 50.2, e: 'gun', n: 2, form: 'sides', x: 240, gap: 176, delay: 0.3 },
    { t: 50.5, e: 'swarm', n: 14, form: 'arc', x: 210, gap: 26, delay: 0.05, holdY: 120, lead: false },
    { t: 53.0, e: 'swarm', n: 12, form: 'line', x: 290, gap: 28, delay: 0.05, holdY: 176, lead: false },
    { t: 55.5, e: 'swarm', n: 14, form: 'arc', x: 240, gap: 26, delay: 0.05, holdY: 132, lead: false },
    { t: 53.5, e: 'grunt', n: 8, form: 'line', x: 240, gap: 50, delay: 0.07, spd: 1.22 },
    { t: 56.7, e: 'dive', n: 6, form: 'column', x: 120, gap: 38, delay: 0.1, spd: 1.3 },
    { t: 59.9, e: 'aim', n: 3, form: 'v', x: 240, gap: 66, delay: 0.2 },
    { t: 63.2, e: 'sine', n: 4, form: 'sides', x: 240, gap: 116, delay: 0.13 },
    { t: 65.6, e: 'grunt', n: 5, form: 'arc', x: 240, gap: 46, delay: 0.09 },
    // ---- 小 Boss：门禁守卫（2 阶段） ----
    { t: 70.0, midboss: 'st3_mid', warning: 2.4 },

    // ---- B 轨：旗舰航道 ----
    { t: 1.6, label: '门禁已破 · 旗舰「雷霆」接近', life: 2.4, after: 'mid' },
    { t: 4.8, e: 'grunt', n: 8, form: 'line', x: 240, gap: 50, delay: 0.07, after: 'mid', spd: 1.2 },
    { t: 8.0, e: 'aim', n: 4, form: 'sides', x: 240, gap: 104, delay: 0.16, after: 'mid' },
    { t: 11.2, e: 'dive', n: 7, form: 'random', delay: 0.09, after: 'mid', spd: 1.28 },
    { t: 14.4, e: 'gun', n: 3, form: 'line', x: 240, gap: 116, delay: 0.24, after: 'mid' },
    { t: 17.6, e: 'sine', n: 6, form: 'arc', x: 240, gap: 46, delay: 0.09, after: 'mid' },
    { t: 20.8, e: 'elite', n: 2, form: 'sides', x: 240, gap: 150, delay: 0.5, after: 'mid' },
    { t: 24.8, e: 'grunt', n: 8, form: 'column', x: 380, gap: 38, delay: 0.08, after: 'mid', spd: 1.25 },
    { t: 28.0, e: 'aim', n: 4, form: 'v', x: 240, gap: 62, delay: 0.16, after: 'mid' },
    { t: 31.2, e: 'dive', n: 7, form: 'sides', x: 240, gap: 106, delay: 0.1, after: 'mid', spd: 1.3 },
    { t: 34.4, e: 'gun', n: 2, form: 'sides', x: 240, gap: 168, delay: 0.28, after: 'mid' },
    { t: 37.6, e: 'sine', n: 6, form: 'line', x: 240, gap: 70, delay: 0.09, after: 'mid' },
    { t: 40.8, e: 'elite', n: 1, form: 'center', x: 240, after: 'mid' },
    { t: 44.0, e: 'grunt', n: 8, form: 'arc', x: 240, gap: 44, delay: 0.07, after: 'mid', spd: 1.24 },
    // ---- 关底 Boss：旗舰·雷霆（4 阶段） ----
    { t: 50.0, boss: 'st3_boss', warning: 3.0, after: 'mid' },
  ],
};

export default stage3;
