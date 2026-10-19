/**
 * 拾取物系统（磁球 / 炸弹）
 * ------------------------------------------------------------------
 * 掉落由 enemies.js 的 killEnemy 按 data/pickups-data.js 的掉落表掷出；
 * 本模块负责：地面漂浮 → 靠近吸附 → 接触玩家生效 → 对象池回收。
 * 效果：
 *   magnet 磁球 —— g.magnetT = dur，player.js 的宝石吸附通道据此全屏吸取
 *   bomb   炸弹 —— 对视野内全部敌人走 damageEnemy（统一伤害入口）造成 flat 伤害 + 震屏
 * 绘制：优先用 js/art 烘焙的像素精灵，未注册时（或无 DOM 环境）回退到极简色块，不抛错。
 */
import { PICKUPS, DROP_RULE } from './data/pickups-data.js';
import { damageEnemy, getGlow } from './enemies.js';
import { allocFx, allocParticle } from './projectiles.js';
import { bake } from './art/bake.js';
import { playSfx } from './audio.js';
import { pushScreenFx } from './art/screenfx.js';

const pool = [];
const SPRITE_OF = { magnet: 'pickMagnet', bomb: 'pickBomb' };

export function spawnPickup(g, id, x, y) {
  const def = PICKUPS[id];
  if (!def) return null;
  const list = g.pickups || (g.pickups = []);
  if (list.length >= 24) return null;                       // 硬上限：地面拾取物不堆积
  const p = pool.length ? pool.pop() : {};
  p.id = id; p.def = def; p.x = x; p.y = y; p.r = 12;
  p.ph = Math.random() * 6.283; p.vx = 0; p.vy = 0; p.t = 0;
  list.push(p);
  return p;
}

function freePickup(p) { p.def = null; if (pool.length < 48) pool.push(p); }
export function pickupPoolSize() { return pool.length; }

export function updatePickups(g, dt) {
  const list = g.pickups;
  if (!list || !list.length) return;
  const pl = g.player;
  const mag = DROP_RULE.magnetRadius * (g.stats ? g.stats.magnet : 1);
  const mag2 = mag * mag;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.t += dt;
    const dx = pl.x - p.x, dy = pl.y - p.y, d2 = dx * dx + dy * dy;
    if (d2 < mag2) {                                        // 进入吸附范围：滑向玩家
      const d = Math.sqrt(d2) || 1;
      p.vx += dx / d * 1500 * dt; p.vy += dy / d * 1500 * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 460) { p.vx = p.vx / sp * 460; p.vy = p.vy / sp * 460; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    } else if (d2 > 3200 * 3200) {                          // 极远处直接回收（同宝石策略）
      list[i] = list[list.length - 1]; list.pop(); freePickup(p); continue;
    }
    const cr = pl.r + p.r + 4;
    if (d2 < cr * cr) {
      list[i] = list[list.length - 1]; list.pop();
      applyPickup(g, p);
      freePickup(p);
    }
  }
}

/** 拾取生效（导出便于自测直接断言） */
export function applyPickup(g, p) {
  const def = p.def || PICKUPS[p.id];
  if (!def) return false;
  if (def.kind === 'magnet') {
    g.magnetT = Math.min(20, (g.magnetT || 0) + def.dur);
    for (const gem of g.gems) gem.homing = true;            // 立即接管全屏宝石
    ringBurst(g, p.x, p.y, def.color, 14, 200);
  } else if (def.kind === 'bomb') {
    bombBlast(g, p.x, p.y, def.dmg);
  }
  allocFx(g, p.x, p.y - 18, def.name + '!', def.color, 14, -66);
  g.banner = { text: def.banner, life: 1.8 };
  playSfx(def.kind === 'bomb' ? 'boss' : 'pickup');        // 炸弹用低沉轰鸣，磁球用拾取音
  return true;
}

/** 炸弹：视野内全体敌人受 flat 伤害（走 damageEnemy 统一入口）+ 震屏 */
export function bombBlast(g, x, y, dmg) {
  const hw = g.view.hw + 40, hh = g.view.hh + 40;
  const list = g.enemies;
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0) continue;
    if (Math.abs(e.x - g.cam.x) > hw || Math.abs(e.y - g.cam.y) > hh) continue;
    const dx = e.x - x, dy = e.y - y, l = Math.hypot(dx, dy) || 1;
    damageEnemy(g, e, dmg, { kb: 240, kx: dx / l, ky: dy / l, color: '#ffb74d' });
    n++;
  }
  g.shake = Math.min(20, (g.shake || 0) + 15);
  pushScreenFx(g, 'bomb');                             // 屏幕层爆闪演出
  ringBurst(g, x, y, '#ffb74d', 26, 380);
  ringBurst(g, x, y, '#fff3e0', 12, 210);
  return n;
}

function ringBurst(g, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.283;
    allocParticle(g, x, y, Math.cos(a) * speed, Math.sin(a) * speed, 0.5, 3.2, color);
  }
}

export function drawPickups(ctx, g) {
  const list = g.pickups;
  if (!list || !list.length) return;
  const x0 = g.cam.x - g.view.hw - 40, x1 = g.cam.x + g.view.hw + 40;
  const y0 = g.cam.y - g.view.hh - 40, y1 = g.cam.y + g.view.hh + 40;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
    const def = p.def || PICKUPS[p.id];
    const bob = Math.sin(g.t * 3 + p.ph) * 2.6;
    const y = p.y + bob;
    const gs = 44;
    ctx.globalAlpha = 0.4 + Math.sin(g.t * 5 + p.ph) * 0.14;
    ctx.drawImage(getGlow(def.color), p.x - gs / 2, y - gs / 2, gs, gs);
    ctx.globalAlpha = 1;
    const spr = bake(SPRITE_OF[p.id] || 'pickMagnet', 'idle', ((g.t * 3 + p.ph) | 0) % 2);
    if (spr) {
      const w = 26, h = w * spr.h / spr.w;
      ctx.drawImage(spr.c, p.x - w / 2, y - h / 2, w, h);
    } else {                                                // 精灵未注册时的极简回退（阶段3 补齐）
      ctx.fillStyle = def.color;
      ctx.fillRect(p.x - 7, y - 7, 14, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - 3, y - 3, 6, 6);
    }
  }
}
