/**
 * 玩家实体：移动、拾取经验宝石/金币/宝箱、受伤、回复
 */
import { inputState, readMove } from './input.js';
import { bake, spriteDef, displaySize, frameCount, drawPix } from './art/bake.js';
import './art/chars.js';
import { freeGem } from './enemies.js';
import { playSfx } from './audio.js';

const _mv = { x: 0, y: 0, moving: false };

export function createPlayer(g) {
  const metaHp = g.save.meta.hp;
  return {
    x: 0, y: 0, r: 14,
    baseSpeed: 168,
    hp: 100, maxHp: 100,
    face: 1,            // 1 右 / -1 左（鞭子、飞刀用）
    dirX: 1, dirY: 0,   // 最后移动方向
    moving: false,
    hurtFlash: 0,       // 受击闪白计时
    regen: 0,           // 每秒回复
    magnet: 108,        // 拾取半径
    invuln: 0,          // 无敌帧
    walkPhase: 0,
    usedRevive: false,
  };
}

export function updatePlayer(g, dt) {
  const p = g.player;
  readMove(_mv);
  p.moving = _mv.moving;
  if (_mv.moving) {
    const sp = p.baseSpeed * g.stats.speed;
    p.x += _mv.x * sp * dt;
    p.y += _mv.y * sp * dt;
    p.dirX = _mv.x; p.dirY = _mv.y;
    if (Math.abs(_mv.x) > 0.2) p.face = _mv.x > 0 ? 1 : -1;
    p.walkPhase += dt * 11;
  } else {
    p.walkPhase += dt * 2.4;
  }

  // 生命回复
  if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.invuln > 0) p.invuln -= dt;

  // 拾取经验宝石：进入吸附范围后持续追踪玩家（避免远程击杀的宝石永久遗落）
  if (g.magnetT > 0) g.magnetT -= dt;     // 磁球拾取物：限时全屏吸取
  const mag = p.magnet * g.stats.magnet;
  const mag2 = mag * mag;
  const vacuum = g.gems.length > 240 || g.magnetT > 0;   // 宝石过多 / 磁球生效时全屏吸取（兼作性能保护）
  for (let i = g.gems.length - 1; i >= 0; i--) {
    const gem = g.gems[i];
    const dx = p.x - gem.x, dy = p.y - gem.y;
    const d2 = dx * dx + dy * dy;
    if (!gem.homing && (d2 < mag2 || vacuum)) gem.homing = true;
    if (gem.homing) {
      const d = Math.sqrt(d2) || 1;
      gem.vx += dx / d * 2600 * dt; gem.vy += dy / d * 2600 * dt;
      const sp = Math.hypot(gem.vx, gem.vy);
      if (sp > 980) { gem.vx = gem.vx / sp * 980; gem.vy = gem.vy / sp * 980; }
      gem.x += gem.vx * dt; gem.y += gem.vy * dt;
    } else if (d2 < (mag * 2.2) * (mag * 2.2)) {
      const d = Math.sqrt(d2) || 1;                 // 远距离缓慢漂移靠近
      gem.x += dx / d * 210 * dt; gem.y += dy / d * 210 * dt;
    } else if (d2 > 3600 * 3600) {
      g.gems[i] = g.gems[g.gems.length - 1]; g.gems.pop(); freeGem(gem); continue;   // 极远处回收
    }
    const ddx = p.x - gem.x, ddy = p.y - gem.y;               // 用移动后的位置判定，避免高速吸附漏判
    const cr = p.r + gem.r + 5;
    if (ddx * ddx + ddy * ddy < cr * cr) {
      g.gems[i] = g.gems[g.gems.length - 1]; g.gems.pop();
      onPickGem(g, gem); freeGem(gem);
    }
  }

  // 拾取宝箱（160px 内自动滑向玩家，移动端更好捡）
  for (let i = g.chests.length - 1; i >= 0; i--) {
    const c = g.chests[i];
    c.bob += dt;
    const dx = p.x - c.x, dy = p.y - c.y, d2 = dx * dx + dy * dy;
    if (d2 < 160 * 160) { const d = Math.sqrt(d2) || 1; c.x += dx / d * 190 * dt; c.y += dy / d * 190 * dt; }
    const cr = p.r + c.r + 8;
    if (d2 < cr * cr) { g.chests.splice(i, 1); g.pendingChests.push(c); }
  }
}

function onPickGem(g, gem) {
  g.xp += gem.value;
  playSfx('pickup');                                     // 节流在 audio 内部（无音频环境静默）
  while (g.xp >= g.xpNeed) { g.xp -= g.xpNeed; g.level++; g.pendingLevel++; g.xpNeed = xpNeedFor(g.level); }
}

/** 升到下一级所需经验 */
export function xpNeedFor(level) {
  return Math.round(5 + (level - 1) * 3.2 + Math.pow(level - 1, 1.5));
}

/** 玩家受伤；返回是否死亡 */
export function hurtPlayer(g, dmg, srcX, srcY) {
  const p = g.player;
  if (p.invuln > 0) return false;
  const real = Math.max(1, Math.round(dmg * (1 - g.stats.armor)));
  p.hp -= real;
  p.hurtFlash = 0.22;
  p.invuln = 0.28;
  // 轻微击退
  if (srcX !== undefined) {
    const dx = p.x - srcX, dy = p.y - srcY, l = Math.hypot(dx, dy) || 1;
    p.x += dx / l * 10; p.y += dy / l * 10;
  }
  return p.hp <= 0;
}

const PDEF = spriteDef('player');
export function drawPlayer(ctx, g) {
  const p = g.player;
  const moving = p.moving;
  const anim = moving ? 'walk' : 'idle';
  const nf = PDEF._nf[anim] || 1;
  const frame = moving ? (((p.walkPhase * 0.85) | 0) % nf + nf) % nf : 0;
  const flash = p.hurtFlash > 0 || (p.invuln > 0 && Math.floor(p.invuln * 22) % 2 === 0);
  const spr = bake('player', anim, frame, flash ? 'flash' : null, p.face < 0);
  const w = p.r * PDEF._dw, h = w * PDEF._aspect;
  const bob = Math.sin(p.walkPhase) * (moving ? 1.4 : 0.7);
  drawPix(ctx, spr, p.x, p.y + bob - h * 0.03, w, h);
}

/** 绘制虚拟摇杆（屏幕坐标系） */
export function drawJoystick(ctx) {
  const j = inputState.joy;
  if (!j.active) return;
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(j.ox, j.oy, 56, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(j.ox + j.dx, j.oy + j.dy, 24, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
