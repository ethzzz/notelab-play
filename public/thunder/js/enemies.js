/**
 * 敌机：对象池 + 行为状态机（直线 / 正弦 / 瞄准 / 精英）+ 伤害结算 + 掉落
 * ------------------------------------------------------------------
 * 红线3：敌机全对象池（swap-remove 回收），行为参数在 spawn 时从 data 表拷入实例，
 * 运行期不查表、不建闭包、不分配对象。
 * 宽相位：本模块负责重建 g.grids.enemies（供玩家弹/机体撞击查询）。
 */
import { CFG, W, H } from './config.js';
import { ENEMIES, resolveEnemy } from './data/enemies-data.js';
import { explode, spawnText, spawnRing, shake, spawnParticle } from './fx.js';
import { fireAimed, fireSpread, fireRing } from './bullets.js';

const POOL = [];
const CAP = CFG.pool.enemy;

function newObj() {
  return {
    _mark: -1, active: false,
    id: '', def: null, behav: 'straight',
    x: 0, y: 0, x0: 0, y0: 0, vx: 0, vy: 0,
    hp: 1, maxHp: 1, r: 12, speed: 100, accel: 0,
    amp: 0, freq: 1, phase: 0, holdY: -1, holdTime: 0, drift: 0,
    t: 0, age: 0, fireT: 0, fire2T: 0, fireInterval: 0, fireExtra: null,
    firePattern: 'aim', fireCount: 1, fireSpread: 0.4, fireBs: 220, fireDmg: 1,
    ringPhase: 0, enraged: false,
    invuln: 0, hitFlash: 0, score: 100, drop: 0.1, dropCount: 1, elite: false, leader: false,
    shape: 'dart', color: '#fff', color2: '#fff', sizeMul: 1, rot: 0,
    entering: 0, dead: false,
  };
}

function dropAt(list, i) {
  const o = list[i];
  o.active = false; o.def = null; o.fireExtra = null; o.target = null;
  list[i] = list[list.length - 1];
  list.pop();
  if (POOL.length < CAP) POOL.push(o);
}

export function enemyPoolSize() { return POOL.length; }
export function clearEnemies(g) {
  const list = g.enemies;
  while (list.length) { const o = list.pop(); o.active = false; o.def = null; if (POOL.length < CAP) POOL.push(o); }
}

/**
 * 生成敌机
 * @param ref 敌型 id 或简写（'grunt' → s{stage}_grunt）
 * @param opts {x,y,spd(倍率),hpMul,invuln}
 */
export function spawnEnemy(g, ref, x, y, opts) {
  const stage = g.run ? g.run.stage : 1;
  const def = typeof ref === 'string' ? resolveEnemy(ref, stage) : ref;
  if (!def) return null;
  const list = g.enemies;
  if (list.length >= CFG.cap.enemy) return null;
  const e = POOL.length ? POOL.pop() : newObj();
  const o = opts || EMPTY_OPTS;
  const spdMul = o.spd == null ? 1 : o.spd;
  const hpMul = o.hp == null ? 1 : o.hp;
  const dropMul = o.dropMul == null ? 1 : o.dropMul;

  e.active = true; e.dead = false;
  e.def = def; e.id = def.id; e.behav = def.behav;
  e.x = e.x0 = x; e.y = y; e.vx = 0; e.vy = 0;
  e.maxHp = e.hp = Math.max(1, Math.round(def.hp * hpMul * (g.difficulty || 1)));
  e.r = def.r; e.speed = def.speed * spdMul; e.accel = def.move && def.move.accel ? def.move.accel : 0;
  e.amp = def.move && def.move.amp ? def.move.amp : 0;
  e.freq = def.move && def.move.freq ? def.move.freq : 1.8;
  e.phase = g.rng.next() * Math.PI * 2;
  e.holdY = o.holdY != null ? o.holdY : (def.move && def.move.holdY != null ? def.move.holdY : -1);
  e.holdTime = def.move && def.move.holdTime != null ? def.move.holdTime : 0;
  e.drift = def.move && def.move.drift ? def.move.drift : 0;
  e.t = 0; e.age = 0; e.rot = 0;
  e.invuln = o.invuln || 0; e.hitFlash = 0; e.enraged = false;
  e.score = def.score;
  e.drop = Math.min(1, def.drop * dropMul);       // 编队领队必掉（dropMul≫1 → 概率钳到 1）
  e.dropCount = def.dropCount || (dropMul >= 8 ? 2 : 1);
  e.leader = dropMul >= 8;
  e.elite = !!def.elite;
  e.shape = def.shape; e.color = def.color; e.color2 = def.color2; e.sizeMul = def.sizeMul || 1;
  e.entering = 0.35;
  if (def.fire) {
    const f = def.fire;
    e.firePattern = f.pattern; e.fireCount = f.count || 1;
    e.fireSpread = f.spread || 0.4; e.fireBs = f.bs || 220; e.fireDmg = f.dmg || 1;
    e.fireInterval = f.interval || 2;
    e.fireT = f.delay != null ? f.delay : 0.8;
    e.fireExtra = f.extra || null;
    e.fire2T = f.extra ? (f.extra.delay != null ? f.extra.delay : 2.4) : 0;
  } else {
    e.firePattern = ''; e.fireInterval = 0; e.fireT = 0; e.fireExtra = null; e.fire2T = 0;
  }
  e.ringPhase = g.rng.next() * 6.283;
  e._mark = -1;
  list.push(e);
  const sp = g.stats.spawns;
  sp[def.id] = (sp[def.id] || 0) + 1;
  return e;
}
const EMPTY_OPTS = { spd: 1, hp: 1, invuln: 0 };

/** 队形生成（供 stages.js 时间轴调用） */
export function spawnFormation(g, ev) {
  const n = ev.n || 1;
  const gap = ev.gap || 56;
  const cx = ev.x == null ? W * 0.5 : ev.x;
  const y0 = ev.y == null ? -34 : ev.y;
  const opts = SPAWN_OPTS;
  opts.spd = ev.spd == null ? 1 : ev.spd;
  opts.hp = ev.hp == null ? 1 : ev.hp;
  opts.invuln = 0;
  opts.holdY = ev.holdY == null ? null : ev.holdY;
  const list = g.stage.pending;
  const delay = ev.delay || 0;
  const form = ev.form || 'line';
  for (let i = 0; i < n; i++) {
    // 编队领队（首个出场者，且队伍 ≥3 机）必掉道具：保证火力成长节奏可预期
    opts.dropMul = (n >= 3 && i === 0 && ev.lead !== false) ? 12 : 1;
    let x = cx, y = y0;
    switch (form) {
      case 'line':                                   // 横排齐进
        x = cx + (i - (n - 1) / 2) * gap; break;
      case 'v':                                      // V 字（两翼靠前）
        x = cx + (i - (n - 1) / 2) * gap;
        y = y0 - Math.abs(i - (n - 1) / 2) * gap * 0.55; break;
      case 'sides':                                  // 左右两列交替
        x = cx + (i % 2 === 0 ? -1 : 1) * (gap * 0.5 + Math.floor(i / 2) * gap * 0.42);
        y = y0 - Math.floor(i / 2) * 26; break;
      case 'column':                                 // 纵队鱼贯
        x = cx; y = y0 - i * gap; break;
      case 'arc':                                    // 弧形（中间靠前）
        x = cx + (i - (n - 1) / 2) * gap;
        y = y0 + Math.cos((i - (n - 1) / 2) / Math.max(1, n - 1) * 2.2) * 34 - 34; break;
      case 'random':
        x = 40 + g.rng.next() * (W - 80);
        y = y0 - g.rng.next() * 90; break;
      case 'center':
      default:
        x = cx; y = y0; break;
    }
    x = Math.max(24, Math.min(W - 24, x));
    if (delay > 0 && i > 0) list.push(mkPending(g, ev.e, x, y, opts, g.stage.t + delay * i));
    else spawnEnemy(g, ev.e, x, y, opts);
  }
  return n;
}

/** 延迟出场队列条目（复用对象，避免每波分配） */
const PEND_POOL = [];
function mkPending(g, ref, x, y, opts, at) {
  const p = PEND_POOL.length ? PEND_POOL.pop() : { at: 0, ref: '', x: 0, y: 0, spd: 1, hp: 1, dropMul: 1, holdY: null };
  p.at = at; p.ref = ref; p.x = x; p.y = y; p.spd = opts.spd; p.hp = opts.hp;
  p.dropMul = opts.dropMul == null ? 1 : opts.dropMul;
  p.holdY = opts.holdY == null ? null : opts.holdY;
  return p;
}
const SPAWN_OPTS = { spd: 1, hp: 1, invuln: 0, dropMul: 1, holdY: null };

export function updatePending(g) {
  const list = g.stage.pending;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (g.stage.t >= p.at) {
      SPAWN_OPTS.spd = p.spd; SPAWN_OPTS.hp = p.hp; SPAWN_OPTS.invuln = 0;
      SPAWN_OPTS.dropMul = p.dropMul;
      SPAWN_OPTS.holdY = p.holdY;
      spawnEnemy(g, p.ref, p.x, p.y, SPAWN_OPTS);
      list[i] = list[list.length - 1]; list.pop();
      if (PEND_POOL.length < 64) PEND_POOL.push(p);
    }
  }
}

/* ================= 行为 ================= */
export function updateEnemies(g, dt) {
  const list = g.enemies;
  const p = g.player;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    e.t += dt; e.age += dt;
    if (e.invuln > 0) e.invuln -= dt;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.entering > 0) e.entering -= dt;

    switch (e.behav) {
      case 'straight': {
        if (e.accel) e.speed += e.accel * dt;
        e.vy = e.speed;
        // 轻微横向修正（俯冲刃朝玩家方向压一点，制造威胁）
        if (e.accel && p && p.alive) {
          const dx = p.x - e.x;
          e.vx += Math.max(-40, Math.min(40, dx * 0.6)) * dt;
          e.vx *= 0.98;
        }
        e.x += e.vx * dt; e.y += e.vy * dt;
        break;
      }
      case 'sine': {
        e.y += e.speed * dt;
        e.x = e.x0 + Math.sin(e.t * e.freq + e.phase) * e.amp;
        e.rot = Math.cos(e.t * e.freq + e.phase) * 0.35;
        break;
      }
      case 'aimed':
      case 'elite': {
        if (e.holdY >= 0 && e.y < e.holdY) {
          e.y += e.speed * 1.5 * dt;
          if (e.y >= e.holdY) { e.y = e.holdY; e.x0 = e.x; }   // 到位后以当前 x 为漂移中心
        } else {
          // 到位后横向漂移（正弦），停留 holdTime 后加速撤离
          if (e.holdTime > 0 && e.t > e.holdTime + 2.2) e.y += e.speed * 1.15 * dt;
          if (e.drift) {
            e.x = e.x0 + Math.sin(e.t * 0.72 + e.phase) * e.drift;
          }
          e.y += Math.sin(e.t * 1.1 + e.phase) * 6 * dt;
        }
        break;
      }
      default:
        e.y += e.speed * dt;
    }

    // ---- 开火 ----
    if (e.fireInterval > 0 && e.y > 10 && e.y < H - 120 && (!e.holdTime || e.y >= e.holdY - 4)) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT += e.fireInterval * (e.enraged ? 0.62 : 1);
        enemyFire(g, e, e.firePattern, e.fireCount, e.fireSpread, e.fireBs, e.fireDmg);
      }
      if (e.fireExtra) {
        e.fire2T -= dt;
        if (e.fire2T <= 0) {
          const x = e.fireExtra;
          e.fire2T += x.interval * (e.enraged ? 0.7 : 1);
          e.ringPhase += 0.42;
          enemyFire(g, e, x.pattern, x.count || 12, x.spread || 6.283, x.bs || 170, x.dmg || 1, e.ringPhase);
        }
      }
    }

    // 精英狂暴（血量低于 45% 提速开火 + 变色）
    if (e.elite && !e.enraged && e.hp < e.maxHp * 0.45) {
      e.enraged = true;
      spawnRing(g, e.x, e.y, e.r * 0.6, e.r * 2.6, 0.5, e.color2, 3);
      shake(g, 4);
    }

    // ---- 离场回收 ----
    if (e.y > H + 70 || e.x < -90 || e.x > W + 90 || e.hp <= 0) {
      if (e.hp <= 0) killEnemy(g, e);
      else { g.stats.escaped++; onLeave(g, e); }
      dropAt(list, i);
      continue;
    }
  }

  // 网格重建（供下一轮玩家弹/机体查询）
  const grid = g.grids.enemies;
  grid.clear();
  for (let i = 0; i < list.length; i++) grid.insert(list[i]);
}

function enemyFire(g, e, pattern, count, spread, bs, dmg, phase) {
  const col = e.color, col2 = e.color2;
  const o = FIRE_OPTS;
  o.r = e.elite ? 6.5 : 5; o.dmg = dmg; o.kind = e.elite ? 'shell' : 'orb';
  o.color = col; o.color2 = col2;
  switch (pattern) {
    case 'aim': fireAimed(g, e.x, e.y + e.r * 0.6, bs, o); break;
    case 'spread': fireSpread(g, e.x, e.y + e.r * 0.6, count, spread, bs, o); break;
    case 'ring': fireRing(g, e.x, e.y, count, bs, o, phase || 0); break;
    case 'down': fireSpread(g, e.x, e.y + e.r * 0.6, count, spread, bs, o, Math.PI / 2); break;
    default: fireAimed(g, e.x, e.y + e.r * 0.6, bs, o);
  }
  if (g.audio) g.audio.play('eshot', 0.35);
}
const FIRE_OPTS = { r: 5, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffebee' };

function onLeave(g, e) { /* 逃逸计数（自测用），不做惩罚 */ }

/* ================= 伤害 / 击杀 ================= */
export function damageEnemy(g, e, dmg, src) {
  if (!e || !e.active || e.hp <= 0 || e.invuln > 0) return false;
  e.hp -= dmg;
  e.hitFlash = 0.075;
  if (e.hp <= 0) {
    e.hp = 0;
    killEnemy(g, e);
    return true;
  }
  if (src && g.audio) g.audio.play('hit', 0.25);
  return false;
}

function killEnemy(g, e) {
  if (e.dead) return;
  e.dead = true;
  const scale = e.elite ? 2.1 : Math.max(0.5, e.r / 16);
  explode(g, e.x, e.y, scale, e.color, e.color2);
  if (g.audio) g.audio.play(e.elite ? 'explodeBig' : 'explode', e.elite ? 1 : 0.55);
  g.stats.kills++;
  g.run.kills++;
  const gain = e.score;
  g.run.score += gain;
  spawnText(g, e.x, e.y - 6, String(gain), e.elite ? '#ffd740' : '#cfd8dc', e.elite ? 15 : 11);
  g.deps.rollDrop(g, e);
  if (e.elite) { shake(g, 9); g.stats.elites++; }
  g.deps.onEnemyKilled(g, e);
}

/** 最近敌机（追踪导弹用）：敌机数上限 96，线性扫描成本可控且零分配 */
export function nearestEnemy(g, x, y, maxDist) {
  const list = g.enemies;
  let best = null, bd = maxDist * maxDist;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.active || e.hp <= 0) continue;
    const dx = e.x - x, dy = e.y - y;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = e; }
  }
  // Boss 也是合法锁定目标（追踪导弹/链式闪电）
  const bs = g.boss;
  if (bs && bs.active && bs.hp > 0 && bs.state !== 'dying') {
    const dx = bs.x - x, dy = bs.y - y;
    const d = dx * dx + dy * dy;
    if (d < bd) best = bs;
  }
  return best;
}

/** Boss 是否可被伤害（供范围伤害/链路判定复用） */
function bossHittable(g) {
  const bs = g.boss;
  return !!(bs && bs.active && bs.hp > 0 && bs.invuln <= 0 &&
    bs.state !== 'dying' && bs.state !== 'enter');
}

/** 矩形范围伤害（保险/激光扫射用）：走网格，返回命中数 */
const _rect = [];
export function damageRect(g, x0, y0, x1, y1, dmg, killFx) {
  const grid = g.grids.enemies;
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
  const rx = Math.abs(x1 - x0) * 0.5, ry = Math.abs(y1 - y0) * 0.5;
  grid.query(cx, cy, Math.max(rx, ry) * 1.42 + 8, _rect);
  let n = 0;
  for (let i = 0; i < _rect.length; i++) {
    const e = _rect[i];
    if (!e.active || e.hp <= 0) continue;
    if (Math.abs(e.x - cx) > rx + e.r || Math.abs(e.y - cy) > ry + e.r) continue;
    damageEnemy(g, e, dmg, null);
    n++;
  }
  if (bossHittable(g)) {
    const bs = g.boss, parts = bs.parts;
    for (let i = 0; i < parts.length; i++) {
      const px = bs.x + parts[i].dx, py = bs.y + parts[i].dy;
      if (Math.abs(px - cx) > rx + parts[i].r || Math.abs(py - cy) > ry + parts[i].r) continue;
      if (g.deps.damageBoss) g.deps.damageBoss(g, dmg, null);
      n++;
      break;
    }
  }
  return n;
}

/** 圆形范围伤害（EMP 新星 / 溅射） */
export function damageCircle(g, x, y, radius, dmg) {
  const grid = g.grids.enemies;
  grid.query(x, y, radius + 30, _rect);
  let n = 0;
  for (let i = 0; i < _rect.length; i++) {
    const e = _rect[i];
    if (!e.active || e.hp <= 0) continue;
    const dx = e.x - x, dy = e.y - y;
    if (dx * dx + dy * dy > (radius + e.r) * (radius + e.r)) continue;
    damageEnemy(g, e, dmg, null);
    n++;
  }
  if (bossHittable(g)) {
    const bs = g.boss, parts = bs.parts;
    for (let i = 0; i < parts.length; i++) {
      const dx = (bs.x + parts[i].dx) - x, dy = (bs.y + parts[i].dy) - y;
      const rr = radius + parts[i].r;
      if (dx * dx + dy * dy > rr * rr) continue;
      if (g.deps.damageBoss) g.deps.damageBoss(g, dmg, null);
      n++;
      break;
    }
  }
  return n;
}

/** 链式闪电（幻影副武器）：从起点跳 jumps 次，伤害递减，返回命中数 */
const _chainSeen = [];
export function chainLightning(g, x, y, range, jumps, dmg, color) {
  const list = g.enemies;
  let cx = x, cy = y;
  let hitCount = 0;
  _chainSeen.length = 0;
  for (let j = 0; j <= jumps; j++) {
    let best = null, bd = range * range;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.active || e.hp <= 0 || _chainSeen.indexOf(e) >= 0) continue;
      const dx = e.x - cx, dy = e.y - cy;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    // Boss 也可作为链路节点（更近时优先）
    let onBoss = false;
    if (bossHittable(g) && _chainSeen.indexOf(g.boss) < 0) {
      const bs = g.boss;
      const dx = bs.x - cx, dy = bs.y - cy;
      const d = dx * dx + dy * dy;
      if (d < bd || !best) { if (d < range * range) { onBoss = true; best = null; } }
    }
    const node = onBoss ? g.boss : best;
    if (!node) break;
    _chainSeen.push(node);
    // 电弧视觉：沿连线撒粒子
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      spawnParticle(g, cx + (node.x - cx) * t, cy + (node.y - cy) * t,
        g.rng.range(-30, 30), g.rng.range(-30, 30), 0.16, 2.4, color, 2.2, 0);
    }
    if (onBoss) { if (g.deps.damageBoss) g.deps.damageBoss(g, dmg, null); }
    else damageEnemy(g, node, dmg, null);
    hitCount++;
    cx = node.x; cy = node.y;
    dmg *= 0.72;
  }
  if (hitCount && g.audio) g.audio.play('chain', 0.5);
  return hitCount;
}

/* ================= 绘制 ================= */
export function drawEnemies(ctx, g) {
  if (!ctx) return;
  const list = g.enemies, art = g.art;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const spr = art.enemySprite ? art.enemySprite(e.shape, e.color, e.color2, e.r, e.sizeMul) : null;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.rot) ctx.rotate(e.rot);
    if (spr) {
      const k = e.entering > 0 ? 1 + e.entering * 0.35 : 1;
      ctx.drawImage(spr.c, -spr.w * 0.5 * k, -spr.h * 0.5 * k, spr.w * k, spr.h * k);
      g.stats.drawCalls++;
      if (e.hitFlash > 0) {
        ctx.globalAlpha = Math.min(0.85, e.hitFlash * 11);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5, spr.w, spr.h);
        g.stats.drawCalls++;
      }
    } else {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.2832); ctx.fill();
      g.stats.drawCalls++;
    }
    ctx.restore();
    // 精英：发光环 + 血条
    if (e.elite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = e.enraged ? '#ff1744' : e.color2;
      ctx.globalAlpha = 0.45 + Math.sin(g.t * 6) * 0.2;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 8 + Math.sin(g.t * 4) * 2, 0, 6.2832); ctx.stroke();
      ctx.restore();
      const w = e.r * 2.2, ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 13, w, 4);
      ctx.fillStyle = e.enraged ? '#ff5252' : '#69f0ae';
      ctx.fillRect(e.x - w / 2, e.y - e.r - 13, w * ratio, 4);
      g.stats.drawCalls += 3;
    }
  }
}

export { ENEMIES };
