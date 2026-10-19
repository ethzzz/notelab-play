/**
 * 道具：掉落判定 / 对象池 / 磁吸拾取 / 效果结算
 * ------------------------------------------------------------------
 * 6 种：P 主武器+1级 · S 副武器强化 · B 保险+1 · ♥ 命+1 · ◇ 护盾+1 · ★ 分数(100/500/1000)
 * 掉落：普通敌按敌型 drop（8%~12%）单发判定；精英必掉 dropCount 个（红线：数据驱动）。
 * 满级溢出：转为分数奖励（避免道具白吃），并在 HUD 飘字提示。
 */
import { CFG, W, H } from './config.js';
import { ITEMS, DROP_KEYS, DROP_WEIGHTS, STAR_VALUES, STAR_WEIGHTS } from './data/items-data.js';
import { spawnParticle, spawnRing, spawnText, flash } from './fx.js';

const POOL = [];
const CAP = CFG.pool.item;

function newObj() {
  return {
    _mark: -1, active: false, key: '', def: null, value: 0,
    x: 0, y: 0, vx: 0, vy: 0, r: CFG.item.r, t: 0, phase: 0, mag: 0, life: 0,
  };
}

function dropAt(list, i) {
  const o = list[i];
  o.active = false; o.def = null;
  list[i] = list[list.length - 1];
  list.pop();
  if (POOL.length < CAP) POOL.push(o);
}

export function itemPoolSize() { return POOL.length; }
export function clearItems(g) {
  const list = g.items;
  while (list.length) { const o = list.pop(); o.active = false; o.def = null; if (POOL.length < CAP) POOL.push(o); }
}

/** 生成一个道具；key 省略则按权重随机；star 会随机三档 */
export function spawnItem(g, x, y, key, starTier) {
  const list = g.items;
  if (list.length >= CAP) return null;
  const k = key || DROP_KEYS[g.rng.weighted(DROP_WEIGHTS)];
  const def = ITEMS[k];
  if (!def) return null;
  const it = POOL.length ? POOL.pop() : newObj();
  it.active = true; it.key = k; it.def = def;
  it.x = x; it.y = y;
  it.vx = g.rng.range(-38, 38);
  it.vy = g.rng.range(-70, -20);
  it.r = CFG.item.r;
  it.t = 0; it.mag = 0;
  it.phase = g.rng.next() * 6.283;
  it.life = 16;
  if (k === 'STAR') {
    const tier = starTier == null ? g.rng.weighted(STAR_WEIGHTS) : starTier;
    it.value = STAR_VALUES[Math.max(0, Math.min(STAR_VALUES.length - 1, tier))];
  } else it.value = def.score;
  it._mark = -1;
  list.push(it);
  g.stats.itemsSpawned++;
  return it;
}

/** 敌机死亡掉落判定（由 enemies.killEnemy 调用） */
export function rollDrop(g, e) {
  const rng = g.rng;
  let n = 0;
  if (e.elite) {
    n = Math.max(1, e.dropCount || 2);
    for (let i = 0; i < n; i++) {
      spawnItem(g, e.x + rng.range(-26, 26), e.y + rng.range(-18, 18), null);
    }
  } else if (rng.chance(e.drop)) {
    spawnItem(g, e.x, e.y, null);
    n = 1;
  }
  g.stats.itemsDropped += n;
  return n;
}

/** 强制掉落（自测/精英保证） */
export function forceDrop(g, x, y, key) { return spawnItem(g, x, y, key); }

/* ================= 效果结算 ================= */
const OVERFLOW = 300;

export function applyItem(g, it) {
  const run = g.run, def = it.def;
  run.items[def.key] = (run.items[def.key] || 0) + 1;
  g.stats.itemsGot++;
  let txt = def.label, color = def.color, ok = true;
  switch (def.effect) {
    case 'weapon':
      if (run.weaponLv < CFG.weapon.max) { run.weaponLv++; txt = 'POWER Lv' + run.weaponLv; }
      else { run.score += OVERFLOW; txt = '+' + OVERFLOW; ok = false; }
      break;
    case 'sub':
      if (run.subLv < CFG.sub.max) { run.subLv++; txt = 'SUB Lv' + run.subLv; }
      else { run.score += OVERFLOW; txt = '+' + OVERFLOW; ok = false; }
      break;
    case 'bomb':
      if (run.bombs < CFG.bombs.max) { run.bombs++; txt = 'BOMB +1'; }
      else { run.score += OVERFLOW; txt = '+' + OVERFLOW; ok = false; }
      break;
    case 'life':
      if (run.lives < CFG.lives.max) { run.lives++; txt = '1UP'; }
      else { run.score += OVERFLOW * 2; txt = '+' + OVERFLOW * 2; ok = false; }
      break;
    case 'shield':
      if (run.shields < CFG.shields.max) { run.shields++; txt = 'SHIELD +1'; }
      else { run.score += OVERFLOW; txt = '+' + OVERFLOW; ok = false; }
      break;
    case 'score':
      run.score += it.value; txt = '+' + it.value;
      break;
    default:
      run.score += 100; txt = '+100';
  }
  run.score += def.score;
  spawnText(g, it.x, it.y - 10, txt, color, def.effect === 'score' ? 12 : 13);
  spawnRing(g, it.x, it.y, 3, 26, 0.3, def.glow, 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283;
    spawnParticle(g, it.x, it.y, Math.cos(a) * 120, Math.sin(a) * 120, 0.3, 2.2, def.glow, 2.6, 0);
  }
  if (g.audio) g.audio.play(def.effect === 'score' ? 'coin' : 'power', 0.7);
  if (def.effect === 'life') flash(g, 0.18, '#b9f6ca');
  return ok;
}

/* ================= 更新 ================= */
export function updateItems(g, dt) {
  const list = g.items;
  const p = g.player;
  const fall = CFG.item.fall, magnetR = CFG.item.magnetR, pickR = CFG.item.pickR + CFG.player.bodyR * 0.4;
  for (let i = list.length - 1; i >= 0; i--) {
    const it = list[i];
    it.t += dt;
    it.life -= dt;
    // 出生弹跳 → 匀速下落 + 横向正弦漂移
    if (it.t < 0.45) {
      it.vy += 420 * dt;
    } else {
      it.vy += (fall - it.vy) * Math.min(1, dt * 6);
    }
    it.vx += (Math.sin(it.t * 2.2 + it.phase) * CFG.item.drift - it.vx) * Math.min(1, dt * 2.4);

    // 磁吸
    if (p && p.alive) {
      const dx = p.x - it.x, dy = p.y - it.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < magnetR * magnetR) {
        const d = Math.sqrt(d2) || 1;
        it.mag = Math.min(1, it.mag + dt * 3.4);
        const pull = CFG.item.magnetAccel * (0.35 + it.mag);
        it.vx += (dx / d) * pull * dt;
        it.vy += (dy / d) * pull * dt;
      } else if (it.mag > 0) it.mag = Math.max(0, it.mag - dt * 2);
      if (d2 < pickR * pickR) {
        applyItem(g, it);
        dropAt(list, i);
        continue;
      }
    }

    it.x += it.vx * dt;
    it.y += it.vy * dt;
    if (it.x < 10) { it.x = 10; it.vx = Math.abs(it.vx) * 0.5; }
    if (it.x > W - 10) { it.x = W - 10; it.vx = -Math.abs(it.vx) * 0.5; }

    if (it.y > H + 30 || it.life <= 0) { dropAt(list, i); continue; }
  }
}

/* ================= 绘制 ================= */
export function drawItems(ctx, g) {
  if (!ctx) return;
  const list = g.items, art = g.art;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const bob = Math.sin(g.t * 5 + it.phase) * 1.6;
    const blink = it.life < 3 && (Math.floor(it.life * 8) % 2 === 0) ? 0.35 : 1;
    const spr = art.itemSprite ? art.itemSprite(it.key, it.def.color, it.def.glow, it.def.label) : null;
    ctx.save();
    ctx.globalAlpha = blink;
    if (spr) {
      ctx.drawImage(spr.c, it.x - spr.w * 0.5, it.y - spr.h * 0.5 + bob, spr.w, spr.h);
      g.stats.drawCalls++;
    } else {
      ctx.fillStyle = it.def.color;
      ctx.beginPath(); ctx.arc(it.x, it.y + bob, it.r, 0, 6.2832); ctx.fill();
      g.stats.drawCalls++;
    }
    ctx.restore();
  }
}

export { ITEMS };
