/**
 * Boss 系统：基类（单例复用对象）+ 阶段状态机 + 弹幕模式库解释器
 * ------------------------------------------------------------------
 * 数据驱动：所有 Boss 的差异都在 js/data/bosses-data.js，本文件只解释字段，
 * 不为任何单个 Boss 写特例代码（新增 Boss = 加一条数据）。
 *
 * 状态机：enter（登场演出，无敌）→ fight（运动 + 弹幕调度）
 *         → transit（HP 跨分段阈值：无敌 + 消弹 + 变色 + 冲击环演出）→ fight
 *         → dying（连续爆炸演出）→ 击破结算（stages.onBossDefeated）
 *
 * 弹幕模式库（组合复用 bullets.js 的 fire* 原语）：
 *   ring 环弹 · spiral 螺旋臂 · aim 瞄准单发 · fan 瞄准扇形 · down 下压扇形
 *   wall 横向弹墙 · spray 随机散射 · curve 弧线弹流 · shell 重炮 · nova 多层扩散环
 *   mine 延时雷（到期炸成环，见 bullets.js burst 字段）· summon 召唤小怪
 *   laser 激光扫射（v 纵扫 / rot 旋扫，蓄力预警 + 命中玩家）
 *
 * 红线3：Boss 为**单例对象**（同屏最多 1 个），字段一次声明后只赋值；
 *        弹幕参数、出弹口坐标、召唤选项全部走模块级 scratch，热路径零分配。
 * 红线4：无 ctx 时 drawBoss 直接返回，逻辑与画面解耦。
 */
import { CFG, W, H } from './config.js';
import { resolveBoss } from './data/bosses-data.js';
import {
  fireAimed, fireSpread, fireRing, fireSpiral, fireWall,
  spawnEnemyBullet, clearEnemyBullets,
} from './bullets.js';
import { spawnEnemy } from './enemies.js';
import { spawnItem } from './items.js';
import { explode, spawnParticle, spawnRing, spawnText, shake, flash, hitStop, sparkHit } from './fx.js';
import * as stages from './stages.js';

/* ================= 单例 Boss 对象（复用，不重复分配） ================= */
const B = {
  isBoss: true,
  active: false, dead: false,
  def: null, id: '', kind: 'mid', name: '', en: '', shape: 'carrier',
  color: '#ff1744', color2: '#ffcdd2', accent: '#7f0000',
  r: 40, x: 0, y: 0, vx: 0, vy: 0, rot: 0,
  hp: 1, maxHp: 1, phase: 1, phases: 1, phaseMarks: null,
  state: 'enter', stateT: 0, t: 0, age: 0, invuln: 0, hitFlash: 0, flashA: 0,
  enterTime: 1.8, enterY: 120, enterFrom: -160, enterX: 0, enterTo: 0,
  patT: 0, schedIdx: 0, sched: null, loop: 4, ph: null,
  ringPhase: 0, spiralT: 0, moveT: 0, mzTog: 0, spinVis: 0,
  moveMode: 'hold', moveY: 120, moveAmp: 0, moveFreq: 0.3, moveSpd: 80,
  moveX0: 0, moveX1: 0, moveDir: 1, movePause: 0, movePauseT: 0, moveY2: 0,
  parts: null, score: 0, dmgTaken: 0, summons: 0, shots: 0,
  dying: 0, dyingFx: 0, dieTime: 1.6, rewarded: false,
  laser: {
    on: false, kind: 'v', t: 0, charge: 0.8, dur: 2, x0: 80, x1: 400,
    a0: 1.0, a1: 2.1, width: 30, dmg: 2, x: 240, ang: 1.57, hitCd: 0,
    color: '#ff1744', color2: '#ffffff',
  },
  boundR: 60, minY: 160, _barLag: 1, _px: 0,
  _mark: -1,
};

/** 包围半径（含各部位偏移）：用于宽相位 AABB 剔除 */
function boundRadius(def) {
  const parts = def.parts && def.parts.length ? def.parts : SINGLE_PART;
  let m = (def.r || 30) * 0.86;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const d = Math.max(Math.abs(p.dx), Math.abs(p.dy)) + p.r;
    if (d > m) m = d;
  }
  return m + 4;
}

/** 弹幕参数 scratch（bullets.js 的 opt() 只读这些字段） */
const O = {
  r: 5, dmg: 1, kind: 'orb', color: '#ff5252', color2: '#ffebee',
  mov: 'linear', accel: 0, curve: 0, life: 9, spin: 0, spinRate: 0, ax: 0, ay: 0,
  burstN: 0, burstBs: 0, burstR: 5, burstDmg: 1, burstColor: '#fff', burstColor2: '#fff',
};
/** 出弹口坐标 scratch（最多 4 个部位） */
const MZ = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
/** 召唤小怪选项 scratch */
const SOPT = { spd: 1, hp: 1, invuln: 0.25 };

export function bossObject() { return B; }
export function bossActive(g) { return !!(g.boss && g.boss.active && g.boss.state !== 'dying'); }

export function clearBoss(g) {
  B.active = false; B.dead = true; B.state = 'gone';
  B.def = null; B.sched = null; B.parts = null; B.phaseMarks = null; B.ph = null;
  B.laser.on = false;
  if (g) g.boss = null;
}

/* ================= 生成 ================= */
export function spawnBoss(g, id, kind) {
  const def = resolveBoss(id, g.run ? g.run.stage : 1);
  if (!def) {                                    // 数据缺失兜底：不卡关
    g.stage.phase = 'play';
    stages.onBossDefeated(g, kind);
    return null;
  }
  const b = B;
  b.active = true; b.dead = false;
  b.def = def; b.id = def.id; b.kind = kind || def.kind || 'boss';
  b.name = def.name; b.en = def.en; b.shape = def.shape;
  b.color = def.color; b.color2 = def.color2; b.accent = def.accent;
  b.r = def.r;
  b.boundR = boundRadius(def);
  b.minY = 112 + b.boundR * 0.8;          // 舰体不得压进 HUD/Boss 血条区
  b.maxHp = b.hp = Math.max(1, Math.round(def.hp * (g.difficulty || 1)));
  b.phase = 1; b.phases = def.phaseCount || def.phases.length;
  b.phaseMarks = def.phaseMarks;
  b.parts = def.parts && def.parts.length ? def.parts : SINGLE_PART;
  b.t = 0; b.age = 0; b.stateT = 0;
  b.enterTime = def.enterTime || 1.8;
  b.enterY = Math.max(def.enterY || 120, b.minY);
  b.enterFrom = -(def.r * 2.0) - 60;
  b.enterX = def.enterX == null ? W * 0.5 : def.enterX;
  b.enterTo = b.enterX;
  b.x = b.enterX; b.y = b.enterFrom;
  b.vx = 0; b.vy = 0; b.rot = 0;
  b.invuln = b.enterTime + 0.15;
  b.hitFlash = 0; b.flashA = 0;
  b.ringPhase = g.rng.next() * 6.283; b.spiralT = 0; b.moveT = g.rng.next() * 6.283;
  b.mzTog = 0; b.spinVis = 0;
  b.patT = 0; b.schedIdx = 0;
  b.dying = 0; b.dyingFx = 0; b.rewarded = false;
  b.dieTime = 1.35 + b.parts.length * 0.2;
  b.score = def.score || 5000;
  b.dmgTaken = 0; b.summons = 0; b.shots = 0;
  b.laser.on = false; b.laser.t = 0; b.laser.hitCd = 0;
  b._mark = -1;
  g.boss = b;
  applyPhase(g, b, 0, false);
  b.state = 'enter'; b.stateT = 0;               // applyPhase 之后强制回登场态
  g.stats.bossSpawns = (g.stats.bossSpawns || 0) + 1;
  if (g.audio) g.audio.play('boss', 1);
  if (g.deps.banner) g.deps.banner(g, def.name + '  ' + def.en, 2.4, def.color2);
  spawnRing(g, b.x, Math.max(30, b.y), 10, 150, 0.7, def.color2, 4);
  return b;
}
const SINGLE_PART = [{ dx: 0, dy: 0, r: 30 }];

/* ================= 阶段状态机 ================= */
function applyPhase(g, b, idx, withTransit) {
  const def = b.def;
  const list = def.phases;
  const i = Math.max(0, Math.min(list.length - 1, idx));
  const p = list[i];
  b.ph = p;
  b.phase = i + 1;
  b.color = p.color || def.color;
  b.color2 = p.color2 || def.color2;
  const m = p.move || {};
  b.moveMode = m.mode || 'hold';
  b.moveY = Math.max(m.y == null ? b.enterY : m.y, b.minY);
  b.moveAmp = m.amp || 0;
  b.moveFreq = m.freq || 0.3;
  b.moveSpd = m.spd || 80;
  b.moveX0 = m.x0 == null ? 90 : m.x0;
  b.moveX1 = m.x1 == null ? W - 90 : m.x1;
  b.moveY2 = Math.max(m.y2 == null ? b.moveY + 60 : m.y2, b.minY);
  b.movePause = m.pause || 0;
  b.movePauseT = 0;
  b.moveDir = b.x < W * 0.5 ? 1 : -1;
  b.sched = p._sched;
  b.loop = p.loop || 5;
  b.patT = 0; b.schedIdx = 0;
  b.laser.on = false;

  if (!withTransit) return;
  // ---- 阶段切换演出：短暂无敌 + 消弹 + 变色 + 冲击环 + 横幅 ----
  const tr = p.transit == null ? 1.15 : p.transit;
  b.state = 'transit'; b.stateT = tr;
  b.invuln = Math.max(b.invuln, tr + 0.1);
  clearEnemyBullets(g, 0, false);
  for (let k = 0; k < 3; k++) {
    spawnRing(g, b.x, b.y, b.r * (0.4 + k * 0.3), b.r * (2.2 + k * 1.1), 0.5 + k * 0.14, k === 1 ? '#ffffff' : b.color2, 4 - k);
  }
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * 6.283;
    spawnParticle(g, b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6,
      Math.cos(a) * 190, Math.sin(a) * 190, 0.5, 3.2, b.color2, 1.6, 0);
  }
  shake(g, 12); flash(g, 0.4, b.color2); hitStop(g, 0.1);
  b.flashA = 1;
  if (g.deps.banner) g.deps.banner(g, (p.name || ('PHASE ' + b.phase)), 1.9, b.color2);
  if (g.audio) g.audio.play('boss', 0.85);
  g.stats.bossPhases = (g.stats.bossPhases || 0) + 1;
}

/** HP 跨分段阈值 → 进入下一阶段（返回是否切换） */
function checkPhase(g, b) {
  const list = b.def.phases;
  if (b.phase >= list.length) return false;
  const next = list[b.phase];                    // 0-based：下一阶段
  if (!next) return false;
  if (b.hp <= b.maxHp * (next.at == null ? 0.5 : next.at)) {
    applyPhase(g, b, b.phase, true);
    return true;
  }
  return false;
}

/* ================= 伤害 ================= */
export function damageBoss(g, dmg, src) {
  const b = g.boss;
  if (!b || !b.active || b.state === 'dying' || b.state === 'enter') return false;
  if (b.invuln > 0) return false;
  b.hp -= dmg;
  b.dmgTaken += dmg;
  b.hitFlash = 0.06;
  if (b.hp <= 0) { b.hp = 0; startDying(g, b); return true; }
  checkPhase(g, b);
  return false;
}

/** 供 bullets.js / enemies.js 调用的统一入口（部位命中已由调用方判定） */
export function hitBoss(g, dmg, src) {
  const b = g.boss;
  if (!b || !b.active) return false;
  const killed = damageBoss(g, dmg, src);
  if (src && b.state !== 'dying') {
    if (g.audio) g.audio.play('hit', 0.22);
  }
  return killed;
}

/**
 * 线段（子弹本帧扫掠）与 Boss 各部位圆的命中检测。
 * 返回命中的部位索引，未命中返回 -1。零分配（纯标量运算）。
 */
export function bossSegmentHit(b, px, py, qx, qy, br) {
  if (!b || !b.active || b.state === 'dying' || b.invuln > 0) return -1;
  const parts = b.parts;
  const dx = qx - px, dy = qy - py;
  const len2 = dx * dx + dy * dy;
  // 舰体主装甲（隐式圆）：让机体轮廓中部也可命中，避免“穿模感”
  {
    const rad = b.r * 0.86 + br;
    let t = len2 > 1e-6 ? ((b.x - px) * dx + (b.y - py) * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px + dx * t - b.x, ey = py + dy * t - b.y;
    if (ex * ex + ey * ey <= rad * rad) return 0;
  }
  for (let i = 0; i < parts.length; i++) {
    const pt = parts[i];
    const cx = b.x + pt.dx, cy = b.y + pt.dy;
    const rad = pt.r + br;
    // 点到线段最近距离
    let t = len2 > 1e-6 ? ((cx - px) * dx + (cy - py) * dy) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px + dx * t - cx, ey = py + dy * t - cy;
    if (ex * ex + ey * ey <= rad * rad) return i;
  }
  return -1;
}

/* ================= 死亡演出与结算 ================= */
function startDying(g, b) {
  b.state = 'dying'; b.dying = 0; b.dyingFx = 0;
  b.invuln = 999;
  b.laser.on = false;
  clearEnemyBullets(g, 5, false);
  hitStop(g, 0.2); shake(g, 20); flash(g, 0.62, '#ffffff');
  if (g.audio) g.audio.play('explodeBig', 1);
  g.stats.bossKills = (g.stats.bossKills || 0) + 1;
  if (g.deps.banner) g.deps.banner(g, b.kind === 'mid' ? 'BOSS DOWN' : 'STAGE BOSS DESTROYED', 2.0, '#ffd740');
  // 奖励：击破分 + 道具（死亡演出期间即可拾取）
  if (!b.rewarded) {
    b.rewarded = true;
    g.run.score += b.score;
    spawnText(g, b.x, b.y - b.r * 0.6, '+' + b.score, '#ffd740', 17);
    const drops = b.def.drops;
    if (drops) {
      for (let i = 0; i < drops.length; i++) {
        spawnItem(g, b.x + g.rng.range(-46, 46), b.y + g.rng.range(-14, 26), drops[i], 2);
      }
    }
  }
}

function updateDying(g, b, dt) {
  b.dying += dt;
  b.y += 6 * dt;                                 // 缓慢下沉
  while (b.dyingFx <= b.dying && b.dyingFx < b.dieTime) {
    b.dyingFx += 0.10;
    const pt = b.parts[(g.rng.int(0, b.parts.length - 1))];
    const ex = b.x + pt.dx + g.rng.range(-pt.r, pt.r) * 0.7;
    const ey = b.y + pt.dy + g.rng.range(-pt.r, pt.r) * 0.7;
    explode(g, ex, ey, 1.5, b.color, b.color2);
    if (g.audio) g.audio.play('explode', 0.7);
    shake(g, 6);
  }
  if (b.dying >= b.dieTime) {
    explode(g, b.x, b.y, 3.2, '#ffffff', b.color2);
    for (let i = 0; i < 3; i++) {
      spawnRing(g, b.x, b.y, 10 + i * 26, 210 + i * 90, 0.7 + i * 0.16, i === 1 ? '#ffffff' : b.color, 5 - i);
    }
    shake(g, 22); flash(g, 0.75, '#fff8e1'); hitStop(g, 0.16);
    if (g.audio) g.audio.play('explodeBig', 1);
    const kind = b.kind;
    b.active = false; b.dead = true; b.state = 'gone';
    g.boss = null;
    stages.onBossDefeated(g, kind);
  }
}

/* ================= 运动 ================= */
function updateMove(g, b, dt) {
  const p = g.player;
  switch (b.moveMode) {
    case 'sweep':
    case 'hold': {
      const target = W * 0.5 + Math.sin(b.moveT * b.moveFreq * 6.283) * b.moveAmp;
      b.x += (target - b.x) * Math.min(1, dt * 3.4);
      b.y += (b.moveY - b.y) * Math.min(1, dt * 2.0);
      break;
    }
    case 'track': {
      if (p && p.alive) {
        const dx = p.x - b.x;
        const step = b.moveSpd * dt;
        b.x += Math.max(-step, Math.min(step, dx));
      }
      b.x = Math.max(b.r + 8, Math.min(W - b.r - 8, b.x));
      b.y += (b.moveY - b.y) * Math.min(1, dt * 1.8);
      break;
    }
    case 'strafe': {
      if (b.movePauseT > 0) { b.movePauseT -= dt; break; }
      const goal = b.moveDir > 0 ? b.moveX1 : b.moveX0;
      const dx = goal - b.x;
      const step = b.moveSpd * dt;
      if (Math.abs(dx) <= step) { b.x = goal; b.moveDir = -b.moveDir; b.movePauseT = b.movePause; }
      else b.x += (dx > 0 ? step : -step);
      b.y += (b.moveY - b.y) * Math.min(1, dt * 2.0);
      break;
    }
    case 'dive': {
      const target = W * 0.5 + Math.sin(b.moveT * b.moveFreq * 6.283) * b.moveAmp;
      b.x += (target - b.x) * Math.min(1, dt * 3.0);
      const yT = b.moveY + (b.moveY2 - b.moveY) * (0.5 + 0.5 * Math.sin(b.moveT * b.moveFreq * 3.1));
      b.y += (yT - b.y) * Math.min(1, dt * 2.2);
      break;
    }
    default:
      b.y += (b.moveY - b.y) * Math.min(1, dt * 2.0);
  }
  b.rot = Math.max(-0.14, Math.min(0.14, (b.x - (b._px == null ? b.x : b._px)) * 0.012));
  b._px = b.x;
}

/* ================= 弹幕调度 ================= */
function runAttack(g, b, a) {
  if (!a || !a.id) return;
  const fn = PATTERNS[a.id];
  if (!fn) return;
  setO(a);
  fn(g, b, a);
}

function setO(a) {
  O.r = a.r == null ? 5 : a.r;
  O.dmg = a.dmg == null ? 1 : a.dmg;
  O.kind = a.kind || 'orb';
  O.color = a.color || '#ff5252';
  O.color2 = a.color2 || '#ffebee';
  O.mov = a.mov || 'linear';
  O.accel = a.accel || 0;
  O.curve = a.curve || 0;
  O.life = a.life == null ? 9 : a.life;
  O.spin = a.spin || 0;
  O.burstN = a.burstN || 0;
  O.burstBs = a.burstBs || 0;
  O.burstR = a.burstR == null ? 5 : a.burstR;
  O.burstDmg = a.burstDmg == null ? 1 : a.burstDmg;
  O.burstColor = a.burstColor || a.color || '#ff5252';
  O.burstColor2 = a.burstColor2 || a.color2 || '#ffebee';
}

/** 出弹口解析（center / all / sides / alt） */
function muzzles(b, a) {
  const parts = b.parts;
  const mz = a.mz || 'center';
  if (mz === 'all') {
    let n = 0;
    for (let i = 0; i < parts.length && n < 4; i++) {
      MZ[n].x = b.x + parts[i].dx;
      MZ[n].y = b.y + parts[i].dy + parts[i].r * 0.55;
      n++;
    }
    return n;
  }
  if (mz === 'sides') {
    const dx = a.mx == null ? (parts.length > 1 ? Math.abs(parts[1].dx) : b.r * 0.72) : a.mx;
    const dy = a.my == null ? b.r * 0.34 : a.my;
    MZ[0].x = b.x - dx; MZ[0].y = b.y + dy;
    MZ[1].x = b.x + dx; MZ[1].y = b.y + dy;
    return 2;
  }
  if (mz === 'alt') {
    const i = (b.mzTog++) % parts.length;
    MZ[0].x = b.x + parts[i].dx;
    MZ[0].y = b.y + parts[i].dy + parts[i].r * 0.55;
    return 1;
  }
  MZ[0].x = b.x + (a.mx || 0);
  MZ[0].y = b.y + (a.my == null ? b.r * 0.55 : a.my);
  return 1;
}

function sfx(g, name, vol) { if (g.audio) g.audio.play(name, vol); }

const PATTERNS = {
  ring(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireRing(g, MZ[i].x, MZ[i].y, a.n || 14, a.bs || 150, O, b.ringPhase);
    b.ringPhase += a.spinPhase == null ? 0.2 : a.spinPhase;
    b.shots += a.n || 14;
    sfx(g, 'eshot', 0.5);
  },
  spiral(g, b, a) {
    const n = muzzles(b, a);
    const sr = a.spinRate == null ? 1.8 : a.spinRate;
    for (let i = 0; i < n; i++) {
      O.spinRate = a.mirror && i % 2 === 1 ? -sr : sr;
      fireSpiral(g, MZ[i].x, MZ[i].y, a.arms || 3, a.bs || 160, b.spiralT, O);
    }
    O.spinRate = 0;
    b.shots += (a.arms || 3) * n;
    sfx(g, 'eshot', 0.4);
  },
  aim(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireAimed(g, MZ[i].x, MZ[i].y, a.bs || 260, O);
    b.shots += n;
    sfx(g, 'eshot', 0.45);
  },
  fan(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireSpread(g, MZ[i].x, MZ[i].y, a.n || 3, a.spread || 0.5, a.bs || 240, O);
    b.shots += (a.n || 3) * n;
    sfx(g, 'eshot', 0.5);
  },
  down(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireSpread(g, MZ[i].x, MZ[i].y, a.n || 5, a.spread || 1.2, a.bs || 200, O, Math.PI / 2);
    b.shots += (a.n || 5) * n;
    sfx(g, 'eshot', 0.5);
  },
  wall(g, b, a) {
    const n = a.n || 11;
    let gap = a.gap;
    if (gap === 'random' || gap == null) gap = g.rng.int(1, Math.max(1, n - 3));
    fireWall(g, b.y + b.r * 0.4, n, a.bs || 190, gap, O);
    b.shots += n - 2;
    sfx(g, 'eshot', 0.55);
  },
  spray(g, b, a) {
    const n = muzzles(b, a);
    const cnt = a.n || 5;
    const sp = a.spread || 0.7;
    for (let i = 0; i < n; i++) {
      const p = g.player;
      const base = (p && p.alive) ? Math.atan2(p.y - MZ[i].y, p.x - MZ[i].x) : Math.PI / 2;
      for (let k = 0; k < cnt; k++) {
        const ang = base + g.rng.range(-sp, sp) * 0.5;
        const spd = (a.bs || 210) * g.rng.range(0.82, 1.18);
        O.vx = 0; O.vy = 0;
        spawnEnemyBullet(g, fillXYZ(MZ[i].x, MZ[i].y, Math.cos(ang) * spd, Math.sin(ang) * spd));
      }
    }
    b.shots += cnt * n;
    sfx(g, 'eshot', 0.45);
  },
  curve(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireSpread(g, MZ[i].x, MZ[i].y, a.n || 8, a.spread || 1.4, a.bs || 180, O, Math.PI / 2);
    b.shots += (a.n || 8) * n;
    sfx(g, 'eshot', 0.45);
  },
  shell(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) {
      if (a.n && a.n > 1) fireSpread(g, MZ[i].x, MZ[i].y, a.n, a.spread || 0.3, a.bs || 190, O);
      else fireAimed(g, MZ[i].x, MZ[i].y, a.bs || 190, O);
    }
    b.shots += (a.n || 1) * n;
    sfx(g, 'shotHeavy', 0.55);
    shake(g, 2.5);
  },
  nova(g, b, a) {
    const rings = a.rings || 3;
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < rings; k++) {
        fireRing(g, MZ[i].x, MZ[i].y, a.n || 18, (a.bs || 150) * (1 + k * 0.3), O, b.ringPhase + k * 0.13);
      }
    }
    b.ringPhase += 0.24;
    b.shots += (a.n || 18) * rings * n;
    spawnRing(g, b.x, b.y, b.r * 0.5, b.r * 2.4, 0.4, b.color2, 3);
    sfx(g, 'eshot', 0.6);
  },
  mine(g, b, a) {
    const n = muzzles(b, a);
    for (let i = 0; i < n; i++) fireSpread(g, MZ[i].x, MZ[i].y, a.n || 2, a.spread || 0.5, a.bs || 100, O, Math.PI / 2);
    b.shots += (a.n || 2) * n;
    sfx(g, 'shotHeavy', 0.4);
  },
  summon(g, b, a) {
    const n = a.n || 2;
    const gap = a.gap || 70;
    SOPT.spd = a.spd == null ? 1 : a.spd;
    SOPT.hp = a.hp == null ? 1 : a.hp;
    SOPT.invuln = 0.3;
    for (let i = 0; i < n; i++) {
      let x = b.x, y = b.y + b.r * 0.6;
      const form = a.form || 'line';
      if (form === 'line') x = (a.x == null ? b.x : a.x) + (i - (n - 1) / 2) * gap;
      else if (form === 'sides') x = b.x + (i % 2 === 0 ? -1 : 1) * gap * (0.5 + ((i / 2) | 0) * 0.7);
      else if (form === 'center') x = a.x == null ? W * 0.5 : a.x;
      else x = g.rng.range(60, W - 60);
      x = Math.max(30, Math.min(W - 30, x));
      if (spawnEnemy(g, a.ref || 'grunt', x, y, SOPT)) b.summons++;
    }
    spawnRing(g, b.x, b.y + b.r * 0.4, 6, 60, 0.36, b.color2, 3);
    sfx(g, 'warning', 0.4);
  },
  laser(g, b, a) {
    const L = b.laser;
    if (L.on) return;
    L.on = true; L.t = 0; L.hitCd = 0;
    L.kind = a.kind || 'v';
    L.charge = a.charge == null ? 0.85 : a.charge;
    L.dur = a.dur == null ? 2 : a.dur;
    L.x0 = a.x0 == null ? 80 : a.x0;
    L.x1 = a.x1 == null ? W - 80 : a.x1;
    L.a0 = a.a0 == null ? 1.0 : a.a0;
    L.a1 = a.a1 == null ? 2.14 : a.a1;
    L.width = a.width || 30;
    L.dmg = a.dmg == null ? 2 : a.dmg;
    L.color = a.color || b.color;
    L.color2 = a.color2 || '#ffffff';
    L.x = L.x0; L.ang = L.a0;
    shake(g, 4);
    sfx(g, 'shield', 0.5);
  },
};

/** spray 用的坐标 scratch（避免每次新建对象） */
const EO2 = {
  x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, r: 5, dmg: 1, kind: 'orb',
  color: '#ff5252', color2: '#ffebee', life: 9, mov: 'linear', accel: 0,
  curve: 0, spin: 0, rot: 0,
  burstN: 0, burstBs: 0, burstR: 5, burstDmg: 1, burstColor: '#fff', burstColor2: '#fff',
};
function fillXYZ(x, y, vx, vy) {
  EO2.x = x; EO2.y = y; EO2.vx = vx; EO2.vy = vy;
  EO2.ax = O.ax || 0; EO2.ay = O.ay || 0;
  EO2.r = O.r; EO2.dmg = O.dmg; EO2.kind = O.kind;
  EO2.color = O.color; EO2.color2 = O.color2;
  EO2.life = O.life; EO2.mov = O.mov; EO2.accel = O.accel; EO2.curve = O.curve;
  EO2.spin = O.spin; EO2.rot = 0;
  EO2.burstN = O.burstN; EO2.burstBs = O.burstBs; EO2.burstR = O.burstR;
  EO2.burstDmg = O.burstDmg; EO2.burstColor = O.burstColor; EO2.burstColor2 = O.burstColor2;
  return EO2;
}

/* ================= 激光 ================= */
function updateLaser(g, b, dt) {
  const L = b.laser;
  if (!L.on) return;
  L.t += dt;
  if (L.hitCd > 0) L.hitCd -= dt;
  const p = g.player;
  const canHit = p && p.alive && p.invuln <= 0 && !g.bomb.grace;
  if (L.t < L.charge) {
    // 蓄力：预警细线 + 粒子汇聚
    if (L.kind === 'v') L.x = L.x0; else L.ang = L.a0;
    if ((g.frame & 1) === 0) {
      if (L.kind === 'v') {
        spawnParticle(g, L.x + g.rng.range(-30, 30), g.rng.range(b.y, H), 0, -260, 0.3, 2.4, L.color2, 0.6, 0);
      } else {
        const rr = g.rng.range(60, 420);
        spawnParticle(g, b.x + Math.cos(L.ang) * rr, b.y + Math.sin(L.ang) * rr, 0, 0, 0.24, 2.2, L.color2, 0.4, 0);
      }
    }
    if (L.t > L.charge * 0.5 && (g.frame % 12) === 0) sfx(g, 'shield', 0.32);
    return;
  }
  const ft = L.t - L.charge;
  if (ft >= L.dur) { L.on = false; shake(g, 3); return; }
  const k = ft / L.dur;
  if (L.kind === 'v') {
    L.x = L.x0 + (L.x1 - L.x0) * k;
    if (canHit && L.hitCd <= 0 && p.y > b.y - 12 && Math.abs(p.x - L.x) < L.width * 0.5 + CFG.player.hitR) {
      L.hitCd = 0.45;
      g.deps.hurtPlayer(g, L.dmg, p.x, p.y);
    }
    if ((g.frame & 3) === 0) {
      spawnParticle(g, L.x + g.rng.range(-L.width, L.width) * 0.5, g.rng.range(b.y, H),
        g.rng.range(-70, 70), g.rng.range(120, 320), 0.26, 2.2, L.color2, 1.1, 0);
    }
  } else {
    L.ang = L.a0 + (L.a1 - L.a0) * k;
    if (canHit && L.hitCd <= 0) {
      const dx = p.x - b.x, dy = p.y - b.y;
      const ca = Math.cos(L.ang), sa = Math.sin(L.ang);
      const proj = dx * ca + dy * sa;
      const perp = Math.abs(-dx * sa + dy * ca);
      if (proj > 0 && proj < 900 && perp < L.width * 0.5 + CFG.player.hitR) {
        L.hitCd = 0.45;
        g.deps.hurtPlayer(g, L.dmg, p.x, p.y);
      }
    }
    if ((g.frame & 3) === 0) {
      const rr = g.rng.range(40, 520);
      spawnParticle(g, b.x + Math.cos(L.ang) * rr, b.y + Math.sin(L.ang) * rr,
        g.rng.range(-40, 40), g.rng.range(-40, 40), 0.24, 2.4, L.color2, 1.2, 0);
    }
  }
  if ((g.frame % 10) === 0) shake(g, 1.6);
}

/* ================= 主更新 ================= */
export function updateBoss(g, dt) {
  const b = g.boss;
  if (!b || !b.active) return;
  b.age += dt;
  if (b.hitFlash > 0) b.hitFlash -= dt;
  if (b.flashA > 0) b.flashA = Math.max(0, b.flashA - dt * 2.2);
  if (b.invuln > 0 && b.state !== 'enter') b.invuln -= dt;
  b.spinVis += dt;

  switch (b.state) {
    case 'enter': {
      b.stateT += dt;
      const k = Math.min(1, b.stateT / Math.max(0.05, b.enterTime));
      const e = 1 - Math.pow(1 - k, 3);
      b.y = b.enterFrom + (b.enterY - b.enterFrom) * e;
      b.x = b.enterX + (b.enterTo - b.enterX) * e;
      if ((g.frame & 1) === 0) {
        spawnParticle(g, b.x + g.rng.range(-b.r, b.r), b.y - b.r * 0.4,
          g.rng.range(-40, 40), g.rng.range(-160, -60), 0.4, 3, b.color2, 1.2, 0);
      }
      if (k >= 1) {
        b.state = 'fight'; b.y = b.enterY; b.invuln = 0;
        spawnRing(g, b.x, b.y, b.r * 0.5, b.r * 2.6, 0.5, b.color2, 4);
        shake(g, 8);
        if (g.audio) g.audio.play('boss', 0.9);
      }
      break;
    }
    case 'fight': {
      b.moveT += dt; b.spiralT += dt;
      updateMove(g, b, dt);
      updateLaser(g, b, dt);
      const sch = b.sched;
      b.patT += dt;
      if (sch) {
        let guard = 0;
        while (b.schedIdx < sch.length && sch[b.schedIdx].at <= b.patT && guard++ < 64) {
          runAttack(g, b, sch[b.schedIdx].a);
          b.schedIdx++;
        }
      }
      if (b.patT >= b.loop) { b.patT -= b.loop; b.schedIdx = 0; }
      // 引擎/能量辉光粒子
      if ((g.frame % 4) === 0) {
        spawnParticle(g, b.x + g.rng.range(-b.r, b.r) * 0.7, b.y + b.r * 0.5,
          g.rng.range(-20, 20), g.rng.range(-70, -20), 0.4, 2.6, b.color, 1.1, 0);
      }
      break;
    }
    case 'transit': {
      b.stateT -= dt;
      b.moveT += dt;
      updateMove(g, b, dt);
      if ((g.frame & 1) === 0) {
        const a = g.rng.next() * 6.283, rr = b.r * (0.5 + g.rng.next());
        spawnParticle(g, b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr,
          -Math.cos(a) * 120, -Math.sin(a) * 120, 0.34, 3, b.color2, 1.4, 0);
      }
      if ((g.frame % 7) === 0) spawnRing(g, b.x, b.y, b.r * 0.3, b.r * 1.9, 0.34, b.color2, 3);
      if (b.stateT <= 0) { b.state = 'fight'; b.patT = 0; b.schedIdx = 0; }
      break;
    }
    case 'dying':
      updateDying(g, b, dt);
      break;
    default:
      break;
  }

  // 机体撞击玩家（Boss 体积大，撞上必掉血）
  if (b.state !== 'dying' && b.state !== 'enter') {
    const p = g.player;
    if (p && p.alive && p.invuln <= 0 && !g.bomb.grace) {
      const parts = b.parts;
      for (let i = 0; i < parts.length; i++) {
        const dx = (b.x + parts[i].dx) - p.x, dy = (b.y + parts[i].dy) - p.y;
        const rad = parts[i].r + CFG.player.hitR;
        if (dx * dx + dy * dy <= rad * rad) {
          g.deps.hurtPlayer(g, 1, p.x, p.y);
          shake(g, 8);
          break;
        }
      }
    }
  }
}

/* ================= 绘制 ================= */
export function drawBoss(ctx, g) {
  if (!ctx) return;
  const b = g.boss;
  if (!b || !b.active) return;

  // 激光（机体之下，避免遮住轮廓）
  if (b.laser.on) drawLaser(ctx, g, b);

  const spr = g.art && g.art.bossSprite ? g.art.bossSprite(b.shape, b.color, b.color2, b.accent, b.r) : null;
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.rot) ctx.rotate(b.rot);
  if (spr) {
    ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5, spr.w, spr.h);
    g.stats.drawCalls++;
    if (b.hitFlash > 0 || b.flashA > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.9, Math.max(b.hitFlash * 12, b.flashA * 0.6));
      ctx.drawImage(spr.c, -spr.w * 0.5, -spr.h * 0.5, spr.w, spr.h);
      ctx.restore();
      g.stats.drawCalls++;
    }
  } else {
    drawBossVector(ctx, g, b);
  }
  ctx.restore();

  // 无敌/登场护罩
  if (b.invuln > 0 && b.state !== 'dying') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 + Math.sin(g.t * 14) * 0.1;
    ctx.strokeStyle = b.color2;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.22, 0, 6.2832); ctx.stroke();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = b.color2;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.22, 0, 6.2832); ctx.fill();
    ctx.restore();
    g.stats.drawCalls += 2;
  }

  // 部位能量核心（呼吸发光）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const parts = b.parts;
  for (let i = 0; i < parts.length; i++) {
    const pt = parts[i];
    const pulse = 0.5 + 0.5 * Math.sin(g.t * 4 + i * 1.7);
    const rr = pt.r * (0.34 + pulse * 0.16);
    const grd = ctx.createRadialGradient(b.x + pt.dx, b.y + pt.dy, 0, b.x + pt.dx, b.y + pt.dy, rr * 2.4);
    grd.addColorStop(0, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.35, hexAOf(b.color2, 0.5));
    grd.addColorStop(1, hexAOf(b.color, 0));
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(b.x + pt.dx, b.y + pt.dy, rr * 2.4, 0, 6.2832); ctx.fill();
  }
  ctx.restore();
  g.stats.drawCalls += parts.length;
}

function hexAOf(hex, a) {
  if (!hex || hex.charAt(0) !== '#' || hex.length < 7) return 'rgba(255,255,255,' + a + ')';
  const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), bb = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + gg + ',' + bb + ',' + a + ')';
}

function drawLaser(ctx, g, b) {
  const L = b.laser;
  const charging = L.t < L.charge;
  const k = charging ? Math.max(0.12, L.t / L.charge) : 1;
  const w = charging ? L.width * 0.16 * k + 1.5 : L.width * (0.86 + Math.sin(g.t * 40) * 0.08);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (L.kind === 'v') {
    const grd = ctx.createLinearGradient(L.x - w, 0, L.x + w, 0);
    grd.addColorStop(0, hexAOf(L.color, 0));
    grd.addColorStop(0.5, charging ? hexAOf(L.color2, 0.5 * k) : 'rgba(255,255,255,0.92)');
    grd.addColorStop(1, hexAOf(L.color, 0));
    ctx.fillStyle = grd;
    ctx.fillRect(L.x - w, b.y - 6, w * 2, H - b.y + 20);
    ctx.globalAlpha = charging ? 0.35 * k : 0.3;
    ctx.fillStyle = L.color;
    ctx.fillRect(L.x - w * 2.1, b.y - 6, w * 4.2, H - b.y + 20);
  } else {
    ctx.translate(b.x, b.y);
    ctx.rotate(L.ang);
    const grd = ctx.createLinearGradient(0, -w, 0, w);
    grd.addColorStop(0, hexAOf(L.color, 0));
    grd.addColorStop(0.5, charging ? hexAOf(L.color2, 0.5 * k) : 'rgba(255,255,255,0.92)');
    grd.addColorStop(1, hexAOf(L.color, 0));
    ctx.fillStyle = grd;
    ctx.fillRect(0, -w, 940, w * 2);
    ctx.globalAlpha = charging ? 0.3 * k : 0.26;
    ctx.fillStyle = L.color;
    ctx.fillRect(0, -w * 2, 940, w * 4);
  }
  ctx.restore();
  g.stats.drawCalls += 2;
}

/** 无美术后端时的矢量兜底（同时用于 headless 一致性检查） */
function drawBossVector(ctx, g, b) {
  const R = b.r;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = hexAOf(b.color, 0.28);
  ctx.strokeStyle = b.color2;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const n = b.shape === 'flagship' ? 8 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + Math.PI / 2;
    const rr = R * (i % 2 === 0 ? 1 : 0.72);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.78;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  const parts = b.parts;
  for (let i = 0; i < parts.length; i++) {
    ctx.beginPath();
    ctx.arc(parts[i].dx, parts[i].dy, parts[i].r * 0.7, 0, 6.2832);
    ctx.fillStyle = hexAOf(b.color2, 0.22);
    ctx.fill();
    ctx.strokeStyle = b.color2;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
  g.stats.drawCalls += 2 + parts.length * 2;
}

export {
  B as BOSS_SINGLETON,
  PATTERNS as BOSS_PATTERNS,
  runAttack as fireAttack,          // 自测钩子：直接触发某个弹幕事件
  applyPhase as debugApplyPhase,
  updateLaser as debugUpdateLaser,
};
