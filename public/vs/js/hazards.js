/**
 * 地面危险区（毒圈等贴花型 hazard）
 * ------------------------------------------------------------------
 * 由吐毒者的毒弹落地生成：持续 life 秒，玩家站在圈内按 tick 间隔受伤（走既有
 * g.onPlayerHurt → hurtPlayer 的 invuln 框架，因此不会形成每帧连击）。
 * 性能：对象池复用 + 硬上限 + 视野裁剪；绘制阶段2 为极简贴花（2 次 path），
 *       阶段3 换 js/art 烘焙的像素贴花（1 次 drawImage）。
 */
import { bake, spriteDef } from './art/bake.js';
import { allocParticle } from './projectiles.js';

const pool = [];
export const MAX_POOLS = 28;

export function spawnPool(g, x, y, o) {
  const list = g.pools || (g.pools = []);
  if (list.length >= MAX_POOLS) return null;
  const p = pool.length ? pool.pop() : {};
  p.x = x; p.y = y;
  p.r = (o && o.r) || 32;
  p.life = (o && o.life) || 2; p.t = p.life;
  p.dmg = (o && o.dmg) || 6;
  p.tick = (o && o.tick) || 0.7; p.tickT = 0.12;         // 落地 0.12s 后才开始判定，给玩家反应时间
  p.color = (o && o.color) || '#9ccc65';
  p.ph = Math.random() * 6.283;
  list.push(p);
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * 6.283;
    allocParticle(g, x, y, Math.cos(a) * 70, Math.sin(a) * 70, 0.34, 2.6, p.color);
  }
  return p;
}

function freePool(p) { if (pool.length < 48) pool.push(p); }
export function poolSizes() { return pool.length; }

export function updatePools(g, dt) {
  const list = g.pools;
  if (!list || !list.length) return;
  const pl = g.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.t -= dt;
    if (p.t <= 0) { list[i] = list[list.length - 1]; list.pop(); freePool(p); continue; }
    const dx = pl.x - p.x, dy = pl.y - p.y;
    const rr = p.r + pl.r * 0.55;
    if (dx * dx + dy * dy <= rr * rr) {
      p.tickT -= dt;
      if (p.tickT <= 0) {
        p.tickT = p.tick;
        if (g.onPlayerHurt) g.onPlayerHurt(p.dmg, p.x, p.y);
      }
    } else if (p.tickT < p.tick * 0.5) {
      p.tickT = p.tick * 0.5;                             // 离开毒圈后重置部分冷却，避免边缘反复触发
    }
  }
}

/* 贴花批绘制：同色同透明度档合并成一次 fill（与粒子批绘制同思路），
 * 精灵注册后（阶段3）改为每片 1 次 drawImage 的像素贴花。 */
const poolBuckets = new Map();

export function drawPools(ctx, g) {
  const list = g.pools;
  if (!list || !list.length) return;
  const x0 = g.cam.x - g.view.hw - 80, x1 = g.cam.x + g.view.hw + 80;
  const y0 = g.cam.y - g.view.hh - 80, y1 = g.cam.y + g.view.hh + 80;
  if (spriteDef('poisonPool')) {                         // 阶段3：像素贴花（每片 1 次 drawImage）
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const k = Math.min(1, p.t / p.life);
      const pulse = 1 + Math.sin(g.t * 4 + p.ph) * 0.045;
      const frame = ((g.t * 4 + p.ph) | 0) % 2;
      const s2 = bake('poisonPool', 'idle', frame);
      const d = p.r * 2 * pulse;
      ctx.globalAlpha = 0.4 + 0.32 * k;
      ctx.drawImage(s2.c, p.x - d / 2, p.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
    return;
  }
  poolBuckets.clear();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
    const k = Math.min(1, p.t / p.life);
    const a = 0.26 + 0.24 * k;
    const key = p.color + '|' + ((a * 4) | 0);
    let arr = poolBuckets.get(key);
    if (!arr) { arr = []; poolBuckets.set(key, arr); }
    arr.push(p);
  }
  poolBuckets.forEach((arr, key) => {
    const inner = !g.lowPerf && arr.length <= 6;              // 毒圈成片时省略内芯（自适应降质）
    const ci = key.lastIndexOf('|');
    ctx.globalAlpha = (+key.slice(ci + 1) + 0.5) / 4;
    ctx.fillStyle = key.slice(0, ci);
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const pulse = 1 + Math.sin(g.t * 4 + p.ph) * 0.045;
      ctx.ellipse(p.x, p.y, p.r * pulse, p.r * 0.72 * pulse, 0, 0, 6.283185);
      if (inner) ctx.ellipse(p.x, p.y, p.r * 0.55 * pulse, p.r * 0.4 * pulse, 0, 0, 6.283185);
    }
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}
