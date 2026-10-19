/**
 * 特效层：粒子 / 冲击环 / 命中火花 / 飘字 / 震屏 / 闪白
 * ------------------------------------------------------------------
 * 全部对象池 + swap-remove（红线3：热路径零分配）。
 * 粒子上限 CFG.pool.particle；超限时直接丢弃最老的（覆盖式回收），不扩容不卡顿。
 * 无 ctx（node 无头）时 update 正常跑、draw 直接返回，逻辑与画面解耦（红线4）。
 */
import { CFG } from './config.js';

const partPool = [], ringPool = [], textPool = [];
const PART_MAX = CFG.pool.particle, RING_MAX = 40, TEXT_MAX = 28;

function allocPart() {
  return partPool.length ? partPool.pop() : {
    x: 0, y: 0, vx: 0, vy: 0, life: 0, t: 0, r: 2, color: '#fff',
    drag: 0, grav: 0, glow: 0, spin: 0, rot: 0, shape: 0,
  };
}
function allocRing() {
  return ringPool.length ? ringPool.pop() : { x: 0, y: 0, r0: 0, r1: 0, life: 0, t: 0, color: '#fff', w: 3 };
}
function allocText() {
  return textPool.length ? textPool.pop() : { x: 0, y: 0, vy: -46, life: 0, t: 0, str: '', color: '#fff', size: 12 };
}

export function fxPoolSizes() { return { part: partPool.length, ring: ringPool.length, text: textPool.length }; }

/** 单颗粒子（最底层原语） */
export function spawnParticle(g, x, y, vx, vy, life, r, color, drag, grav) {
  const list = g.particles;
  let p;
  if (list.length >= PART_MAX) {
    // 覆盖式回收（轮转游标，O(1)）：保持硬上限、不分配、不做数组搬移
    const idx = g._partCursor = ((g._partCursor || 0) + 1) % list.length;
    p = list[idx];
  } else {
    p = allocPart();
    list.push(p);
  }
  p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.t = life; p.r = r; p.color = color;
  p.drag = drag || 0; p.grav = grav || 0; p.rot = 0; p.spin = 0; p.shape = 0;
  return p;
}

/** 冲击环（爆炸/EMP/护盾展开） */
export function spawnRing(g, x, y, r0, r1, life, color, w) {
  if (g.rings.length >= RING_MAX) return null;
  const r = allocRing();
  r.x = x; r.y = y; r.r0 = r0; r.r1 = r1; r.life = life; r.t = life;
  r.color = color; r.w = w || 3;
  g.rings.push(r);
  return r;
}

/** 飘字（分数弹出 / 道具提示） */
export function spawnText(g, x, y, str, color, size, vy) {
  if (g.texts.length >= TEXT_MAX) return null;
  const f = allocText();
  f.x = x; f.y = y; f.str = str; f.color = color; f.size = size || 12;
  f.life = 0.72; f.t = 0.72; f.vy = vy == null ? -46 : vy;
  g.texts.push(f);
  return f;
}

/** 命中火花（极短，2~4 颗） */
export function sparkHit(g, x, y, color) {
  const rng = g.rng;
  for (let i = 0; i < 3; i++) {
    const a = rng.next() * Math.PI * 2, s = 60 + rng.next() * 130;
    spawnParticle(g, x, y, Math.cos(a) * s, Math.sin(a) * s, 0.14 + rng.next() * 0.1, 1.6, color, 3.2, 0);
  }
}

/**
 * 爆炸：核心闪光 + 碎片 + 冲击环 + 震屏
 * @param scale 0.5(小怪) ~ 2.6(Boss)
 */
export function explode(g, x, y, scale, color, color2) {
  const rng = g.rng;
  let n = Math.min(30, Math.round(7 + scale * 9));
  if (g.lowPerf) n = (n >> 1) + 1;
  const c1 = color || '#ffb74d', c2 = color2 || '#fff59d';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next() * 0.5;
    const sp = (58 + rng.next() * 190) * (0.6 + scale * 0.5);
    const life = 0.26 + rng.next() * 0.42 * (0.6 + scale * 0.4);
    spawnParticle(g, x, y, Math.cos(a) * sp, Math.sin(a) * sp, life,
      (1.2 + rng.next() * 2.4) * (0.7 + scale * 0.4), rng.chance(0.45) ? c2 : c1, 1.9 + rng.next(), 0);
  }
  // 烟/余烬（慢速暗色）
  const smoke = Math.round(2 + scale * 4);
  for (let i = 0; i < smoke; i++) {
    const a = rng.next() * Math.PI * 2, sp = 18 + rng.next() * 54;
    spawnParticle(g, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.5 + rng.next() * 0.5,
      3 + rng.next() * 5 * scale, 'rgba(120,130,150,0.5)', 1.2, 0);
  }
  spawnRing(g, x, y, 3 * scale, (26 + 30 * scale), 0.30 + scale * 0.1, c2, 2.5 + scale);
  if (scale >= 1.1) spawnRing(g, x, y, 2, (18 + 22 * scale), 0.42 + scale * 0.08, c1, 1.6);
  shake(g, Math.min(16, 2.2 + scale * 3.4));
  if (scale >= 1.6) flash(g, Math.min(0.5, 0.12 + scale * 0.06), '#fff3e0');
}

/** 引擎尾焰（每帧 1~2 颗，走粒子池） */
export function engineTrail(g, x, y, color, power) {
  const rng = g.rng;
  const p = power == null ? 1 : power;
  spawnParticle(g, x + rng.range(-2.2, 2.2), y,
    rng.range(-16, 16), rng.range(120, 210) * p, 0.16 + rng.next() * 0.14 * p,
    1.6 + rng.next() * 2.2 * p, color, 1.4, 0);
}

export function shake(g, amount) {
  g.fx.shake = Math.min(22, g.fx.shake + amount);
}

export function flash(g, alpha, color) {
  if (alpha > g.fx.flash) { g.fx.flash = Math.min(0.85, alpha); g.fx.flashColor = color || '#ffffff'; }
}

/** 命中停顿（打击感）：Boss 死亡/大招时短暂冻结逻辑 */
export function hitStop(g, sec) { g.fx.hitStop = Math.max(g.fx.hitStop, sec); }

/* ================= 更新 ================= */
function dropAt(list, i, pool, cap) {
  const o = list[i];
  list[i] = list[list.length - 1];
  list.pop();
  if (pool.length < cap) pool.push(o);
}

export function updateFx(g, dt) {
  const ps = g.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    p.t -= dt;
    if (p.t <= 0) { dropAt(ps, i, partPool, PART_MAX); continue; }
    if (p.drag) { const k = 1 - Math.min(0.9, p.drag * dt); p.vx *= k; p.vy *= k; }
    if (p.grav) p.vy += p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.spin) p.rot += p.spin * dt;
  }
  const rs = g.rings;
  for (let i = rs.length - 1; i >= 0; i--) {
    const r = rs[i];
    r.t -= dt;
    if (r.t <= 0) dropAt(rs, i, ringPool, RING_MAX);
  }
  const ts = g.texts;
  for (let i = ts.length - 1; i >= 0; i--) {
    const f = ts[i];
    f.t -= dt;
    if (f.t <= 0) { dropAt(ts, i, textPool, TEXT_MAX); continue; }
    f.y += f.vy * dt;
    f.vy *= (1 - Math.min(0.9, 2.4 * dt));
  }
  const fxo = g.fx;
  if (fxo.shake > 0) fxo.shake = Math.max(0, fxo.shake - dt * CFG.fx.shakeDecay * 6);
  if (fxo.flash > 0) fxo.flash = Math.max(0, fxo.flash - dt * CFG.fx.flashDecay);
  if (fxo.hitStop > 0) fxo.hitStop = Math.max(0, fxo.hitStop - dt);
}

/* ================= 绘制 ================= */
export function drawFx(ctx, g) {
  if (!ctx) return;
  const ps = g.particles;
  if (ps.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const k = p.t / p.life;
      ctx.globalAlpha = k > 0.75 ? 1 : k / 0.75;
      ctx.fillStyle = p.color;
      const r = p.r * (0.35 + k * 0.85);
      if (r < 2.4) ctx.fillRect(p.x - r * 0.5, p.y - r * 0.5, r, r);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.2832); ctx.fill(); }
      g.stats.drawCalls++;
    }
    ctx.restore();
  }
  const rs = g.rings;
  if (rs.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const k = 1 - r.t / r.life;
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.w * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * k, 0, 6.2832);
      ctx.stroke();
      g.stats.drawCalls++;
    }
    ctx.restore();
  }
  const ts = g.texts;
  if (ts.length) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < ts.length; i++) {
      const f = ts[i];
      const k = f.t / f.life;
      ctx.globalAlpha = Math.min(1, k * 1.7);
      ctx.font = '800 ' + f.size + 'px ui-monospace, Menlo, Consolas, monospace';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.strokeText(f.str, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.str, f.x, f.y);
      g.stats.drawCalls += 2;
    }
    ctx.restore();
  }
}

/** 整屏叠加：闪白 / 受击红闪（在 render 末尾调用） */
export function drawScreenFx(ctx, g) {
  if (!ctx) return;
  const f = g.fx;
  if (f.flash > 0.004) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, f.flash);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = f.flashColor;
    ctx.fillRect(0, 0, g.W, g.H);
    ctx.restore();
    g.stats.drawCalls++;
  }
  if (f.hurtVig > 0.004) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.6, f.hurtVig);
    ctx.fillStyle = 'rgba(255,20,40,0.55)';
    ctx.fillRect(0, 0, g.W, 8); ctx.fillRect(0, g.H - 8, g.W, 8);
    ctx.fillRect(0, 0, 8, g.H); ctx.fillRect(g.W - 8, 0, 8, g.H);
    ctx.restore();
  }
}

/** 每帧衰减受击红框（在 updateFx 之外单独调用，便于暂停时冻结） */
export function decayHurtVig(g, dt) {
  if (g.fx.hurtVig > 0) g.fx.hurtVig = Math.max(0, g.fx.hurtVig - dt * 1.6);
}
