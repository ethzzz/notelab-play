/**
 * 入口：主循环（rAF + delta time）· 场景状态机 · 依赖注入装配 · 视图缩放（letterbox + DPR）
 * ------------------------------------------------------------------
 * 场景：menu | select | playing | boss | paused | over | clear
 * 逻辑分辨率固定 480×800，渲染等比缩放居中，黑边 letterbox。
 * 依赖注入（g.deps）避免模块循环 import：bullets/enemies/items 通过 g.deps 反向调用 player/stages。
 * 红线4：无 DOM（node 无头）时 createGame 依然可完整 boot/step，渲染与音频静默跳过。
 */
import { W, H, CFG } from './config.js';
import { createRng } from './rng.js';
import { Grid } from './grid.js';
import { createArt } from './art.js';
import { createAudio, createSilentAudio } from './audio.js';
import { createInput } from './input.js';
import * as fx from './fx.js';
import * as bullets from './bullets.js';
import * as enemies from './enemies.js';
import * as bosses from './bosses.js';
import * as itemsMod from './items.js';
import * as playerMod from './player.js';
import * as stages from './stages.js';
import * as ui from './ui.js';
import {
  loadPrefs, writePrefs, loadHiscores, saveHiscore, loadProgress, markCleared, unlockStage,
  loadStats, writeStats, storageBackend,
} from './save.js';
import { SHIPS, SHIP_IDS, shipOf, startState } from './data/ships.js';

export const VERSION = '0.2.0-stage2';

/* ================================================================== */
/*  createGame：可在 node 无头环境直接调用，返回可 step 驱动的 api     */
/* ================================================================== */
export function createGame(env) {
  const E = env || {};

  const g = {
    W, H,
    scene: 'menu',
    t: 0, frame: 0, dt: 0, fps: 60,
    lowPerf: false, _lowT: 0, _hiT: 0,
    rng: createRng(E.seed == null ? 20260912 : E.seed),
    ctx: E.ctx || null,
    canvas: E.canvas || null,
    view: { scale: 1, ox: 0, oy: 0, dpr: 1, cw: W, ch: H },

    prefs: E.prefs || loadPrefs(),
    hiscores: E.hiscores || loadHiscores(),
    progress: E.progress || loadProgress(),
    saveStats: E.saveStats || loadStats(),
    storage: storageBackend(),

    run: null, player: null, boss: null,
    enemies: [], pbullets: [], ebullets: [], items: [],
    particles: [], rings: [], texts: [],

    grids: {
      enemies: new Grid(W, H, CFG.grid.cell),
      ebullets: new Grid(W, H, CFG.grid.cell),
    },
    fx: { shake: 0, flash: 0, flashColor: '#ffffff', hitStop: 0, warn: 0, hurtVig: 0, ebScale: 1, ebScaleT: 0 },
    bomb: { active: false, type: '', t: 0, dur: 0, grace: false, x: 0, dmgTick: 0, radius: 0, pulses: 0, phase: 0, shipId: '' },
    shield: { active: false, mode: '', t: 0, dur: 0, cd: 0, arc: 0, radius: 0, angle: -Math.PI / 2, hits: 0, color: '#ffe082' },
    stage: {
      def: null, id: 1, t: 0, tB: 0, elapsed: 0, idxA: 0, idxB: 0,
      phase: 'idle', introT: 0, warnT: 0, warnKind: '', warnId: '',
      midDone: false, bossDone: false, cleared: false, spawnCount: 0, bossPending: false,
      pending: [], splitA: [], splitB: [],
    },
    stageIntroTime: 2.6,
    banner: null,
    result: null,
    selectIdx: 0,
    selectStage: 1,
    stats: {
      drawCalls: 0, shots: 0, kills: 0, itemsGot: 0, itemsSpawned: 0, itemsDropped: 0,
      elites: 0, escaped: 0, bossStub: 0, spawns: {}, warns: 0,
      bossSpawns: 0, bossPhases: 0, bossKills: 0,
      frames: 0, updateTime: 0, renderTime: 0, maxBullets: 0, maxEnemies: 0, peaks: { eb: 0, en: 0, part: 0 },
    },
    art: null, audio: null, input: null,
    deps: {},
    debug: {},
  };

  /* ---------------- 子系统装配（无 DOM/无 AudioContext 自动回退） ---------------- */
  g.art = E.art || createArt(E);
  g.audio = E.audio || (E.silentAudio ? createSilentAudio() : createAudio({
    muted: g.prefs.muted, volume: g.prefs.volume, bgm: g.prefs.bgm,
  }));

  const handlers = {
    onTap: (x, y, input, isDown) => onUiTap(g, x, y, input, isDown),
    onDragStart: (x, y, input) => {
      // 拖拽锚点 = 机体当前位置（相对拖拽，手指不遮挡机体）
      const p = g.player;
      if (p && (g.scene === 'playing' || g.scene === 'boss')) {
        input.drag.bx = p.x; input.drag.by = p.y; input.drag.anchored = true;
      }
    },
    // 注意：键盘边沿动作（暂停/保险/确认）统一由 step() 消费 input.*Pressed，
    //       此处不再重复触发，避免“监听器 + 帧消费”双路导致互相抵消。
  };
  g.input = E.input || createInput(E, handlers);
  if (g.canvas && g.input.attach) g.input.attach(g.canvas);

  /* ---------------- 依赖注入（打破模块环） ---------------- */
  g.deps = {
    damageEnemy: enemies.damageEnemy,
    nearestEnemy: enemies.nearestEnemy,
    hurtPlayer: playerMod.hurtPlayer,
    rollDrop: itemsMod.rollDrop,
    startState,
    stageProgress: stages.stageProgress,
    banner: setBanner,
    onEnemyKilled: (gg, e) => { /* 阶段2：Boss 召唤计数 / 连锁演出挂钩 */ },
    onPlayerDestroyed: (gg) => { gg.run.perfect = false; },
    onRespawn: (gg) => { setBanner(gg, '再出击！', 1.2); },
    onGameOver: (gg) => endRun(gg, false),
    onStageStart: (gg) => { setBanner(gg, gg.stage.def.hint || 'GO!', 2.6); },
    onStageClear: (gg) => endRun(gg, true),
    /** Boss 系统（js/bosses.js）：登场 → 阶段状态机 → 击破结算 */
    spawnBoss: (gg, id, kind) => bosses.spawnBoss(gg, id, kind),
    damageBoss: (gg, dmg, src) => bosses.damageBoss(gg, dmg, src),
    bossSegmentHit: (b, px, py, qx, qy, br) => bosses.bossSegmentHit(b, px, py, qx, qy, br),
  };

  /* ---------------- 视图缩放（letterbox + DPR） ---------------- */
  function resize(cw, ch, dpr) {
    const w = cw == null ? (typeof window !== 'undefined' ? window.innerWidth : W) : cw;
    const h = ch == null ? (typeof window !== 'undefined' ? window.innerHeight : H) : ch;
    const d = dpr == null ? (typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1) : dpr;
    const scale = Math.min(w / W, h / H);
    const v = g.view;
    v.cw = w; v.ch = h; v.dpr = d; v.scale = scale;
    v.ox = (w - W * scale) / 2;
    v.oy = (h - H * scale) / 2;
    if (g.canvas) {
      g.canvas.width = Math.max(1, Math.round(w * d));
      g.canvas.height = Math.max(1, Math.round(h * d));
      g.canvas.style.width = w + 'px';
      g.canvas.style.height = h + 'px';
    }
    if (g.input) {
      g.input.view.scale = scale;
      g.input.view.ox = v.ox;
      g.input.view.oy = v.oy;
      g.input.view.left = 0; g.input.view.top = 0;
      if (g.canvas && g.canvas.getBoundingClientRect) {
        const r = g.canvas.getBoundingClientRect();
        g.input.view.left = r.left; g.input.view.top = r.top;
      }
      // 屏幕像素 → 逻辑像素已在 toLogical 内除以 scale，故拖拽增益恒为 1（1:1 跟手）
      g.input.gain = 1;
    }
    return v;
  }

  /* ---------------- 一局生命周期 ---------------- */
  function startRun(shipId, stageId, keepRun) {
    const id = SHIPS[shipId] ? shipId : SHIP_IDS[g.selectIdx] || 'falcon';
    const st = stageId || 1;
    resetEntities(g);
    if (!keepRun || !g.run) {
      const s0 = startState(id);
      g.run = {
        shipId: id, stage: st,
        score: 0, kills: 0, deaths: 0, bombsUsed: 0, time: 0, perfect: true,
        lives: s0.lives, bombs: s0.bombs, shields: s0.shields,
        weaponLv: s0.weaponLv, subLv: s0.subLv,
        items: { P: 0, S: 0, B: 0, H: 0, D: 0, STAR: 0 },
        cumDeaths: 0, cumBombs: 0, cumKills: 0, cumTime: 0,
        stageStart: 0, stageScores: [],
      };
    } else {
      // 续关：把上一关的分段数据累加进 run（结局页需要三关分段成绩）
      g.run.cumDeaths += g.run.deaths;
      g.run.cumBombs += g.run.bombsUsed;
      g.run.cumKills += g.run.kills;
      g.run.cumTime += g.run.time;
      g.run.shipId = id; g.run.stage = st;
      g.run.kills = 0; g.run.deaths = 0; g.run.bombsUsed = 0; g.run.time = 0; g.run.perfect = true;
      g.run.items = { P: 0, S: 0, B: 0, H: 0, D: 0, STAR: 0 };
      g.run.stageStart = g.run.score;
    }
    g.player = playerMod.createPlayer(g, id);
    g.boss = null;
    g.bomb.active = false; g.bomb.grace = false; g.bomb.t = 0;
    g.shield.active = false;
    g.fx.ebScale = 1; g.fx.ebScaleT = 0; g.fx.warn = 0; g.fx.hurtVig = 0;
    g.result = null;
    if (g.run) g.run.stagePushed = false;
    stages.initStage(g, st);
    g.scene = 'playing';
    g.prefs.lastShip = id;
    writePrefs(g.prefs);
    g.saveStats.runs++;
    writeStats(g.saveStats);
    if (g.audio) {
      g.audio.init({ muted: g.prefs.muted, volume: g.prefs.volume, bgm: g.prefs.bgm });
      g.audio.resume();
      if (!g.prefs.muted && g.prefs.bgm > 0) g.audio.startBgm();
    }
    setBanner(g, (g.stage.def && g.stage.def.hint) || 'GO!', 2.6);
    return g.run;
  }

  function resetEntities(gg) {
    bosses.clearBoss(gg);
    enemies.clearEnemies(gg);
    bullets.clearBullets(gg);
    itemsMod.clearItems(gg);
    gg.particles.length = 0;
    gg.rings.length = 0;
    gg.texts.length = 0;
    gg.grids.enemies.clear();
    gg.grids.ebullets.clear();
    gg.stage.pending.length = 0;
  }

  function endRun(gg, win) {
    if (gg.scene === 'clear' || gg.scene === 'over') return;
    const run = gg.run;
    if (!run) { gg.scene = 'menu'; return; }
    const st = gg.stage.def;
    const allClear = win && run.stage >= 3;
    let res = gg.result;
    if (!res) res = gg.result = {};
    res.win = win;
    res.all = allClear;
    res.stage = run.stage;
    res.shipId = run.shipId;
    res.shipName = shipOf(run.shipId).name + ' ' + shipOf(run.shipId).en;
    res.kills = run.kills;
    res.lives = run.lives;
    res.bombs = run.bombs;
    res.bombsUsed = run.bombsUsed;
    res.time = run.time;
    res.deaths = run.deaths;
    res.items = run.items;
    // 本关分段成绩（结局页表格）
    const stScore = Math.max(0, run.score - (run.stageStart || 0));
    if (!run.stageScores) run.stageScores = [];
    if (!res.stagePushed) {
      run.stageScores.push({ stage: run.stage, score: stScore, kills: run.kills, deaths: run.deaths, time: run.time });
      res.stagePushed = true;
    }
    res.stageScore = stScore;
    res.stages = run.stageScores;
    res.cumKills = (run.cumKills || 0) + run.kills;
    res.cumDeaths = (run.cumDeaths || 0) + run.deaths;
    res.cumBombs = (run.cumBombs || 0) + run.bombsUsed;
    res.cumTime = (run.cumTime || 0) + run.time;
    if (win) {
      res.bonus = 1200 * run.stage + run.lives * 300 + run.bombs * 200;
      res.perfect = run.perfect && run.deaths === 0 ? 2500 : 0;
      res.total = run.score + res.bonus + res.perfect;
      run.score = res.total;
      res.score = res.total;
      res.rank = rankOf(res);
      markCleared(run.stage);
      if (run.stage < 3) unlockStage(run.stage + 1);
      gg.progress = loadProgress();
      if (gg.audio) gg.audio.play('clear', 1);
    } else {
      res.bonus = 0; res.perfect = 0; res.total = run.score; res.score = run.score;
      res.rank = rankOf(res);
      if (gg.audio) gg.audio.play('gameover', 1);
    }
    res.newRecord = saveHiscore(run.shipId, run.score);
    gg.hiscores = loadHiscores();
    gg.saveStats.kills += run.kills;
    gg.saveStats.bombs += run.bombsUsed;
    writeStats(gg.saveStats);
    if (gg.audio && !gg.prefs.muted) gg.audio.stopBgm();
    gg.scene = win ? 'clear' : 'over';
  }

  /** 军衔评定：总分 + 无伤 + 无保险 三维度 */
  function rankOf(res) {
    let s = 0;
    const total = res.total || 0;
    s += total >= 150000 ? 3 : total >= 100000 ? 2 : total >= 60000 ? 1 : 0;
    const deaths = res.cumDeaths == null ? (res.deaths || 0) : res.cumDeaths;
    s += deaths === 0 ? 2 : deaths <= 2 ? 1 : 0;
    const bombs = res.cumBombs == null ? (res.bombsUsed || 0) : res.cumBombs;
    s += bombs === 0 ? 1 : 0;
    if (res.all && deaths === 0) s += 1;
    return s >= 6 ? 'S' : s >= 4 ? 'A' : s >= 2 ? 'B' : 'C';
  }

  function nextStage() {
    const run = g.run;
    if (!run) return false;
    if (run.stage >= 3) { gotoMenu(); return false; }
    startRun(run.shipId, run.stage + 1, true);
    return true;
  }

  function retry() {
    const run = g.run;
    if (!run) return startRun(SHIP_IDS[g.selectIdx], 1);
    return startRun(run.shipId, run.stage, false);
  }

  function gotoMenu() {
    g.scene = 'menu';
    g.result = null;
    g.banner = null;
    if (g.audio && !g.prefs.muted && g.prefs.bgm > 0) g.audio.startBgm();
  }
  function gotoSelect() {
    g.scene = 'select';
    const idx = SHIP_IDS.indexOf(g.prefs.lastShip);
    g.selectIdx = idx >= 0 ? idx : 0;
    const unlocked = Math.max(1, Math.min(3, (g.progress && g.progress.unlocked) || 1));
    g.selectStage = Math.max(1, Math.min(unlocked, g.selectStage || 1));
  }
  function launch(stageId) {
    const id = SHIP_IDS[g.selectIdx] || 'falcon';
    // 关卡选择：默认用选机界面选中的关卡（仅已解锁），调试接口可显式指定
    const want = stageId || g.selectStage || 1;
    const unlocked = Math.max(1, Math.min(3, (g.progress && g.progress.unlocked) || 1));
    const st = Math.max(1, Math.min(3, Math.min(want, unlocked)));
    g.selectStage = st;
    startRun(id, st, false);
    return id;
  }
  function togglePause(gg) {
    if (gg.scene === 'playing' || gg.scene === 'boss') { gg.scene = 'paused'; }
    else if (gg.scene === 'paused') { gg.scene = gg.boss ? 'boss' : 'playing'; }
    else return false;
    if (gg.audio) gg.audio.play('ui', 0.6);
    return true;
  }

  function setBanner(gg, text, life, color) {
    const b = gg.banner || (gg.banner = { text: '', life: 0, color: '' });
    b.text = text; b.life = life || 2; b.color = color || '#ffd740';
    return b;
  }

  /* ---------------- UI 动作 ---------------- */
  function onUiTap(gg, x, y, input, isDown) {
    if (isDown === false) return false;          // 只在下压时命中，抬手由 input 负责轻点判定
    const id = ui.hitTest(gg, x, y);
    if (!id) return gg.scene === 'playing' || gg.scene === 'boss' ? false : true;
    return uiAction(gg, id) !== false;
  }

  function uiAction(gg, id) {
    if (!id) return false;
    if (gg.audio) gg.audio.play('uiOk', 0.7);
    switch (id) {
      case 'start': gotoSelect(); return true;
      case 'settings': gg.showSettings = !gg.showSettings; return true;
      case 'launch': launch(); return true;
      case 'stg_1': case 'stg_2': case 'stg_3':
        gg.selectStage = parseInt(id.slice(4), 10) || 1;
        return true;
      case 'back': gotoMenu(); return true;
      case 'resume': togglePause(gg); return true;
      case 'restart': startRun(gg.run ? gg.run.shipId : SHIP_IDS[gg.selectIdx], gg.run ? gg.run.stage : 1, false); return true;
      case 'quit': case 'title': gotoMenu(); return true;
      case 'retry': retry(); return true;
      case 'next': nextStage(); return true;
      case 'pause': togglePause(gg); return true;
      case 'bomb': gg.input.bombPressed = true; return true;
      case 'autofire': gg.prefs.autoFire = gg.prefs.autoFire === false; writePrefs(gg.prefs); return true;
      case 'mute': {
        gg.prefs.muted = !gg.prefs.muted;
        writePrefs(gg.prefs);
        if (gg.audio) { gg.audio.setMuted(gg.prefs.muted); if (!gg.prefs.muted) { gg.audio.resume(); gg.audio.play('pickup', 0.8); } }
        return true;
      }
      case 'vol+': case 'vol-': {
        gg.prefs.volume = Math.max(0, Math.min(1, gg.prefs.volume + (id === 'vol+' ? 0.1 : -0.1)));
        writePrefs(gg.prefs);
        if (gg.audio) { gg.audio.setVolume(gg.prefs.volume); gg.audio.play('ui', 0.5); }
        return true;
      }
      case 'bgm+': case 'bgm-': {
        gg.prefs.bgm = Math.max(0, Math.min(1, gg.prefs.bgm + (id === 'bgm+' ? 0.1 : -0.1)));
        writePrefs(gg.prefs);
        if (gg.audio) {
          gg.audio.setBgmVolume(gg.prefs.bgm);
          if (gg.prefs.bgm > 0 && !gg.prefs.muted) gg.audio.startBgm(); else gg.audio.stopBgm();
        }
        return true;
      }
      default:
        if (id.indexOf('ship_') === 0) {
          const i = parseInt(id.slice(5), 10);
          if (i >= 0 && i < SHIP_IDS.length) { gg.selectIdx = i; return true; }
        }
        return false;
    }
  }

  function confirmAction(gg) {
    switch (gg.scene) {
      case 'menu': gotoSelect(); break;
      case 'select': launch(); break;
      case 'paused': togglePause(gg); break;
      case 'over': retry(); break;
      case 'clear': if (gg.result && gg.result.all) gotoMenu(); else nextStage(); break;
      default: break;
    }
  }

  /* ---------------- 每帧逻辑 ---------------- */
  function updateGame(dt) {
    let d = dt;
    if (g.fx.hitStop > 0) d *= 0.22;            // 打击感：命中停顿
    g.run.time += d;

    stages.updateStage(g, d);
    enemies.updateEnemies(g, d);
    bosses.updateBoss(g, d);
    playerMod.updatePlayer(g, d);
    playerMod.updateFxScale(g, d);
    bullets.updateBullets(g, d);
    bullets.checkBodyCollision(g);
    itemsMod.updateItems(g, d);
    fx.updateFx(g, dt);
    fx.decayHurtVig(g, dt);
    if (g.fx.warn > 0) g.fx.warn = Math.max(0, g.fx.warn - dt);
    if (g.banner) {
      g.banner.life -= dt;
      if (g.banner.life <= 0) g.banner = null;
    }
    // 场景切换：Boss 实体登场 → scene='boss'（阶段2 由 bosses.js 建实体）
    if (g.boss && g.scene === 'playing') g.scene = 'boss';
    else if (!g.boss && g.scene === 'boss') g.scene = 'playing';

    const s = g.stats;
    if (g.ebullets.length > s.peaks.eb) s.peaks.eb = g.ebullets.length;
    if (g.enemies.length > s.peaks.en) s.peaks.en = g.enemies.length;
    if (g.particles.length > s.peaks.part) s.peaks.part = g.particles.length;
  }

  /** 自适应画质：帧率不足时降级（粒子减半 / 关近景拖尾） */
  function adaptQuality(dt) {
    if (g.scene !== 'playing' && g.scene !== 'boss') return;
    if (!g.lowPerf) {
      g._lowT = g.fps < CFG.perf.lowFps ? g._lowT + dt : 0;
      if (g._lowT > 1.2) { g.lowPerf = true; setBanner(g, '⚙ 已自动降低画质以保持流畅', 2); }
    } else {
      g._hiT = g.fps > CFG.perf.highFps ? g._hiT + dt : 0;
      if (g._hiT > 6) { g.lowPerf = false; g._hiT = 0; }
    }
  }

  function step(dt, opts) {
    const o = opts || {};
    let d = dt == null ? 1 / 60 : dt;
    if (!(d > 0)) d = 0;
    if (d > 0.05) d = 0.05;                      // 卡顿/切后台保护
    g.dt = d;
    g.frame++;
    g.stats.frames++;
    if (d > 0) g.fps += (1 / d - g.fps) * 0.08;

    const t0 = o.profile ? nowMs() : 0;
    g.t += d;                                     // 全局动画时钟（菜单/暂停也要动）
    if (g.scene === 'playing' || g.scene === 'boss') {
      adaptQuality(d);
      updateGame(d);
      g.art.updateBackground(d, 1);
    } else {
      // 菜单/选机/结算：背景慢速滚动 + UI 动画时钟
      g.art.updateBackground(d, g.scene === 'menu' || g.scene === 'select' ? 0.35 : 0.15);
      fx.updateFx(g, d);
      if (g.banner) { g.banner.life -= d; if (g.banner.life <= 0) g.banner = null; }
    }
    // 键盘边沿输入消费
    consumeNav(g);
    if (g.input.pausePressed) { g.input.pausePressed = false; if (g.scene !== 'menu' && g.scene !== 'select') togglePause(g); }
    if (g.input.confirmPressed) { g.input.confirmPressed = false; confirmAction(g); }
    if (g.input.bombPressed && (g.scene === 'playing' || g.scene === 'boss')) {
      g.input.bombPressed = false;
      playerMod.useBomb(g);
    } else if (g.input.bombPressed) g.input.bombPressed = false;
    if (o.profile) g.stats.updateTime += nowMs() - t0;

    if (o.render !== false) {
      const t1 = o.profile ? nowMs() : 0;
      render();
      if (o.profile) g.stats.renderTime += nowMs() - t1;
    } else {
      g.stats.drawCalls = 0;
    }
    return g;
  }

  function consumeNav(gg) {
    const inp = gg.input;
    if (!inp.navLeft && !inp.navRight && !inp.navUp && !inp.navDown) return;
    if (gg.scene === 'select') {
      if (inp.navLeft) gg.selectIdx = (gg.selectIdx + SHIP_IDS.length - 1) % SHIP_IDS.length;
      if (inp.navRight) gg.selectIdx = (gg.selectIdx + 1) % SHIP_IDS.length;
      const unlocked = Math.max(1, Math.min(3, (gg.progress && gg.progress.unlocked) || 1));
      if (inp.navUp) gg.selectStage = Math.max(1, (gg.selectStage || 1) - 1);
      if (inp.navDown) gg.selectStage = Math.min(unlocked, (gg.selectStage || 1) + 1);
      if (gg.selectStage > unlocked) gg.selectStage = unlocked;
      if (gg.audio) gg.audio.play('ui', 0.6);
    }
    inp.navLeft = inp.navRight = inp.navUp = inp.navDown = false;
  }

  /* ---------------- 渲染 ---------------- */

  /**
   * 鼠标样式：canvas 游戏没有 DOM 元素，可点击区由 ui 的命中区池（regions）描述，
   * 因此按每帧命中测试动态切换 canvas.style.cursor —— 悬停在任意按钮（出击/机体/
   * 设置/暂停/保险/结算等）上时显示手型，其余区域恢复默认箭头。
   * 只在取值变化时写 DOM，避免每帧触发无谓的样式重算。
   */
  function updateCursor() {
    const c = g.canvas, p = g.input && g.input.pointer;
    if (!c || !c.style || !p) return;
    let want = 'default';
    if (p.hover && ui.hitTest(g, p.x, p.y)) want = 'pointer';
    if (g._cursor !== want) { g._cursor = want; c.style.cursor = want; }
  }

  function render() {
    const ctx = g.ctx;
    g.stats.drawCalls = 0;
    if (!ctx) {
      // 无头：不绘制，但仍刷新 UI 布局与命中区域（保证 hitTest/自动化点击可用）
      ui.drawUi(null, g);
      return;
    }
    const v = g.view;
    const dpr = v.dpr;

    // 屏幕震动
    let shx = 0, shy = 0;
    if (g.fx.shake > 0.15) {
      const s = g.fx.shake;
      shx = (Math.random() - 0.5) * s;
      shy = (Math.random() - 0.5) * s;
      g.fx.shake = Math.max(0, s - g.dt * CFG.fx.shakeDecay * 6);
    } else g.fx.shake = 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, v.cw, v.ch);                 // letterbox 黑边

    ctx.save();
    ctx.setTransform(dpr * v.scale, 0, 0, dpr * v.scale,
      dpr * (v.ox + shx * v.scale), dpr * (v.oy + shy * v.scale));
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    g.art.drawBackground(ctx, g);
    if (g.run) {
      itemsMod.drawItems(ctx, g);
      enemies.drawEnemies(ctx, g);
      bosses.drawBoss(ctx, g);
      playerMod.drawPlayer(ctx, g);
      bullets.drawPlayerBullets(ctx, g);
      bullets.drawEnemyBullets(ctx, g);
      fx.drawFx(ctx, g);
      fx.drawScreenFx(ctx, g);
    }
    ui.drawUi(ctx, g);
    ui.drawScreenOverlay(ctx, g);
    ctx.restore();

    // 命中区刚被 drawUi 刷新完，此刻判定悬停最准确
    updateCursor();

    // 调试信息（?debug=1）
    if (g.showDebug) drawDebug(ctx, g, dpr);
  }

  function drawDebug(ctx, gg, dpr) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = '600 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(4, gg.view.ch - 56, 210, 52);
    ctx.fillStyle = '#69f0ae';
    const s = gg.stats;
    ctx.fillText('fps ' + gg.fps.toFixed(1) + '  draws ' + s.drawCalls, 10, gg.view.ch - 42);
    ctx.fillText('en ' + gg.enemies.length + '  pb ' + gg.pbullets.length + '  eb ' + gg.ebullets.length, 10, gg.view.ch - 28);
    ctx.fillText('pt ' + gg.particles.length + '  phase ' + gg.stage.phase + '  t ' + gg.stage.t.toFixed(1), 10, gg.view.ch - 14);
    ctx.restore();
  }

  function nowMs() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  /* ---------------- 对外 API（无头驱动 / 调试） ---------------- */
  const api = {
    g,
    step,
    resize,
    render,
    startRun,
    startStage: (stageId) => startRun(g.run ? g.run.shipId : SHIP_IDS[g.selectIdx], stageId, true),
    bossApi: bosses,
    nextStage,
    retry,
    gotoMenu,
    gotoSelect,
    launch: (stageId) => launch(stageId),
    togglePause: () => togglePause(g),
    uiAction: (id) => uiAction(g, id),
    useBomb: () => playerMod.useBomb(g),
    selectShip: (i) => { g.selectIdx = Math.max(0, Math.min(SHIP_IDS.length - 1, i | 0)); return SHIP_IDS[g.selectIdx]; },
    selectStage: (n) => { g.selectStage = Math.max(1, Math.min(3, n | 0)); return g.selectStage; },
    spawnItem: (x, y, key, starTier) => itemsMod.spawnItem(g, x, y, key, starTier),
    spawnEnemy: (ref, x, y, opts) => enemies.spawnEnemy(g, ref, x, y, opts),
    damageEnemy: enemies.damageEnemy,
    hurtPlayer: playerMod.hurtPlayer,
    fireSpread: bullets.fireSpread,
    fireRing: bullets.fireRing,
    fireAimed: bullets.fireAimed,
    clearEnemyBullets: bullets.clearEnemyBullets,
    bulletStats: () => bullets.bulletStats(g),
    poolSizes: () => ({
      enemy: enemies.enemyPoolSize(), item: itemsMod.itemPoolSize(), fx: fx.fxPoolSizes(),
      bullet: bullets.bulletStats(g),
    }),
    stats: () => g.stats,
    version: VERSION,
  };
  g.api = api;
  g.debug = api;

  /* ---------------- 浏览器：rAF 主循环 + 事件 ---------------- */
  function bindBrowser() {
    resize();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => resize());
      window.addEventListener('orientationchange', () => setTimeout(() => resize(), 220));
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && (g.scene === 'playing' || g.scene === 'boss')) togglePause(g);
      });
      // 首次交互恢复音频上下文（自动播放策略）
      const kick = () => { if (g.audio) { g.audio.resume(); if (!g.prefs.muted && g.prefs.bgm > 0) g.audio.startBgm(); } };
      window.addEventListener('pointerdown', kick, { once: true });
      window.addEventListener('keydown', kick, { once: true });
      window.addEventListener('touchstart', kick, { once: true });
    }
    g.art.initBackground(g.stage.def ? g.stage.def.theme : null, 7919);
    // Kenney CC0 素材包：异步加载，成功后精灵烘焙/音效自动切换（失败保持程序化，红线1/4）
    if (g.art.loadPack) g.art.loadPack();
    if (g.audio && g.audio.loadPack) g.audio.loadPack();
    let last = nowMs();
    function loop(rafTime) {
      // 优先使用 rAF 提供的 DOMHighResTimeStamp（与浏览器 vsync 对齐）
      const t = (typeof rafTime === 'number' && rafTime > 0) ? rafTime : nowMs();
      let dt = (t - last) / 1000;
      last = t;
      if (dt < 0) dt = 0;
      step(dt);
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(loop);
    }
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(loop);
    return api;
  }

  // 初始背景（菜单也要有星空）
  g.art.initBackground({ bg: '#04070f', nebula: ['rgba(20,60,120,0.30)', 'rgba(80,20,110,0.22)'], starHue: 205 }, 7919);
  api.bindBrowser = bindBrowser;
  if (E.autoBind !== false && typeof window !== 'undefined' && typeof document !== 'undefined') {
    // 浏览器环境：等 DOM 就绪后自动接管
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindBrowser);
    else bindBrowser();
  }
  return api;
}

/* ================================================================== */
/*  浏览器自动启动（node 无头 import 时不触发）                        */
/* ================================================================== */
let _game = null;
export function getGame() { return _game; }

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const params = (typeof URLSearchParams !== 'undefined' && typeof location !== 'undefined')
    ? new URLSearchParams(location.search) : null;
  _game = createGame({ canvas, ctx, seed: params && params.get('seed') ? parseInt(params.get('seed'), 10) : undefined });
  if (_game) {
    _game.g.showDebug = !!(params && (params.get('debug') === '1'));
    window.__THUNDER = _game;
  }
}
