/**
 * 弹道 / 命中判定 / 战斗特效（伤害飘字、粒子）
 * ------------------------------------------------------------------
 * 弹体种类 kind：
 *   bullet 直线弹（可穿透 pierce、可抛物 grav、可追踪 homing、低帧率下分段子采样防穿模）
 *   sweep  一次性矩形横扫（鞭子）
 *   aura   常驻跟随光环，按 tick 造成范围伤害（大蒜 / 腐化领域）
 *   orbit  绕玩家旋转的碰撞体，按 tick 造成伤害（圣经）
 *   —— 敌方弹幕（eProj）走独立对象池；毒弹落地生成毒圈（js/hazards.js）
 *   nova   以玩家为中心扩张的电环，环带（annulus）触碰伤害 + 麻痹减速；进化形态环后接链式闪电
 *   boom   回旋镖：直线飞出 → 减速折返 → 回收，全穿透并按 tick 反复切割；折返点随等级增加
 * 性能：弹体/粒子/飘字全部走对象池 + swap-remove；范围查询走 enemies 的空间网格；
 *       绘制做视野裁剪、辉光贴图（代替 shadowBlur）、粒子同色批绘制、飘字按字号分组。
 */
import { damageEnemy, queryCircle, queryRect, nearestEnemy, nearestEnemyNot, getGlow } from './enemies.js';
import { weaponStats } from './data/weapons-data.js';
import { bake } from './art/bake.js';
import { spawnPool } from './hazards.js';
import { playSfx } from './audio.js';
import './art/fx.js';

const _hits = [];                       // 复用的查询结果容器
/** 死灵法师骨弹调色板（紫系，覆盖 eproj 默认红系） */
const EPROJ_NECRO_PAL = { y: '#31104f', r: '#7e57c2', R: '#ce93d8', W: '#f3e8ff' };
export const MAX_PARTICLES = 320;
export const MAX_FX = 72;   // 飘字硬上限（第三轮收紧：8 武器同屏时伤害事件更多，守住绘制调用预算）

/* ================= 对象池 ================= */
const projPool = [], partPool = [], fxPool = [];
function allocProj() { return projPool.length ? projPool.pop() : {}; }
function freeProj(b) { b.hit = null; b.wref = null; if (projPool.length < 400) projPool.push(b); }
function freeParticle(q) { if (partPool.length < 800) partPool.push(q); }
function freeFx(f) { if (fxPool.length < 200) fxPool.push(f); }
/** swap-remove：O(1) 删除并回收对象 */
function dropAt(list, i, free) {
  const item = list[i];
  list[i] = list[list.length - 1];
  list.pop();
  if (free) free(item);
  return item;
}
export function poolSizes() { return { proj: projPool.length, part: partPool.length, fx: fxPool.length }; }

export function allocParticle(g, x, y, vx, vy, life, r, color) {
  if (g.particles.length >= MAX_PARTICLES) return null;
  const q = partPool.length ? partPool.pop() : {};
  q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.life = life; q.t = life; q.r = r; q.color = color;
  g.particles.push(q);
  return q;
}

/* ---- 命中星花 / 死亡碎块（独立小池，硬上限，每个仅 1 次 drawImage） ---- */
const sparks = [], shatters = [], sparkPool = [];
const goos = [], gooPool = [];
/** 分裂虫死亡迸溅（阶段3 像素特效，独立小池 + 硬上限） */
export function addGoo(g, x, y) {
  if (goos.length >= 12) return;
  const q = gooPool.length ? gooPool.pop() : {};
  q.x = x; q.y = y; q.t = 0.36; q.life = 0.36;
  goos.push(q);
}
/** 命中星花；crit=true 时用金色大星（暴击专属，第三轮） */
export function addSpark(g, x, y, crit) {
  if (sparks.length >= 24) return;
  const q = sparkPool.length ? sparkPool.pop() : {};
  q.x = x; q.y = y; q.t = 0.22; q.life = 0.22; q.crit = !!crit;
  sparks.push(q);
}
export function addShatter(g, x, y, id, color, color2) {
  if (shatters.length >= 12) return;
  shatters.push({ x, y, t: 0.42, life: 0.42, id, color, color2: color2 || color });
}
export function fxPoolSizes() { return { spark: sparks.length, shatter: shatters.length }; }

export function allocFx(g, x, y, text, color, size, vy) {
  if (g.fx.length >= MAX_FX) return null;
  const f = fxPool.length ? fxPool.pop() : {};
  f.x = x; f.y = y; f.vy = vy || -52; f.life = 0.6; f.t = 0.6;
  f.text = text; f.color = color; f.size = size || 12;
  g.fx.push(f);
  return f;
}

/* ================= 生成 ================= */
export function spawnBullet(g, o) {
  const b = allocProj();
  b.kind = 'bullet'; b.shape = o.shape || 'orb';
  b.x = o.x; b.y = o.y; b.vx = o.vx || 0; b.vy = o.vy || 0;
  b.r = o.r || 6; b.dmg = o.dmg || 1; b.pierce = o.pierce || 0;
  b.life = o.life || 2; b.maxLife = b.life; b.t = 0;
  b.color = o.color || '#fff'; b.grav = o.grav || 0; b.kb = o.kb || 0;
  b.rot = o.rot || 0; b.spin = o.spin || 0; b.hit = null;
  b.homing = o.homing || 0; b.trail = !!o.trail; b.evo = !!o.evo; b.wref = null;
  g.projectiles.push(b);
  return b;
}

export function spawnSweep(g, o) {
  const b = allocProj();
  b.kind = 'sweep'; b.shape = 'arc'; b.x = o.x; b.y = o.y;
  b.ox = o.ox != null ? o.ox : o.x - (o.side || 1) * (o.w / 2 + 6);
  b.oy = o.oy != null ? o.oy : o.y;
  b.hw = o.w / 2; b.hh = o.h / 2; b.r = Math.max(o.w, o.h) / 2;
  b.dmg = o.dmg; b.life = o.life || 0.24; b.maxLife = b.life; b.t = 0;
  b.color = o.color; b.side = o.side || 1; b.kb = o.kb || 0; b.done = false;
  b.rot = 0; b.spin = 0; b.grav = 0; b.vx = 0; b.vy = 0; b.hit = null;
  b.evo = !!o.evo; b.homing = 0; b.trail = false; b.wref = null;
  g.projectiles.push(b);
  return b;
}

export function spawnOrbit(g, o) {
  const b = allocProj();
  b.kind = 'orbit'; b.shape = o.shape || 'book';
  b.ang = o.ang || 0; b.radius = o.radius || 90; b.ospeed = o.ospeed || 2.5;
  b.x = g.player.x; b.y = g.player.y; b.r = o.r || 15; b.dmg = o.dmg;
  b.tick = o.tick || 0.55; b.tickT = 0.05;
  b.life = o.life || 2.4; b.maxLife = b.life; b.t = 0;
  b.color = o.color; b.kb = o.kb || 0; b.rot = 0; b.pierce = 99; b.evo = !!o.evo;
  b.vx = 0; b.vy = 0; b.grav = 0; b.spin = 0; b.hit = null; b.homing = 0; b.trail = false; b.wref = null;
  g.projectiles.push(b);
  return b;
}

/* ---- tick 命中标记（回旋镖 / 电环共用）：两个平行数组 + swap-remove，热路径零分配 ----
 * 弹体对象走池复用，数组只在首次使用时创建一次；hn 为有效长度。
 */
function markTick(b, uid, cd) {
  if (!b.hid) { b.hid = []; b.hcd = []; b.hn = 0; }
  const ids = b.hid;
  for (let i = 0; i < b.hn; i++) if (ids[i] === uid) return false;
  ids[b.hn] = uid; b.hcd[b.hn] = cd; b.hn = b.hn + 1;
  return true;
}
function decayTicks(b, dt) {
  if (!b.hn) return;
  const ids = b.hid, cds = b.hcd;
  for (let i = b.hn - 1; i >= 0; i--) {
    cds[i] -= dt;
    if (cds[i] <= 0) { const l = --b.hn; ids[i] = ids[l]; cds[i] = cds[l]; }
  }
}

/**
 * 雷电环：从玩家位置向外扩张的电环（多重环用 delay 错峰出场）
 * o: { x,y,r0,rMax,expand,thick,dmg,kb,slow,delay,color,evo,chain,chainDmg,chainRange,wref }
 */
export function spawnNova(g, o) {
  const b = allocProj();
  b.kind = 'nova'; b.shape = 'nova';
  b.x = o.x; b.y = o.y; b.pr = o.r0; b.r = o.r0; b.r0 = o.r0; b.rMax = o.rMax;
  b.expand = o.expand || 0.36; b.thick = o.thick || 15;
  b.dmg = o.dmg; b.kb = o.kb || 0; b.slow = o.slow || 0; b.slowMul = o.slowMul || 0.5;
  b.chain = o.chain || 0; b.chainDmg = o.chainDmg || 0.6; b.chainRange = o.chainRange || 260;
  b.t = -(o.delay || 0); b.life = 1e9; b.maxLife = 1e9; b.done = false;
  b.color = o.color || '#6ee7ff'; b.evo = !!o.evo; b.rot = 0; b.spin = 0;
  b.vx = 0; b.vy = 0; b.grav = 0; b.pierce = 99; b.hit = null; b.homing = 0; b.trail = false;
  b.hn = 0; b.wref = o.wref || null;
  g.projectiles.push(b);
  return b;
}

/**
 * 回旋镖：phase 1 直线飞出 → 2 减速折返(0.16s) → 3 回收；回到玩家身边后按 turns 再次掷出
 * o: { x,y,ang,speed,dist,tick,turns,dmg,r,kb,color,evo,spin,wref }
 */
export function spawnBoom(g, o) {
  const b = allocProj();
  b.kind = 'boom'; b.shape = 'boom';
  b.x = o.x; b.y = o.y;
  b.ux = Math.cos(o.ang); b.uy = Math.sin(o.ang);
  b.speed = o.speed; b.sp = o.speed; b.backSp = o.speed * 1.22; b.accel = o.speed * 2.4;
  b.vx = b.ux * b.sp; b.vy = b.uy * b.sp;
  b.dist = o.dist; b.traveled = 0; b.phase = 1; b.turnT = 0; b.turns = o.turns || 0;
  b.r = o.r || 12; b.dmg = o.dmg; b.tick = o.tick || 0.42; b.kb = o.kb || 0;
  b.life = o.life || 7; b.maxLife = b.life; b.t = 0;
  b.rot = o.ang; b.spin = o.spin || 11; b.grav = 0; b.pierce = 99; b.hit = null;
  b.homing = 0; b.trail = false; b.color = o.color || '#ffca28'; b.evo = !!o.evo;
  b.hn = 0; b.wref = o.wref || null;
  g.projectiles.push(b);
  return b;
}

/* ---- 链式闪电折线（进化超武演出）：小池 + 硬上限，每道 1 次 stroke ---- */
const bolts = [], boltPool = [];
export function addBolt(g, x1, y1, x2, y2, color, life) {
  if (bolts.length >= 14) return null;
  const b = boltPool.length ? boltPool.pop() : {};
  b.x1 = x1; b.y1 = y1; b.x2 = x2; b.y2 = y2;
  b.color = color || '#b388ff'; b.life = life || 0.24; b.t = b.life; b.seed = Math.random() * 6.283;
  bolts.push(b);
  return b;
}
export function boltCount() { return bolts.length; }
function freeBolt(b) { if (boltPool.length < 40) boltPool.push(b); }

const _chain = [];                        // 链电已命中 uid（复用数组）
/** 链式闪电：从环心依次跳向最近的未命中敌人，每跳伤害衰减 */
function chainLightning(g, b) {
  _chain.length = 0;
  let sx = b.x, sy = b.y;
  let dmg = b.dmg * b.chainDmg * g.stats.might;
  for (let i = 0; i < b.chain; i++) {
    const e = nearestEnemyNot(g, sx, sy, b.chainRange, _chain);
    if (!e) break;
    addBolt(g, sx, sy, e.x, e.y, b.evo ? '#e1bee7' : b.color, 0.26);
    const dx = e.x - sx, dy = e.y - sy, l = Math.hypot(dx, dy) || 1;
    damageEnemy(g, e, dmg, { kb: b.kb * 0.55, kx: dx / l, ky: dy / l, color: b.color, evo: b.evo });
    _chain.push(e.uid);
    sx = e.x; sy = e.y;
    dmg *= 0.85;
    for (let k = 0; k < 3; k++) {
      const a = Math.random() * 6.283;
      allocParticle(g, e.x, e.y, Math.cos(a) * 120, Math.sin(a) * 120, 0.26, 2.4, b.color);
    }
  }
}

/** 大蒜光环：常驻实体，参数随武器等级/被动实时同步 */
export function ensureAura(g, w, st, def) {
  let a = null;
  for (const p of g.projectiles) if (p.kind === 'aura') { a = p; break; }
  if (!a) {
    a = allocProj();
    a.kind = 'aura'; a.shape = 'aura'; a.x = g.player.x; a.y = g.player.y;
    a.r = 70; a.dmg = 5; a.tick = 0.5; a.tickT = 0;
    a.life = 1e9; a.maxLife = 1e9; a.t = 0; a.rot = 0; a.pierce = 99;
    a.vx = 0; a.vy = 0; a.grav = 0; a.spin = 0; a.hit = null; a.homing = 0; a.trail = false;
    g.projectiles.push(a);
  }
  a.wref = w;
  a.color = (def && def.color) || a.color || '#c5e1a5';
  a.evo = !!(def && def.evolved);
  syncAura(g, a);
  return a;
}

function syncAura(g, a) {
  const w = a.wref;
  if (!w) return;
  const st = weaponStats(w.id, w.level);
  if (!st) return;
  const area = g.stats.area * (st.area || 1);
  a.r = (st.radius || 72) * area;
  a.dmg = st.dmg;
  a.tick = Math.max(0.12, (st.cd || 0.55) * g.stats.cdMul);
  a.kb = st.kb || 20;
}

/** 武器被替换（进化）时清理其常驻实体 */
export function clearWeaponEntities(g, id) {
  const list = g.projectiles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (p.wref && p.wref.id === id) dropAt(list, i, freeProj);
  }
}

/* ================= 敌方弹幕（BOSS 骨矛 / 吐毒者毒弹）——对象池复用 ================= */
const eProjPool = [];
export const MAX_EPROJ = 220;                    // 硬上限：弹幕海也不失控（性能保护）
function allocEProj() { return eProjPool.length ? eProjPool.pop() : {}; }
function freeEProj(b) { b.pool = null; if (eProjPool.length < 260) eProjPool.push(b); }
export function eProjPoolSize() { return eProjPool.length; }

/**
 * o: { x,y,vx,vy,r,dmg,life,color,spin,grav,
 *      kind    'bone'(默认) | 'poison'
 *      maxDist 飞行该距离后落地（毒弹溅出毒圈）
 *      pool    落地/命中后生成的毒圈参数 { r, life, dmg, tick, color }
 *      trail   是否绘制拖尾（阶段3 美术） }
 */
export function spawnEnemyProjectile(g, o) {
  const list = g.eProj;
  if (list.length >= MAX_EPROJ) return null;
  const b = allocEProj();
  b.x = o.x; b.y = o.y; b.vx = o.vx || 0; b.vy = o.vy || 0;
  b.r = o.r || 7; b.dmg = o.dmg || 10;
  b.life = o.life || 3; b.maxLife = b.life; b.t = 0;
  b.color = o.color || '#ffe082'; b.rot = 0; b.spin = o.spin || 0; b.grav = o.grav || 0;
  b.kind = o.kind || 'bone';
  b.maxDist = o.maxDist || 0; b.traveled = 0;
  b.pool = o.pool || null; b.trail = o.trail !== false;
  list.push(b);
  return b;
}

/* ================= 更新 ================= */
export function updateProjectiles(g, dt) {
  const list = g.projectiles, p = g.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    b.t += dt;

    if (b.kind === 'aura') {
      syncAura(g, b);
      b.x = p.x; b.y = p.y; b.rot += dt * 0.6;
      b.tickT -= dt;
      if (b.tickT <= 0) { b.tickT = b.tick; damageInCircle(g, b.x, b.y, b.r, b.dmg, b.kb * 0.6, b); }
      continue;
    }
    if (b.kind === 'orbit') {
      b.ang += b.ospeed * dt;
      b.x = p.x + Math.cos(b.ang) * b.radius;
      b.y = p.y + Math.sin(b.ang) * b.radius;
      b.rot = b.ang + Math.PI / 2;
      b.life -= dt; b.tickT -= dt;
      if (b.tickT <= 0) { b.tickT = b.tick; damageInCircle(g, b.x, b.y, b.r, b.dmg, b.kb, b); }
      if (b.life <= 0) dropAt(list, i, freeProj);
      continue;
    }
    if (b.kind === 'nova') {
      b.t += dt;
      if (b.t < 0) continue;                                  // 多重环延迟出场
      const k = b.t / b.expand;
      if (k < 1) {
        b.pr = b.r;
        b.r = b.r0 + (b.rMax - b.r0) * (1 - (1 - k) * (1 - k));   // easeOut：出环快、末端慢
        damageInRing(g, b);
      } else if (!b.done) {
        b.done = true; b.r = b.rMax;
        if (b.chain > 0) chainLightning(g, b);
      }
      if (b.t >= b.expand + 0.16) dropAt(list, i, freeProj);      // 末端余晖 0.16s
      continue;
    }
    if (b.kind === 'boom') {
      b.life -= dt;
      decayTicks(b, dt);
      if (b.phase === 1) {                                    // 直线飞出
        b.traveled += b.sp * dt;
        b.vx = b.ux * b.sp; b.vy = b.uy * b.sp;
        if (b.traveled >= b.dist) { b.phase = 2; b.turnT = 0.16; b.sp *= 0.42; }   // 减速折返
      } else if (b.phase === 2) {                             // 折返瞬间：掉头 + 继续减速
        b.turnT -= dt;
        const dx = p.x - b.x, dy = p.y - b.y;
        const want = Math.atan2(dy, dx);
        b.ux = Math.cos(want); b.uy = Math.sin(want);
        b.sp = Math.max(b.speed * 0.34, b.sp - b.speed * 0.9 * dt);
        b.vx = b.ux * b.sp; b.vy = b.uy * b.sp;
        if (b.turnT <= 0) { b.phase = 3; b.sp = Math.max(b.sp, b.speed * 0.5); }
      } else {                                                // 回收：朝玩家加速并平滑转向
        const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
        b.sp = Math.min(b.backSp, b.sp + b.accel * dt);
        const want = Math.atan2(dy, dx), cur = Math.atan2(b.vy, b.vx);
        let da = want - cur;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const maxT = 9 * dt;
        const na = cur + Math.max(-maxT, Math.min(maxT, da));
        b.vx = Math.cos(na) * b.sp; b.vy = Math.sin(na) * b.sp;
        b.ux = Math.cos(na); b.uy = Math.sin(na);
        if (d <= p.r + 16) {
          if (b.turns > 0) { b.turns--; relaunchBoom(g, b); }
          else { dropAt(list, i, freeProj); continue; }
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.rot += b.spin * dt;
      if (b.life <= 0) { dropAt(list, i, freeProj); continue; }
      _hits.length = 0;
      queryCircle(g, b.x, b.y, b.r, _hits);
      for (let k2 = 0; k2 < _hits.length; k2++) {
        const e = _hits[k2];
        if (e.dying > 0 || !markTick(b, e.uid, b.tick)) continue;
        const l = Math.hypot(b.vx, b.vy) || 1;
        damageEnemy(g, e, b.dmg * g.stats.might, { kb: b.kb, kx: b.vx / l, ky: b.vy / l, color: b.color, evo: b.evo });
      }
      if (Math.abs(b.x - p.x) > 1600 || Math.abs(b.y - p.y) > 1600) dropAt(list, i, freeProj);
      continue;
    }
    if (b.kind === 'sweep') {
      b.life -= dt;
      if (!b.done) { b.done = true; damageInRect(g, b.x, b.y, b.hw, b.hh, b.dmg, b.kb, b); }
      if (b.life <= 0) dropAt(list, i, freeProj);
      continue;
    }

    /* bullet */
    b.life -= dt;
    if (b.grav) b.vy += b.grav * dt;
    if (b.homing) {
      const tg = nearestEnemy(g, b.x, b.y, 420);
      if (tg) {
        const want = Math.atan2(tg.y - b.y, tg.x - b.x);
        const cur = Math.atan2(b.vy, b.vx);
        let d = want - cur;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        const na = cur + Math.max(-b.homing * dt, Math.min(b.homing * dt, d));
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; b.rot = na;
      }
    }
    if (b.life <= 0) { dropAt(list, i, freeProj); continue; }
    // 位移 + 命中（分段子采样，防止低帧率下高速弹穿模）
    const px = b.x, py = b.y;
    const sx = b.vx * dt, sy = b.vy * dt;
    const stepLen = Math.abs(sx) + Math.abs(sy);
    const subs = stepLen > b.r + 12 ? Math.min(4, Math.ceil(stepLen / (b.r + 12))) : 1;
    let removed = false;
    for (let s2 = 1; s2 <= subs; s2++) {
      b.x = px + sx * s2 / subs;
      b.y = py + sy * s2 / subs;
      if (b.spin) b.rot += b.spin * dt / subs;
      _hits.length = 0;
      queryCircle(g, b.x, b.y, b.r, _hits);
      for (let k = 0; k < _hits.length; k++) {
        const e = _hits[k];
        if (e.dying > 0) continue;
        if (b.hit && b.hit.has(e.uid)) continue;
        const l = Math.hypot(b.vx, b.vy) || 1;
        damageEnemy(g, e, b.dmg * g.stats.might, { kb: b.kb, kx: b.vx / l, ky: b.vy / l, color: b.color, evo: b.evo });
        if (b.pierce > 0) { b.pierce--; (b.hit || (b.hit = new Set())).add(e.uid); }
        else { removed = true; break; }
      }
      if (removed) break;
    }
    if (removed) { dropAt(list, i, freeProj); continue; }
    if (Math.abs(b.x - p.x) > 1500 || Math.abs(b.y - p.y) > 1500) dropAt(list, i, freeProj);
  }
  updateEnemyProjectiles(g, dt);
  updateFx(g, dt);
}

/** 圆形范围伤害（光环 / 轨道体） */
function damageInCircle(g, x, y, r, dmg, kb, src) {
  _hits.length = 0;
  queryCircle(g, x, y, r, _hits);
  for (let i = 0; i < _hits.length; i++) {
    const e = _hits[i];
    if (e.dying > 0) continue;
    const dx = e.x - x, dy = e.y - y, l = Math.hypot(dx, dy) || 1;
    damageEnemy(g, e, dmg * g.stats.might, { kb, kx: dx / l, ky: dy / l, color: src.color, silent: true, evo: src.evo });
  }
}

/** 环带伤害（雷电环）：扫过的环带 [pr-thick, r+thick] 内的敌人各受一次伤害 + 麻痹 */
function damageInRing(g, b) {
  _hits.length = 0;
  queryCircle(g, b.x, b.y, b.r + b.thick, _hits);
  const inner = b.pr - b.thick;
  for (let i = 0; i < _hits.length; i++) {
    const e = _hits[i];
    if (e.dying > 0) continue;
    const dx = e.x - b.x, dy = e.y - b.y;
    const d = Math.hypot(dx, dy) - e.r * 0.6;
    if (d > b.r + b.thick || d < inner) continue;
    if (!markTick(b, e.uid, b.expand + 1)) continue;             // 每道环对同一敌人只结算一次
    const l = Math.hypot(dx, dy) || 1;
    damageEnemy(g, e, b.dmg * g.stats.might, {
      kb: b.kb, kx: dx / l, ky: dy / l, color: b.color, evo: b.evo,
      slow: b.slow, slowMul: b.slowMul,
    });
  }
}

/** 回旋镖回到手上后按剩余折返点再次掷出（优先瞄向最近敌人） */
function relaunchBoom(g, b) {
  const p = g.player;
  const tg = nearestEnemy(g, p.x, p.y, 560);
  let ang;
  if (tg) ang = Math.atan2(tg.y - p.y, tg.x - p.x);
  else ang = Math.atan2(b.uy, b.ux) + 2.2;
  b.x = p.x; b.y = p.y;
  b.ux = Math.cos(ang); b.uy = Math.sin(ang);
  b.sp = b.speed; b.vx = b.ux * b.sp; b.vy = b.uy * b.sp;
  b.traveled = 0; b.phase = 1; b.hn = 0;
  for (let k = 0; k < 3; k++) {
    const a = Math.random() * 6.283;
    allocParticle(g, p.x, p.y, Math.cos(a) * 90, Math.sin(a) * 90, 0.22, 2.2, b.color);
  }
}

/** 矩形范围伤害（鞭子横扫） */
function damageInRect(g, x, y, hw, hh, dmg, kb, src) {
  _hits.length = 0;
  queryRect(g, x, y, hw, hh, _hits);
  for (let i = 0; i < _hits.length; i++) {
    const e = _hits[i];
    if (e.dying > 0) continue;
    damageEnemy(g, e, dmg * g.stats.might, { kb, kx: src.side, ky: 0, color: src.color, evo: src.evo });
  }
}

function updateEnemyProjectiles(g, dt) {
  const p = g.player, list = g.eProj;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    b.t += dt; b.life -= dt;
    if (b.grav) b.vy += b.grav * dt;
    const sx = b.vx * dt, sy = b.vy * dt;
    b.x += sx; b.y += sy;
    b.traveled += Math.abs(sx) + Math.abs(sy);
    if (b.spin) b.rot += b.spin * dt;
    const landed = b.maxDist > 0 && b.traveled >= b.maxDist;
    const expired = b.life <= 0;
    const dx = p.x - b.x, dy = p.y - b.y, rr = p.r + b.r;
    const hitPlayer = dx * dx + dy * dy <= rr * rr;
    if (hitPlayer) {
      // 玩家受击：走既有 invuln 框架（hurtPlayer 内部判定无敌帧）
      if (g.onPlayerHurt) g.onPlayerHurt(b.dmg, b.x, b.y);
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * 6.283;
        allocParticle(g, b.x, b.y, Math.cos(a) * 90, Math.sin(a) * 90, 0.3, 2.6, b.color);
      }
    }
    if (hitPlayer || landed || expired) {
      if (b.pool) spawnPool(g, b.x, b.y, b.pool);          // 毒弹落地/命中 → 留毒圈
      list[i] = list[list.length - 1]; list.pop();
      freeEProj(b);
    }
  }
}

/* ================= 特效更新（飘字 / 粒子 / 金币吸附） ================= */
export function updateFx(g, dt) {
  const p = g.player;
  const fx = g.fx;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.life -= dt; f.y += f.vy * dt; f.vy += 44 * dt;
    if (f.life <= 0) dropAt(fx, i, freeFx);
  }
  const parts = g.particles;
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
    q.vx *= 0.93; q.vy *= 0.93;
    if (q.life <= 0) dropAt(parts, i, freeParticle);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const q = sparks[i]; q.t -= dt;
    if (q.t <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); q.crit = false; if (sparkPool.length < 32) sparkPool.push(q); }
  }
  for (let i = bolts.length - 1; i >= 0; i--) { const q = bolts[i]; q.t -= dt; if (q.t <= 0) { bolts[i] = bolts[bolts.length - 1]; bolts.pop(); freeBolt(q); } }
  for (let i = goos.length - 1; i >= 0; i--) { const q = goos[i]; q.t -= dt; if (q.t <= 0) { goos[i] = goos[goos.length - 1]; goos.pop(); if (gooPool.length < 16) gooPool.push(q); } }
  for (let i = shatters.length - 1; i >= 0; i--) { shatters[i].t -= dt; if (shatters[i].t <= 0) shatters.splice(i, 1); }
  const coins = g.coins3d;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.ph += dt * 6;
    const dx = p.x - c.x, dy = p.y - c.y, d2 = dx * dx + dy * dy;
    if (d2 < 120 * 120) { const d = Math.sqrt(d2) || 1; c.x += dx / d * 320 * dt; c.y += dy / d * 320 * dt; }
    if (d2 < (p.r + 8) * (p.r + 8)) {
      coins.splice(i, 1); g.coins += c.value;
      allocFx(g, c.x, c.y - 10, '+' + c.value + '🪙', '#ffd54f', 12, -50);
      playSfx('pickup');                                     // 节流在 audio 内部
    }
  }
}

/* ================= 绘制（视野裁剪 + 辉光贴图 + 同色批绘制） ================= */
const partBuckets = new Map();

export function drawProjectiles(ctx, g) {
  const low = !!g.lowPerf;
  const x0 = g.cam.x - g.view.hw - 70, x1 = g.cam.x + g.view.hw + 70;
  const y0 = g.cam.y - g.view.hh - 70, y1 = g.cam.y + g.view.hh + 70;
  const list = g.projectiles;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.x < x0 || b.x > x1 || b.y < y0 || b.y > y1) continue;
    b.lowPerf = low;
    switch (b.shape) {
      case 'aura': drawAura(ctx, g, b); break;
      case 'arc': drawSweep(ctx, g, b); break;
      case 'blade': drawBlade(ctx, b); break;
      case 'axe': drawAxe(ctx, b); break;
      case 'book': drawBook(ctx, b); break;
      case 'nova': drawNova(ctx, g, b); break;
      case 'boom': drawBoom(ctx, b); break;
      default: drawOrb(ctx, b); break;
    }
  }
  drawBolts(ctx, g);
}

const ORIENT = Math.PI / 4;
function orientIdx(rot) { const i = Math.round(rot / ORIENT) % 8; return i < 0 ? i + 8 : i; }

function drawOrb(ctx, b) {
  const spr = bake(b.evo ? 'holyOrb' : 'wandOrb', 'spin', (b.t * 12 | 0) % 2);
  const w = b.r * 2.9, h = w;
  if (b.trail) {                                   // 拖尾渐隐：1 次淡贴
    const l = Math.hypot(b.vx, b.vy) || 1;
    ctx.globalAlpha = 0.34;
    ctx.drawImage(spr.c, b.x - b.vx / l * b.r * 2.6 - w * 0.72, b.y - b.vy / l * b.r * 2.6 - h * 0.72, w * 1.44, h * 1.44);
    ctx.globalAlpha = 0.16;
    ctx.drawImage(spr.c, b.x - b.vx / l * b.r * 4.6 - w * 0.5, b.y - b.vy / l * b.r * 4.6 - h * 0.5, w, h);
    ctx.globalAlpha = 1;
  }
  if (!b.lowPerf) {
    const gs = b.r * 4.2;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(getGlow(b.evo ? '#ffd54f' : b.color), b.x - gs / 2, b.y - gs / 2, gs, gs);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
}

function drawBlade(ctx, b) {
  const spr = bake('knife', 'r' + orientIdx(b.rot), 0);
  const w = b.r * 3.6, h = w * spr.h / spr.w;
  ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
}

function drawAxe(ctx, b) {
  const spr = bake('axe', 'r' + orientIdx(b.rot), 0);
  const w = b.r * 3.2, h = w * spr.h / spr.w;
  ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
}

function drawBook(ctx, b) {
  const spr = bake('book', 'idle', 0);
  const w = b.r * 2.1, h = w * spr.h / spr.w;
  if (!b.lowPerf) {
    ctx.globalAlpha = 0.5;
    ctx.drawImage(getGlow(b.evo ? '#ffd54f' : b.color), b.x - b.r * 2.6, b.y - b.r * 2.6, b.r * 5.2, b.r * 5.2);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
}

function drawSweep(ctx, g, b) {
  const k = Math.max(0, Math.min(1, b.life / (b.maxLife || 0.24)));
  const frame = k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
  const name = b.evo ? 'slashEvo' : 'slash';
  const spr = bake(name, 'sweep', frame);
  const hw = b.hw, hh = b.hh;
  const w = hw * 1.15, h = hh * 3.1;
  const cx = b.ox + b.side * hw * 0.62;
  if (frame === 0) {                                  // 残影：淡一帧在后
    const ghost = bake(name, 'sweep', 1);
    ctx.globalAlpha = 0.4;
    ctx.drawImage(ghost.c, cx - b.side * hw * 0.3 - w / 2, b.oy - h / 2, w, h);
    ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 0.35 + 0.65 * k;
  ctx.drawImage(spr.c, cx - w / 2, b.oy - h / 2, w, h);
  ctx.globalAlpha = 1;
}

function drawAura(ctx, g, b) {
  const spr = bake(b.evo ? 'auraRingEvo' : 'auraRing', 'pulse', (g.t * 4 | 0) % 2);
  const pulse = 1 + Math.sin(g.t * 5) * 0.035;
  const d = b.r * 2 * pulse;
  ctx.globalAlpha = 0.5;
  ctx.drawImage(spr.c, b.x - d / 2, b.y - d / 2, d, d);
  ctx.globalAlpha = 0.22;
  ctx.drawImage(spr.c, b.x - d * 0.36, b.y - d * 0.36, d * 0.72, d * 0.72);
  ctx.globalAlpha = 1;
}

/** 扩张电环：烘焙像素电环 1 次 drawImage（阶段3），末端余晖按透明度衰减；
 *  精灵缺失时回退到 1 次 stroke（无 DOM / 未注册环境不抛错） */
function drawNova(ctx, g, b) {
  if (b.t < 0) return;
  const k = Math.min(1, b.t / b.expand);
  const fade = k < 1 ? 1 : Math.max(0, 1 - (b.t - b.expand) / 0.16);
  const spr = bake(b.evo ? 'novaRingEvo' : 'novaRing', 'pulse', (g.t * 14 | 0) % 2);
  if (!spr) {
    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = Math.max(2, b.thick * (1.5 - k * 0.7));
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, 6.283185);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const d = b.r * 2;
  ctx.globalAlpha = 0.92 * fade;
  ctx.drawImage(spr.c, b.x - d / 2, b.y - d / 2, d, d);
  ctx.globalAlpha = 1;
}

/** 回旋镖：1 次 drawImage（阶段1 借用 knife 八向精灵占位，阶段3 换专属像素精灵）
 *  精灵未注册 / 无 DOM 环境下回退到 1 次 fillRect，绝不抛错。 */
function drawBoom(ctx, b) {
  const oi = orientIdx(b.rot);
  const spr = (bake(b.evo ? 'bladeFan' : 'boom', 'r' + oi, 0) || bake('knife', 'r' + oi, 0));
  if (!spr) {
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x - b.r, b.y - b.r * 0.4, b.r * 2, b.r * 0.8);
    return;
  }
  const w = b.r * 3.1, h = w * spr.h / spr.w;
  ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
}

/** 链式闪电折线：每道 1 次 stroke，锯齿中点由 seed 决定（零分配） */
function drawBolts(ctx, g) {
  if (!bolts.length) return;
  const x0 = g.cam.x - g.view.hw - 60, x1 = g.cam.x + g.view.hw + 60;
  const y0 = g.cam.y - g.view.hh - 60, y1 = g.cam.y + g.view.hh + 60;
  ctx.lineCap = 'round';
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i];
    if (b.x1 < x0 && b.x2 < x0) continue;
    if (b.x1 > x1 && b.x2 > x1) continue;
    if (b.y1 < y0 && b.y2 < y0) continue;
    if (b.y1 > y1 && b.y2 > y1) continue;
    const a = Math.max(0, b.t / b.life);
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    ctx.globalAlpha = a;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    for (let s2 = 1; s2 <= 3; s2++) {
      const f = s2 / 4;
      const off = Math.sin(b.seed + s2 * 2.1 + g.t * 26) * Math.min(16, len * 0.11);
      ctx.lineTo(b.x1 + dx * f + nx * off, b.y1 + dy * f + ny * off);
    }
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.globalAlpha = a * 0.75;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawEnemyProjectiles(ctx, g) {
  const list = g.eProj;
  if (!list.length) return;
  const x0 = g.cam.x - g.view.hw - 60, x1 = g.cam.x + g.view.hw + 60;
  const y0 = g.cam.y - g.view.hh - 60, y1 = g.cam.y + g.view.hh + 60;
  // 自适应降质：弹幕海（>20 发）或低帧率时省略每发的辉光贴图，弹幕本体照常绘制
  const glow = !g.lowPerf && list.length <= 12;   // 弹幕海（>12 发）省略辉光与拖尾，本体照常
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (b.x < x0 || b.x > x1 || b.y < y0 || b.y > y1) continue;      // 视野裁剪（第三轮新增）
    const fr = (b.t * 10 | 0) % 2;
    // 死灵法师的骨弹用紫色调色板覆盖（同一精灵矩阵，缓存键带 palKey）
    const spr = b.kind === 'poison' ? (bake('poisonBlob', 'spin', fr) || bake('eproj', 'spin', fr))
      : b.color === '#ce93d8' ? bake('eproj', 'spin', fr, null, false, EPROJ_NECRO_PAL, 'necro')
      : bake('eproj', 'spin', fr);
    const w = b.r * 3.0, h = w;
    if (glow) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(getGlow(b.color || '#ff3d00'), b.x - b.r * 3, b.y - b.r * 3, b.r * 6, b.r * 6);
      ctx.globalAlpha = 1;
    }
    if (spr) {
      if (b.trail && glow) {                               // 拖尾：1 次淡贴（弹幕海/降质时省略）
        const l = Math.hypot(b.vx, b.vy) || 1;
        ctx.globalAlpha = 0.32;
        ctx.drawImage(spr.c, b.x - b.vx / l * b.r * 2.4 - w / 2, b.y - b.vy / l * b.r * 2.4 - h / 2, w, h);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(spr.c, b.x - w / 2, b.y - h / 2, w, h);
    } else { ctx.fillStyle = b.color; ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); }
  }
}

export function drawFx(ctx, g) {
  const x0 = g.cam.x - g.view.hw - 40, x1 = g.cam.x + g.view.hw + 40;
  const y0 = g.cam.y - g.view.hh - 40, y1 = g.cam.y + g.view.hh + 40;
  // 粒子：按「颜色 + 透明度档位」合并成一次填充
  partBuckets.clear();
  const parts = g.particles;
  for (let i = 0; i < parts.length; i++) {
    const q = parts[i];
    if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
    const a = Math.max(0.15, Math.min(1, q.life / q.t));
    const key = q.color + '|' + (a * 4 | 0);
    let arr = partBuckets.get(key);
    if (!arr) { arr = []; partBuckets.set(key, arr); }
    arr.push(q);
  }
  partBuckets.forEach((arr, key) => {
    const ci = key.lastIndexOf('|');
    ctx.globalAlpha = (+key.slice(ci + 1) + 0.5) / 4;
    ctx.fillStyle = key.slice(0, ci);
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      ctx.rect(q.x - q.r * 0.5, q.y - q.r * 0.5, q.r, q.r);
    }
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  // 命中星花（每颗 1 次 drawImage，池上限 24）
  for (let i = 0; i < sparks.length; i++) {
    const q = sparks[i];
    if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
    const k = 1 - q.t / q.life;
    const spr = q.crit ? bake('critStar', 'hit', k < 0.34 ? 0 : k < 0.7 ? 1 : 2)
                         : bake('spark', 'hit', k < 0.34 ? 0 : k < 0.7 ? 1 : 2);
    const w = q.crit ? 26 + k * 22 : 14 + k * 16;          // 暴击：金色大星花
    ctx.globalAlpha = 1 - k * 0.75;
    ctx.drawImage(spr.c, q.x - w / 2, q.y - w / 2, w, w);
    ctx.globalAlpha = 1;
  }
  // 死亡碎块（沿用敌人配色，每颗 1 次 drawImage，池上限 12）
  for (let i = 0; i < shatters.length; i++) {
    const q = shatters[i];
    if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
    const k = 1 - q.t / q.life;
    const spr = bake('shatter', 'die', k < 0.34 ? 0 : k < 0.7 ? 1 : 2, null, false,
      { a: q.color, b: q.color2 }, q.id);
    const w = 16 + k * 22;
    ctx.globalAlpha = 1 - k;
    ctx.drawImage(spr.c, q.x - w / 2, q.y - w / 2, w, w);
    ctx.globalAlpha = 1;
  }
  // 分裂迸溅（每颗 1 次 drawImage，池上限 12）
  for (let i = 0; i < goos.length; i++) {
    const q = goos[i];
    if (q.x < x0 || q.x > x1 || q.y < y0 || q.y > y1) continue;
    const k = 1 - q.t / q.life;
    const spr = bake('splitGoo', 'die', k < 0.34 ? 0 : k < 0.7 ? 1 : 2);
    const w = 18 + k * 20;
    ctx.globalAlpha = 1 - k * 0.8;
    ctx.drawImage(spr.c, q.x - w / 2, q.y - w / 2, w, w);
    ctx.globalAlpha = 1;
  }
  // 伤害飘字：按字号分组，减少 ctx.font 赋值
  const fx = g.fx;
  if (!fx.length) return;
  ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
  const sizes = [11, 12, 14, 17];      // 17 兼作暴击/大额专用字号（第三轮：暴击飘字加大，16 号已退役）
  // 自适应降质：飘字很多时小字号省略黑色描边（暗夜地面上对比度仍足够），守住绘制调用预算
  const outline = fx.length <= 40;
  for (let s = 0; s < sizes.length; s++) {
    const size = sizes[s];
    let started = false;
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i];
      if (f.size !== size || f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
      if (!started) { ctx.font = '800 ' + size + 'px system-ui, sans-serif'; started = true; }
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life / f.t * 1.7));
      if (outline || size >= 14) ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
  }
  ctx.globalAlpha = 1;
}
