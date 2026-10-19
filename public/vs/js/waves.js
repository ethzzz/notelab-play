/**
 * 波次时间轴驱动：读取 waves-data 的分钟脚本，按每秒生成数量刷怪 + 定点精英/BOSS/成群事件
 * 第三轮：并入 WAVES_EXTRA（新敌人轨道，纯追加）+ 难度密度倍率 g.diff.density
 */
import { EVENTS, RUN_DURATION, waveAt, extraAt } from './data/waves-data.js';
import { hpScale } from './data/waves-data.js';
import { spawnEnemy } from './enemies.js';
import { playSfx } from './audio.js';
import { pushScreenFx } from './art/screenfx.js';

export function initWaves(g) {
  g.wave = { acc: 0, eventIndex: 0 };
}

export function updateWaves(g, dt) {
  const w = g.wave;
  const seg = waveAt(g.t);
  // 当前段的血量系数（波次段系数 × 全局时间成长）
  const hpMul = (seg.hpMul || 1) * hpScale(g.t);
  g.waveHpMul = hpMul;

  let total = 0;
  const spawns = seg.spawns;
  for (let i = 0; i < spawns.length; i++) total += spawns[i].rate;
  const extraSeg = extraAt(g.t);                       // 第三轮新增敌人轨道（3:00 起）
  const ex = extraSeg ? extraSeg.spawns : null;
  if (ex) for (let i = 0; i < ex.length; i++) total += ex[i].rate;
  const cap = g.enemyCap;
  const density = g.diff ? g.diff.density : 1;         // 难度：刷怪密度倍率

  w.acc += dt * total * density;
  while (w.acc >= 1) {
    w.acc -= 1;
    if (g.enemies.length >= cap) break;
    // 按 rate 权重随机选一种敌人（主波次 + 新增轨道合并为同一权重池）
    let r = Math.random() * total, pick = null;
    for (let i = 0; i < spawns.length; i++) { r -= spawns[i].rate; if (r <= 0) { pick = spawns[i]; break; } }
    if (!pick && ex) for (let i = 0; i < ex.length; i++) { r -= ex[i].rate; if (r <= 0) { pick = ex[i]; break; } }
    spawnEnemy(g, (pick || spawns[0]).id, { hpMul });
  }

  // 定点事件（精英 / BOSS / 成群）
  while (w.eventIndex < EVENTS.length && g.t >= EVENTS[w.eventIndex].t) {
    const ev = EVENTS[w.eventIndex++];
    fireEvent(g, ev, hpMul);
  }
}

function fireEvent(g, ev, hpMul) {
  if (ev.type === 'elite') {
    const e = spawnEnemy(g, ev.enemy, { elite: true, pos: nearPlayer(g, 300), hpMul, force: true });
    if (e) g.banner = { text: '⚠ 精英 ' + e.def.name + ' 出现！', life: 2.0 };
  } else if (ev.type === 'boss') {
    const b = spawnEnemy(g, ev.enemy, { boss: true, pos: nearPlayer(g, 430), hpMul: 1, force: true });
    if (b) {
      g.boss = b; g.banner = { text: '☠ BOSS ' + b.def.name + ' 降临！', life: 2.6 }; playSfx('boss');
      pushScreenFx(g, 'boss', {                                        // 登场紫光柱（屏幕坐标）
        x: g.vw / 2 + (b.x - g.cam.x) * g.zoom,
        y: g.vh / 2 + (b.y - g.cam.y) * g.zoom,
      });
    }
  } else if (ev.type === 'swarm') {
    const n = ev.count || 12;
    for (let i = 0; i < n; i++) spawnEnemy(g, ev.enemy, { pos: nearPlayer(g, 330 + Math.random() * 180), hpMul, force: true });
    g.banner = { text: '一大群敌人正在接近！', life: 1.6 };
  }
}

function nearPlayer(g, d) {
  const a = Math.random() * 6.283;
  return { x: g.player.x + Math.cos(a) * d, y: g.player.y + Math.sin(a) * d };
}

export { RUN_DURATION };
