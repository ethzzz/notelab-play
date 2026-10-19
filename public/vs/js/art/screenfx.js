/**
 * 屏幕空间演出（升级 / 开箱 / 进化）——零外部资源，全部烘焙贴图
 * 只负责视觉：g.sfx 队列由 pushScreenFx 写入，drawScreenFx 在屏幕坐标系绘制并推进计时。
 */
import { bake } from './bake.js';
import { allocParticle } from '../projectiles.js';

const LIFE = { levelup: 0.9, chest: 1.0, evolve: 1.25, bomb: 0.5, boss: 1.6 };
let softGold = null, beamGold = null, flashPurple = null;

function radial(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const t = c.getContext('2d');
  const gr = t.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  t.fillStyle = gr;
  t.fillRect(0, 0, size, size);
  return c;
}
function getSoftGold() {
  if (!softGold) softGold = radial(128, [[0, 'rgba(255,244,200,0.9)'], [0.45, 'rgba(255,213,79,0.35)'], [1, 'rgba(255,213,79,0)']]);
  return softGold;
}
function getFlashPurple() {
  if (!flashPurple) flashPurple = radial(128, [[0, 'rgba(255,240,255,0.95)'], [0.4, 'rgba(179,136,255,0.5)'], [1, 'rgba(74,20,140,0)']]);
  return flashPurple;
}
let flashOrange = null, beamPurple = null;
function getFlashOrange() {
  if (!flashOrange) flashOrange = radial(128, [[0, 'rgba(255,244,220,0.95)'], [0.4, 'rgba(255,152,0,0.5)'], [1, 'rgba(191,54,12,0)']]);
  return flashOrange;
}
function getBeamPurple() {
  if (beamPurple) return beamPurple;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const t = c.getContext('2d');
  const gr = t.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(124,77,255,0)');
  gr.addColorStop(0.5, 'rgba(206,147,255,0.9)');
  gr.addColorStop(1, 'rgba(124,77,255,0)');
  t.fillStyle = gr;
  t.fillRect(0, 0, 64, 128);
  const gr2 = t.createLinearGradient(0, 0, 0, 128);
  gr2.addColorStop(0, 'rgba(255,255,255,0)');
  gr2.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  gr2.addColorStop(1, 'rgba(255,255,255,0)');
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = gr2;
  t.fillRect(0, 0, 64, 128);
  beamPurple = c;
  return c;
}
function getBeamGold() {
  if (beamGold) return beamGold;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const t = c.getContext('2d');
  const gr = t.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, 'rgba(255,213,79,0)');
  gr.addColorStop(0.5, 'rgba(255,244,200,0.95)');
  gr.addColorStop(1, 'rgba(255,213,79,0)');
  t.fillStyle = gr;
  t.fillRect(0, 0, 64, 128);
  beamGold = c;
  return c;
}

/** 触发一段屏幕演出（纯视觉，不影响任何判定/数值）；pos 可选（屏幕坐标，boss 光柱用） */
export function pushScreenFx(g, type, pos) {
  (g.sfx || (g.sfx = [])).push({ type, t: LIFE[type] || 0.8, life: LIFE[type] || 0.8,
    px: pos ? pos.x : 0, py: pos ? pos.y : 0 });
  if (g.sfx.length > 4) g.sfx.shift();
  if (type === 'levelup' && g.player) {                    // 环绕上升的金色光点（走现有粒子池）
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283;
      allocParticle(g, g.player.x + Math.cos(a) * 26, g.player.y + Math.sin(a) * 20,
        Math.cos(a) * 46, -70 - Math.random() * 60, 0.7, 3, '#ffd54f');
    }
  }
  if (type === 'evolve' && g.player) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283;
      allocParticle(g, g.player.x, g.player.y, Math.cos(a) * 240, Math.sin(a) * 240,
        0.8, 4, i % 2 ? '#ffd54f' : '#b388ff');
    }
  }
}

export function drawScreenFx(ctx, g, dt) {
  const list = g.sfx;
  if (!list || !list.length) return;
  const star = bake('starG', 'idle', (g.t * 8 | 0) % 2);   // 缺失时仅跳过星点，演出其余部分照常
  const vw = g.vw, vh = g.vh;
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    f.t -= dt;
    if (f.t <= 0) { list.splice(i, 1); continue; }
    const k = 1 - f.t / f.life;                       // 0→1 进度
    const fade = Math.sin(Math.min(1, k) * Math.PI);  // 淡入淡出
    if (f.type === 'levelup') {
      ctx.globalAlpha = 0.34 * fade;                  // 屏幕短暂柔光
      ctx.drawImage(getSoftGold(), 0, 0, vw, vh);
      ctx.globalAlpha = 0.9 * fade;
      for (let s = 0; s < 10; s++) {                  // 环绕上升光点（屏幕层）
        const a = s * 0.628 + k * 2.4;
        const rr = Math.min(vw, vh) * (0.16 + k * 0.1);
        const x = vw / 2 + Math.cos(a) * rr;
        const y = vh * 0.62 - k * vh * 0.34 + Math.sin(a) * rr * 0.4;
        if (star) ctx.drawImage(star.c, x - 7, y - 7, 14, 14);
      }
      ctx.globalAlpha = 1;
    } else if (f.type === 'chest') {
      const bw = 110 * (0.6 + fade * 0.6);
      ctx.globalAlpha = 0.55 * fade;                  // 金色光柱
      ctx.drawImage(getBeamGold(), vw / 2 - bw / 2, -20, bw, vh + 40);
      ctx.globalAlpha = fade;
      for (let s = 0; s < 12; s++) {                  // 星星迸发
        const a = (s / 12) * 6.283 + 0.3;
        const rr = k * Math.min(vw, vh) * 0.34;
        const x = vw / 2 + Math.cos(a) * rr, y = vh * 0.46 + Math.sin(a) * rr * 0.8;
        const sz = 16 * (1 - k * 0.5);
        if (star) ctx.drawImage(star.c, x - sz / 2, y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    } else if (f.type === 'evolve') {
      ctx.globalAlpha = 0.62 * fade;                  // 紫金色全屏闪光
      ctx.drawImage(getFlashPurple(), 0, 0, vw, vh);
      ctx.globalAlpha = 0.4 * fade * fade;
      ctx.drawImage(getSoftGold(), 0, 0, vw, vh);
      ctx.globalAlpha = fade;
      for (let s = 0; s < 16; s++) {
        const a = (s / 16) * 6.283;
        const rr = k * Math.min(vw, vh) * 0.5;
        const x = vw / 2 + Math.cos(a) * rr, y = vh / 2 + Math.sin(a) * rr;
        const sz = 20 * (1 - k * 0.4);
        if (star) ctx.drawImage(star.c, x - sz / 2, y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    } else if (f.type === 'bomb') {
      ctx.globalAlpha = 0.5 * fade;                   // 橙白爆闪
      ctx.drawImage(getFlashOrange(), 0, 0, vw, vh);
      ctx.globalAlpha = 0.85 * fade;                  // 扩张冲击环
      ctx.strokeStyle = '#ffcc80';
      ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(vw / 2, vh / 2, Math.min(vw, vh) * (0.1 + k * 0.55), 0, 6.283185);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.type === 'boss') {
      const bw = 130 * (0.5 + fade * 0.7);            // 登场紫色光柱（屏幕层）
      ctx.globalAlpha = 0.6 * fade;
      ctx.drawImage(getBeamPurple(), f.px - bw / 2, -30, bw, vh + 60);
      ctx.globalAlpha = 0.34 * fade;                  // 紫色氛围脉冲
      ctx.drawImage(getFlashPurple(), 0, 0, vw, vh);
      ctx.globalAlpha = 0.8 * fade;                   // 上升骨屑光点
      for (let s = 0; s < 8; s++) {
        const a = s * 0.785 + k * 1.6;
        const rr = 40 + k * 90;
        const x = f.px + Math.cos(a) * rr * 0.7;
        const y = f.py - k * vh * 0.28 + Math.sin(a) * rr * 0.35;
        if (star) ctx.drawImage(star.c, x - 6, y - 6, 12, 12);
      }
      ctx.globalAlpha = 1;
    }
  }
}
