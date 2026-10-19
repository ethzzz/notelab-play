/**
 * 升级三选一 + 局外强化定义
 */
import { WEAPONS, WEAPON_IDS, MAX_WEAPONS } from './data/weapons-data.js';
import { PASSIVES, PASSIVE_IDS, MAX_PASSIVES } from './data/passives-data.js';

/* ================= 局内：三选一 ================= */

function pushWeaponCards(g, pool) {
  const slotsFree = g.weapons.length < MAX_WEAPONS;
  // 已进化超武的"基础武器"不再进入抽取池（否则会重复拿到魔杖/飞刀/大蒜）
  const evolvedBases = new Set();
  for (const w of g.weapons) {
    const d = WEAPONS[w.id];
    if (d && d.evolved && d.from) evolvedBases.add(d.from);
  }
  for (const id of WEAPON_IDS) {
    const def = WEAPONS[id];
    if (evolvedBases.has(id)) continue;
    const owned = g.weapons.find(w => w.id === id);
    if (owned) {
      if (owned.level >= def.maxLevel) continue;               // 满级不再出现
      const next = def.levels[owned.level + 1];
      pool.push({
        type: 'weapon', id, kind: 'up', weight: 1.0,
        icon: def.icon, name: def.name, cls: 'w-weapon',
        lv: 'Lv.' + owned.level + ' → Lv.' + (owned.level + 1),
        desc: next.text, tag: '武器强化',
      });
    } else if (slotsFree) {
      pool.push({
        type: 'weapon', id, kind: 'new', weight: 1.25,
        icon: def.icon, name: def.name, cls: 'w-weapon',
        lv: '新武器 · Lv.1', desc: def.desc, tag: '获得武器',
      });
    }
  }
}

function pushPassiveCards(g, pool) {
  const slotsFree = Object.keys(g.passives).length < MAX_PASSIVES;
  for (const id of PASSIVE_IDS) {
    const def = PASSIVES[id];
    const lv = g.passives[id] || 0;
    if (lv >= def.maxLevel) continue;
    const next = def.levels[lv + 1];
    pool.push({
      type: 'passive', id, kind: lv ? 'up' : 'new', weight: lv ? 0.95 : 1.05,
      icon: def.icon, name: def.name, cls: 'w-passive',
      lv: lv ? 'Lv.' + lv + ' → Lv.' + (lv + 1) : '新被动 · Lv.1',
      desc: next.text + '（' + def.desc + '）', tag: lv ? '被动强化' : '获得被动',
    });
  }
}

/** 随机生成 n 张不重复的卡片；池子空了给金币/回血兜底 */
export function rollChoices(g, n = 3) {
  const pool = [];
  pushWeaponCards(g, pool);
  pushPassiveCards(g, pool);
  const out = [];
  while (out.length < n && pool.length) {
    let total = 0;
    for (const c of pool) total += c.weight;
    let r = Math.random() * total, idx = 0;
    for (let i = 0; i < pool.length; i++) { r -= pool[i].weight; if (r <= 0) { idx = i; break; } }
    out.push(pool.splice(idx, 1)[0]);
  }
  // 6 武器 + 6 被动全满 → 金币卡
  while (out.length < n) {
    out.push({
      type: 'coin', amount: 35 + g.level * 3, weight: 0,
      icon: '🪙', name: '一袋金币', cls: 'w-coin', lv: '奖励',
      desc: '立刻获得 ' + (35 + g.level * 3) + ' 金币（结算时计入存档）', tag: '金币',
    });
  }
  return out;
}

/** 应用一张卡片 */
export function applyChoice(g, c) {
  const p = g.player;
  if (c.type === 'weapon') {
    const owned = g.weapons.find(w => w.id === c.id);
    if (owned) owned.level = Math.min(WEAPONS[c.id].maxLevel, owned.level + 1);
    else g.weapons.push({ id: c.id, level: 1, cd: 0.25, alt: 0 });
    onWeaponChanged(g, c.id);
  } else if (c.type === 'passive') {
    const lv = (g.passives[c.id] || 0) + 1;
    g.passives[c.id] = Math.min(PASSIVES[c.id].maxLevel, lv);
    recompute(g);
    // recomputeStats 已按比例放大当前血量（上限提升即等比回血），此处只做安全钳制
    p.hp = Math.min(p.maxHp, p.hp);
  } else if (c.type === 'coin') {
    g.coins += c.amount;
  } else if (c.type === 'heal') {
    p.hp = Math.min(p.maxHp, p.hp + c.amount);
  } else if (c.type === 'evolve') {
    // 由 chest.js 直接改写持有武器，这里只负责刷新属性
    recompute(g);
  }
  if (c.type === 'weapon') recompute(g);
  return c;
}

/* ================= 局外强化（永久，金币购买） ================= */
export const META_UPGRADES = [
  {
    id: 'atk', name: '攻击强化', icon: '⚔️', max: 5,
    desc: '所有武器伤害 +5% / 级',
    costs: [100, 220, 420, 760, 1300],
    text: (l) => '当前 +' + (l * 5) + '% 伤害',
  },
  {
    id: 'hp', name: '生命强化', icon: '❤️', max: 5,
    desc: '生命上限 +10% / 级',
    costs: [80, 180, 340, 620, 1100],
    text: (l) => '当前 +' + (l * 10) + '% 生命',
  },
  {
    id: 'spd', name: '移速强化', icon: '👟', max: 5,
    desc: '移动速度 +3% / 级',
    costs: [60, 140, 280, 520, 950],
    text: (l) => '当前 +' + (l * 3) + '% 移速',
  },
  {
    id: 'revive', name: '复活仪式', icon: '✨', max: 5,
    desc: '每局死亡时原地复活 1 次，回复 50% + 12.5%/级 生命',
    costs: [200, 400, 700, 1100, 1700],
    text: (l) => (l > 0 ? '复活回复 ' + Math.min(100, 50 + (l - 1) * 12.5) + '% 生命' : '尚未习得'),
  },
];

export function metaCost(def, level) {
  if (level >= def.max) return null;
  return def.costs[level] || 999999;
}

/** 购买一级局外强化，成功返回 true */
export function buyMeta(g, id) {
  const def = META_UPGRADES.find(m => m.id === id);
  if (!def) return false;
  const lv = g.save.meta[id] || 0;
  const cost = metaCost(def, lv);
  if (cost === null || g.save.coins < cost) return false;
  g.save.coins -= cost;
  g.save.meta[id] = lv + 1;
  return true;
}

/* --- 由 weapons.js 注入，避免循环 import --- */
let recompute = () => {};
let onWeaponChanged = () => {};
export function bindUpgradeHooks(h) {
  recompute = h.recompute || recompute;
  onWeaponChanged = h.onWeaponChanged || onWeaponChanged;
}
