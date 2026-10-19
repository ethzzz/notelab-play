/**
 * 宝箱与武器进化
 * 开箱流程：优先检查进化条件（满级武器 + 对应满级被动）→ 否则随机普通奖励（金币/回血/随机升级）
 */
import { EVOLUTIONS, findEvolution } from './data/evolutions-data.js';
import { WEAPONS } from './data/weapons-data.js';
import { PASSIVES } from './data/passives-data.js';
import { evolveWeapon } from './weapons.js';
import { bake } from './art/bake.js';
import { getGlow } from './enemies.js';
import { pushScreenFx } from './art/screenfx.js';
import './art/fx.js';
import { playSfx } from './audio.js';

/** 生成开箱结果（不立即生效，玩家点"好的"后由 applyChestReward 应用） */
export function openChest(g, chest) {
  const formula = findEvolution(g, EVOLUTIONS);
  if (formula) {
    const rw = WEAPONS[formula.result];
    return {
      icon: '🌟', title: '武器进化！', evolve: true, pix: formula.result, evoName: rw.name,
      desc: '<b style="color:#ffd54f">' + rw.name + '</b><br>' + formula.desc +
        '<br><span style="color:#9fb0c4;font-size:11px">伤害与范围大幅强化，替换原武器</span>',
      reward: { type: 'evolve', formula },
    };
  }
  // 普通奖励
  const boss = chest.from === 'boss';
  const r = Math.random();
  if (r < 0.44) {
    const amount = boss ? 120 : chest.from === 'elite' ? 55 : 28;
    return { icon: '🪙', title: '金币宝箱', pix: 'coin', desc: '获得 <b style="color:#ffd54f">' + amount + '</b> 枚金币',
      reward: { type: 'coin', amount } };
  }
  if (r < 0.72 || g.player.hp >= g.player.maxHp) {
    const up = pickRandomUpgrade(g);
    if (up) {
      return { icon: up.icon, title: '随机强化', pix: up.id, desc: '<b>' + up.name + '</b> ' + up.lv + '<br>' + up.desc,
        reward: { type: 'upgrade', id: up.id, ptype: up.ptype } };
    }
    const amount = boss ? 120 : 50;
    return { icon: '🪙', title: '金币宝箱', pix: 'coin', desc: '获得 <b style="color:#ffd54f">' + amount + '</b> 枚金币',
      reward: { type: 'coin', amount } };
  }
  const pct = boss ? 0.6 : 0.35;
  return { icon: '🍗', title: '回复奖励', pix: 'heart', desc: '回复 <b style="color:#69f0ae">' + Math.round(pct * 100) + '%</b> 生命',
    reward: { type: 'heal', pct } };
}

/** 随机挑一个未满级的已拥有武器/被动做免费升级 */
function pickRandomUpgrade(g) {
  const cand = [];
  for (const w of g.weapons) {
    const d = WEAPONS[w.id];
    if (!d || w.level >= d.maxLevel) continue;
    const next = d.levels[w.level + 1];
    cand.push({ id: w.id, ptype: 'weapon', icon: d.icon, name: d.name, lv: 'Lv.' + w.level + ' → Lv.' + (w.level + 1), desc: next.text });
  }
  for (const id in g.passives) {
    const d = PASSIVES[id], lv = g.passives[id];
    if (!d || lv >= d.maxLevel) continue;
    const next = d.levels[lv + 1];
    cand.push({ id, ptype: 'passive', icon: d.icon, name: d.name, lv: 'Lv.' + lv + ' → Lv.' + (lv + 1), desc: next.text });
  }
  if (!cand.length) return null;
  return cand[(Math.random() * cand.length) | 0];
}

/** 玩家确认后应用奖励 */
export function applyChestReward(g, info) {
  const r = info && info.reward;
  if (!r) return;
  const p = g.player;
  if (r.type === 'coin') {
    g.coins += r.amount;
  } else if (r.type === 'heal') {
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * r.pct);
  } else if (r.type === 'upgrade') {
    if (r.ptype === 'weapon') {
      const w = g.weapons.find(x => x.id === r.id);
      if (w) w.level = Math.min(WEAPONS[r.id].maxLevel, w.level + 1);
    } else {
      g.passives[r.id] = Math.min(PASSIVES[r.id].maxLevel, (g.passives[r.id] || 0) + 1);
      g.deps.recompute && g.deps.recompute(g);
      p.hp = Math.min(p.maxHp, p.hp);                          // 上限提升后钳制，避免出现 140/120
    }
  } else if (r.type === 'evolve') {
    const f = r.formula;
    const w = evolveWeapon(g, f.base, f.result);
    if (w) {
      playSfx('evolve');
      g.evolves.push(WEAPONS[f.result].name);
      g.banner = { text: '🌟 ' + WEAPONS[f.result].name + ' 觉醒！', life: 2.6 };
      pushScreenFx(g, 'evolve');
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * 6.283;
        g.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
          life: 0.75, t: 0.75, r: 4.5, color: '#ffd54f' });
      }
    }
  }
  g.deps.recompute && g.deps.recompute(g);
}

/** 地面宝箱绘制（像素精灵 + 金光脉动） */
export function drawChests(ctx, g) {
  for (const c of g.chests) {
    const bob = Math.sin(c.bob * 3) * 3;
    const gold = c.from === 'boss';
    const spr = bake(gold ? 'chestBoss' : 'chest', 'idle', 0);
    const w = 34, h = w * spr.h / spr.w;
    const y = c.y + bob;
    ctx.globalAlpha = 0.42 + Math.sin(g.t * 4 + c.bob) * 0.16;
    ctx.drawImage(getGlow(gold ? '#ff5252' : '#ffd54f'), c.x - 30, y - 30, 60, 60);
    ctx.globalAlpha = 1;
    ctx.drawImage(spr.c, c.x - w / 2, y - h / 2, w, h);
  }
}
