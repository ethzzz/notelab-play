/**
 * 关卡驱动：波次时间轴（数据驱动）+ Boss 事件编排 + WARNING 预警
 * ------------------------------------------------------------------
 * 双轨时间轴：
 *   A 轨（无 after 字段）：关卡绝对时间；
 *   B 轨（after:'mid'）  ：小 Boss 被击破后从零开始计时（Boss 战期间 A/B 轨都冻结）。
 * Boss 存活期间时间轴暂停推进 —— 保证“小怪段 → 小 Boss → 小怪段 → 关底 Boss”的固定节奏。
 */
import { stageById } from './data/stages/index.js';
import { spawnFormation, updatePending } from './enemies.js';

export function initStage(g, stageId) {
  const def = stageById(stageId);
  const st = g.stage;
  st.def = def;
  st.id = stageId || def.id;       // 以请求的关卡号为准（数据缺失时 def 可能回退到第 1 关）
  st.defId = def.id;
  st.t = 0; st.tB = 0; st.elapsed = 0;
  st.idxA = 0; st.idxB = 0;
  st.phase = 'intro';                 // intro → play → warn → boss → (play) → clear
  st.introT = g.stageIntroTime == null ? 2.6 : g.stageIntroTime;
  st.warnT = 0; st.warnKind = ''; st.warnId = '';
  st.midDone = false; st.bossDone = false; st.cleared = false; st.bossPending = false;
  st.spawnCount = 0; st.pending.length = 0;
  st.splitA.length = 0; st.splitB.length = 0;
  for (let i = 0; i < def.events.length; i++) {
    const ev = def.events[i];
    if (ev.after === 'mid') st.splitB.push(ev);
    else st.splitA.push(ev);
  }
  g.art.initBackground(def.theme, def.id * 7919);
  return st;
}

export function updateStage(g, dt) {
  const st = g.stage;
  if (!st.def) return;

  if (st.phase === 'intro') {
    st.introT -= dt;
    if (st.introT <= 0) { st.phase = 'play'; g.deps.onStageStart(g); }
    return;
  }

  if (st.phase === 'warn') {
    st.warnT -= dt;
    g.fx.warn = Math.max(g.fx.warn, st.warnT);
    if (st.warnT <= 0) {
      st.phase = 'boss';
      g.deps.spawnBoss(g, st.warnId, st.warnKind);
    }
    return;
  }

  if (st.phase === 'boss' || st.phase === 'clear') return;   // 时间轴冻结

  /* ---- phase === 'play' ---- */
  st.t += dt; st.elapsed += dt;
  if (st.midDone) st.tB += dt;

  const A = st.splitA;
  while (st.idxA < A.length && A[st.idxA].t <= st.t) { handleEvent(g, A[st.idxA]); st.idxA++; }
  const B = st.splitB;
  if (st.midDone) {
    while (st.idxB < B.length && B[st.idxB].t <= st.tB) { handleEvent(g, B[st.idxB]); st.idxB++; }
  }

  updatePending(g);

  // 通关判定：所有事件跑完 + 场上无敌人 + 无 Boss + 无待出场
  const allDone = st.idxA >= A.length && (!st.splitB.length || (st.midDone && st.idxB >= B.length));
  if (allDone && st.pending.length === 0 && g.enemies.length === 0 && !g.boss && !st.bossPending) {
    st.phase = 'clear';
    g.deps.onStageClear(g);
  } else if (st.t > st.def.duration + 30 && g.enemies.length === 0) {
    // 兜底：超时且清场（避免异常数据卡关）
    st.phase = 'clear';
    g.deps.onStageClear(g);
  }
}

function handleEvent(g, ev) {
  const st = g.stage;
  if (ev.e) {
    st.spawnCount += spawnFormation(g, ev);
    return;
  }
  if (ev.midboss) {
    st.phase = 'warn';
    st.warnT = ev.warning || 2.2;
    st.warnKind = 'mid';
    st.warnId = ev.midboss;
    st.bossPending = true;
    g.fx.warn = st.warnT;
    g.stats.warns++;
    if (g.audio) g.audio.play('warning', 0.9);
    return;
  }
  if (ev.boss) {
    st.phase = 'warn';
    st.warnT = ev.warning || 2.6;
    st.warnKind = 'boss';
    st.warnId = ev.boss;
    st.bossPending = true;
    g.fx.warn = st.warnT;
    g.stats.warns++;
    if (g.audio) g.audio.play('warning', 1);
    return;
  }
  if (ev.label) g.deps.banner(g, ev.label, ev.life || 2);
}

/** Boss 被击破（bosses.js 调用）→ 恢复时间轴或结算过关 */
export function onBossDefeated(g, kind) {
  const st = g.stage;
  st.bossPending = false;
  st.phase = 'play';
  if (kind === 'mid') {
    st.midDone = true;
    st.tB = 0; st.idxB = 0;
    g.deps.banner(g, 'WARNING CLEAR', 1.6);
  } else {
    st.bossDone = true;
    st.phase = 'clear';
    g.deps.onStageClear(g);
  }
}

/** 关卡进度（HUD 进度条）：时间轴推进比例，Boss 战时锁在 0.96 */
export function stageProgress(g) {
  const st = g.stage;
  if (!st.def) return 0;
  if (st.phase === 'clear') return 1;
  if (st.phase === 'boss' || st.phase === 'warn') return 0.96;
  const total = st.def.duration;
  return Math.max(0, Math.min(0.95, st.elapsed / total));
}

export function stageState(g) { return g.stage.phase; }
