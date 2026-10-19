/**
 * 武器系统：持有列表、冷却驱动、自动开火（6 种行为全部数据驱动）
 *   shot  魔杖   —— 锁定最近敌人发射弹道（支持 multi 双发 / homing）
 *   aimed 飞刀   —— 朝面朝（移动）方向高速射出，穿透
 *   arc   飞斧   —— 向上抛物线投掷，旋转、穿透
 *   sweep 鞭子   —— 面朝方向水平横扫，左右交替
 *   aura  大蒜   —— 常驻光环，按 tick 对范围内敌人持续伤害
 *   orbit 圣经   —— 环绕自身旋转的碰撞体，存在一段时间后重新召唤
 *   nova  雷电环 —— 以玩家为中心扩张的电环，环触伤害 + 短麻痹；进化形态环后接链式闪电
 *   boom  回旋镖 —— 直线飞出、减速折返、回收再掷，全程穿透按 tick 切割
 */
import { WEAPONS, weaponStats, MAX_WEAPONS } from './data/weapons-data.js';
import { PASSIVES } from './data/passives-data.js';
import { nearestEnemies } from './enemies.js';
import { spawnBullet, spawnSweep, spawnOrbit, spawnNova, spawnBoom, ensureAura, clearWeaponEntities, allocParticle } from './projectiles.js';
import { bindUpgradeHooks } from './upgrades.js';

/** 暴击倍率（暴击符被动，固定 1.5×） */
export const CRIT_MUL = 1.5;

/** 获得新武器 / 提升已有武器等级 */
export function addWeapon(g, id) {
  let w = g.weapons.find(x => x.id === id);
  if (w) w.level = Math.min(WEAPONS[id].maxLevel, w.level + 1);
  else { w = { id, level: 1, cd: 0.3, alt: 0 }; g.weapons.push(w); }
  return w;
}

/** 进化：把 baseId 替换为 evoId（保留槽位） */
export function evolveWeapon(g, baseId, evoId) {
  const i = g.weapons.findIndex(x => x.id === baseId);
  if (i < 0) return null;
  clearWeaponEntities(g, baseId);
  const w = { id: evoId, level: 1, cd: 0.2, alt: 0 };
  g.weapons[i] = w;
  return w;
}

/** 由被动等级 + 局外强化推导全局属性 */
export function recomputeStats(g) {
  const s = g.stats;
  let might = 1, cdMul = 1, area = 1, speed = 1, proj = 1, maxHp = 100, regen = 0, magnet = 1, armor = 0;
  let crit = 0, vamp = 0;
  for (const id in g.passives) {
    const lv = g.passives[id], def = PASSIVES[id];
    if (!def || !lv) continue;
    const st = def.levels[lv];
    if (!st) continue;
    might += st.might || 0;
    cdMul *= (1 - (st.cd || 0));
    area += st.area || 0;
    speed += st.move || 0;
    proj += st.proj || 0;
    maxHp += st.hp || 0;
    regen += st.regen || 0;
    magnet += st.magnet || 0;
    armor += st.armor || 0;
    crit += st.crit || 0;
    vamp += st.vamp || 0;
  }
  const m = g.save.meta;
  might += m.atk * 0.05;                  // 局外：攻击 +5%/级
  maxHp *= (1 + m.hp * 0.10);             // 局外：生命 +10%/级
  speed *= (1 + m.spd * 0.03);            // 局外：移速 +3%/级

  const oldMax = g.player ? g.player.maxHp : 0;
  const oldHp = g.player ? g.player.hp : 0;
  s.might = might; s.cdMul = Math.max(0.3, cdMul); s.area = area; s.speed = speed;
  s.projSpeed = proj; s.magnet = magnet; s.armor = Math.min(0.5, armor);
  s.maxHp = Math.round(maxHp); s.regen = regen;
  s.crit = Math.min(1, crit); s.critMul = CRIT_MUL; s.vamp = Math.min(0.6, vamp);
  if (g.player) {
    g.player.maxHp = s.maxHp;
    // 上限提升时按比例保留血量，且不低于原血量
    g.player.hp = Math.min(s.maxHp, Math.max(oldHp, oldMax > 0 ? oldHp / oldMax * s.maxHp : s.maxHp));
    g.player.regen = s.regen;
  }
  return s;
}

export function updateWeapons(g, dt) {
  for (const w of g.weapons) {
    w.cd -= dt;
    if (w.cd > 0) continue;
    const def = WEAPONS[w.id];
    if (!def) { w.cd = 1; continue; }
    const st = weaponStats(w.id, w.level);
    if (!st) { w.cd = 1; continue; }
    const over = fire(g, w, def, st);
    w.cd = over != null ? over : st.cd * g.stats.cdMul;
  }
}

/** 开火；返回下次冷却（null 表示使用 st.cd * 冷却缩减） */
function fire(g, w, def, st) {
  const p = g.player;
  const area = g.stats.area * (st.area || 1);
  const ps = g.stats.projSpeed;

  switch (def.kind) {
    /* ---- 魔杖 / 圣魔杖：锁定最近敌人 ---- */
    case 'shot': {
      const n = st.count || 1;
      const targets = nearestEnemies(g, p.x, p.y, n, def.range || 620);
      if (!targets.length) return 0.22;                     // 附近无敌人，快速重试
      const multi = st.multi || 1;
      for (let i = 0; i < n; i++) {
        const tg = targets[i % targets.length];
        const base = Math.atan2(tg.y - p.y, tg.x - p.x);
        for (let m = 0; m < multi; m++) {
          const a = base + (i - (n - 1) / 2) * 0.10 + (m - (multi - 1) / 2) * 0.07
            + (Math.random() - 0.5) * 0.035;
          const sp = (st.speed || 380) * ps;
          spawnBullet(g, {
            x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            r: 6.5 * Math.sqrt(area), dmg: st.dmg, pierce: st.pierce || 0,
            color: def.color, shape: def.shape || 'orb', life: st.life || 1.5,
            kb: st.kb || 0, homing: st.homing || 0, trail: true, evo: !!def.evolved,
          });
        }
      }
      return null;
    }

    /* ---- 飞刀 / 千刃：朝面朝方向 ---- */
    case 'aimed': {
      let dx = p.dirX, dy = p.dirY;
      if (!p.moving || (dx === 0 && dy === 0)) { dx = p.face; dy = 0; }
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const n = st.count || 1;
      const baseA = Math.atan2(dy, dx);
      const spread = st.spread != null ? st.spread : 0.085;
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2;
        const a = baseA + off * spread;
        const perp = a + Math.PI / 2;
        const lat = off * 7.5 * area;
        spawnBullet(g, {
          x: p.x + Math.cos(perp) * lat, y: p.y + Math.sin(perp) * lat,
          vx: Math.cos(a) * (st.speed || 640) * ps, vy: Math.sin(a) * (st.speed || 640) * ps,
          r: 5.5 * Math.sqrt(area), dmg: st.dmg, pierce: st.pierce || 0,
          color: def.color, shape: def.shape || 'blade', life: st.life || 1.1,
          kb: st.kb || 0, rot: a, evo: !!def.evolved,
        });
      }
      return null;
    }

    /* ---- 飞斧：抛物线 ---- */
    case 'arc': {
      const n = st.count || 1;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.46 + (Math.random() - 0.5) * 0.12;
        const sp = (st.speed || 400) * (0.9 + Math.random() * 0.2);
        spawnBullet(g, {
          x: p.x, y: p.y, vx: Math.cos(a) * sp * 0.62 + p.dirX * 46, vy: Math.sin(a) * sp,
          r: 9.5 * Math.sqrt(area), dmg: st.dmg, pierce: st.pierce || 0,
          color: def.color, shape: def.shape || 'axe', life: st.life || 2.6,
          grav: st.grav || 430, kb: st.kb || 0, spin: (Math.random() < 0.5 ? -1 : 1) * 11,
          evo: !!def.evolved,
        });
      }
      return null;
    }

    /* ---- 鞭子：左右交替横扫 ---- */
    case 'sweep': {
      const n = st.count || 1;
      const bw = (st.width || 136) * area, bh = (st.height || 56) * area;
      for (let i = 0; i < n; i++) {
        const side = ((w.alt + i) % 2 === 0) ? 1 : -1;
        spawnSweep(g, {
          x: p.x + side * (bw / 2 + 6), y: p.y, w: bw, h: bh, dmg: st.dmg,
          color: def.color, side, life: 0.24, kb: st.kb || 0, evo: !!def.evolved,
        });
      }
      w.alt = (w.alt + 1) % 2;
      return null;
    }

    /* ---- 大蒜：常驻光环 ---- */
    case 'aura': {
      ensureAura(g, w, st, def);
      return 0.5;                                  // 周期性同步参数，伤害由光环自身 tick
    }

    /* ---- 圣经：环绕碰撞体 ---- */
    case 'orbit': {
      const n = st.count || 1;
      for (let i = 0; i < n; i++) {
        spawnOrbit(g, {
          ang: w.alt + i * (Math.PI * 2 / n), radius: (st.radius || 92) * area,
          ospeed: st.ospeed || 2.5, life: st.dur || 2.4, dmg: st.dmg, tick: st.tick || 0.55,
          r: (st.orbR || 15) * Math.sqrt(area), color: def.color, shape: def.shape || 'book',
          kb: st.kb || 0, evo: !!def.evolved,
        });
      }
      w.alt += 1.1;
      return null;
    }

    /* ---- 雷电环 / 雷霆之怒：以玩家为中心放出扩张电环（多重环错峰） ---- */
    case 'nova': {
      const rings = st.rings || 1;
      const rr = (st.radius || 150) * area;
      for (let i = 0; i < rings; i++) {
        spawnNova(g, {
          x: p.x, y: p.y, r0: 13 * Math.sqrt(area), rMax: rr,
          expand: st.expand || 0.36, thick: 15 * Math.sqrt(area),
          dmg: st.dmg, kb: st.kb || 0, slow: st.slow || 0, slowMul: 0.5,
          delay: i * 0.13, color: def.color, evo: !!def.evolved,
          chain: st.chain || 0, chainDmg: st.chainDmg || 0.6, chainRange: (st.chainRange || 260) * Math.sqrt(area),
          wref: w,
        });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283;
        spawnNovaSpark(g, p.x, p.y, a, def.color);
      }
      return null;
    }

    /* ---- 回旋镖 / 刃扇：瞄向最近敌人直线掷出，减速折返后可再掷 ---- */
    case 'boom': {
      const n = st.count || 1;
      const tg = nearestEnemies(g, p.x, p.y, 1, 640)[0];
      let baseA;
      if (tg) baseA = Math.atan2(tg.y - p.y, tg.x - p.x);
      else {
        let dx = p.dirX, dy = p.dirY;
        if (!p.moving || (dx === 0 && dy === 0)) { dx = p.face; dy = 0; }
        baseA = Math.atan2(dy, dx);
      }
      const spread = st.spread != null ? st.spread : 0.17;
      for (let i = 0; i < n; i++) {
        const a = baseA + (i - (n - 1) / 2) * spread;
        spawnBoom(g, {
          x: p.x, y: p.y, ang: a,
          speed: (st.speed || 430) * ps, dist: (st.dist || 300) * Math.sqrt(area),
          tick: st.tick || 0.42, turns: st.turns || 0,
          dmg: st.dmg, r: 11 * Math.sqrt(area) * (st.rMul || 1), kb: st.kb || 0,
          life: st.life || 4,
          color: def.color, evo: !!def.evolved, spin: 12, wref: w,
        });
      }
      return null;
    }

    default: return 1;
  }
}

/** 电环出环火花（走既有粒子对象池，热路径零分配） */
function spawnNovaSpark(g, x, y, ang, color) {
  const sp = 190 + Math.random() * 90;
  allocParticle(g, x + Math.cos(ang) * 12, y + Math.sin(ang) * 12,
    Math.cos(ang) * sp, Math.sin(ang) * sp, 0.3, 2.8, color);
}

/* upgrades.js 通过 hook 调用，避免循环依赖 */
bindUpgradeHooks({ recompute: recomputeStats, onWeaponChanged: () => {} });

export { MAX_WEAPONS };
