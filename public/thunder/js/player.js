/**
 * 玩家机体：移动（键盘/触控拖拽）· 主武器 5 级 · 副武器 · 保险（清屏大招）· 护盾 · 生死
 * ------------------------------------------------------------------
 * 热路径零分配：开火/副武器/保险全部复用模块级 scratch 对象传参，不建字面量。
 * 死亡规则（任务书）：主武器掉 1 级；护盾优先抵挡；命数耗尽 → Game Over。
 */
import { CFG, W, H, SPEED_UNIT } from './config.js';
import { shipOf } from './data/ships.js';
import { spawnPlayerBullet, clearEnemyBullets } from './bullets.js';
import {
  explode, spawnParticle, spawnRing, spawnText, shake, flash, hitStop, engineTrail, sparkHit,
} from './fx.js';
import { nearestEnemy, damageRect, damageCircle, chainLightning } from './enemies.js';

/** 副武器默认节奏（兜底，防止数据缺字段时 NaN） */
const SUB_DEFAULT = [0, 2, 1.6, 1.2];

/** 复用参数容器（避免每次开火新建对象） */
const O = {
  x: 0, y: 0, vx: 0, vy: 0, r: 4, w: 4, h: 12, dmg: 1, kind: 'shot',
  color: '#fff', color2: '#fff', life: 1.5, mov: 'linear', accel: 0, curve: 0,
  turn: 0, target: null, pierce: 0, trail: 0, rot: 0, spin: 0,
};
function resetO() {
  O.mov = 'linear'; O.accel = 0; O.curve = 0; O.turn = 0; O.target = null;
  O.pierce = 0; O.trail = 0; O.rot = 0; O.spin = 0; O.w = 4; O.h = 12;
}

export function createPlayer(g, shipId) {
  const ship = shipOf(shipId);
  const p = g.player || (g.player = {});
  p.shipId = ship.id; p.ship = ship;
  p.x = CFG.player.startX; p.y = CFG.player.startY;
  p.vx = 0; p.vy = 0;
  p.tx = p.x; p.ty = p.y;             // 触控目标点
  p.hp = ship.hp; p.maxHp = ship.hp;
  p.alive = true; p.deadT = 0; p.respawnT = 0;
  p.invuln = CFG.player.invulnSpawn;
  p.fireT = 0;
  // 副武器节奏：导弹/闪电用 interval，能量盾用 cooldown（无 interval 字段）
  const cadence = ship.sub.interval || ship.sub.cooldown || SUB_DEFAULT;
  p.subT = (cadence[g.run ? g.run.subLv : 1] || 2) * 0.5;
  p.subCd = 0;
  p.subCd = 0;
  p.hurtFlash = 0; p.tilt = 0; p.engine = 0;
  p.speed = ship.speed * SPEED_UNIT;
  return p;
}

/** 重生（掉命后）：位置/血量/无敌重置，主武器已在外层降级 */
export function respawnPlayer(g) {
  const p = g.player;
  p.x = CFG.player.startX; p.y = CFG.player.startY;
  p.tx = p.x; p.ty = p.y;
  p.vx = p.vy = 0;
  p.hp = p.maxHp; p.alive = true; p.deadT = 0; p.respawnT = 0;
  p.invuln = CFG.player.invulnSpawn;
  p.fireT = 0; p.hurtFlash = 0;
  g.bomb.active = false; g.bomb.grace = false; g.bomb.t = 0;
  g.shield.active = false;
  spawnRing(g, p.x, p.y, 6, 90, 0.5, p.ship.color2, 3);
}

/* ================= 主循环 ================= */
export function updatePlayer(g, dt) {
  const p = g.player;
  if (!p) return;
  const run = g.run;

  if (g.bomb.active) updateBomb(g, dt);
  if (g.shield.active) updateShield(g, dt);
  else if (p.ship.sub.id === 'shield') {
    p.subCd -= dt;
    if (p.subCd <= 0 && p.alive) activateShield(g);
  }

  if (!p.alive) {
    p.deadT += dt;
    if (p.deadT > 1.15) {
      if (run.lives > 0) { run.lives--; respawnPlayer(g); g.deps.onRespawn(g); }
      else g.deps.onGameOver(g);
    }
    return;
  }

  if (p.invuln > 0) p.invuln -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  /* ---- 移动 ---- */
  const inp = g.input;
  const spd = p.speed * (g.bomb.active && g.bomb.type === 'timeStop' ? 1.12 : 1);
  if (inp.mode === 'touch' && inp.drag.active) {
    // 拖拽：手指位移 1:1 映射到机体（避免手指遮挡），带平滑
    p.tx = Math.max(CFG.player.margin, Math.min(W - CFG.player.margin, inp.drag.x));
    p.ty = Math.max(CFG.player.margin, Math.min(H - CFG.player.margin, inp.drag.y));
    const k = 1 - Math.exp(-CFG.player.dragLerp * dt);
    const nx = p.x + (p.tx - p.x) * k, ny = p.y + (p.ty - p.y) * k;
    p.vx = (nx - p.x) / Math.max(dt, 1e-4); p.vy = (ny - p.y) / Math.max(dt, 1e-4);
    p.x = nx; p.y = ny;
  } else {
    const ax = inp.ax, ay = inp.ay;
    const len = Math.hypot(ax, ay) || 1;
    const k = len > 1 ? 1 / len : 1;
    p.vx = ax * k * spd; p.vy = ay * k * spd;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  if (p.x < CFG.player.margin) { p.x = CFG.player.margin; p.vx = 0; }
  if (p.x > W - CFG.player.margin) { p.x = W - CFG.player.margin; p.vx = 0; }
  if (p.y < CFG.player.margin + 40) { p.y = CFG.player.margin + 40; p.vy = 0; }
  if (p.y > H - CFG.player.margin) { p.y = H - CFG.player.margin; p.vy = 0; }
  p.tilt += (Math.max(-1, Math.min(1, p.vx / spd)) * 0.42 - p.tilt) * Math.min(1, dt * 12);
  p.engine += dt;

  /* ---- 引擎尾焰 ---- */
  if ((g.frame & 1) === 0) {
    engineTrail(g, p.x - 6 * Math.cos(p.tilt), p.y + 15, p.ship.color, 1);
    engineTrail(g, p.x + 6 * Math.cos(p.tilt), p.y + 15, p.ship.color2, 0.8);
  }

  /* ---- 主武器 ---- */
  const wantFire = g.prefs.autoFire !== false || inp.fire;
  p.fireT -= dt;
  if (wantFire && p.fireT <= 0 && g.stage.phase !== 'intro') {
    const ship = p.ship, lv = run.weaponLv;
    const rate = ship.fireRate * ship.rateByLv[lv];
    p.fireT = 1 / rate;
    fireMain(g, p, ship, lv);
  }

  /* ---- 副武器 ---- */
  updateSub(g, p, dt);

  /* ---- 保险触发统一由 main.step 消费 input.bombPressed（键盘 X / HUD 按钮） ---- */
}

/* ================= 主武器 ================= */
function fireMain(g, p, ship, lv) {
  const vol = ship.volleys[lv];
  const base = ship.bulletSpeed;
  const dmgBase = ship.dmgBase;
  for (let i = 0; i < vol.length; i++) {
    const v = vol[i];
    const spd = base * v.spd;
    resetO();
    O.x = p.x + v.ox; O.y = p.y - 12 + v.oy;
    O.vx = Math.sin(v.ang) * spd; O.vy = -Math.cos(v.ang) * spd;
    O.dmg = dmgBase * v.dmg;
    O.kind = v.kind;
    O.life = v.life;
    O.color = ship.color; O.color2 = ship.color2;
    if (v.kind === 'laser') { O.r = 4.2; O.w = 6; O.h = 26; }
    else if (v.kind === 'pellet') { O.r = 4.6; O.w = 9; O.h = 9; }
    else { O.r = 4; O.w = 8; O.h = 14; }
    O.rot = v.ang;
    spawnPlayerBullet(g, O);
  }
  // 枪口火光
  if ((g.frame & 3) === 0) {
    spawnParticle(g, p.x, p.y - 16, 0, -60, 0.08, 3.4, ship.color2, 3, 0);
  }
  if (g.audio) g.audio.play(ship.id === 'bastion' ? 'shotHeavy' : ship.id === 'phantom' ? 'shotLight' : 'shot', 0.4);
  g.stats.shots += vol.length;
}

/* ================= 副武器 ================= */
function updateSub(g, p, dt) {
  const sub = p.ship.sub, lv = g.run.subLv;
  if (sub.id === 'shield') return;                    // 堡垒：走 activateShield/updateShield
  p.subT -= dt;
  if (p.subT > 0 || !p.alive || g.stage.phase === 'intro') return;
  p.subT = sub.interval[lv];
  if (sub.id === 'missile') {
    const n = sub.count[lv];
    let tgt = nearestEnemy(g, p.x, p.y, 520);
    for (let i = 0; i < n; i++) {
      resetO();
      O.x = p.x + (i % 2 === 0 ? -14 : 14); O.y = p.y + 4;
      O.vx = (i % 2 === 0 ? -70 : 70); O.vy = -180;
      O.dmg = sub.dmg[lv]; O.kind = 'missile'; O.life = 2.6;
      O.color = sub.color; O.color2 = '#fff8e1';
      O.mov = 'homing'; O.turn = 6.2; O.target = tgt; O.trail = 1;
      O.r = 5; O.w = 9; O.h = 16; O.rot = 0;
      spawnPlayerBullet(g, O);
    }
    if (g.audio) g.audio.play('missile', 0.5);
  } else if (sub.id === 'chain') {
    const hits = chainLightning(g, p.x, p.y - 10, sub.range[lv], sub.jumps[lv], sub.dmg[lv], sub.color);
    if (hits) spawnRing(g, p.x, p.y - 10, 4, 30, 0.22, sub.color, 2);
  }
}

/** 堡垒能量盾：正面扇区拦截 + 反弹（周期自动展开，也可手动提前） */
function activateShield(g) {
  const p = g.player, sub = p.ship.sub, lv = g.run.subLv;
  const s = g.shield;
  s.active = true; s.mode = 'reflect';
  s.t = 0; s.dur = sub.duration[lv];
  s.cd = sub.cooldown[lv];
  s.arc = sub.arc[lv];
  s.radius = 52;
  s.angle = -Math.PI / 2;                 // 正前方（机首朝上）
  s.hits = 0;
  s.color = sub.color;
  g.player.subCd = s.cd + s.dur;
  spawnRing(g, p.x, p.y, 12, s.radius, 0.3, s.color, 3);
  if (g.audio) g.audio.play('shield', 0.6);
}

function updateShield(g, dt) {
  const s = g.shield, p = g.player;
  s.t += dt;
  s.angle = -Math.PI / 2 + Math.max(-0.6, Math.min(0.6, p.tilt * 1.2));
  if (s.t >= s.dur) { s.active = false; p.subCd = s.cd; }
}

/* ================= 保险（清屏大招） ================= */
export function useBomb(g) {
  const run = g.run, p = g.player;
  if (run.bombs <= 0 || !p.alive || g.bomb.active) return false;
  run.bombs--;
  run.bombsUsed++;
  const ship = p.ship, bomb = ship.bomb;
  const b = g.bomb;
  b.active = true; b.type = bomb.id; b.t = 0; b.dur = bomb.duration;
  b.grace = true;                         // 大招期间无敌
  b.dmgTick = 0; b.x = p.x; b.phase = 0;
  b.shipId = ship.id;
  p.invuln = Math.max(p.invuln, bomb.duration + 0.4);
  hitStop(g, 0.06);
  shake(g, 12);
  flash(g, 0.55, bomb.color);
  if (g.audio) g.audio.play('bomb', 1);

  if (bomb.id === 'laserSweep') {
    clearEnemyBullets(g, 5);
    b.x = -bomb.width * 0.5;
  } else if (bomb.id === 'emp') {
    clearEnemyBullets(g, 5);
    b.radius = 0;
    b.pulses = 0;
  } else if (bomb.id === 'timeStop') {
    g.fx.ebScale = bomb.timeScale;
    g.fx.ebScaleT = bomb.duration;
    spawnRing(g, p.x, p.y, 20, 520, 0.7, bomb.color, 5);
  }
  return true;
}

function updateBomb(g, dt) {
  const b = g.bomb, p = g.player, ship = p.ship, bomb = ship.bomb;
  b.t += dt;
  const k = Math.min(1, b.t / b.dur);

  if (b.type === 'laserSweep') {
    // 巨型纵向激光自左向右横扫（宽 150），每 tick 对光束矩形内敌机高伤 + 持续消弹
    b.x = -bomb.width * 0.5 + (W + bomb.width) * (b.t / b.dur);
    const halfW = bomb.width * 0.5;
    b.dmgTick -= dt;
    if (b.dmgTick <= 0) {
      b.dmgTick = 0.05;
      damageRect(g, b.x - halfW, -20, b.x + halfW, H + 20, bomb.dmgPerSec * 0.05);
      clearEnemyBullets(g, 0, false);
    }
    if ((g.frame & 1) === 0) {
      for (let i = 0; i < 3; i++) {
        spawnParticle(g, b.x + g.rng.range(-halfW, halfW), g.rng.range(0, H),
          g.rng.range(-60, 60), g.rng.range(-260, -60), 0.3, 3, bomb.color, 2, 0);
      }
    }
  } else if (b.type === 'emp') {
    // 冲击波扩散（0.55s 到位）+ 余波周期脉冲（3s 内反复消弹/小伤害）
    b.radius = bomb.radius * Math.min(1, b.t / 0.55);
    b.dmgTick -= dt;
    if (b.dmgTick <= 0) {
      b.dmgTick = 0.1;
      damageCircle(g, p.x, p.y, b.radius, bomb.dmg * 0.1);
      clearEnemyBullets(g, 2, false);
      b.pulses++;
      spawnRing(g, p.x, p.y, b.radius * 0.7, b.radius, 0.34, bomb.color, 4);
    }
  } else if (b.type === 'timeStop') {
    g.fx.ebScale = bomb.timeScale;
    g.fx.ebScaleT = Math.max(0, bomb.duration - b.t);
    if ((g.frame % 3) === 0) {
      const a = g.rng.next() * 6.283, r = 60 + g.rng.next() * 220;
      spawnParticle(g, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 0, 0, 0.5, 2.6, bomb.color, 0.4, 0);
    }
  }

  if (b.t >= b.dur) {
    b.active = false; b.grace = false;
    g.fx.ebScale = 1; g.fx.ebScaleT = 0;
    if (b.type === 'emp') { shake(g, 8); flash(g, 0.3, '#fff59d'); }
  }
}

/** 时停力场倒计时（在 main 每帧调用，即使没有 bomb.active 也能收尾） */
export function updateFxScale(g, dt) {
  if (g.fx.ebScaleT > 0) {
    g.fx.ebScaleT -= dt;
    if (g.fx.ebScaleT <= 0) { g.fx.ebScaleT = 0; g.fx.ebScale = 1; }
  }
}

/* ================= 受击 / 死亡 ================= */
/** @returns true 表示本次受击导致机体被击破 */
export function hurtPlayer(g, dmg, sx, sy) {
  const p = g.player, run = g.run;
  if (!p || !p.alive || p.invuln > 0 || g.bomb.grace) return false;

  // 护盾优先抵挡（◇ 道具与机体护盾机制共用一格计数）
  if (run.shields > 0) {
    run.shields--;
    p.invuln = CFG.player.invulnHit * 0.8;
    p.hurtFlash = 0.22;
    spawnRing(g, p.x, p.y, 8, 46, 0.32, '#ea80fc', 3);
    sparkHit(g, sx == null ? p.x : sx, sy == null ? p.y : sy, '#ea80fc');
    shake(g, 4);
    if (g.audio) g.audio.play('shieldBreak', 0.8);
    spawnText(g, p.x, p.y - 26, 'SHIELD', '#ea80fc', 12);
    g.fx.hurtVig = 0.35;
    return false;
  }

  p.hp -= (dmg || 1);
  p.hurtFlash = 0.3;
  g.fx.hurtVig = 0.6;
  shake(g, 7);
  if (g.audio) g.audio.play('hurt', 0.9);
  if (p.hp <= 0) { destroyPlayer(g); return true; }
  p.invuln = CFG.player.invulnHit;
  spawnText(g, p.x, p.y - 26, '-1 HP', '#ff8a80', 12);
  return false;
}

export function destroyPlayer(g) {
  const p = g.player, run = g.run;
  if (!p.alive) return;
  p.alive = false; p.deadT = 0;
  p.hp = 0;
  explode(g, p.x, p.y, 2.2, p.ship.color, '#ffffff');
  spawnRing(g, p.x, p.y, 8, 150, 0.6, '#ffffff', 4);
  shake(g, 16); flash(g, 0.5, '#ffccbc'); hitStop(g, 0.12);
  if (g.audio) g.audio.play('playerDown', 1);
  // 死亡掉 1 级主武器（任务书）
  const before = run.weaponLv;
  run.weaponLv = Math.max(CFG.weapon.start, run.weaponLv - 1);
  if (run.weaponLv < before) spawnText(g, p.x, p.y - 44, 'POWER -1', '#ffab91', 13);
  run.deaths++;
  // 怜悯清屏：清掉敌弹，避免重生即死
  clearEnemyBullets(g, 0, true);
  g.deps.onPlayerDestroyed(g);
}

/* ================= 绘制 ================= */
function hexAOf(hex, a) {
  if (!hex || hex.charAt(0) !== '#' || hex.length < 7) return 'rgba(255,255,255,' + a + ')';
  const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), bb = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + gg + ',' + bb + ',' + a + ')';
}

export function drawPlayer(ctx, g) {
  if (!ctx) return;
  const p = g.player;
  if (!p || (!p.alive && p.deadT > 0.05)) {
    if (g.bomb.active) drawBombFx(ctx, g);
    return;
  }
  // 无敌闪烁（重生/受击后）
  const blink = p.invuln > 0 && Math.floor(g.t * 22) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.42 : 1;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.tilt * 0.5);

  const spr = g.art.shipSprite ? g.art.shipSprite(p.shipId, p.ship.color, p.ship.color2, p.ship.accent) : null;
  if (spr) { ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5, spr.w, spr.h); g.stats.drawCalls++; }
  else {
    ctx.fillStyle = p.hurtFlash > 0 ? '#ffffff' : p.ship.color;
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(12, 14); ctx.lineTo(0, 8); ctx.lineTo(-12, 14); ctx.closePath(); ctx.fill();
    g.stats.drawCalls++;
  }
  ctx.restore();

  // 判定点（弹幕游戏惯例：中心亮点）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(p.x, p.y, CFG.player.hitR * 0.72, 0, 6.2832); ctx.fill();
  ctx.globalAlpha = 0.35 + Math.sin(g.t * 9) * 0.12;
  ctx.fillStyle = p.ship.color2;
  ctx.beginPath(); ctx.arc(p.x, p.y, CFG.player.hitR * 1.9, 0, 6.2832); ctx.fill();
  ctx.restore();
  g.stats.drawCalls += 2;

  // 护盾格：绕机体的菱形光点
  if (g.run.shields > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < g.run.shields; i++) {
      const a = g.t * 1.6 + (i / Math.max(1, g.run.shields)) * 6.283;
      const r = 26;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#ea80fc';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, 3.2, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 0.16 + Math.sin(g.t * 4) * 0.05;
    ctx.strokeStyle = '#ea80fc'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 27, 0, 6.2832); ctx.stroke();
    ctx.restore();
    g.stats.drawCalls += 2;
  }

  // 堡垒能量盾
  if (g.shield.active) {
    const s = g.shield;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(p.x, p.y);
    ctx.rotate(s.angle + Math.PI / 2);
    const k = Math.min(1, s.t * 8) * Math.min(1, (s.dur - s.t) * 4);
    ctx.globalAlpha = 0.30 * k + 0.1;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, s.radius, -s.arc, s.arc);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.85 * k;
    ctx.strokeStyle = '#fff8e1'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, s.radius, -s.arc, s.arc); ctx.stroke();
    ctx.restore();
    g.stats.drawCalls += 2;
  }

  if (g.bomb.active) drawBombFx(ctx, g);
}

function drawBombFx(ctx, g) {
  const b = g.bomb, p = g.player, bomb = p.ship.bomb;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (b.type === 'laserSweep') {
    // 窄而锐的主光束 + 极淡外晕：保留威慑感但不糊住战场
    const halfW = bomb.width * 0.26;
    const k = Math.min(1, b.t * 6) * Math.min(1, (b.dur - b.t) * 3);
    const grd = ctx.createLinearGradient(b.x - halfW, 0, b.x + halfW, 0);
    grd.addColorStop(0, 'rgba(128,216,255,0)');
    grd.addColorStop(0.42, hexAOf(bomb.color, 0.55 * k));
    grd.addColorStop(0.5, 'rgba(255,255,255,' + (0.9 * k) + ')');
    grd.addColorStop(0.58, hexAOf(bomb.color, 0.55 * k));
    grd.addColorStop(1, 'rgba(128,216,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(b.x - halfW, -10, halfW * 2, H + 20);
    ctx.globalAlpha = 0.13 * k;
    ctx.fillStyle = bomb.color;
    ctx.fillRect(b.x - bomb.width * 0.5, -10, bomb.width, H + 20);
    // 边缘电弧
    ctx.globalAlpha = 0.5 * k;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(b.x - halfW * 0.9, 0); ctx.lineTo(b.x - halfW * 0.9, H);
    ctx.moveTo(b.x + halfW * 0.9, 0); ctx.lineTo(b.x + halfW * 0.9, H);
    ctx.stroke();
    g.stats.drawCalls += 4;
  } else if (b.type === 'emp') {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = bomb.color; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, b.radius, 0, 6.2832); ctx.stroke();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = bomb.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, b.radius * 0.92, 0, 6.2832); ctx.fill();
    g.stats.drawCalls += 2;
  } else if (b.type === 'timeStop') {
    ctx.globalAlpha = 0.14 + Math.sin(g.t * 3) * 0.04;
    ctx.fillStyle = bomb.color;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#f3e5f5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 120 + Math.sin(g.t * 2) * 12, 0, 6.2832); ctx.stroke();
    g.stats.drawCalls += 2;
  }
  ctx.restore();
}
