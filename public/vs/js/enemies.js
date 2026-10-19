/**
 * 敌人：生成、AI（追踪 / 吐毒 / 冲锋 / 分裂 + BOSS 技能）、接触伤害、受击死亡、掉落、范围查询、程序化绘制
 * 第三轮新增：spitter（保持距离吐毒弹）、charger（蓄力冲锋 + 硬直）、splitter（死亡分裂）、
 *             necromancer BOSS（骨弹轮射 spiral / 召唤 / 低血传送 blink）；难度倍率在此统一入口生效。
 */
import { ENEMIES, ELITE_RULE } from './data/enemies-data.js';
import { hpScale } from './data/waves-data.js';
import { spawnEnemyProjectile, allocParticle, allocFx, addSpark, addShatter, addGoo } from './projectiles.js';
import { spriteCacheSize } from './art/bake.js';
import { spawnPickup } from './pickups.js';
import { DROP_RULE, rollPickup } from './data/pickups-data.js';
import { playSfx } from './audio.js';

let uid = 1;
const enemyPool = [];                 // 敌人对象池：避免高频 GC
function allocEnemy() { return enemyPool.length ? enemyPool.pop() : {}; }
function freeEnemy(e) { e.def = null; if (enemyPool.length < 600) enemyPool.push(e); }
export function poolSize() { return enemyPool.length; }

/* ---------------- 掉落物 ---------------- */
const gemPool = [];
export function spawnGem(g, x, y, value) {
  const gem = gemPool.length ? gemPool.pop() : {};
  gem.x = x; gem.y = y; gem.value = value;
  gem.r = value >= 12 ? 8.5 : value >= 5 ? 6.5 : 4.8;
  gem.vx = 0; gem.vy = 0; gem.ph = Math.random() * 6.28; gem.homing = false;
  g.gems.push(gem);
}
export function freeGem(gem) { gem.homing = false; if (gemPool.length < 800) gemPool.push(gem); }
export function spawnCoin(g, x, y, value) {
  const mul = g.diff ? g.diff.coin : 1;                      // 难度金币倍率
  // 抖动取整（dithered rounding）：面额保持整数，但期望值精确等于 value × mul
  // （直接 Math.round 会让 1 枚金币在 ×1.2 档永远还是 1，倍率失效）
  const v = Math.max(0.0001, (value || 1) * mul);
  const fl = Math.floor(v);
  const out = Math.max(1, fl + (Math.random() < v - fl ? 1 : 0));
  g.coins3d.push({ x, y, value: out, r: 6, ph: Math.random() * 6.28 });
}
export function spawnChest(g, x, y, from) {
  g.chests.push({ x, y, r: 15, bob: Math.random() * 6, from: from || 'drop' });
}

/* ---------------- 生成 ---------------- */
export function spawnEnemy(g, id, opt) {
  const def = ENEMIES[id];
  if (!def) return null;
  opt = opt || {};
  const elite = !!opt.elite;
  const boss = !!opt.boss || !!def.boss;
  const sizeMul = (elite ? ELITE_RULE.sizeMul : 1) * (opt.sizeMul || 1);
  // 难度倍率（第三轮）：对所有生成来源统一生效（波次 / 定点事件 / BOSS 召唤 / 分裂子代）
  const hpMul = (opt.hpMul != null ? opt.hpMul : hpScale(g.t))
    * (elite ? ELITE_RULE.hpMul : 1) * (opt.hpExtra || 1) * (g.diff ? g.diff.hp : 1);
  // 性能保护：普通敌人受数量硬上限约束（精英/BOSS 与手动指定位置的事件怪不受限）
  if (!boss && !elite && !opt.force && g.enemies.length >= g.enemyCap) return null;
  const pos = opt.pos || ringPos(g, def.r * sizeMul);
  const e = allocEnemy();
  e.uid = uid++; e.id = id; e.def = def; e.elite = elite; e.boss = boss;
  e.x = pos.x; e.y = pos.y;
  e.r = def.r * sizeMul;
  e.hp = Math.max(1, Math.round(def.hp * hpMul));
  e.speed = def.speed * (elite ? ELITE_RULE.speedMul : 1) * (opt.speedMul || 1);
  e.dmg = def.dmg * (elite ? ELITE_RULE.dmgMul : 1) * (opt.dmgMul || 1);
  e.touchCd = 0; e.flash = 0; e.kbX = 0; e.kbY = 0; e.ph = Math.random() * 6.28;
  e.ai = def.ai || 'chase'; e.aiT = 0; e.aiState = 0; e.anim = Math.random() * 4;
  e.chargeT = 0; e.chargeMul = 1; e._d = 0; e.spawnT = boss ? 1.1 : 0;
  e.slowT = 0; e.slowMul = 1; e.splitGen = opt.splitGen || 0;   // 麻痹(雷电环) / 分裂代次
  e.windT = 0; e.stunT = 0; e.dashT = 0; e.dashX = 0; e.dashY = 0; e.aimX = 0; e.aimY = 0;
  e.chargeTraveled = 0; e.spiralPh = 0;                         // 吐毒蓄力 / 冲锋硬直 / 锁定方向 / 骨弹轮射相位
  e.sd = spriteDef(id);                                  // 绘制热路径缓存（零 Map 查询）
  e.animName = e.sd ? enemyAnim(def) : 'idle';
  e.animNf = e.sd ? (e.sd._nf[e.animName] || 1) : 1;
  e.animFps = e.sd ? e.sd.fps : 6;
  e.abilityT = def.abilities ? def.abilities.map(() => 1.2 + Math.random() * 1.4) : null;
  e.maxHp = e.hp;
  g.enemies.push(e);
  return e;
}

/** 屏幕外椭圆环取点（保证四边都刷怪） */
function ringPos(g, r) {
  const a = Math.random() * Math.PI * 2;
  const hw = g.view.hw + 40 + r, hh = g.view.hh + 40 + r;
  return { x: g.cam.x + Math.cos(a) * hw, y: g.cam.y + Math.sin(a) * hh };
}

/* ---------------- 空间网格 + 范围查询 ----------------
 * 均匀网格（哈希取模，48×48 桶 / 80px 格）：把命中查询从 O(敌人×弹体) 降到近 O(1)。
 * 远距离的桶冲突只会带来多余的距离判定，不会影响正确性。
 */
const CELL = 80, GN = 48;
let grid = null;
function ensureGrid() {
  if (grid) return;
  grid = new Array(GN * GN);
  for (let i = 0; i < GN * GN; i++) grid[i] = [];
}
function mod(v) { v %= GN; return v < 0 ? v + GN : v; }
export function rebuildGrid(g) {
  ensureGrid();
  for (let i = 0; i < grid.length; i++) if (grid[i].length) grid[i].length = 0;
  const list = g.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0) continue;
    grid[mod(Math.floor(e.y / CELL)) * GN + mod(Math.floor(e.x / CELL))].push(e);
  }
}

export function queryCircle(g, x, y, r, out) {
  const list = g.enemies;
  const rr = r;
  if (!grid || list.length < 110 || rr > CELL * 2.5) {          // 小规模/超大半径直接线性扫
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dying > 0) continue;
      const dx = e.x - x, dy = e.y - y, d = rr + e.r;
      if (dx * dx + dy * dy <= d * d) out.push(e);
    }
    return out;
  }
  const c0x = Math.floor((x - rr) / CELL), c1x = Math.floor((x + rr) / CELL);
  const c0y = Math.floor((y - rr) / CELL), c1y = Math.floor((y + rr) / CELL);
  for (let cy = c0y; cy <= c1y; cy++) {
    const row = mod(cy) * GN;
    for (let cx = c0x; cx <= c1x; cx++) {
      const bucket = grid[row + mod(cx)];
      for (let i = 0; i < bucket.length; i++) {
        const e = bucket[i];
        if (e.dying > 0) continue;
        const dx = e.x - x, dy = e.y - y, d = rr + e.r;
        if (dx * dx + dy * dy <= d * d) out.push(e);
      }
    }
  }
  return out;
}

export function queryRect(g, x, y, hw, hh, out) {
  const list = g.enemies;
  if (!grid || list.length < 110 || hw > CELL * 2.5) {
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dying > 0) continue;
      if (Math.abs(e.x - x) <= hw + e.r && Math.abs(e.y - y) <= hh + e.r) out.push(e);
    }
    return out;
  }
  const c0x = Math.floor((x - hw) / CELL), c1x = Math.floor((x + hw) / CELL);
  const c0y = Math.floor((y - hh) / CELL), c1y = Math.floor((y + hh) / CELL);
  for (let cy = c0y; cy <= c1y; cy++) {
    const row = mod(cy) * GN;
    for (let cx = c0x; cx <= c1x; cx++) {
      const bucket = grid[row + mod(cx)];
      for (let i = 0; i < bucket.length; i++) {
        const e = bucket[i];
        if (e.dying > 0) continue;
        if (Math.abs(e.x - x) <= hw + e.r && Math.abs(e.y - y) <= hh + e.r) out.push(e);
      }
    }
  }
  return out;
}

export function nearestEnemy(g, x, y, maxD) {
  let best = null, bd = (maxD || 1e9) * (maxD || 1e9);
  const list = g.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0) continue;
    const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = e; }
  }
  return best;
}

/** 取最近的敌人，但排除 exclude（uid 数组）中的目标；链式闪电用 */
export function nearestEnemyNot(g, x, y, maxD, exclude) {
  let best = null, bd = (maxD || 1e9) * (maxD || 1e9);
  const list = g.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0) continue;
    if (exclude && exclude.length) {
      let skip = false;
      for (let k = 0; k < exclude.length; k++) if (exclude[k] === e.uid) { skip = true; break; }
      if (skip) continue;
    }
    const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = e; }
  }
  return best;
}

/** 取最近的 n 个敌人（部分选择，不做全量排序） */
export function nearestEnemies(g, x, y, n, maxD) {
  const list = g.enemies, out = [];
  const lim = (maxD || 1e9) * (maxD || 1e9);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0) continue;
    const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
    if (d2 > lim) continue;
    if (out.length < n) {
      let k = out.length;
      out.push(e); e._d = d2;
      while (k > 0 && out[k - 1]._d > out[k]._d) { const t = out[k - 1]; out[k - 1] = out[k]; out[k] = t; k--; }
    } else if (d2 < out[n - 1]._d) {
      out[n - 1] = e; e._d = d2;
      let k = n - 1;
      while (k > 0 && out[k - 1]._d > out[k]._d) { const t = out[k - 1]; out[k - 1] = out[k]; out[k] = t; k--; }
    }
  }
  return out;
}

/* ---------------- 更新 ---------------- */
export function updateEnemies(g, dt) {
  const p = g.player, list = g.enemies;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (e.dying > 0) { e.dying -= dt; if (e.dying <= 0) { list[i] = list[list.length - 1]; list.pop(); freeEnemy(e); } continue; }

    const dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    let mvx = dx / d, mvy = dy / d;

    let mul = 1;
    // BOSS 技能（数据驱动 abilities）
    if (e.boss && e.def.abilities) {
      const r = runBossAbilities(g, e, dt, mvx, mvy, d);
      mvx = r.x; mvy = r.y;
    } else if (e.ai === 'spitter' || e.ai === 'charger') {     // 第三轮：专属 AI（吐毒 / 冲锋）
      const r = runSpecialAI(g, e, dt, mvx, mvy, d);
      mvx = r.x; mvy = r.y; mul = r.mul;
    }

    const wob = e.def.wobble ? Math.sin(g.t * 7 + e.ph) * e.def.wobble : 0;
    let sp = e.speed * (1 + wob) * mul;
    if (e.slowT > 0) {                                  // 雷电环麻痹：短暂减速
      e.slowT -= dt;
      if (e.slowT <= 0) e.slowMul = 1; else sp *= e.slowMul;
    }
    if (e.chargeT > 0) { e.chargeT -= dt; sp *= e.chargeMul || 1; }
    e.x += mvx * sp * dt + e.kbX * dt;
    e.y += mvy * sp * dt + e.kbY * dt;
    const decay = Math.pow(0.0018, dt);
    e.kbX *= decay; e.kbY *= decay;
    if (e.flash > 0) e.flash -= dt;
    if (e.touchCd > 0) e.touchCd -= dt;
    e.anim += dt * e.animFps;
    if (e.spawnT > 0) e.spawnT -= dt;

    const rr = e.r + p.r;
    if (d < rr && e.touchCd <= 0) {
      e.touchCd = e.boss ? 0.5 : 0.62;
      if (g.onPlayerHurt) g.onPlayerHurt(e.dmg, e.x, e.y);
    }
    if (d > 2600 && !e.boss && !e.elite) {                    // 普通怪跑太远直接回收（精英/BOSS 必须持续追击）
      list[i] = list[list.length - 1]; list.pop(); freeEnemy(e);
      continue;
    }
  }
  separate(g, dt);
  rebuildGrid(g);                          // 位置更新完再建网格，供本帧命中查询使用
}

const _mv = { x: 0, y: 0 };
function runBossAbilities(g, e, dt, mvx, mvy, dist) {
  _mv.x = mvx; _mv.y = mvy;
  const abs = e.def.abilities;
  for (let i = 0; i < abs.length; i++) {
    const ab = abs[i];
    e.abilityT[i] -= dt;
    if (e.abilityT[i] > 0) continue;
    e.abilityT[i] = ab.every * (0.85 + Math.random() * 0.3);
    if (ab.type === 'summon') {
      if (g.enemies.length >= g.enemyCap) return _mv;      // 达上限则本轮不召唤
      for (let k = 0; k < ab.count; k++) {
        const a = Math.random() * 6.283, rr = e.r + 20 + Math.random() * 40;
        spawnEnemy(g, ab.enemy, { pos: { x: e.x + Math.cos(a) * rr, y: e.y + Math.sin(a) * rr }, hpMul: g.waveHpMul || 1 });
      }
      ringFx(g, e.x, e.y, '#ff5252');
    } else if (ab.type === 'radial') {
      for (let k = 0; k < ab.count; k++) {
        const a = (k / ab.count) * 6.283 + Math.random() * 0.2;
        spawnEnemyProjectile(g, { x: e.x, y: e.y, vx: Math.cos(a) * ab.speed, vy: Math.sin(a) * ab.speed,
          dmg: ab.dmg, r: 7, color: '#ffe082', life: 3.2 });
      }
      ringFx(g, e.x, e.y, '#ffe082');
    } else if (ab.type === 'spiral') {
      // 环身骨弹轮射：每次投射相位递进，形成旋转弹幕
      e.spiralPh += (ab.phase || 0.4);
      for (let k = 0; k < ab.count; k++) {
        const a = (k / ab.count) * 6.283 + e.spiralPh;
        spawnEnemyProjectile(g, { x: e.x + Math.cos(a) * (e.r * 0.7), y: e.y + Math.sin(a) * (e.r * 0.7),
          vx: Math.cos(a) * ab.speed, vy: Math.sin(a) * ab.speed,
          dmg: ab.dmg, r: 7, color: '#ce93d8', life: 3.0, spin: 6 });
      }
      ringFx(g, e.x, e.y, '#ce93d8');
    } else if (ab.type === 'blink') {
      // 低血传送：血量低于阈值且玩家贴近时，闪现到外圈脱离近战
      if (e.maxHp > 0 && e.hp / e.maxHp <= (ab.hpBelow || 0.45) && dist < (ab.range || 175)) {
        const pa = Math.atan2(e.y - g.player.y, e.x - g.player.x) + (Math.random() - 0.5) * 1.7;
        const pd = ab.dist || 380;
        ringFx(g, e.x, e.y, '#7c4dff');
        e.x = g.player.x + Math.cos(pa) * pd;
        e.y = g.player.y + Math.sin(pa) * pd;
        e.kbX = 0; e.kbY = 0;
        ringFx(g, e.x, e.y, '#b388ff');
      }
    } else if (ab.type === 'charge' && dist < 620) {
      e.chargeT = ab.dur; e.chargeMul = ab.speedMul;
      ringFx(g, e.x, e.y, '#e040fb');
    }
  }
  return _mv;
}

/* ---------------- 第三轮专属 AI ----------------
 * spitter 吐毒者：与玩家保持 keepMin~keepMax 距离；进入射程后蓄力 charge 秒（闪白预警）
 *                 → 吐出毒弹（命中玩家 dmg 伤害；落地/命中留毒圈，见 hazards.js）
 * charger 冲锋者：接近至 range 内 → 锁定方向蓄力 windup 秒（闪白 + 预警线）
 *                 → speedMul 倍直线冲锋（dur 或 dist 结束）→ stun 秒硬直 → 冷却 every 秒再来
 */
const _ai = { x: 0, y: 0, mul: 1 };
function runSpecialAI(g, e, dt, ux, uy, d) {
  _ai.mul = 1;
  if (e.ai === 'spitter') {
    const sp = e.def.spit;
    if (e.windT > 0) {                                   // 蓄力中：站定 + 闪白
      e.windT -= dt;
      e.flash = e.flash > 0.06 ? e.flash : 0.06;
      _ai.x = ux * 0.1; _ai.y = uy * 0.1; _ai.mul = 0.22;
      if (e.windT <= 0) {
        e.aiState = 0;
        const dist = Math.max(60, d);
        spawnEnemyProjectile(g, {
          x: e.x + ux * (e.r + 5), y: e.y + uy * (e.r + 5),
          vx: ux * sp.speed, vy: uy * sp.speed,
          dmg: sp.dmg, r: 8, color: '#c5e1a5', life: 3.2, kind: 'poison',
          maxDist: dist + 12, pool: sp.pool, spin: 5,
        });
        e.aiT = sp.every * (0.85 + Math.random() * 0.3);
      }
      return _ai;
    }
    if (d > sp.keepMax) { _ai.x = ux; _ai.y = uy; }      // 太远：靠近
    else if (d < sp.keepMin) { _ai.x = -ux; _ai.y = -uy; }   // 太近：后撤
    else {                                               // 距离带内：横向游走
      const s2 = e.ph < 3.1416 ? 1 : -1;
      _ai.x = -uy * s2; _ai.y = ux * s2; _ai.mul = 0.72;
    }
    e.aiT -= dt;
    if (e.aiT <= 0 && d >= sp.keepMin - 30 && d <= sp.keepMax + 90) {
      e.aiState = 1; e.windT = sp.charge; e.flash = 0.06;  // 开始蓄力（首帧即闪白预警）
      _ai.x = ux * 0.1; _ai.y = uy * 0.1; _ai.mul = 0.2;
    }
    return _ai;
  }
  if (e.ai === 'charger') {
    const ch = e.def.charge;
    if (e.aiState === 1) {                               // 蓄力：站定、闪白、预警线
      e.windT -= dt;
      e.flash = e.flash > 0.06 ? e.flash : 0.06;
      _ai.x = 0; _ai.y = 0; _ai.mul = 0;
      if (e.windT <= 0) {
        e.aiState = 2; e.dashT = ch.dur; e.chargeTraveled = 0;
        e.dashX = e.aimX; e.dashY = e.aimY;               // 使用蓄力开始时锁定的方向（可被走位躲开）
      }
      return _ai;
    }
    if (e.aiState === 2) {                               // 冲锋
      _ai.x = e.dashX; _ai.y = e.dashY; _ai.mul = ch.speedMul;
      e.dashT -= dt;                                      // 专用计时（不复用 BOSS 的 chargeT，避免被通用逻辑二次递减）
      e.chargeTraveled += e.speed * ch.speedMul * dt;
      if (e.dashT <= 0 || e.chargeTraveled >= ch.dist) { e.aiState = 3; e.stunT = ch.stun; }   // 冲毕/冲出上限 → 硬直
      return _ai;
    }
    if (e.aiState === 3) {                               // 冲毕硬直
      e.stunT -= dt;
      _ai.x = 0; _ai.y = 0; _ai.mul = 0;
      if (e.stunT <= 0) { e.aiState = 0; e.aiT = ch.every; }
      return _ai;
    }
    e.aiT -= dt;
    _ai.x = ux; _ai.y = uy;
    if (d <= ch.range && e.aiT <= 0) {                   // 进入触发距离 → 锁定方向蓄力
      e.aiState = 1; e.windT = ch.windup; e.aimX = ux; e.aimY = uy;
      e.flash = 0.06;                                     // 蓄力首帧即闪白预警
      _ai.mul = 0;
    }
    return _ai;
  }
  _ai.x = ux; _ai.y = uy;
  return _ai;
}

function ringFx(g, x, y, color) {
  if (g.particles.length >= 320) return;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    allocParticle(g, x, y, Math.cos(a) * 150, Math.sin(a) * 150, 0.4, 3.4, color);
  }
}

/** 轻量分离：按桶处理近邻，避免完全重叠 */
function separate(g, dt) {
  const list = g.enemies, cell = 40, buckets = g._buckets || (g._buckets = new Map());
  buckets.clear();
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.dying > 0 || e.boss) continue;
    const k = ((e.x / cell) | 0) * 73856093 ^ ((e.y / cell) | 0) * 19349663;
    let b = buckets.get(k);
    if (!b) { b = []; buckets.set(k, b); }
    b.push(e);
  }
  const push = 26 * dt;
  buckets.forEach((b) => {
    for (let i = 0; i < b.length; i++) {
      const a = b[i];
      for (let j = i + 1; j < b.length; j++) {
        const c = b[j];
        const dx = c.x - a.x, dy = c.y - a.y;
        const min = (a.r + c.r) * 0.7;
        const d2 = dx * dx + dy * dy;
        if (d2 > min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2), ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; c.x += ux * push; c.y += uy * push;
      }
    }
  });
}

/* ---------------- 伤害 / 死亡 ---------------- */
export function damageEnemy(g, e, dmg, opts) {
  if (e.dying > 0) return;
  opts = opts || {};
  // 暴击（暴击符被动）：统一在伤害入口结算，所有武器/道具共享
  const st = g.stats;
  let crit = opts.crit === true;
  if (!crit && st && st.crit > 0 && Math.random() < st.crit) crit = true;
  if (crit) dmg *= (st && st.critMul) || 1.5;
  e.hp -= dmg;
  e.flash = 0.09;
  // 命中星花：暴击走金色大星变体（不额外增加绘制调用）
  if (!opts.silent) {
    addSpark(g, e.x + (Math.random() * 10 - 5), e.y + (Math.random() * 10 - 5), crit);
    playSfx('hit');                                        // 程序化音效（无音频环境静默返回）
  }
  if (opts.kb) {
    const resist = e.boss ? 0.06 : e.elite ? 0.35 : 1;
    e.kbX = (opts.kx || 0) * opts.kb * resist;
    e.kbY = (opts.ky || 0) * opts.kb * resist;
  }
  if (opts.slow) {                                                  // 麻痹减速（精英/BOSS 有抗性）
    const sres = e.boss ? 0.35 : e.elite ? 0.7 : 1;
    const d2 = opts.slow * sres;
    if (d2 > e.slowT) { e.slowT = d2; e.slowMul = opts.slowMul != null ? opts.slowMul : 0.5; }
  }
  // 持续伤害（光环/轨道）用较小字号，避免刷屏；飘字总量有上限（性能保护）
  if (!opts.silent || dmg >= 6) {
    allocFx(g, e.x + (Math.random() * 12 - 6), e.y - e.r - 5, String(Math.round(dmg)),
      crit ? '#ffd54f' : opts.evo ? '#ffab40' : '#ffffff',
      crit ? 17 : dmg >= 100 ? 17 : dmg >= 30 ? 14 : opts.silent ? 11 : 12, -52);
  }
  if (e.hp <= 0) killEnemy(g, e);
}

function killEnemy(g, e) {
  e.dying = 0.24;
  g.kills++;
  const def = e.def;
  const xp = Math.max(1, Math.round(def.xp * (e.elite ? ELITE_RULE.xpMul : 1) * (e.boss ? 14 : 1)));
  if (e.boss || e.elite) {
    const parts = e.boss ? 10 : 3;
    for (let i = 0; i < parts; i++) {
      const a = Math.random() * 6.283, rr = Math.random() * (e.boss ? 60 : 26);
      spawnGem(g, e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr, Math.ceil(xp / parts));
    }
  } else {
    spawnGem(g, e.x, e.y, xp);
  }
  // 金币
  const cr = (def.coinRate || 0) * (e.elite ? 10 : 1);
  if (Math.random() < cr) spawnCoin(g, e.x, e.y, e.boss ? 25 : e.elite ? 8 : 1 + (Math.random() < 0.25 ? 1 : 0));
  if (e.boss) for (let i = 0; i < 8; i++) spawnCoin(g, e.x + (Math.random() * 60 - 30), e.y + (Math.random() * 60 - 30), 5);
  // 宝箱
  if (e.boss) {
    const n = def.chests || 1;
    for (let i = 0; i < n; i++) spawnChest(g, e.x + (i - (n - 1) / 2) * 42, e.y, 'boss');
  } else if (e.elite && ELITE_RULE.alwaysChest) {
    spawnChest(g, e.x, e.y, 'elite');
  } else if (Math.random() < (def.dropRate || 0)) {
    spawnChest(g, e.x, e.y, 'drop');
  }
  // 吸血牙（被动）：击杀概率回 1 HP
  const vamp = g.stats && g.stats.vamp;
  if (vamp > 0 && g.player && g.player.hp < g.player.maxHp && Math.random() < vamp) {
    g.player.hp = Math.min(g.player.maxHp, g.player.hp + 1);
    allocFx(g, e.x, e.y - e.r - 16, '+1', '#69f0ae', 12, -64);
  }
  // 拾取物（磁球 / 炸弹）：走既有掉落表，精英与 BOSS 大幅提高
  const pr = e.boss ? DROP_RULE.boss : e.elite ? DROP_RULE.elite : DROP_RULE.normal;
  if (Math.random() < pr) {
    spawnPickup(g, rollPickup(DROP_RULE), e.x, e.y);
    if (e.boss && DROP_RULE.bossExtra) spawnPickup(g, DROP_RULE.bossExtra, e.x + 34, e.y + 12);
  }
  if (def.split && e.splitGen < def.split.gen) {
    splitEnemy(g, e);                                    // 分裂虫：死亡分裂子代
    addGoo(g, e.x, e.y);                                 // 分裂迸溅像素特效
  }
  addShatter(g, e.x, e.y, def.id, def.color, def.color2 || def.color);   // 碎块粒子视觉
  // 死亡粒子（走对象池，且有总量上限）
  const pn = e.boss ? 30 : e.elite ? 12 : 4;
  if (g.particles.length < 320) {
    for (let i = 0; i < pn; i++) {
      const a = Math.random() * 6.283, sp = 40 + Math.random() * (e.boss ? 260 : 140);
      allocParticle(g, e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45,
        2 + Math.random() * (e.boss ? 5 : 2.6), Math.random() < 0.4 ? (def.color2 || def.color) : def.color);
    }
  }
  if (g.boss === e) { g.boss = null; g.banner = { text: def.name + ' 已被击败！', life: 2.2 }; }
}

/**
 * 分裂：母体死亡时生成 count 只子代（血量 = 母体上限 × hpFrac，体型 × sizeMul，代次 +1）
 * 子代受敌人数量硬上限约束（不 force），保证 300+ 敌极限场景不因分裂而失控。
 */
function splitEnemy(g, e) {
  const sp = e.def.split;
  const n = sp.count || 2;
  const childHp = Math.max(1, Math.round(e.maxHp * (sp.hpFrac != null ? sp.hpFrac : 0.5)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + Math.random() * 1.2;
    const off = sp.spread || 22;
    const c = spawnEnemy(g, e.id, {
      pos: { x: e.x + Math.cos(a) * off, y: e.y + Math.sin(a) * off },
      hpMul: 1, sizeMul: sp.sizeMul || 0.62, splitGen: e.splitGen + 1,
    });
    if (!c) continue;                                      // 达上限则本次不分裂
    c.hp = c.maxHp = childHp;
    c.kbX = Math.cos(a) * 170; c.kbY = Math.sin(a) * 170;
    c.spawnT = 0;
  }
  // 分裂迸溅（阶段3 补专属像素特效）
  if (g.particles.length < 320) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * 6.283, s2 = 90 + Math.random() * 130;
      allocParticle(g, e.x, e.y, Math.cos(a) * s2, Math.sin(a) * s2, 0.4,
        2 + Math.random() * 2.4, i % 2 ? e.def.color : (e.def.color2 || e.def.color));
    }
  }
}

/* ---------------- 绘制（像素精灵烘焙缓存 + 视野裁剪） ----------------
 * 性能要点：每种敌人/动画帧/受击/精英变体 只在 js/art 烘焙一次（离屏 canvas），
 * 运行时每个敌人仅 1 次 drawImage；影子已烘焙进精灵矩阵，不额外占用绘制调用。
 */
import { bake, spriteDef, displaySize, frameCount } from './art/bake.js';
import './art/chars.js';

const glowCache = new Map();

function hexToRgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

/** 精英/BOSS 的红色辉光贴图（全局共享一张，按体型缩放绘制） */
export function getGlow(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const t = c.getContext('2d');
  const gr = t.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, hexToRgba(color, 0.85));
  gr.addColorStop(0.45, hexToRgba(color, 0.32));
  gr.addColorStop(1, hexToRgba(color, 0));
  t.fillStyle = gr;
  t.fillRect(0, 0, 128, 128);
  glowCache.set(color, c);
  return c;
}

/** BOSS 登场紫色光柱贴图（烘焙一次复用） */
let beamSprite = null;
function getBeam() {
  if (beamSprite) return beamSprite;
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const t = c.getContext('2d');
  const gr = t.createLinearGradient(0, 0, 32, 0);
  gr.addColorStop(0, 'rgba(160,80,255,0)');
  gr.addColorStop(0.5, 'rgba(200,140,255,0.85)');
  gr.addColorStop(1, 'rgba(160,80,255,0)');
  t.fillStyle = gr;
  t.fillRect(0, 0, 32, 128);
  const gr2 = t.createLinearGradient(0, 0, 0, 128);
  gr2.addColorStop(0, 'rgba(255,255,255,0)');
  gr2.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  gr2.addColorStop(1, 'rgba(255,255,255,0)');
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = gr2;
  t.fillRect(0, 0, 32, 128);
  beamSprite = c;
  return c;
}

const ANIM_OF_SHAPE = { wing: 'fly', bigwing: 'fly', ghost: 'float', skull: 'walk', king: 'walk', round: 'walk' };
export function enemyAnim(def) { return ANIM_OF_SHAPE[def.shape] || 'walk'; }
export function enemyFps(def) { const d = spriteDef(def.id); return d ? d.fps : 6; }

export function spriteStats() { return spriteCacheSize(); }

const telegraphs = [];                                    // 蓄力中的冲锋者（复用数组，热路径零分配）
function orientOf(a) { const i = Math.round(a / (Math.PI / 4)) % 8; return i < 0 ? i + 8 : i; }
const fallbacks = [];                                     // 尚无像素精灵的敌人（按颜色批绘制色块占位）
const fbBuckets = new Map();

export function drawEnemies(ctx, g) {
  telegraphs.length = 0;
  fallbacks.length = 0;
  const x0 = g.cam.x - g.view.hw - 90, x1 = g.cam.x + g.view.hw + 90;
  const y0 = g.cam.y - g.view.hh - 90, y1 = g.cam.y + g.view.hh + 90;
  const list = g.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e.x < x0 || e.x > x1 || e.y < y0 || e.y > y1) continue;      // 视野外不绘制
    const def = e.def, r = e.r;
    const sd = e.sd;
    const nf = e.animNf;
    const frame = ((e.anim | 0) % nf + nf) % nf;
    const flash = (e.flash > 0 && !e.elite && !e.boss) ? 1 : 0;   // 精英/BOSS 已有红光与血条，省去一套闪白精灵
    const dying = e.dying > 0;
    let alpha = def.alpha != null ? def.alpha : 1;
    if (dying) alpha *= Math.max(0, e.dying / 0.24);
    const flyer = def.shape === 'wing' || def.shape === 'bigwing' || def.shape === 'ghost';
    const bob = flyer ? Math.sin(g.t * 6 + e.ph) * r * 0.14 : 0;

    if (e.spawnT > 0) {                                            // BOSS 登场紫色光柱
      const k = Math.min(1, e.spawnT / 1.1);
      ctx.globalAlpha = 0.75 * k * alpha;
      const bw = r * 3.4, bh = r * 9;
      ctx.drawImage(getBeam(), e.x - bw / 2, e.y - bh * 0.72, bw, bh);
      ctx.globalAlpha = 1;
    }
    if (e.elite || e.boss) {                                       // 红光（贴图代替 shadowBlur）
      const gs = r * (e.boss ? 6.0 : 4.6);
      ctx.globalAlpha = (e.boss ? 0.55 : 0.4) * alpha;
      ctx.drawImage(getGlow(ELITE_RULE.glow), e.x - gs / 2, e.y - gs / 2, gs, gs);
    }
    const variant = flash ? 'flash' : (e.elite ? 'elite' : null);
    const scale = dying ? 1 + (0.24 - e.dying) * 0.8 : 1;
    ctx.globalAlpha = alpha;
    if (sd) {
      const spr = bake(def.id, e.animName, frame, variant, false);
      const w = r * sd._dw * scale, h = w * sd._aspect * scale;
      if (spr) ctx.drawImage(spr.c, e.x - w / 2, e.y - h / 2 + bob, w, h);
      else { ctx.fillStyle = def.color; ctx.fillRect(e.x - r, e.y - r + bob, r * 2, r * 2); }
    } else {
      // 精灵未注册（新敌人尚未接入美术 / 无 DOM 环境）：收集后按颜色批绘制色块，绝不抛错
      if (fallbacks.length < 400) fallbacks.push(e);
    }
    ctx.globalAlpha = 1;

    if (e.ai === 'charger' && e.aiState === 1 && !dying) {   // 冲锋预警线：收集后批量一次 stroke
      if (telegraphs.length < 40) telegraphs.push(e);
    }

    if (e.elite && !dying && e.hp < e.maxHp) {                     // 精英血条
      const bw = r * 2;
      ctx.fillStyle = 'rgba(0,0,0,.6)';
      ctx.fillRect(e.x - bw / 2, e.y - r - 12, bw, 4);
      ctx.fillStyle = '#ff5252';
      ctx.fillRect(e.x - bw / 2, e.y - r - 12, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
  }
  drawFallbacks(ctx, g);
  drawTelegraphs(ctx, g);
}

/** 占位色块：同色合并成一次 fill（每敌 1 次 rect），避免逐个 fillRect 抬高调用数 */
function drawFallbacks(ctx, g) {
  const n = fallbacks.length;
  if (!n) return;
  fbBuckets.clear();
  for (let i = 0; i < n; i++) {
    const e = fallbacks[i];
    const key = e.def.color;
    let arr = fbBuckets.get(key);
    if (!arr) { arr = []; fbBuckets.set(key, arr); }
    arr.push(e);
  }
  fbBuckets.forEach((arr, color) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      const r = e.r * (e.dying > 0 ? 1 + (0.24 - e.dying) * 0.8 : 1);
      ctx.rect(e.x - r, e.y - r * 1.15, r * 2, r * 2.3);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

/** 冲锋预警线：所有蓄力中的冲锋者合并成一次 beginPath/stroke（每条线 2 次调用） */
function drawTelegraphs(ctx, g) {
  const n = telegraphs.length;
  if (!n) return;
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#ff8a80';
  ctx.lineWidth = 3;
  if (ctx.setLineDash) ctx.setLineDash([7, 6]);          // 虚线预警（阶段3 美术；环境不支持时退化为实线）
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const e = telegraphs[i];
    const ch = e.def.charge || {};
    const k = Math.min(1, 0.35 + (1 - e.windT / (ch.windup || 0.6)) * 0.65);
    const len = (ch.dist || 300) * k;
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(e.x + e.aimX * len, e.y + e.aimY * len);
  }
  ctx.stroke();
  if (ctx.setLineDash) ctx.setLineDash([]);
  // 线端预警箭头（8 朝向烘焙精灵，每只 1 次 drawImage）
  for (let i = 0; i < n; i++) {
    const e = telegraphs[i];
    const ch = e.def.charge || {};
    const k = Math.min(1, 0.35 + (1 - e.windT / (ch.windup || 0.6)) * 0.65);
    const len = (ch.dist || 300) * k;
    const spr = bake('warnChevron', 'r' + orientOf(Math.atan2(e.aimY, e.aimX)), 0);
    if (!spr) continue;
    const ex = e.x + e.aimX * len, ey = e.y + e.aimY * len;
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(g.t * 18);
    ctx.drawImage(spr.c, ex - 9, ey - 9, 18, 18);
  }
  ctx.globalAlpha = 1;
}
