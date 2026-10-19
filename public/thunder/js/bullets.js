/**
 * 弹体系统：玩家弹 / 敌弹 双对象池 + 空间网格碰撞 + 弹幕模式库
 * ------------------------------------------------------------------
 * 红线3：子弹全对象池，热路径零分配（候选数组、模式参数均复用模块级容器）。
 * 红线：禁止每帧 O(n²) 全配对 —— 宽相位走 js/grid.js 均匀网格：
 *   · 玩家弹 → 敌机网格（高速弹用扫掠分段查询，防穿模）
 *   · 敌弹   → 玩家单点圆查询（玩家只有 1 个，成本恒定）
 *   · 机体   → 敌机网格（撞击判定）
 * 弹幕模式库（fireAimed / fireSpread / fireRing / fireSpiral / fireWall）同时供
 * 小怪与 Boss（阶段2）使用，Boss 阶段只需换参数组合。
 */
import { CFG, W, H } from './config.js';
import { spawnParticle, sparkHit, shake, spawnRing as spawnRingFx } from './fx.js';

const PB_POOL = [], EB_POOL = [];
const PB_CAP = CFG.pool.playerBullet, EB_CAP = CFG.pool.enemyBullet;
const SUBSTEP = CFG.bullet.substepDist;

/** 复用容器（模块级，避免每帧新建数组） */
const _cand = [];

/* ================= 对象工厂（字段一次声明，后续只赋值） ================= */
function newPB() {
  return {
    _mark: -1, active: false,
    x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0,
    r: 4, w: 4, h: 12, rot: 0, spin: 0,
    dmg: 1, kind: 'shot', color: '#fff', color2: '#fff',
    life: 1.5, t: 0, mov: 'linear', accel: 0, curve: 0, turn: 0,
    target: null, pierce: 0, trail: 0, trailT: 0,
  };
}
function newEB() {
  return {
    _mark: -1, active: false,
    x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, ax: 0, ay: 0,
    r: 5, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffe0e0',
    life: 8, t: 0, mov: 'linear', accel: 0, curve: 0, spin: 0, rot: 0,
    slow: 1, born: 0,
    // 延时雷（Boss/布雷艇）：寿命耗尽时炸成环弹
    burstN: 0, burstBs: 0, burstR: 5, burstDmg: 1, burstColor: '#fff', burstColor2: '#fff',
  };
}

function dropAt(list, i, pool, cap) {
  const o = list[i];
  o.active = false;
  list[i] = list[list.length - 1];
  list.pop();
  if (pool.length < cap) pool.push(o);
}

export function clearBullets(g) {
  const pb = g.pbullets, eb = g.ebullets;
  while (pb.length) { const o = pb.pop(); o.active = false; if (PB_POOL.length < PB_CAP) PB_POOL.push(o); }
  while (eb.length) { const o = eb.pop(); o.active = false; if (EB_POOL.length < EB_CAP) EB_POOL.push(o); }
}

export function bulletStats(g) {
  return { player: g.pbullets.length, enemy: g.ebullets.length, poolP: PB_POOL.length, poolE: EB_POOL.length };
}

/* ================= 生成：玩家弹 ================= */
/**
 * @param o {x,y,vx,vy,r,dmg,kind,color,color2,life,mov,accel,curve,turn,target,pierce,trail,w,h}
 */
export function spawnPlayerBullet(g, o) {
  const list = g.pbullets;
  if (list.length >= CFG.cap.playerBullet) return null;
  const b = PB_POOL.length ? PB_POOL.pop() : newPB();
  b.active = true;
  b.x = b.px = o.x; b.y = b.py = o.y;
  b.vx = o.vx || 0; b.vy = o.vy || 0;
  b.r = o.r || 4; b.w = o.w || b.r * 2; b.h = o.h || b.r * 3;
  b.dmg = o.dmg || 1; b.kind = o.kind || 'shot';
  b.color = o.color || '#ffffff'; b.color2 = o.color2 || b.color;
  b.life = o.life || 1.6; b.t = b.life;
  b.mov = o.mov || 'linear'; b.accel = o.accel || 0; b.curve = o.curve || 0;
  b.turn = o.turn || 0; b.target = o.target || null;
  b.pierce = o.pierce || 0; b.trail = o.trail || 0; b.trailT = 0;
  b.rot = o.rot || 0; b.spin = o.spin || 0;
  b._mark = -1;
  list.push(b);
  return b;
}

/* ================= 生成：敌弹 ================= */
export function spawnEnemyBullet(g, o) {
  const list = g.ebullets;
  if (list.length >= CFG.cap.enemyBullet) return null;
  const b = EB_POOL.length ? EB_POOL.pop() : newEB();
  b.active = true;
  b.x = b.px = o.x; b.y = b.py = o.y;
  b.vx = o.vx || 0; b.vy = o.vy || 0;
  b.ax = o.ax || 0; b.ay = o.ay || 0;
  b.r = o.r || 5; b.dmg = o.dmg || 1;
  b.kind = o.kind || 'orb';
  b.color = o.color || '#ff5252'; b.color2 = o.color2 || '#ffebee';
  b.life = o.life || 9; b.t = b.life;
  b.mov = o.mov || 'linear'; b.accel = o.accel || 0; b.curve = o.curve || 0;
  b.spin = o.spin || 0; b.rot = o.rot || 0;
  b.slow = 1; b.born = g.t;
  b.burstN = o.burstN || 0; b.burstBs = o.burstBs || 0;
  b.burstR = o.burstR == null ? 5 : o.burstR;
  b.burstDmg = o.burstDmg == null ? 1 : o.burstDmg;
  b.burstColor = o.burstColor || b.color; b.burstColor2 = o.burstColor2 || b.color2;
  b._mark = -1;
  list.push(b);
  return b;
}

/* ================= 弹幕模式库 ================= */
/**
 * 敌弹参数 scratch（红线3：模式库每次调用不分配对象）。
 * fill() 负责把所有字段写满，避免上一次调用的残留值污染。
 */
const EO = {
  x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, r: 5, dmg: 1, kind: 'orb',
  color: '#ff5252', color2: '#ffebee', life: 9, mov: 'linear', accel: 0,
  curve: 0, spin: 0, rot: 0,
  burstN: 0, burstBs: 0, burstR: 5, burstDmg: 1, burstColor: '#fff', burstColor2: '#fff',
};
function fill(o, r, dmg, kind, color, color2, mov, accel, curve, life) {
  EO.r = r == null ? 5 : r;
  EO.dmg = dmg == null ? 1 : dmg;
  EO.kind = kind || 'orb';
  EO.color = color || '#ff5252';
  EO.color2 = color2 || '#ffebee';
  EO.mov = mov || 'linear';
  EO.accel = accel || 0;
  EO.curve = curve || 0;
  EO.life = life || 9;
  EO.ax = 0; EO.ay = 0; EO.spin = 0; EO.rot = 0;
  // 延时雷参数透传（Boss「布雷」弹幕到期炸成环）
  EO.burstN = (o && o.burstN) || 0;
  EO.burstBs = (o && o.burstBs) || 0;
  EO.burstR = o && o.burstR != null ? o.burstR : 5;
  EO.burstDmg = o && o.burstDmg != null ? o.burstDmg : 1;
  EO.burstColor = (o && o.burstColor) || EO.color;
  EO.burstColor2 = (o && o.burstColor2) || EO.color2;
  return EO;
}
function opt(o, k, dflt) { return o && o[k] != null ? o[k] : dflt; }

/** 朝玩家瞄准（无玩家/已阵亡时朝正下方） */
function aimAngle(g, x, y) {
  const p = g.player;
  if (!p || !p.alive) return Math.PI / 2;
  return Math.atan2(p.y - y, p.x - x);
}

/** 瞄准单发 */
export function fireAimed(g, x, y, speed, o) {
  const a = aimAngle(g, x, y);
  const e = fill(o, opt(o, 'r', 5), opt(o, 'dmg', 1), opt(o, 'kind', 'orb'),
    opt(o, 'color', null), opt(o, 'color2', null), opt(o, 'mov', 'linear'),
    opt(o, 'accel', 0), opt(o, 'curve', 0), opt(o, 'life', 9));
  e.x = x; e.y = y;
  e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed;
  return spawnEnemyBullet(g, e);
}

/** 扇形弹：count 发，总张角 spread（弧度），baseAng=null 时瞄准玩家 */
export function fireSpread(g, x, y, count, spread, speed, o, baseAng) {
  const center = baseAng == null ? aimAngle(g, x, y) : baseAng;
  const n = Math.max(1, count | 0);
  const step = n > 1 ? spread / (n - 1) : 0;
  const start = center - spread * 0.5;
  let last = null;
  for (let i = 0; i < n; i++) {
    const a = start + step * i;
    const e = fill(o, opt(o, 'r', 5), opt(o, 'dmg', 1), opt(o, 'kind', 'orb'),
      opt(o, 'color', null), opt(o, 'color2', null), opt(o, 'mov', 'linear'),
      opt(o, 'accel', 0), opt(o, 'curve', 0), opt(o, 'life', 9));
    e.x = x; e.y = y;
    e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed;
    last = spawnEnemyBullet(g, e);
  }
  return last;
}

/** 环弹：count 发均分 360°，phase 为起始角 */
export function fireRing(g, x, y, count, speed, o, phase) {
  const n = Math.max(3, count | 0);
  const p0 = phase || 0;
  let last = null;
  for (let i = 0; i < n; i++) {
    const a = p0 + (i / n) * Math.PI * 2;
    const e = fill(o, opt(o, 'r', 5), opt(o, 'dmg', 1), opt(o, 'kind', 'orb'),
      opt(o, 'color', null), opt(o, 'color2', null), opt(o, 'mov', 'linear'),
      opt(o, 'accel', 0), opt(o, 'curve', 0), opt(o, 'life', 9));
    e.x = x; e.y = y;
    e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed;
    last = spawnEnemyBullet(g, e);
  }
  return last;
}

/** 螺旋臂：arms 条臂，相位随 time 推进（Boss 主用） */
export function fireSpiral(g, x, y, arms, speed, time, o) {
  const n = Math.max(1, arms | 0);
  const p0 = time * opt(o, 'spinRate', 2.2);
  let last = null;
  for (let i = 0; i < n; i++) {
    const a = p0 + (i / n) * Math.PI * 2;
    const e = fill(o, opt(o, 'r', 5), opt(o, 'dmg', 1), opt(o, 'kind', 'orb'),
      opt(o, 'color', null), opt(o, 'color2', null), opt(o, 'mov', 'linear'),
      opt(o, 'accel', 0), opt(o, 'curve', 0), opt(o, 'life', 9));
    e.x = x; e.y = y;
    e.vx = Math.cos(a) * speed; e.vy = Math.sin(a) * speed;
    last = spawnEnemyBullet(g, e);
  }
  return last;
}

/** 横向弹墙：铺 count 发向下压，gapIdx/gapIdx+1 两列留缺口（走位压力） */
export function fireWall(g, y, count, speed, gapIdx, o) {
  const n = Math.max(2, count | 0);
  const step = (W - 60) / (n - 1);
  for (let i = 0; i < n; i++) {
    if (gapIdx >= 0 && (i === gapIdx || i === gapIdx + 1)) continue;
    const e = fill(o, opt(o, 'r', 6), opt(o, 'dmg', 1), opt(o, 'kind', 'shell'),
      opt(o, 'color', null), opt(o, 'color2', null), 'linear', 0, 0, opt(o, 'life', 9));
    e.x = 30 + step * i; e.y = y;
    e.vx = 0; e.vy = speed;
    spawnEnemyBullet(g, e);
  }
}

/** 延时雷炸开（Boss「布雷」弹幕）：环弹 + 火花 + 音效 */
const BO = {
  x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, r: 5, dmg: 1, kind: 'orb',
  color: '#ff5252', color2: '#ffebee', life: 9, mov: 'linear', accel: 0,
  curve: 0, spin: 0, rot: 0,
  burstN: 0, burstBs: 0, burstR: 5, burstDmg: 1, burstColor: '#fff', burstColor2: '#fff',
};
export function burstMine(g, b) {
  BO.r = b.burstR; BO.dmg = b.burstDmg; BO.kind = 'orb';
  BO.color = b.burstColor; BO.color2 = b.burstColor2;
  BO.mov = 'linear'; BO.accel = 0; BO.curve = 0; BO.life = 7;
  BO.ax = 0; BO.ay = 0; BO.spin = 0; BO.rot = 0;
  BO.burstN = 0; BO.burstBs = 0;
  fireRing(g, b.x, b.y, b.burstN, b.burstBs || 150, BO, g.rng.next() * 6.283);
  spawnRingFx(g, b.x, b.y, 2, b.r * 3.2, 0.3, b.burstColor2, 2.4);
  sparkHit(g, b.x, b.y, b.burstColor2);
  if (g.audio) g.audio.play('explode', 0.4);
}

/** 清屏：消除全部敌弹（保险用），每颗折算少量分数并迸出粒子 */
export function clearEnemyBullets(g, scorePer, quiet) {
  const eb = g.ebullets;
  let n = 0;
  for (let i = eb.length - 1; i >= 0; i--) {
    const b = eb[i];
    if (!quiet) {
      spawnParticle(g, b.x, b.y, 0, -40, 0.28, 2.6, b.color2 || '#fff', 2.4, 0);
      n++;
    }
    dropAt(eb, i, EB_POOL, EB_CAP);
  }
  if (scorePer && n) g.run.score += n * scorePer;
  return n;
}

/** 反弹：把敌弹变成玩家弹（堡垒能量盾） */
export function reflectBullet(g, b) {
  const dmg = 2 + b.dmg;
  const sp = Math.max(320, Math.hypot(b.vx, b.vy) * 1.5);
  spawnPlayerBullet(g, {
    x: b.x, y: b.y, vx: 0, vy: -sp, r: b.r * 0.9, dmg,
    kind: 'shot', color: '#ffe082', color2: '#fff8e1', life: 1.2,
  });
}

/* ================= 更新 ================= */
/**
 * 主更新：移动 + 碰撞。调用顺序（main.js 每帧）：
 *   1) 敌机网格重建（enemies.buildGrid）
 *   2) updateBullets
 *   3) 敌弹网格重建（本函数内部完成，供下一帧玩家判定）
 */
export function updateBullets(g, dt) {
  const rng = g.rng;
  const ebScale = g.fx.ebScale;          // 时停力场：敌弹时间缩放
  const edt = dt * ebScale;

  /* ---- 玩家弹 ---- */
  const pb = g.pbullets;
  const egrid = g.grids.enemies;
  for (let i = pb.length - 1; i >= 0; i--) {
    // 数组可能被外部收缩（清屏/反弹等）→ 重新对齐游标，杜绝读到 undefined
    if (i >= pb.length) { i = pb.length; continue; }
    const b = pb[i];
    if (!b) continue;
    b.px = b.x; b.py = b.y;

    if (b.mov === 'homing') {
      let tx = b.x, ty = b.y - 100, hasT = false;
      if (b.target && b.target.active && b.target.hp > 0) { tx = b.target.x; ty = b.target.y; hasT = true; }
      else {
        const t = g.deps.nearestEnemy ? g.deps.nearestEnemy(g, b.x, b.y, 420) : null;
        if (t) { b.target = t; tx = t.x; ty = t.y; hasT = true; }
      }
      if (hasT) {
        const want = Math.atan2(ty - b.y, tx - b.x);
        let cur = Math.atan2(b.vy, b.vx);
        let d = want - cur;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        const maxTurn = b.turn * dt;
        cur += Math.max(-maxTurn, Math.min(maxTurn, d));
        const sp = Math.min(760, Math.hypot(b.vx, b.vy) + 900 * dt);
        b.vx = Math.cos(cur) * sp; b.vy = Math.sin(cur) * sp;
        b.rot = cur + Math.PI / 2;
      }
      if (b.trail && (b.trailT -= dt) <= 0) {
        b.trailT = 0.02;
        spawnParticle(g, b.x, b.y, rng.range(-14, 14), rng.range(-10, 30), 0.2, 2.2, b.color2, 2.6, 0);
      }
    } else if (b.mov === 'curve') {
      const c = Math.cos(b.curve * dt), s = Math.sin(b.curve * dt);
      const nvx = b.vx * c - b.vy * s, nvy = b.vx * s + b.vy * c;
      b.vx = nvx; b.vy = nvy;
    }
    if (b.accel) {
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const ns = Math.max(60, sp + b.accel * dt);
      b.vx = b.vx / sp * ns; b.vy = b.vy / sp * ns;
    }

    b.x += b.vx * dt; b.y += b.vy * dt;
    b.t -= dt;
    if (b.spin) b.rot += b.spin * dt;

    // 出界 / 超时回收
    if (b.t <= 0 || b.y < -40 || b.y > H + 40 || b.x < -40 || b.x > W + 40) {
      dropAt(pb, i, PB_POOL, PB_CAP);
      continue;
    }

    // ---- 命中敌机（扫掠查询） ----
    const dist = Math.hypot(b.x - b.px, b.y - b.py);
    const rr = b.r + 6;
    if (dist > SUBSTEP) egrid.querySegment(b.px, b.py, b.x, b.y, rr, SUBSTEP, _cand, g.frame);
    else egrid.query((b.x + b.px) * 0.5, (b.y + b.py) * 0.5, rr + dist * 0.5, _cand);
    let dead = false;
    for (let k = 0; k < _cand.length; k++) {
      const e = _cand[k];
      if (!e.active || e.hp <= 0 || e.invuln > 0) continue;
      const dx = e.x - b.x, dy = e.y - b.y;
      const rad = e.r + b.r;
      if (dx * dx + dy * dy > rad * rad) {
        // 扫掠情况下再补一次“线段到圆心”最近距离检测，避免高速漏判
        if (dist <= SUBSTEP) continue;
        const t = Math.max(0, Math.min(1, ((e.x - b.px) * (b.x - b.px) + (e.y - b.py) * (b.y - b.py)) / (dist * dist)));
        const cx = b.px + (b.x - b.px) * t, cy = b.py + (b.y - b.py) * t;
        const ddx = e.x - cx, ddy = e.y - cy;
        if (ddx * ddx + ddy * ddy > rad * rad) continue;
      }
      g.deps.damageEnemy(g, e, b.dmg, b);
      sparkHit(g, b.x, b.y, b.color2);
      if (b.pierce > 0) { b.pierce--; b.dmg *= 0.8; }
      else { dead = true; break; }
    }
    // ---- 命中 Boss（单实体，逐部位扫掠判定；AABB 先行剔除） ----
    if (!dead) {
      const bs = g.boss;
      const bR = (bs && bs.boundR) || 40;
      if (bs && bs.active && bs.invuln <= 0 && bs.state !== 'dying' && bs.state !== 'enter' &&
          b.y > bs.y - bR && b.y < bs.y + bR &&
          b.x > bs.x - bR && b.x < bs.x + bR) {
        if (g.deps.bossSegmentHit(bs, b.px, b.py, b.x, b.y, b.r) >= 0) {
          g.deps.damageBoss(g, b.dmg, b);
          sparkHit(g, b.x, b.y, b.color2);
          if (b.pierce > 0) { b.pierce--; b.dmg *= 0.8; }
          else dead = true;
        }
      }
    }
    if (dead) dropAt(pb, i, PB_POOL, PB_CAP);
  }

  /* ---- 敌弹 ---- */
  const eb = g.ebullets;
  const p = g.player;
  const canHit = p && p.alive && p.invuln <= 0 && !g.bomb.grace;
  for (let i = eb.length - 1; i >= 0; i--) {
    // 玩家阵亡会触发怜悯清屏（clearEnemyBullets）→ 数组被清空，游标必须重新对齐
    if (i >= eb.length) { i = eb.length; continue; }
    const b = eb[i];
    if (!b) continue;
    b.px = b.x; b.py = b.y;
    if (b.mov === 'curve') {
      const c = Math.cos(b.curve * edt), s = Math.sin(b.curve * edt);
      const nvx = b.vx * c - b.vy * s, nvy = b.vx * s + b.vy * c;
      b.vx = nvx; b.vy = nvy;
    } else if (b.mov === 'accel') {
      b.vx += b.ax * edt; b.vy += b.ay * edt;
    } else if (b.mov === 'homing') {
      if (p && p.alive) {
        const want = Math.atan2(p.y - b.y, p.x - b.x);
        let cur = Math.atan2(b.vy, b.vx);
        let d = want - cur;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        const mt = (b.curve || 1.6) * edt;
        cur += Math.max(-mt, Math.min(mt, d));
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(cur) * sp; b.vy = Math.sin(cur) * sp;
      }
    }
    b.x += b.vx * edt; b.y += b.vy * edt;
    b.t -= edt;
    if (b.spin) b.rot += b.spin * edt;

    const off = b.y > H + 46 || b.y < -120 || b.x < -60 || b.x > W + 60;
    if (b.t <= 0 || off) {
      // 延时雷到期（未出界）→ 炸成环弹
      if (!off && b.burstN > 0) burstMine(g, b);
      dropAt(eb, i, EB_POOL, EB_CAP);
      continue;
    }

    // ---- 命中玩家（玩家单点查询，成本恒定） ----
    if (canHit) {
      const dx = b.x - p.x, dy = b.y - p.y;
      const rad = b.r + CFG.player.hitR;
      if (dx * dx + dy * dy <= rad * rad) {
        dropAt(eb, i, EB_POOL, EB_CAP);
        if (g.deps.hurtPlayer) g.deps.hurtPlayer(g, b.dmg, b.x, b.y);
        continue;
      }
    }
    // ---- 堡垒能量盾：正面扇区拦截 + 反弹 ----
    if (g.shield.active && g.shield.mode === 'reflect') {
      const s = g.shield;
      const dx = b.x - p.x, dy = b.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < s.radius + b.r && d > 4) {
        const a = Math.atan2(dy, dx);
        let diff = a - s.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < s.arc) {
          dropAt(eb, i, EB_POOL, EB_CAP);
          reflectBullet(g, b);
          sparkHit(g, b.x, b.y, '#ffe082');
          s.hits++;
          continue;
        }
      }
    }
  }

  // 敌弹网格重建（供玩家机体撞击查询/下一帧使用）
  const ebgrid = g.grids.ebullets;
  ebgrid.clear();
  for (let i = 0; i < eb.length; i++) ebgrid.insert(eb[i]);
}

/** 机体撞击敌机（在 player.js 每帧调用；用敌机网格做宽相位） */
export function checkBodyCollision(g) {
  const p = g.player;
  if (!p || !p.alive || p.invuln > 0) return false;
  const egrid = g.grids.enemies;
  egrid.query(p.x, p.y, CFG.player.bodyR + 26, _cand);
  for (let i = 0; i < _cand.length; i++) {
    const e = _cand[i];
    if (!e.active || e.hp <= 0) continue;
    const dx = e.x - p.x, dy = e.y - p.y;
    const rad = e.r + CFG.player.hitR + 2;
    if (dx * dx + dy * dy <= rad * rad) {
      g.deps.damageEnemy(g, e, 4, null);
      if (g.deps.hurtPlayer) g.deps.hurtPlayer(g, 1, e.x, e.y);
      shake(g, 6);
      return true;
    }
  }
  return false;
}

/* ================= 绘制 ================= */
export function drawPlayerBullets(ctx, g) {
  if (!ctx) return;
  const pb = g.pbullets, art = g.art;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < pb.length; i++) {
    const b = pb[i];
    const spr = art.bulletSprite ? art.bulletSprite('p_' + b.kind, b.color, b.color2, b.r, b.w, b.h) : null;
    if (spr) {
      if (b.kind === 'laser') {
        ctx.drawImage(spr.c, b.x - spr.w * 0.5, b.y - spr.h * 0.5, spr.w, spr.h);
      } else if (b.kind === 'missile') {
        ctx.save();
        ctx.translate(b.x, b.y); ctx.rotate(b.rot);
        ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5, spr.w, spr.h);
        ctx.restore();
      } else {
        ctx.drawImage(spr.c, b.x - spr.w * 0.5, b.y - spr.h * 0.5, spr.w, spr.h);
      }
      g.stats.drawCalls++;
      continue;
    }
    // 无美术后端（极端回退）：纯色几何
    ctx.fillStyle = b.color;
    if (b.kind === 'laser') ctx.fillRect(b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h);
    else { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fill(); }
    g.stats.drawCalls++;
  }
  ctx.restore();
}

export function drawEnemyBullets(ctx, g) {
  if (!ctx) return;
  const eb = g.ebullets, art = g.art;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < eb.length; i++) {
    const b = eb[i];
    const spr = art.bulletSprite ? art.bulletSprite('e_' + b.kind, b.color, b.color2, b.r, b.r * 2, b.r * 2) : null;
    if (spr) {
      ctx.drawImage(spr.c, b.x - spr.w * 0.5, b.y - spr.h * 0.5, spr.w, spr.h);
      g.stats.drawCalls++;
      continue;
    }
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.2832); ctx.fill();
    g.stats.drawCalls++;
  }
  ctx.restore();
}
