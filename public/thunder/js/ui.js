/**
 * UI：HUD + 全套界面（标题 / 选机 / 开场字幕 / 暂停 / 结算 / Game Over / 结局）
 * ------------------------------------------------------------------
 * 全 Canvas 绘制（无 DOM 覆盖层）→ node 无头下 ctx=null 自动跳过（红线4），
 * 但界面“状态与命中区域”始终存在，可用 ui.hitTest 驱动（自测/自动化点击）。
 * 霓虹科技风：暗底 + 发光描边 + 等宽数字；所有面板圆角矩形一次绘制。
 * 命中区域池化：regions 复用对象，切场景只改字段（零分配）。
 */
import { W, H, CFG } from './config.js';
import { SHIPS, SHIP_IDS, shipBars } from './data/ships.js';
import { hexA } from './art.js';

const FONT_NUM = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const FONT_UI = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';


/**
 * 空绘制后端：node 无头（无 canvas）时用它替代 ctx，
 * 让「界面布局 + 命中区域」与浏览器路径共用同一份代码（单一事实来源），
 * 绘制调用全部变成 no-op，逻辑与 hitTest 照常可用（红线4：无 DOM 静默但不失能）。
 */
const NOOP_FN = function () {};
const NOOP_CTX = {
  canvas: null,
  globalAlpha: 1, globalCompositeOperation: 'source-over',
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: 'left',
  textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0, lineJoin: 'miter',
  save: NOOP_FN, restore: NOOP_FN, beginPath: NOOP_FN, closePath: NOOP_FN,
  moveTo: NOOP_FN, lineTo: NOOP_FN, quadraticCurveTo: NOOP_FN, bezierCurveTo: NOOP_FN,
  arc: NOOP_FN, ellipse: NOOP_FN, rect: NOOP_FN, clip: NOOP_FN,
  fill: NOOP_FN, stroke: NOOP_FN, fillRect: NOOP_FN, strokeRect: NOOP_FN, clearRect: NOOP_FN,
  fillText: NOOP_FN, strokeText: NOOP_FN, drawImage: NOOP_FN,
  setTransform: NOOP_FN, translate: NOOP_FN, rotate: NOOP_FN, scale: NOOP_FN,
  measureText(s) { return { width: (s ? String(s).length : 0) * 7 }; },
  createLinearGradient() { return { addColorStop: NOOP_FN }; },
  createRadialGradient() { return { addColorStop: NOOP_FN }; },
};
export function noopCtx() { return NOOP_CTX; }

/* ================= 命中区域池 ================= */
const regions = [];
const REGION_POOL = [];
function clearRegions() {
  while (regions.length) {
    const r = regions.pop();
    if (REGION_POOL.length < 48) REGION_POOL.push(r);
  }
}
function region(id, x, y, w, h) {
  const r = REGION_POOL.length ? REGION_POOL.pop() : { id: '', x: 0, y: 0, w: 0, h: 0 };
  r.id = id; r.x = x; r.y = y; r.w = w; r.h = h;
  regions.push(r);
  return r;
}
/** 命中测试：后注册的优先（顶层） */
export function hitTest(g, x, y) {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
  }
  return null;
}
export function regionCount() { return regions.length; }
export function regionIds() { const out = []; for (let i = 0; i < regions.length; i++) out.push(regions[i].id); return out; }

/* ================= 绘制原语 ================= */
function panel(ctx, x, y, w, h, color, alpha, radius) {
  const r = radius == null ? 12 : radius;
  ctx.save();
  ctx.globalAlpha = alpha == null ? 0.86 : alpha;
  ctx.fillStyle = 'rgba(6,12,22,0.92)';
  rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color || '#4fc3f7';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = color || '#4fc3f7';
  ctx.shadowBlur = 12;
  rr(ctx, x, y, w, h, r); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
}

function rr(ctx, x, y, w, h, r) {
  const k = Math.min(r, Math.min(w, h) * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y); ctx.quadraticCurveTo(x + w, y, x + w, y + k);
  ctx.lineTo(x + w, y + h - k); ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.lineTo(x, y + k); ctx.quadraticCurveTo(x, y, x + k, y);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, font, weight) {
  ctx.font = (weight || 700) + ' ' + size + 'px ' + (font || FONT_UI);
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color || '#e3f2fd';
  ctx.fillText(str, x, y);
}

function glowText(ctx, str, x, y, size, color, glow, align) {
  ctx.save();
  ctx.font = '900 ' + size + 'px ' + FONT_UI;
  ctx.textAlign = align || 'center';
  ctx.shadowColor = glow || color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function button(ctx, g, id, x, y, w, h, label, color, active) {
  region(id, x, y, w, h);
  ctx.save();
  ctx.globalAlpha = active ? 1 : 0.9;
  ctx.fillStyle = active ? hexA(color, 0.28) : 'rgba(10,18,32,0.9)';
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = active ? 2.4 : 1.6;
  ctx.shadowColor = color; ctx.shadowBlur = active ? 16 : 8;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 6, 17, active ? '#ffffff' : hexA(color, 0.95), 'center', FONT_UI, 800);
  g.stats.drawCalls += 3;
}

/* ================= HUD ================= */
export function drawHud(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  const run = g.run, p = g.player;
  ctx.save();

  // 顶部信息条
  ctx.fillStyle = 'rgba(4,10,20,0.62)';
  ctx.fillRect(0, 0, W, 52);
  ctx.strokeStyle = 'rgba(79,195,247,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 52.5); ctx.lineTo(W, 52.5); ctx.stroke();

  // 分数 / 最高分
  text(ctx, 'SCORE', 12, 18, 10, 'rgba(176,222,255,0.75)', 'left', FONT_NUM, 700);
  text(ctx, pad(run.score, 8), 12, 40, 22, '#ffffff', 'left', FONT_NUM, 800);
  text(ctx, 'HI ' + pad(Math.max(g.hiscores[run.shipId] || 0, run.score), 8), 150, 18, 11,
    'rgba(255,215,64,0.85)', 'left', FONT_NUM, 700);

  // 关卡 + 进度
  text(ctx, 'STAGE ' + run.stage, 150, 40, 13, '#80deea', 'left', FONT_NUM, 800);
  const px = 232, pw = 150;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(px, 32, pw, 5);
  ctx.fillStyle = '#4fc3f7';
  ctx.fillRect(px, 32, pw * g.deps.stageProgress(g), 5);

  // 暂停按钮
  button(ctx, g, 'pause', W - 44, 8, 34, 34, '', '#4fc3f7', false);
  ctx.fillStyle = '#b3e5fc';
  ctx.fillRect(W - 35, 16, 5, 18); ctx.fillRect(W - 26, 16, 5, 18);

  // 触控 BOMB 按钮（移动端保险入口；键盘 X 亦可）
  const bx = W - 56, by = H - 78, br = 30;
  region('bomb', bx - br, by - br, br * 2, br * 2);
  ctx.save();
  const hasBomb = g.run.bombs > 0;
  ctx.globalAlpha = hasBomb ? 0.9 : 0.35;
  ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.2832);
  ctx.fillStyle = 'rgba(10,18,32,0.72)'; ctx.fill();
  ctx.strokeStyle = '#ffd740'; ctx.lineWidth = 2;
  ctx.shadowColor = '#ffd740'; ctx.shadowBlur = hasBomb ? 14 : 0;
  ctx.stroke();
  ctx.shadowBlur = 0;
  text(ctx, 'BOMB', bx, by - 2, 11, '#ffe082', 'center', FONT_NUM, 800);
  text(ctx, '×' + g.run.bombs, bx, by + 16, 15, '#ffffff', 'center', FONT_NUM, 800);
  ctx.restore();

  // 第二行：命 / 保险 / 护盾 / 武器等级
  const y2 = 62;
  drawLives(ctx, g, 12, y2);
  drawBombs(ctx, g, 108, y2);
  drawShields(ctx, g, 196, y2);
  drawWeaponLv(ctx, g, 268, y2);

  // 机体 HP 条（重装/均衡机可见血量差异）
  if (p && p.alive) {
    const w = 92, x = W - w - 12;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y2 + 2, w, 7);
    const ratio = Math.max(0, p.hp / p.maxHp);
    ctx.fillStyle = ratio > 0.5 ? '#69f0ae' : ratio > 0.25 ? '#ffd740' : '#ff5252';
    ctx.fillRect(x, y2 + 2, w * ratio, 7);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1;
    ctx.strokeRect(x - 0.5, y2 + 1.5, w + 1, 8);
    text(ctx, 'HULL', x, y2 - 2, 9, 'rgba(176,222,255,0.7)', 'left', FONT_NUM, 700);
  }

  // Boss 血条（分段刻度 = 阶段阈值）
  if (g.boss && g.boss.active) drawBossBar(ctx, g);

  // WARNING 演出
  if (g.fx.warn > 0) drawWarning(ctx, g);

  // 横幅提示（结算/GameOver 面板前不叠加，避免文字糊在面板后）
  if (g.banner && g.banner.life > 0 && g.scene !== 'clear' && g.scene !== 'over') drawBanner(ctx, g);

  ctx.restore();
  g.stats.drawCalls += 26;
}

function drawLives(ctx, g, x, y) {
  const n = g.run.lives;
  text(ctx, 'SHIP', x, y - 2, 9, 'rgba(176,222,255,0.7)', 'left', FONT_NUM, 700);
  const ship = g.player ? g.player.ship : null;
  for (let i = 0; i < Math.min(6, Math.max(0, n)); i++) {
    const cx = x + 8 + i * 17, cy = y + 10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = ship ? ship.color : '#4fc3f7';
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3.4); ctx.lineTo(-5.5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (n <= 0) text(ctx, '--', x + 6, y + 14, 12, '#ff5252', 'left', FONT_NUM, 800);
}

function drawBombs(ctx, g, x, y) {
  text(ctx, 'BOMB', x, y - 2, 9, 'rgba(255,215,64,0.75)', 'left', FONT_NUM, 700);
  for (let i = 0; i < CFG.bombs.max; i++) {
    const cx = x + 8 + i * 16, cy = y + 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.4, 0, 6.2832);
    if (i < g.run.bombs) {
      ctx.fillStyle = '#ffd740'; ctx.fill();
      ctx.strokeStyle = '#fff8e1'; ctx.lineWidth = 1; ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,215,64,0.28)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
  }
}

function drawShields(ctx, g, x, y) {
  text(ctx, 'SHLD', x, y - 2, 9, 'rgba(224,64,251,0.8)', 'left', FONT_NUM, 700);
  for (let i = 0; i < CFG.shields.max; i++) {
    const cx = x + 8 + i * 16, cy = y + 10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    if (i < g.run.shields) { ctx.fillStyle = '#e040fb'; ctx.fillRect(-4.4, -4.4, 8.8, 8.8); }
    else { ctx.strokeStyle = 'rgba(224,64,251,0.3)'; ctx.lineWidth = 1.2; ctx.strokeRect(-4.4, -4.4, 8.8, 8.8); }
    ctx.restore();
  }
}

function drawWeaponLv(ctx, g, x, y) {
  text(ctx, 'POWER', x, y - 2, 9, 'rgba(255,82,82,0.8)', 'left', FONT_NUM, 700);
  for (let i = 0; i < CFG.weapon.max; i++) {
    const bx = x + i * 13, by = y + 4;
    ctx.fillStyle = i < g.run.weaponLv ? '#ff5252' : 'rgba(255,82,82,0.2)';
    ctx.fillRect(bx, by, 10, 11);
  }
  text(ctx, 'Lv' + g.run.weaponLv, x + 70, y + 14, 12, '#ffab91', 'left', FONT_NUM, 800);
}

function drawBossBar(ctx, g) {
  const b = g.boss;
  const x = 34, w = W - 68, y = 94, h = 10;
  const entering = b.state === 'enter';
  const transit = b.state === 'transit';
  ctx.save();
  // 底板（紧凑单行，避开 HUD 第二行与舰体）
  ctx.fillStyle = 'rgba(4,10,20,0.82)';
  rr(ctx, x - 6, y - 16, w + 12, h + 24, 8); ctx.fill();
  ctx.strokeStyle = hexA(b.color2 || '#ff8a80', transit ? 0.9 : 0.4);
  ctx.lineWidth = transit ? 2 : 1;
  if (transit) { ctx.shadowColor = b.color2; ctx.shadowBlur = 14; }
  rr(ctx, x - 6, y - 18, w + 12, h + 28, 9); ctx.stroke();
  ctx.shadowBlur = 0;

  // 名称 / 阶段
  text(ctx, b.name || 'BOSS', x, y - 5, 12, '#ffffff', 'left', FONT_UI, 900);
  const nw = ctx.measureText(b.name || 'BOSS').width;
  ctx.font = '800 9px ' + FONT_NUM;
  text(ctx, b.en || '', x + nw + 8, y - 5, 9, hexA(b.color2, 0.85), 'left', FONT_NUM, 800);
  if (entering) {
    if (Math.floor(g.t * 6) % 2 === 0) text(ctx, 'APPROACHING…', x + w, y - 5, 10, '#ff8a80', 'right', FONT_NUM, 800);
  } else {
    text(ctx, (b.ph && b.ph.name) ? b.ph.name : ('PHASE ' + b.phase + '/' + b.phases),
      x + w, y - 5, 10, transit ? '#ffffff' : hexA(b.color2, 0.95), 'right', FONT_NUM, 800);
  }

  // 血槽
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(x, y, w, h);
  const ratio = Math.max(0, Math.min(1, b.hp / b.maxHp));
  const grd = ctx.createLinearGradient(x, 0, x + w, 0);
  grd.addColorStop(0, transit ? '#ffffff' : (b.color || '#ff1744'));
  grd.addColorStop(1, b.color2 || '#ffab40');
  ctx.fillStyle = grd;
  ctx.fillRect(x, y, w * ratio, h);
  // 受击回退“残影”（延迟跟随条，打击感）
  if (b._barLag == null || b._barLag < ratio) b._barLag = ratio;
  else b._barLag = Math.max(ratio, b._barLag - g.dt * 0.9);
  if (b._barLag > ratio) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x + w * ratio, y, w * (b._barLag - ratio), h);
  }
  // 阶段分段刻度
  const marks = b.phaseMarks;
  if (marks) {
    ctx.lineWidth = 1.6;
    for (let i = 0; i < marks.length; i++) {
      const mx = Math.round(x + w * marks[i]) + 0.5;
      const passed = ratio <= marks[i];
      ctx.strokeStyle = passed ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.6)';
      ctx.beginPath(); ctx.moveTo(mx, y - 3); ctx.lineTo(mx, y + h + 3); ctx.stroke();
      ctx.strokeStyle = hexA(b.color2, passed ? 0.5 : 0.25);
      ctx.beginPath(); ctx.moveTo(mx + 1.5, y - 3); ctx.lineTo(mx + 1.5, y + h + 3); ctx.stroke();
    }
  }
  ctx.strokeStyle = hexA(b.color || '#ff1744', 0.85);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.restore();
  g.stats.drawCalls += 12;
}

function drawWarning(ctx, g) {
  const t = g.t;
  const a = 0.55 + Math.sin(t * 12) * 0.35;
  const y0 = H * 0.32, hh = 108;
  ctx.save();
  // 全屏红晕脉冲
  ctx.globalAlpha = Math.max(0.05, 0.16 + Math.sin(t * 9) * 0.08);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.22, W / 2, H / 2, H * 0.72);
  vg.addColorStop(0, 'rgba(255,23,68,0)');
  vg.addColorStop(1, 'rgba(255,23,68,0.85)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  // 斜纹警戒带
  ctx.globalAlpha = Math.max(0.2, a * 0.5);
  ctx.beginPath();
  ctx.rect(0, y0, W, hh);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,23,68,0.16)';
  ctx.fillRect(0, y0, W, hh);
  const sw = 26, drift = (t * 90) % (sw * 2);
  ctx.fillStyle = 'rgba(255,23,68,0.30)';
  for (let x = -sw * 2; x < W + sw * 2; x += sw * 2) {
    ctx.beginPath();
    ctx.moveTo(x + drift, y0); ctx.lineTo(x + drift + sw, y0);
    ctx.lineTo(x + drift + sw - 22, y0 + hh); ctx.lineTo(x + drift - 22, y0 + hh);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,23,68,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, y0 + 0.5); ctx.lineTo(W, y0 + 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, y0 + hh - 0.5); ctx.lineTo(W, y0 + hh - 0.5); ctx.stroke();
  // 四角括弧
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ff1744';
  const bl = 18;
  ctx.beginPath();
  ctx.moveTo(6, y0 + bl); ctx.lineTo(6, y0 + 3); ctx.lineTo(6 + bl, y0 + 3);
  ctx.moveTo(W - 6 - bl, y0 + 3); ctx.lineTo(W - 6, y0 + 3); ctx.lineTo(W - 6, y0 + bl);
  ctx.moveTo(6, y0 + hh - bl); ctx.lineTo(6, y0 + hh - 3); ctx.lineTo(6 + bl, y0 + hh - 3);
  ctx.moveTo(W - 6 - bl, y0 + hh - 3); ctx.lineTo(W - 6, y0 + hh - 3); ctx.lineTo(W - 6, y0 + hh - bl);
  ctx.stroke();
  // 横向滚动的 WARNING 红字（双语）
  const msg = 'WARNING  ·  大型敌机接近  ·  WARNING  ·  大型敌机接近  ·  ';
  ctx.font = '900 32px ' + FONT_UI;
  ctx.textBaseline = 'middle';
  const wdt = ctx.measureText(msg).width || 620;
  const off = -((t * 170) % wdt);
  ctx.fillStyle = '#ff1744';
  ctx.shadowColor = '#ff1744'; ctx.shadowBlur = 18;
  for (let i = -1; i < 3; i++) ctx.fillText(msg, off + i * wdt, y0 + 40);
  ctx.shadowBlur = 0;
  ctx.font = '800 13px ' + FONT_NUM;
  ctx.fillStyle = 'rgba(255,205,210,0.9)';
  const msg2 = 'HOSTILE CAPITAL SHIP DETECTED  //  KEEP MOVING  //  ';
  const wdt2 = ctx.measureText(msg2).width || 420;
  const off2 = -((t * 110) % wdt2);
  for (let i = -1; i < 3; i++) ctx.fillText(msg2, off2 + i * wdt2, y0 + 76);
  ctx.restore();
  g.stats.drawCalls += 14;
}

function drawBanner(ctx, g) {
  const b = g.banner;
  const a = Math.min(1, b.life * 1.6);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = '900 22px ' + FONT_UI;
  ctx.textAlign = 'center';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.8)';
  ctx.strokeText(b.text, W / 2, 150);
  ctx.fillStyle = b.color || '#ffd740';
  ctx.fillText(b.text, W / 2, 150);
  ctx.restore();
  g.stats.drawCalls += 2;
}

function pad(n, len) {
  let s = String(Math.max(0, Math.floor(n)));
  while (s.length < len) s = '0' + s;
  return s;
}

/* ================= 标题页 ================= */
export function drawMenu(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  ctx.save();
  dim(ctx, 0.55);
  const t = g.t;
  glowText(ctx, '雷霆战机', W / 2, 210 + Math.sin(t * 1.2) * 4, 54, '#e1f5fe', '#4fc3f7');
  glowText(ctx, 'THUNDER  H5', W / 2, 250, 20, '#80d8ff', '#0288d1');
  text(ctx, 'CANVAS 2D · 竖版弹幕射击 · 480×800', W / 2, 282, 12, 'rgba(176,222,255,0.7)', 'center', FONT_NUM, 600);

  // 最高分（各机体）
  panel(ctx, W / 2 - 150, 306, 300, 92, '#4fc3f7', 0.8);
  text(ctx, 'HIGH SCORES', W / 2, 330, 12, '#80deea', 'center', FONT_NUM, 800);
  for (let i = 0; i < SHIP_IDS.length; i++) {
    const id = SHIP_IDS[i], s = SHIPS[id];
    const x = W / 2 - 130 + i * 100;
    text(ctx, s.name, x + 40, 356, 13, s.color, 'center', FONT_UI, 800);
    text(ctx, pad(g.hiscores[id] || 0, 7), x + 40, 380, 15, '#ffffff', 'center', FONT_NUM, 800);
  }

  const blink = Math.sin(t * 3.4) > -0.3;
  button(ctx, g, 'start', W / 2 - 120, 430, 240, 56, '出 击  START', '#4fc3f7', blink);
  button(ctx, g, 'settings', W / 2 - 120, 500, 240, 44, '设 置  OPTIONS', '#b388ff', false);
  drawSettings(ctx, g, 560, false);
  text(ctx, (g.input.mode === 'touch' ? '拖动屏幕移动 · 点击 BOMB 放保险' : 'WASD/方向键移动 · X 保险 · P 暂停'),
    W / 2, 742, 12, 'rgba(176,222,255,0.72)', 'center', FONT_UI, 600);
  text(ctx, 'v0.1 · 阶段1 框架+核心玩法', W / 2, 766, 10, 'rgba(176,222,255,0.4)', 'center', FONT_NUM, 600);
  ctx.restore();
  g.stats.drawCalls += 30;
}

/** 设置块（自动射击 / 音量 / BGM），compact=true 用于暂停页 */
function drawSettings(ctx, g, y, compact) {
  const p = g.prefs;
  panel(ctx, W / 2 - 150, y, 300, compact ? 96 : 118, '#b388ff', 0.78);
  text(ctx, 'OPTIONS', W / 2, y + 20, 11, '#d1c4e9', 'center', FONT_NUM, 800);
  // 自动射击开关
  const sw = p.autoFire !== false;
  button(ctx, g, 'autofire', W / 2 - 138, y + 30, 132, 30, '自动射击 ' + (sw ? 'ON' : 'OFF'), sw ? '#69f0ae' : '#78909c', sw);
  button(ctx, g, 'mute', W / 2 + 6, y + 30, 132, 30, '音效 ' + (p.muted ? 'OFF' : 'ON'), p.muted ? '#78909c' : '#4fc3f7', !p.muted);
  // 音量
  text(ctx, 'SFX', W / 2 - 138, y + 82, 11, '#b3e5fc', 'left', FONT_NUM, 700);
  button(ctx, g, 'vol-', W / 2 - 100, y + 68, 34, 22, '−', '#4fc3f7', false);
  button(ctx, g, 'vol+', W / 2 - 60, y + 68, 34, 22, '+', '#4fc3f7', false);
  volBar(ctx, W / 2 - 20, y + 74, 60, p.volume);
  text(ctx, 'BGM', W / 2 - 138, y + 108, 11, '#b3e5fc', 'left', FONT_NUM, 700);
  button(ctx, g, 'bgm-', W / 2 - 100, y + 94, 34, 22, '−', '#b388ff', false);
  button(ctx, g, 'bgm+', W / 2 - 60, y + 94, 34, 22, '+', '#b388ff', false);
  volBar(ctx, W / 2 - 20, y + 100, 60, p.bgm);
}

function volBar(ctx, x, y, w, v) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = '#80d8ff';
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, v)), 6);
}

/* ================= 选机页 ================= */
export function drawSelect(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  ctx.save();
  dim(ctx, 0.62);
  glowText(ctx, 'SELECT  AIRCRAFT', W / 2, 56, 25, '#e1f5fe', '#4fc3f7');
  text(ctx, '选择机体 · 属性 / 主武器 / 副武器 / 保险 差异明确', W / 2, 78, 11, 'rgba(176,222,255,0.78)', 'center', FONT_UI, 600);

  const cw = 148, chh = 464, gap = 7;
  const x0 = (W - (cw * 3 + gap * 2)) / 2;
  const y0 = 90;
  for (let i = 0; i < SHIP_IDS.length; i++) {
    const id = SHIP_IDS[i], s = SHIPS[id];
    drawShipCard(ctx, g, id, s, x0 + i * (cw + gap), y0, cw, chh, g.selectIdx === i, i);
  }

  // 关卡选择（仅已解锁；未解锁显示锁定）
  const sy = 566, sw = 74, sh = 28;
  const sx0 = W / 2 - (sw * 3 + 12) / 2;
  text(ctx, 'STAGE', sx0 - 8, sy + 19, 10, 'rgba(176,222,255,0.75)', 'right', FONT_NUM, 700);
  const unlocked = (g.progress && g.progress.unlocked) || 1;
  const cleared = (g.progress && g.progress.cleared) || null;
  for (let i = 1; i <= 3; i++) {
    const x = sx0 + (i - 1) * (sw + 6);
    const open = i <= unlocked;
    const sel = (g.selectStage || 1) === i;
    if (open) region('stg_' + i, x, sy, sw, sh);
    ctx.save();
    ctx.globalAlpha = open ? 1 : 0.34;
    ctx.fillStyle = sel ? hexA('#ffd740', 0.24) : 'rgba(8,16,30,0.86)';
    rr(ctx, x, sy, sw, sh, 7); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd740' : (open ? '#4fc3f7' : '#546e7a');
    ctx.lineWidth = sel ? 2.2 : 1.3;
    if (sel) { ctx.shadowColor = '#ffd740'; ctx.shadowBlur = 12; }
    rr(ctx, x, sy, sw, sh, 7); ctx.stroke();
    ctx.shadowBlur = 0;
    text(ctx, open ? ('STAGE ' + i) : 'LOCKED', x + sw / 2, sy + 15, 11,
      sel ? '#fff8e1' : (open ? '#b3e5fc' : '#78909c'), 'center', FONT_NUM, 800);
    const done = cleared && cleared[i];
    text(ctx, open ? (done ? 'CLEAR ✓' : STAGE_NAMES[i - 1]) : '通关前一关解锁',
      x + sw / 2, sy + 25, 8, done ? '#69f0ae' : 'rgba(176,222,255,0.6)', 'center', FONT_UI, 600);
    ctx.restore();
  }

  const blink = Math.sin(g.t * 3.4) > -0.3;
  const cur = SHIPS[SHIP_IDS[g.selectIdx || 0]];
  button(ctx, g, 'launch', W / 2 - 132, 602, 264, 52,
    '出 击  LAUNCH  ·  STAGE ' + (g.selectStage || 1), cur.color, blink);
  button(ctx, g, 'back', W / 2 - 132, 662, 264, 38, '返 回  BACK', '#78909c', false);
  text(ctx, '←/→ 选机体 · ↑/↓ 或点卡片切关 · Enter 出击', W / 2, 722, 11, 'rgba(176,222,255,0.62)', 'center', FONT_UI, 600);
  text(ctx, '已解锁 STAGE ' + Math.max(1, unlocked) + ' / 3 · 最高分 ' +
    pad(g.hiscores[SHIP_IDS[g.selectIdx || 0]] || 0, 8), W / 2, 744, 11, 'rgba(255,215,64,0.8)', 'center', FONT_NUM, 700);
  ctx.restore();
  g.stats.drawCalls += 48;
}

const STAGE_NAMES = ['太空前哨', '星云带', '敌母星'];

function drawShipCard(ctx, g, id, s, x, y, w, h, sel, idx) {
  region('ship_' + idx, x, y, w, h);
  ctx.save();
  ctx.globalAlpha = sel ? 1 : 0.74;
  ctx.fillStyle = sel ? 'rgba(10,22,40,0.95)' : 'rgba(6,12,22,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = s.color;
  ctx.lineWidth = sel ? 2.6 : 1.4;
  ctx.shadowColor = s.color; ctx.shadowBlur = sel ? 20 : 6;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
  if (sel) {
    ctx.strokeStyle = hexA(s.color2, 0.5 + Math.sin(g.t * 4) * 0.2);
    ctx.lineWidth = 1;
    rr(ctx, x + 4, y + 4, w - 8, h - 8, 11); ctx.stroke();
  }

  // 机体图 + 选中光环
  const spr = g.art.shipSprite ? g.art.shipSprite(id, s.color, s.color2, s.accent) : null;
  const cx = x + w / 2, cy = y + 60;
  if (spr) ctx.drawImage(spr.c, cx - spr.w * 0.85, cy - spr.h * 0.85, spr.w * 1.7, spr.h * 1.7);
  else {
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.moveTo(cx, cy - 24); ctx.lineTo(cx + 17, cy + 20); ctx.lineTo(cx, cy + 11); ctx.lineTo(cx - 17, cy + 20); ctx.closePath(); ctx.fill();
  }
  if (sel) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hexA(s.color2, 0.45 + Math.sin(g.t * 5) * 0.2);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, 38 + Math.sin(g.t * 3) * 2, 0, 6.2832); ctx.stroke();
    ctx.restore();
  }
  // 最高分
  text(ctx, 'HI ' + pad(g.hiscores[id] || 0, 8), x + w - 10, y + 16, 9, 'rgba(255,215,64,0.7)', 'right', FONT_NUM, 700);
  text(ctx, sel ? '▶ SELECTED' : (idx + 1) + ' / 3', x + 10, y + 16, 9, sel ? s.color2 : 'rgba(176,222,255,0.5)', 'left', FONT_NUM, 800);

  text(ctx, s.name, cx, y + 112, 19, '#ffffff', 'center', FONT_UI, 900);
  text(ctx, s.en, cx, y + 128, 10, s.color, 'center', FONT_NUM, 800);
  text(ctx, s.role + ' · HP ' + s.hp + ' · SPD ' + s.speed.toFixed(1), cx, y + 145, 10, 'rgba(176,222,255,0.85)', 'center', FONT_NUM, 700);

  // 属性条
  const bars = shipBars(id);
  const labels = [['SPEED', bars.speed], ['ARMOR', bars.armor], ['FIREPOW', bars.power], ['TECH', bars.tech]];
  for (let i = 0; i < labels.length; i++) {
    const by = y + 158 + i * 21;
    text(ctx, labels[i][0], x + 12, by, 8, 'rgba(176,222,255,0.72)', 'left', FONT_NUM, 700);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(x + 12, by + 4, w - 24, 5);
    ctx.fillStyle = s.color;
    ctx.fillRect(x + 12, by + 4, (w - 24) * Math.max(0.06, Math.min(1, labels[i][1])), 5);
    text(ctx, Math.round(Math.max(0.06, Math.min(1, labels[i][1])) * 100) + '', x + w - 12, by, 8, 'rgba(255,255,255,0.6)', 'right', FONT_NUM, 700);
  }

  // 主武器 / 副武器 / 保险
  infoBox(ctx, g, x + 8, y + 246, w - 16, 62, 'MAIN', s.weaponName, s.weaponDesc || s.blurb, '#ff8a65', 'rgba(255,110,64,0.10)');
  infoBox(ctx, g, x + 8, y + 314, w - 16, 68, 'SUB  Lv' + (g.run && g.run.shipId === id ? g.run.subLv : 1),
    s.sub.name, s.sub.desc, '#80d8ff', 'rgba(79,195,247,0.10)');
  infoBox(ctx, g, x + 8, y + 388, w - 16, 68, 'BOMB', s.bomb.name, s.bomb.desc, '#ffd740', 'rgba(255,215,64,0.10)');
  ctx.restore();
  g.stats.drawCalls += 26;
}

/** 卡片信息块：标题 + 名称 + 换行说明 */
function infoBox(ctx, g, x, y, w, h, tag, name, desc, color, bg) {
  ctx.save();
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = hexA(color, 0.45);
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 8); ctx.stroke();
  text(ctx, tag, x + 6, y + 15, 9, color, 'left', FONT_NUM, 800);
  text(ctx, name, x + w - 6, y + 15, 10, '#ffffff', 'right', FONT_UI, 800);
  wrapText(ctx, desc, x + 6, y + 31, w - 12, 12, 9, 'rgba(207,216,220,0.92)');
  ctx.restore();
}

function wrapText(ctx, str, x, y, maxW, lineH, size, color) {
  ctx.font = '600 ' + size + 'px ' + FONT_UI;
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  let line = '', ly = y;
  for (let i = 0; i < str.length; i++) {
    const test = line + str.charAt(i);
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly);
      line = str.charAt(i);
      ly += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, ly);
}

/* ================= 关卡开场字幕 ================= */
export function drawIntro(ctx, g) {
  ctx = ctx || NOOP_CTX;
  const st = g.stage, def = st.def;
  if (!def) return;
  const k = 1 - Math.max(0, Math.min(1, st.introT / (g.stageIntroTime || 2.6)));
  ctx.save();
  dim(ctx, 0.35 + 0.3 * (1 - k));
  const y = H * 0.42;
  ctx.globalAlpha = Math.min(1, k * 2.2);
  text(ctx, 'STAGE ' + def.id, W / 2, y - 46, 16, '#80deea', 'center', FONT_NUM, 800);
  glowText(ctx, def.name, W / 2, y, 40, '#ffffff', '#4fc3f7');
  text(ctx, def.en, W / 2, y + 28, 13, 'rgba(176,222,255,0.85)', 'center', FONT_NUM, 700);
  ctx.globalAlpha = Math.max(0, Math.min(1, (k - 0.25) * 2));
  wrapTextCenter(ctx, def.subtitle, W / 2, y + 66, W - 90, 20, 13, '#cfd8dc');
  ctx.globalAlpha = Math.max(0, Math.min(1, (k - 0.5) * 2));
  text(ctx, def.hint, W / 2, y + 130, 11, 'rgba(255,215,64,0.8)', 'center', FONT_UI, 600);
  // 扫描线演出
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2;
  const sx = (W + 200) * k - 100;
  ctx.beginPath(); ctx.moveTo(sx, y - 90); ctx.lineTo(sx, y + 150); ctx.stroke();
  ctx.restore();
  g.stats.drawCalls += 8;
}

function wrapTextCenter(ctx, str, cx, y, maxW, lineH, size, color) {
  ctx.font = '700 ' + size + 'px ' + FONT_UI;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  let line = '', ly = y;
  for (let i = 0; i < str.length; i++) {
    const test = line + str.charAt(i);
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, ly); line = str.charAt(i); ly += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, ly);
}

/* ================= 暂停 ================= */
export function drawPause(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  ctx.save();
  dim(ctx, 0.7);
  panel(ctx, W / 2 - 160, 170, 320, 430, '#4fc3f7', 0.9, 16);
  glowText(ctx, 'PAUSED', W / 2, 224, 30, '#e1f5fe', '#4fc3f7');
  text(ctx, 'STAGE ' + g.run.stage + ' · ' + (g.stage.def ? g.stage.def.name : ''), W / 2, 250, 12, '#80deea', 'center', FONT_NUM, 700);
  statLine(ctx, 'SCORE', pad(g.run.score, 8), W / 2, 282);
  statLine(ctx, 'KILLS', String(g.run.kills), W / 2, 304);
  statLine(ctx, 'POWER', 'Lv' + g.run.weaponLv + ' / SUB Lv' + g.run.subLv, W / 2, 326);
  button(ctx, g, 'resume', W / 2 - 120, 350, 240, 46, '继续 RESUME', '#69f0ae', true);
  button(ctx, g, 'restart', W / 2 - 120, 404, 240, 40, '重开本关 RESTART', '#ffd740', false);
  button(ctx, g, 'quit', W / 2 - 120, 452, 240, 40, '返回标题 TITLE', '#78909c', false);
  drawSettings(ctx, g, 500, true);
  ctx.restore();
  g.stats.drawCalls += 22;
}

function statLine(ctx, label, value, cx, y) {
  text(ctx, label, cx - 108, y, 11, 'rgba(176,222,255,0.75)', 'left', FONT_NUM, 700);
  text(ctx, value, cx + 108, y, 13, '#ffffff', 'right', FONT_NUM, 800);
}

/* ================= Game Over / 过关结算 ================= */
export function drawOver(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  const res = g.result || {};
  ctx.save();
  dim(ctx, 0.74);
  panel(ctx, W / 2 - 170, 150, 340, 470, '#ff5252', 0.92, 16);
  glowText(ctx, 'GAME OVER', W / 2, 212, 34, '#ffcdd2', '#ff1744');
  text(ctx, 'STAGE ' + (res.stage || g.run.stage) + ' · ' + (res.shipName || ''), W / 2, 240, 12, '#ef9a9a', 'center', FONT_NUM, 700);
  statLine(ctx, 'SCORE', pad(res.score || 0, 8), W / 2, 286);
  statLine(ctx, 'HIGH', pad(Math.max(g.hiscores[res.shipId || g.run.shipId] || 0, res.score || 0), 8), W / 2, 310);
  statLine(ctx, 'KILLS', String(res.kills || 0), W / 2, 334);
  statLine(ctx, 'BOMBS USED', String(res.bombsUsed || 0), W / 2, 358);
  statLine(ctx, 'TIME', (res.time || 0).toFixed(1) + 's', W / 2, 382);
  if (res.newRecord) glowText(ctx, 'NEW RECORD!', W / 2, 418, 18, '#ffd740', '#ffab00');
  itemSummary(ctx, g, res, 436);
  button(ctx, g, 'retry', W / 2 - 120, 520, 240, 48, '再 来 RETRY', '#ffd740', true);
  button(ctx, g, 'title', W / 2 - 120, 576, 240, 40, '标题 TITLE', '#78909c', false);
  ctx.restore();
  g.stats.drawCalls += 26;
}

/** 全通结局页（3 关全清）：军衔评定 + 机体结局文案 + 三关分段成绩 */
export function drawEnding(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  const res = g.result || {};
  const ship = SHIPS[res.shipId || 'falcon'] || SHIPS.falcon;
  const rank = res.rank || 'B';
  const rankColor = rank === 'S' ? '#ffd740' : rank === 'A' ? '#69f0ae' : rank === 'B' ? '#80d8ff' : '#b0bec5';
  ctx.save();
  dim(ctx, 0.82);
  // 胜利光束演出
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const a = g.t * 0.35 + i * 1.2566;
    ctx.globalAlpha = 0.07 + Math.sin(g.t * 1.4 + i) * 0.03;
    ctx.fillStyle = i % 2 ? '#ffd740' : '#4fc3f7';
    ctx.beginPath();
    ctx.moveTo(W / 2, H * 0.16);
    ctx.lineTo(W / 2 + Math.cos(a) * 700, H * 0.16 + Math.sin(a) * 700);
    ctx.lineTo(W / 2 + Math.cos(a + 0.14) * 700, H * 0.16 + Math.sin(a + 0.14) * 700);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  panel(ctx, W / 2 - 186, 84, 372, 604, '#ffd740', 0.94, 18);
  glowText(ctx, 'MISSION COMPLETE', W / 2, 132, 26, '#fff8e1', '#ffab00');
  text(ctx, '全 3 关通关 · 雷霆舰队已瓦解', W / 2, 156, 12, '#ffe082', 'center', FONT_UI, 700);
  text(ctx, ship.name + ' ' + ship.en + '  ·  PILOT RANK', W / 2, 178, 10, 'rgba(255,215,64,0.85)', 'center', FONT_NUM, 800);

  // 军衔
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.22 + Math.sin(g.t * 2.6) * 0.08;
  ctx.fillStyle = rankColor;
  ctx.beginPath(); ctx.arc(W / 2, 226, 46, 0, 6.2832); ctx.fill();
  ctx.restore();
  glowText(ctx, rank, W / 2, 242, 46, '#ffffff', rankColor);
  text(ctx, RANK_TITLES[rank] || 'PILOT', W / 2, 262, 10, rankColor, 'center', FONT_NUM, 800);

  // 机体结局文案
  wrapTextCenter(ctx, ship.ending || '战争结束了。', W / 2, 288, 320, 17, 11, '#cfd8dc');

  statLine(ctx, 'TOTAL SCORE', pad(res.total || res.score || 0, 8), W / 2, 350);
  statLine(ctx, 'KILLS', String(res.cumKills == null ? res.kills || 0 : res.cumKills), W / 2, 372);
  statLine(ctx, 'TIME', (res.cumTime == null ? res.time || 0 : res.cumTime).toFixed(1) + 's', W / 2, 394);
  statLine(ctx, 'DEATHS', String(res.cumDeaths == null ? res.deaths || 0 : res.cumDeaths), W / 2, 416);
  statLine(ctx, 'BOMBS USED', String(res.cumBombs == null ? res.bombsUsed || 0 : res.cumBombs), W / 2, 438);

  // 三关分段成绩
  const rows = res.stages || [];
  text(ctx, 'STAGE RECORDS', W / 2, 464, 10, 'rgba(176,222,255,0.8)', 'center', FONT_NUM, 800);
  for (let i = 0; i < 3; i++) {
    const r = rows[i];
    const yy = 484 + i * 22;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    rr(ctx, W / 2 - 156, yy - 13, 312, 19, 5); ctx.fill();
    text(ctx, 'STAGE ' + (i + 1) + '  ' + STAGE_NAMES[i], W / 2 - 148, yy, 10, '#b3e5fc', 'left', FONT_UI, 700);
    text(ctx, r ? ('+' + pad(r.score, 6)) : '------', W / 2 + 60, yy, 11, '#ffffff', 'right', FONT_NUM, 800);
    text(ctx, r ? (r.kills + ' KILL') : '', W / 2 + 148, yy, 10, 'rgba(207,216,220,0.8)', 'right', FONT_NUM, 700);
  }
  if (res.newRecord) glowText(ctx, 'NEW RECORD!', W / 2, 566, 17, '#ffd740', '#ffab00');
  else text(ctx, 'HI-SCORE ' + pad(g.hiscores[res.shipId || 'falcon'] || 0, 8), W / 2, 566, 11, 'rgba(255,215,64,0.8)', 'center', FONT_NUM, 700);

  button(ctx, g, 'retry', W / 2 - 128, 582, 256, 46, '再 战 一 次 REMATCH', '#69f0ae', true);
  button(ctx, g, 'title', W / 2 - 128, 636, 256, 38, '返回标题 TITLE', '#78909c', false);
  ctx.restore();
  g.stats.drawCalls += 40;
}

const RANK_TITLES = { S: 'ACE OF THUNDER', A: 'VETERAN PILOT', B: 'FIELD PILOT', C: 'ROOKIE PILOT' };

export function drawClear(ctx, g) {
  ctx = ctx || NOOP_CTX;
  clearRegions();
  const res = g.result || {};
  ctx.save();
  dim(ctx, 0.7);
  panel(ctx, W / 2 - 175, 120, 350, 540, '#69f0ae', 0.92, 16);
  glowText(ctx, res.all ? 'ALL CLEAR!' : 'STAGE CLEAR', W / 2, 178, res.all ? 30 : 32, '#e8f5e9', '#00e676');
  text(ctx, res.all ? '全 3 关通关 · 雷霆舰队已瓦解' : 'STAGE ' + (res.stage || 1) + ' 完成', W / 2, 206, 12, '#a5d6a7', 'center', FONT_UI, 700);
  statLine(ctx, 'SCORE', pad(res.score || 0, 8), W / 2, 248);
  statLine(ctx, 'KILLS', String(res.kills || 0), W / 2, 272);
  statLine(ctx, 'LIVES LEFT', String(res.lives || 0), W / 2, 296);
  statLine(ctx, 'BOMBS LEFT', String(res.bombs || 0), W / 2, 320);
  // 通关奖励
  statLine(ctx, 'CLEAR BONUS', '+' + (res.bonus || 0), W / 2, 350);
  statLine(ctx, 'NO-MISS BONUS', '+' + (res.perfect || 0), W / 2, 374);
  statLine(ctx, 'TOTAL', pad(res.total || res.score || 0, 8), W / 2, 404);
  itemSummary(ctx, g, res, 424);
  if (res.all) {
    button(ctx, g, 'title', W / 2 - 125, 578, 250, 50, '返回标题 TITLE', '#4fc3f7', true);
  } else {
    button(ctx, g, 'next', W / 2 - 125, 578, 250, 50, '续 关 NEXT STAGE', '#69f0ae', true);
    button(ctx, g, 'title', W / 2 - 125, 636, 250, 38, '返回标题 TITLE', '#78909c', false);
  }
  ctx.restore();
  g.stats.drawCalls += 28;
}

/** 道具统计（6 种图标 + 数量） */
function itemSummary(ctx, g, res, y) {
  const items = res.items || {};
  text(ctx, 'ITEMS COLLECTED', W / 2, y, 11, 'rgba(176,222,255,0.8)', 'center', FONT_NUM, 800);
  const keys = ['P', 'S', 'B', 'H', 'D', 'STAR'];
  const colors = { P: '#ff5252', S: '#40c4ff', B: '#ffd740', H: '#69f0ae', D: '#e040fb', STAR: '#ffffff' };
  const labels = { P: 'P', S: 'S', B: 'B', H: '♥', D: '◇', STAR: '★' };
  const w = 52, x0 = W / 2 - (w * keys.length) / 2;
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], x = x0 + i * w + w / 2;
    const spr = g.art.itemSprite ? g.art.itemSprite(k, colors[k], colors[k], labels[k]) : null;
    if (spr) ctx.drawImage(spr.c, x - 11, y + 10, 22, 22);
    else { ctx.fillStyle = colors[k]; ctx.beginPath(); ctx.arc(x, y + 21, 9, 0, 6.2832); ctx.fill(); }
    text(ctx, '×' + (items[k] || 0), x, y + 48, 12, '#eceff1', 'center', FONT_NUM, 800);
  }
  g.stats.drawCalls += 12;
}

function dim(ctx, a) {
  ctx.fillStyle = 'rgba(2,5,12,' + a + ')';
  ctx.fillRect(0, 0, W, H);
}

/** 全屏叠加：暗角 + 缓移扫描光带（CRT 质感，2 次绘制调用） */
export function drawScreenOverlay(ctx, g) {
  if (!ctx) return;
  ctx.save();
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,10,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  const sy = ((g.t * 46) % (H + 240)) - 120;
  const sg = ctx.createLinearGradient(0, sy, 0, sy + 120);
  sg.addColorStop(0, 'rgba(160,220,255,0)');
  sg.addColorStop(0.5, 'rgba(160,220,255,0.045)');
  sg.addColorStop(1, 'rgba(160,220,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, sy, W, 120);
  ctx.restore();
  g.stats.drawCalls += 2;
}

/* ================= 主绘制分发 ================= */
export function drawUi(ctx, g) {
  switch (g.scene) {
    case 'menu': drawMenu(ctx, g); break;
    case 'select': drawSelect(ctx, g); break;
    case 'paused': drawHud(ctx, g); drawPause(ctx, g); break;
    case 'over': drawHud(ctx, g); drawOver(ctx, g); break;
    case 'clear':
      drawHud(ctx, g);
      if (g.result && g.result.all) drawEnding(ctx, g); else drawClear(ctx, g);
      break;
    case 'intro':
    case 'playing':
    case 'boss':
    default:
      drawHud(ctx, g);
      if (g.scene === 'intro' || g.stage.phase === 'intro') drawIntro(ctx, g);
  }
}

export const UI_FONTS = { FONT_NUM, FONT_UI };
