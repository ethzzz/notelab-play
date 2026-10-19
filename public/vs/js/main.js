/**
 * 入口：画布与 DPR、程序化地面、场景状态机、主循环（rAF + delta time）
 * 场景：menu | help | meta | playing | paused | levelup | chest | result
 */
import { loadSave, writeSave } from './save.js';
import { initInput } from './input.js';
import { createPlayer, updatePlayer, drawPlayer, drawJoystick, hurtPlayer, xpNeedFor } from './player.js';
import { updateEnemies, drawEnemies, damageEnemy, getGlow, enemyAnim } from './enemies.js';
import { updateWeapons, recomputeStats, addWeapon } from './weapons.js';
import { updateProjectiles, drawProjectiles, drawEnemyProjectiles, drawFx } from './projectiles.js';
import { updatePickups, drawPickups } from './pickups.js';
import { updatePools, drawPools } from './hazards.js';
import { loadPrefs, writePrefs } from './prefs.js';
import { DIFFICULTIES, difficultyOf } from './data/difficulty-data.js';
import { initAudio, setMuted, resumeAudio, playSfx } from './audio.js';
import { bake, spriteDef, frameCount } from './art/bake.js';
import './art/fx.js';
import { drawScreenFx, pushScreenFx } from './art/screenfx.js';
import { buildGroundArt, rebuildVignetteDark, groundMix } from './art/ground.js';
import { initWaves, updateWaves, RUN_DURATION } from './waves.js';
import { rollChoices, applyChoice, buyMeta } from './upgrades.js';
import { openChest, applyChestReward, drawChests } from './chest.js';
import {
  initUI, syncHud, showOnly, hideAllScreens, setHudVisible,
  showLevelUp, renderMetaShop, renderMenu, showResult, showChest, renderPauseStats,
} from './ui.js';
import { WEAPONS } from './data/weapons-data.js';
import { PASSIVES } from './data/passives-data.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;   // 像素风：缩放保持硬边

/** 全局游戏状态：以依赖注入方式传给各模块，避免模块间循环 import */
const g = {
  canvas, ctx,
  vw: 800, vh: 600, dpr: 1, zoom: 1, view: { hw: 400, hh: 300 },
  scene: 'menu', t: 0, frame: 0, fps: 60,
  cam: { x: 0, y: 0 },
  player: null,
  enemies: [], projectiles: [], eProj: [], gems: [], coins3d: [], chests: [], fx: [], particles: [], pickups: [], pools: [],
  weapons: [], passives: {},
  stats: {}, level: 1, xp: 0, xpNeed: 5, pendingLevel: 0, pendingChests: [],
  kills: 0, coins: 0, revived: 0, evolves: [],
  boss: null, waveHpMul: 1, enemyCap: 330, magnetT: 0,
  save: loadSave(),
  prefs: loadPrefs(),                                   // 第三轮：新键 vs-h5-prefs-v1（难度/静音）
  diff: null,                                           // 当前难度档（startRun 时按偏好解析）
  deps: { WEAPONS, PASSIVES },
  banner: null, groundPattern: null, vignette: null, shake: 0, lastResult: null,
  lowPerf: false, _lowT: 0, _hiT: 0,
  onPlayerHurt: null, _buckets: null,
  levelChoices: null, chestInfo: null,
};
window.__VS = g;   // 便于调试与自动化自测

/* ---------------- 画布尺寸 ---------------- */
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  g.dpr = dpr; g.vw = w; g.vh = h;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  // 屏幕短边决定缩放：手机上自动"看"得更远，保证可玩性
  g.zoom = Math.max(0.70, Math.min(1.08, Math.min(w, h) / 700));
  g.view.hw = w / 2 / g.zoom;
  g.view.hh = h / 2 / g.zoom;
  buildVignette();
  rebuildVignetteDark(g);
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && g.scene === 'playing') togglePause();
});
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();
buildGroundArt(ctx, g);   // 地面 chunk 烘焙（启动一次）

/** 半分辨率红色暗角贴图（受击/低血量时整屏叠加，避免每帧建渐变） */
function buildVignette() {
  const w = Math.max(2, Math.ceil(g.vw / 2)), h = Math.max(2, Math.ceil(g.vh / 2));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = c.getContext('2d');
  const gr = t.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
  gr.addColorStop(0, 'rgba(190,0,0,0)');
  gr.addColorStop(0.65, 'rgba(190,0,0,0.35)');
  gr.addColorStop(1, 'rgba(150,0,0,0.95)');
  t.fillStyle = gr;
  t.fillRect(0, 0, w, h);
  g.vignette = c;
}

/* ---------------- 自适应画质：帧率不足时关辉光 / 降敌人上限 / 减粒子 ---------------- */
function adaptQuality(g, dt) {
  if (g.scene !== 'playing') return;
  if (!g.lowPerf) {
    g._lowT = g.fps < 42 ? g._lowT + dt : 0;
    if (g._lowT > 1.2) { g.lowPerf = true; g.enemyCap = 240; g.banner = { text: '⚙ 已自动降低画质以保持流畅', life: 2 }; }
  } else {
    g._hiT = g.fps > 56 ? g._hiT + dt : 0;
    if (g._hiT > 6) { g.lowPerf = false; g.enemyCap = 330; g._hiT = 0; }
  }
}

/* ---------------- 一局生命周期 ---------------- */
function startRun() {
  g.t = 0; g.frame = 0;
  g.diff = difficultyOf(g.prefs.difficulty);            // 难度：敌 HP / 刷怪密度 / 金币三档倍率
  initAudio({ muted: g.prefs.muted });                  // 程序化音效（无 AudioContext 环境静默回退）
  resumeAudio();                                        // 用户手势内恢复音频上下文
  const clear = [g.enemies, g.projectiles, g.eProj, g.gems, g.coins3d, g.chests, g.fx, g.particles,
    g.weapons, g.pendingChests, g.evolves, g.pickups, g.pools];
  for (const arr of clear) arr.length = 0;
  for (const k in g.passives) delete g.passives[k];
  g.level = 1; g.xp = 0; g.xpNeed = xpNeedFor(1); g.pendingLevel = 0;
  g.kills = 0; g.coins = 0; g.revived = 0; g.boss = null; g.banner = null; g.shake = 0; g.magnetT = 0;
  g.player = createPlayer(g);
  g.stats = {};
  recomputeStats(g);
  g.player.hp = g.player.maxHp = g.stats.maxHp;
  addWeapon(g, 'wand');
  initWaves(g);
  g.cam.x = g.player.x; g.cam.y = g.player.y;
  g.onPlayerHurt = (dmg, sx, sy) => {
    g.shake = Math.min(14, g.shake + 5 + dmg * 0.18);
    if (hurtPlayer(g, dmg, sx, sy)) onPlayerDead();
  };
  g.save.stats.runs++;
  writeSave(g.save);
  setHudVisible(true);
  hideAllScreens();
  g.scene = 'playing';
  g.banner = { text: ('ontouchstart' in window ? '按住屏幕拖动移动' : 'WASD / 方向键移动') + ' · 武器自动攻击', life: 3.2 };
}

function onPlayerDead() {
  const rl = g.save.meta.revive || 0;
  if (rl > 0 && !g.player.usedRevive) {
    g.player.usedRevive = true;
    const pct = Math.min(1, 0.5 + (rl - 1) * 0.125);
    g.player.hp = Math.round(g.player.maxHp * pct);
    g.player.invuln = 2.6;
    g.revived++;
    novaBlast(g, 340);
    g.banner = { text: '✨ 复活仪式发动！', life: 2.2 };
    return;
  }
  endRun(false);
}

/** 复活清屏冲击波 */
function novaBlast(g, radius) {
  for (const e of g.enemies) {
    const dx = e.x - g.player.x, dy = e.y - g.player.y, d = Math.hypot(dx, dy) || 1;
    if (d < radius) {
      e.kbX = dx / d * 900; e.kbY = dy / d * 900;
      if (g.deps.damageEnemy) g.deps.damageEnemy(g, e, 9999, {});
    }
  }
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * 6.283;
    g.particles.push({ x: g.player.x, y: g.player.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380,
      life: 0.6, t: 0.6, r: 4, color: '#ffd54f' });
  }
}

function endRun(win) {
  if (g.scene === 'result') return;
  const bonus = (win ? 100 + g.level * 4 : Math.round(g.level * 1.5)) + Math.floor(g.kills / 12);
  const res = { win, time: g.t, kills: g.kills, level: g.level, coins: g.coins + bonus,
    revived: g.revived, evolves: g.evolves.slice() };
  g.lastResult = res;
  g.save.coins += res.coins;
  g.save.stats.totalKills += g.kills;
  if (win) g.save.stats.wins++;
  if (g.t > g.save.stats.bestTime) g.save.stats.bestTime = Math.floor(g.t);
  writeSave(g.save);
  g.scene = 'result';
  setHudVisible(false);
  showResult(g, res);
}

/* ---------------- 弹窗流转 ---------------- */
function tryOpenLevelUp() {
  if (g.pendingLevel <= 0) return false;
  g.pendingLevel--;
  g.levelChoices = rollChoices(g, 3);
  g.scene = 'levelup';
  playSfx('levelup');
  pushScreenFx(g, 'levelup');
  showLevelUp(g.levelChoices, onPickCard);
  return true;
}

function onPickCard(c) {
  applyChoice(g, c);
  afterOverlay();
}

function tryOpenChest() {
  if (!g.pendingChests.length) return false;
  const chest = g.pendingChests.shift();
  g.chestInfo = openChest(g, chest);
  g.scene = 'chest';
  playSfx('chest');
  pushScreenFx(g, 'chest');
  showChest(g.chestInfo);
  return true;
}

function onChestOk() {
  if (g.chestInfo) { applyChestReward(g, g.chestInfo); g.chestInfo = null; }
  afterOverlay();
}

/** 一个弹窗关闭后：依次处理剩余升级 / 宝箱 / 恢复游戏 */
function afterOverlay() {
  hideAllScreens();
  if (tryOpenLevelUp()) return;
  if (tryOpenChest()) return;
  g.scene = 'playing';
}

function togglePause() {
  if (g.scene === 'playing') { g.scene = 'paused'; renderPauseStats(g); showOnly('scrPause'); }
  else if (g.scene === 'paused') { g.scene = 'playing'; hideAllScreens(); }
}

function goMenu() {
  g.scene = 'menu';
  setHudVisible(false);
  hideAllScreens();
  showOnly('scrMenu');
  renderMenu(g);
}

/* ---------------- 主循环 ---------------- */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;                 // 卡顿/切后台保护
  if (dt < 0) dt = 0;
  g.frame++;
  g.fps += (1 / Math.max(dt, 0.0001) - g.fps) * 0.08;      // 平滑 FPS
  adaptQuality(g, dt);                                     // 低帧率自动降级

  if (g.scene === 'playing') {
    g.t += dt;
    updateWaves(g, dt);
    updatePlayer(g, dt);
    updateEnemies(g, dt);
    updateWeapons(g, dt);
    updateProjectiles(g, dt);
    updatePools(g, dt);
    updatePickups(g, dt);
    if (g.pendingLevel > 0) tryOpenLevelUp();
    else if (g.pendingChests.length) tryOpenChest();
    if (g.scene === 'playing' && g.t >= RUN_DURATION) endRun(true);
  }
  if (g.player) {
    const k = 1 - Math.pow(0.0008, dt);
    g.cam.x += (g.player.x - g.cam.x) * k;
    g.cam.y += (g.player.y - g.cam.y) * k;
  }
  render(dt);
  if (g.player && g.scene !== 'menu' && g.scene !== 'meta' && g.scene !== 'result') syncHud(g);
}

function render(dt) {
  const { vw, vh, dpr, zoom } = g;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(0, 0, vw, vh);
  if (!g.player) {                                   // 菜单/未开局：地面 + 缓慢漂浮的敌人精灵做氛围
    if (g.groundBase) {
      ctx.fillStyle = g.groundBase;
      ctx.fillRect(0, 0, vw, vh);
    }
    drawMenuFloaters(ctx, g);
    if (g.vignetteDark) ctx.drawImage(g.vignetteDark, 0, 0, vw, vh);
    return;
  }
  // 屏幕震动
  let shx = 0, shy = 0;
  if (g.shake > 0.2) {
    g.shake = Math.max(0, g.shake - dt * 26);
    shx = (Math.random() - 0.5) * g.shake;
    shy = (Math.random() - 0.5) * g.shake;
  } else g.shake = 0;
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom,
    dpr * (vw / 2 - (g.cam.x + shx) * zoom), dpr * (vh / 2 - (g.cam.y + shy) * zoom));
  const hw = g.view.hw + 16, hh = g.view.hh + 16;
  if (g.groundBase) {                                // 192px chunk：基底+点缀一次平铺
    ctx.fillStyle = g.groundBase;
    ctx.fillRect(g.cam.x - hw, g.cam.y - hh, hw * 2, hh * 2);
  }
  const gmix = g.groundLava ? groundMix(g) : 0;      // 5:00 BOSS 登场：2s 交叉淡入熔岩主题
  if (gmix > 0) {
    ctx.globalAlpha = gmix;
    ctx.fillStyle = g.groundLava;
    ctx.fillRect(g.cam.x - hw, g.cam.y - hh, hw * 2, hh * 2);
    ctx.globalAlpha = 1;
  }
  drawPools(ctx, g);
  drawGroundItems(ctx, g);
  drawPickups(ctx, g);
  drawChests(ctx, g);
  drawEnemies(ctx, g);
  drawPlayer(ctx, g);
  drawProjectiles(ctx, g);
  drawEnemyProjectiles(ctx, g);
  drawFx(ctx, g);
  // 屏幕层
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (g.vignetteDark) ctx.drawImage(g.vignetteDark, 0, 0, vw, vh);   // 屏幕四周暗角
  drawOverlayFx(ctx);
  drawScreenFx(ctx, g, dt);
  drawJoystick(ctx);
  drawBanner(ctx, dt);
}

/** 地面层：经验宝石 + 金币（像素精灵 → 每颗 1 次 drawImage） */
const GEM_TIERS = [
  { min: 12, r: 8.5, color: '#e05eff' },
  { min: 5, r: 6.5, color: '#4fc3f7' },
  { min: 0, r: 4.8, color: '#69f0ae' },
];
const GEM_NAMES = ['gemP', 'gemB', 'gemG'];

function drawGroundItems(ctx, g) {
  const x0 = g.cam.x - g.view.hw - 40, x1 = g.cam.x + g.view.hw + 40;
  const y0 = g.cam.y - g.view.hh - 40, y1 = g.cam.y + g.view.hh + 40;
  const gems = g.gems;
  for (let i = 0; i < gems.length; i++) {
    const gem = gems[i];
    if (gem.x < x0 || gem.x > x1 || gem.y < y0 || gem.y > y1) continue;
    const tier = gem.value >= 12 ? 0 : gem.value >= 5 ? 1 : 2;
    const spr = bake(GEM_NAMES[tier], 'idle', ((g.t * 3 + gem.ph) | 0) % 2);
    const k = (gem.r / GEM_TIERS[tier].r) * (1 + Math.sin(g.t * 5 + gem.ph) * 0.13);
    const h = GEM_TIERS[tier].r * 3.1 * k, w = h * spr.w / spr.h;
    ctx.drawImage(spr.c, gem.x - w / 2, gem.y - h / 2, w, h);
  }
  const coins = g.coins3d;
  if (coins.length) {
    for (let i = 0; i < coins.length; i++) {
      const c = coins[i];
      if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
      const spr = bake('coin', 'spin', ((c.ph * 0.9) | 0) % 4);   // 4 帧宽度变化模拟旋转
      const h = 15, w = h * spr.w / spr.h;
      ctx.drawImage(spr.c, c.x - w / 2, c.y - h / 2, w, h);
    }
  }
}

/** 开始页氛围：几个缓慢漂浮的敌人精灵（6 次 drawImage） */
const FLOATERS = ['bat', 'ghost', 'skeleton', 'zombie', 'bat', 'ghost'];
function drawMenuFloaters(ctx, g) {
  const t = g.tMenu || (g.tMenu = 0);
  g.tMenu = t + 1 / 60;
  for (let i = 0; i < FLOATERS.length; i++) {
    const id = FLOATERS[i];
    const sd = spriteDef(id);
    const anim = enemyAnim(sd ? { shape: ANIM_SHAPE[id] } : { shape: '' });
    const spr = bake(id, anim, ((t * sd.fps) | 0) % frameCount(id, anim));
    const sc = 2.1 + (i % 3) * 0.5;
    const w = sd.anims.idle[0][0].length * sc, h = sd.anims.idle[0].length * sc;
    const x = g.vw * (0.5 + Math.sin(t * 0.11 + i * 2.1) * 0.38);
    const y = g.vh * (0.5 + Math.cos(t * 0.085 + i * 1.7) * 0.36);
    ctx.globalAlpha = 0.20 + (i % 2) * 0.06;
    ctx.drawImage(spr.c, x - w / 2, y - h / 2, w, h);
  }
  ctx.globalAlpha = 1;
}
const ANIM_SHAPE = { bat: 'wing', ghost: 'ghost', skeleton: 'skull', zombie: 'round' };

/** 屏幕空间叠加层：受击红闪 / 低血量警告暗角 */
function drawOverlayFx(ctx) {
  const p = g.player;
  if (!g.vignette) return;
  let a = 0;
  if (p.hurtFlash > 0) a = Math.max(a, Math.min(0.55, p.hurtFlash * 2.4));
  const ratio = p.hp / p.maxHp;
  if (ratio < 0.3) a = Math.max(a, (0.3 - ratio) / 0.3 * (0.26 + Math.sin(g.t * 5.2) * 0.1));
  if (a <= 0.01) return;
  ctx.globalAlpha = a;
  ctx.drawImage(g.vignette, 0, 0, g.vw, g.vh);
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, dt) {
  if (!g.banner) return;
  g.banner.life -= dt;
  if (g.banner.life <= 0) { g.banner = null; return; }
  const a = Math.min(1, g.banner.life * 1.6);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = '900 ' + Math.round(Math.min(30, g.vw * 0.055)) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.85)';
  const y = g.vh * 0.26;
  ctx.strokeText(g.banner.text, g.vw / 2, y);
  ctx.fillStyle = '#ffd54f';
  ctx.fillText(g.banner.text, g.vw / 2, y);
  ctx.restore();
}

/* ---------------- UI 事件 ---------------- */
/* ---------------- 难度与音效偏好（新 localStorage 键，旧存档不受影响） ---------------- */
function setDifficulty(id) {
  if (!DIFFICULTIES[id]) return false;
  g.prefs.difficulty = id;
  g.diff = DIFFICULTIES[id];
  writePrefs(g.prefs);
  renderMenu(g);
  return true;
}

function toggleSound() {
  g.prefs.muted = !g.prefs.muted;
  writePrefs(g.prefs);
  initAudio({ muted: g.prefs.muted });
  setMuted(g.prefs.muted);
  if (!g.prefs.muted) { resumeAudio(); playSfx('pickup'); }   // 开启时给一声反馈
  renderMenu(g);
  return g.prefs.muted;
}

initUI({
  onStart: () => startRun(),
  onDifficulty: (id) => setDifficulty(id),
  onToggleSound: () => toggleSound(),
  onMeta: () => { g.scene = 'meta'; renderMetaShop(g, onBuyMeta); showOnly('scrMeta'); },
  onMetaBack: () => goMenu(),
  onMenu: () => { g.scene = 'menu'; renderMenu(g); },
  onResume: () => togglePause(),
  onQuit: () => { g.scene = 'playing'; endRun(false); },
  onAgain: () => startRun(),
  onHome: () => goMenu(),
  onPause: () => togglePause(),
  onChestOk: () => onChestOk(),
});

function onBuyMeta(id) {
  if (buyMeta(g, id)) { writeSave(g.save); renderMetaShop(g, onBuyMeta); }
}

g.deps.damageEnemy = damageEnemy;
g.deps.recompute = recomputeStats;

/* 调试 / 自动化自测接口（无头模拟用，不影响正常游戏） */
g.debug = { startRun, endRun, pickCard: onPickCard, chestOk: onChestOk, togglePause, goMenu, resize,
  setDifficulty, toggleSound };

initInput(canvas, {
  onPause: () => togglePause(),
  // 回车 / 空格：菜单开局、升级选第一张、开箱确认、暂停继续、结算再来一局
  onConfirm: () => {
    if (g.scene === 'menu') startRun();
    else if (g.scene === 'levelup' && g.levelChoices) onPickCard(g.levelChoices[0]);
    else if (g.scene === 'chest') onChestOk();
    else if (g.scene === 'paused') togglePause();
    else if (g.scene === 'result') startRun();
  },
});
g.diff = difficultyOf(g.prefs.difficulty);
initAudio({ muted: g.prefs.muted });
renderMenu(g);
showOnly('scrMenu');
requestAnimationFrame(loop);
