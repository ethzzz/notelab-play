/**
 * 武器数值表（纯数据模块）
 * ------------------------------------------------------------------
 * levels[1..maxLevel] 每级都是一份"完整属性快照"，text 为相对上一级的提升说明。
 * 通用字段：
 *   dmg    单次命中伤害        cd     冷却秒（光环/轨道类为触发间隔）
 *   count  一次发射数量        area   范围倍率
 *   speed  弹速 px/s           pierce 穿透敌人数
 *   radius 光环/轨道半径 px    tick   持续伤害间隔 s
 *   dur    轨道体存活 s        grav   抛物线重力 px/s^2
 *   kb     击退力度            ospeed 轨道角速度 rad/s
 * kind: shot(锁定弹道) | aimed(方向弹道) | sweep(横扫) | aura(光环) | arc(抛物) | orbit(环绕)
 *       nova(扩张电环) | boom(回旋镖折返)
 * nova 专用：radius 最大半径 / expand 扩张耗时 s / slow 麻痹减速 s / rings 一次放出环数 /
 *            chain 链电跳数 / chainDmg 链电伤害系数 / chainRange 链电跳跃距离
 * boom 专用：dist 飞出距离 / tick 同一敌人再次被切的间隔 s / turns 折返点数量 / count 同掷数量 /
 *            life 单枚存活上限 s / rMul 体积倍率（进化用，独立于 area 的距离缩放）
 */
export const WEAPONS = {
  /* ---------------- 魔杖：自动朝最近敌人发射 ---------------- */
  wand: {
    id: 'wand', name: '魔杖', icon: '🪄', kind: 'shot', color: '#b388ff', shape: 'orb',
    desc: '自动锁定最近的敌人发射魔法弹',
    maxLevel: 8,
    levels: [null,
      { dmg: 12, cd: 0.95, count: 1, speed: 380, pierce: 0, area: 1.00, kb: 40, text: '初始等级' },
      { dmg: 16, cd: 0.95, count: 1, speed: 380, pierce: 0, area: 1.00, kb: 40, text: '伤害 +4' },
      { dmg: 14, cd: 1.00, count: 2, speed: 380, pierce: 0, area: 1.00, kb: 40, text: '弹道 +1，冷却 -0.10s' },
      { dmg: 19, cd: 1.00, count: 2, speed: 380, pierce: 0, area: 1.05, kb: 50, text: '伤害 +5' },
      { dmg: 19, cd: 0.92, count: 3, speed: 390, pierce: 0, area: 1.05, kb: 50, text: '弹道 +1，冷却 -0.08s' },
      { dmg: 25, cd: 0.92, count: 3, speed: 400, pierce: 1, area: 1.10, kb: 60, text: '伤害 +6，穿透 +1' },
      { dmg: 25, cd: 0.82, count: 3, speed: 410, pierce: 1, area: 1.15, kb: 60, text: '冷却 -0.10s' },
      { dmg: 34, cd: 0.70, count: 4, speed: 430, pierce: 2, area: 1.20, kb: 70, text: '伤害 +9，弹道 +1，穿透 +1' },
    ],
  },

  /* ---------------- 鞭子：朝移动方向水平横扫（左右交替） ---------------- */
  whip: {
    id: 'whip', name: '鞭子', icon: '〰️', kind: 'sweep', color: '#ff8a65', shape: 'arc',
    desc: '朝面朝方向水平横扫，左右交替抽击',
    maxLevel: 8,
    levels: [null,
      { dmg: 13, cd: 1.40, count: 1, area: 1.00, kb: 90, pierce: 99, text: '初始等级' },
      { dmg: 18, cd: 1.40, count: 1, area: 1.00, kb: 90, pierce: 99, text: '伤害 +5' },
      { dmg: 18, cd: 1.30, count: 2, area: 1.05, kb: 100, pierce: 99, text: '同时抽击左右两侧' },
      { dmg: 24, cd: 1.30, count: 2, area: 1.15, kb: 100, pierce: 99, text: '伤害 +6，范围 +15%' },
      { dmg: 24, cd: 1.15, count: 2, area: 1.15, kb: 110, pierce: 99, text: '冷却 -0.15s' },
      { dmg: 31, cd: 1.15, count: 3, area: 1.25, kb: 110, pierce: 99, text: '抽击次数 +1，范围 +10%' },
      { dmg: 31, cd: 1.00, count: 3, area: 1.35, kb: 120, pierce: 99, text: '冷却 -0.15s，范围 +10%' },
      { dmg: 42, cd: 0.88, count: 4, area: 1.45, kb: 130, pierce: 99, text: '伤害 +11，抽击 +1，范围 +10%' },
    ],
  },

  /* ---------------- 飞刀：朝面朝方向快速射出、穿透 ---------------- */
  knife: {
    id: 'knife', name: '飞刀', icon: '🔪', kind: 'aimed', color: '#e0f7fa', shape: 'blade',
    desc: '朝面朝方向高速掷出飞刀，可穿透敌人',
    maxLevel: 8,
    levels: [null,
      { dmg: 9, cd: 0.80, count: 1, speed: 640, pierce: 1, area: 1.00, kb: 20, text: '初始等级' },
      { dmg: 9, cd: 0.72, count: 2, speed: 640, pierce: 1, area: 1.00, kb: 20, text: '飞刀 +1' },
      { dmg: 12, cd: 0.72, count: 2, speed: 660, pierce: 1, area: 1.00, kb: 25, text: '伤害 +3' },
      { dmg: 12, cd: 0.64, count: 3, speed: 660, pierce: 1, area: 1.05, kb: 25, text: '飞刀 +1，冷却 -0.08s' },
      { dmg: 16, cd: 0.64, count: 3, speed: 680, pierce: 2, area: 1.05, kb: 30, text: '伤害 +4，穿透 +1' },
      { dmg: 16, cd: 0.56, count: 4, speed: 700, pierce: 2, area: 1.10, kb: 30, text: '飞刀 +1，冷却 -0.08s' },
      { dmg: 21, cd: 0.56, count: 4, speed: 720, pierce: 3, area: 1.10, kb: 35, text: '伤害 +5，穿透 +1' },
      { dmg: 26, cd: 0.46, count: 5, speed: 760, pierce: 4, area: 1.15, kb: 40, text: '飞刀 +1，伤害 +5，穿透 +1' },
    ],
  },

  /* ---------------- 大蒜：环绕自身的持续伤害光环 ---------------- */
  garlic: {
    id: 'garlic', name: '大蒜', icon: '🧄', kind: 'aura', color: '#c5e1a5', shape: 'aura',
    desc: '散发恶臭光环，持续伤害贴近的敌人',
    maxLevel: 8,
    levels: [null,
      { dmg: 5, cd: 0.55, radius: 72, area: 1.00, kb: 26, pierce: 99, text: '初始等级' },
      { dmg: 5, cd: 0.55, radius: 84, area: 1.00, kb: 26, pierce: 99, text: '光环半径 +12' },
      { dmg: 7, cd: 0.55, radius: 84, area: 1.05, kb: 30, pierce: 99, text: '伤害 +2' },
      { dmg: 7, cd: 0.48, radius: 96, area: 1.05, kb: 30, pierce: 99, text: '半径 +12，触发更频繁' },
      { dmg: 9, cd: 0.48, radius: 96, area: 1.10, kb: 34, pierce: 99, text: '伤害 +2' },
      { dmg: 9, cd: 0.48, radius: 110, area: 1.10, kb: 34, pierce: 99, text: '光环半径 +14' },
      { dmg: 12, cd: 0.42, radius: 110, area: 1.18, kb: 40, pierce: 99, text: '伤害 +3，触发更频繁' },
      { dmg: 16, cd: 0.36, radius: 128, area: 1.25, kb: 46, pierce: 99, text: '伤害 +4，半径 +18，触发更频繁' },
    ],
  },

  /* ---------------- 飞斧：向上抛物线投掷、穿透 ---------------- */
  axe: {
    id: 'axe', name: '飞斧', icon: '🪓', kind: 'arc', color: '#ffcc80', shape: 'axe',
    desc: '向上抛出旋转飞斧，落下过程穿透大量敌人',
    maxLevel: 8,
    levels: [null,
      { dmg: 20, cd: 1.90, count: 1, speed: 400, grav: 430, pierce: 3, area: 1.00, kb: 30, text: '初始等级' },
      { dmg: 20, cd: 1.90, count: 2, speed: 410, grav: 430, pierce: 3, area: 1.00, kb: 30, text: '飞斧 +1' },
      { dmg: 26, cd: 1.80, count: 2, speed: 420, grav: 430, pierce: 4, area: 1.05, kb: 35, text: '伤害 +6' },
      { dmg: 26, cd: 1.70, count: 3, speed: 430, grav: 440, pierce: 4, area: 1.05, kb: 35, text: '飞斧 +1，冷却 -0.10s' },
      { dmg: 34, cd: 1.70, count: 3, speed: 440, grav: 440, pierce: 6, area: 1.10, kb: 40, text: '伤害 +8，穿透 +2' },
      { dmg: 34, cd: 1.55, count: 4, speed: 450, grav: 450, pierce: 6, area: 1.10, kb: 40, text: '飞斧 +1，冷却 -0.15s' },
      { dmg: 44, cd: 1.45, count: 4, speed: 460, grav: 450, pierce: 9, area: 1.18, kb: 45, text: '伤害 +10，穿透 +3' },
      { dmg: 58, cd: 1.30, count: 5, speed: 480, grav: 460, pierce: 12, area: 1.25, kb: 50, text: '伤害 +14，飞斧 +1，穿透 +3' },
    ],
  },

  /* ---------------- 圣经：绕身体旋转的碰撞体 ---------------- */
  bible: {
    id: 'bible', name: '圣经', icon: '📖', kind: 'orbit', color: '#82b1ff', shape: 'book',
    desc: '召唤环绕自身旋转的圣典，持续撞击敌人',
    maxLevel: 8,
    levels: [null,
      { dmg: 11, cd: 3.20, count: 1, radius: 58, dur: 2.4, tick: 0.55, ospeed: 2.4, area: 1.00, kb: 60, pierce: 99, orbR: 20, text: '初始等级' },
      { dmg: 11, cd: 3.00, count: 2, radius: 58, dur: 2.4, tick: 0.55, ospeed: 2.4, area: 1.00, kb: 60, pierce: 99, orbR: 20, text: '圣典 +1' },
      { dmg: 14, cd: 3.00, count: 2, radius: 64, dur: 2.6, tick: 0.55, ospeed: 2.5, area: 1.05, kb: 60, pierce: 99, orbR: 20, text: '伤害 +3，半径 +6' },
      { dmg: 14, cd: 2.70, count: 2, radius: 64, dur: 3.2, tick: 0.52, ospeed: 2.5, area: 1.05, kb: 65, pierce: 99, orbR: 20, text: '持续时间 +0.6s，冷却 -0.3s' },
      { dmg: 18, cd: 2.70, count: 3, radius: 64, dur: 3.2, tick: 0.52, ospeed: 2.6, area: 1.10, kb: 65, pierce: 99, orbR: 21, text: '圣典 +1，伤害 +4' },
      { dmg: 18, cd: 2.50, count: 3, radius: 70, dur: 3.4, tick: 0.50, ospeed: 2.6, area: 1.10, kb: 70, pierce: 99, orbR: 21, text: '半径 +6，冷却 -0.2s' },
      { dmg: 23, cd: 2.30, count: 4, radius: 70, dur: 3.6, tick: 0.48, ospeed: 2.7, area: 1.16, kb: 70, pierce: 99, orbR: 22, text: '圣典 +1，伤害 +5' },
      { dmg: 29, cd: 2.00, count: 4, radius: 76, dur: 4.2, tick: 0.42, ospeed: 2.9, area: 1.22, kb: 80, pierce: 99, orbR: 22, text: '伤害 +6，半径 +6，持续 +0.6s' },
    ],
  },

  /* ---------------- 雷电环：以自身为中心周期性扩张的电环（触碰伤害 + 短麻痹） ---------------- */
  nova: {
    id: 'nova', name: '雷电环', icon: '🌩️', kind: 'nova', color: '#6ee7ff', shape: 'nova',
    desc: '周期性放出扩张电环，环触敌人造成伤害并短暂麻痹减速',
    maxLevel: 8,
    levels: [null,
      { dmg: 13, cd: 3.50, radius: 150, expand: 0.38, slow: 0.60, rings: 1, area: 1.00, kb: 34, pierce: 99, text: '初始等级' },
      { dmg: 17, cd: 3.35, radius: 158, expand: 0.38, slow: 0.60, rings: 1, area: 1.00, kb: 36, pierce: 99, text: '伤害 +4' },
      { dmg: 17, cd: 3.10, radius: 172, expand: 0.36, slow: 0.65, rings: 1, area: 1.03, kb: 38, pierce: 99, text: '冷却 -0.25s，半径 +14' },
      { dmg: 22, cd: 3.00, radius: 180, expand: 0.36, slow: 0.70, rings: 1, area: 1.05, kb: 40, pierce: 99, text: '伤害 +5，麻痹 +0.05s' },
      { dmg: 22, cd: 2.80, radius: 192, expand: 0.34, slow: 0.70, rings: 2, area: 1.06, kb: 42, pierce: 99, text: '电环 +1（双重环），半径 +12' },
      { dmg: 27, cd: 2.65, radius: 200, expand: 0.34, slow: 0.75, rings: 2, area: 1.08, kb: 44, pierce: 99, text: '伤害 +5，冷却 -0.15s' },
      { dmg: 27, cd: 2.45, radius: 212, expand: 0.32, slow: 0.80, rings: 2, area: 1.10, kb: 46, pierce: 99, text: '半径 +12，麻痹 +0.05s' },
      { dmg: 32, cd: 2.25, radius: 228, expand: 0.30, slow: 0.85, rings: 3, area: 1.12, kb: 50, pierce: 99, text: '伤害 +5，电环 +1（三重环），冷却 -0.20s' },
    ],
  },

  /* ---------------- 回旋镖：直线飞出减速折返，全程穿透、按 tick 重复伤害 ----------------
   * life 为单枚存活上限（约束同屏镖数 = count × life / cd，避免实体爆炸）
   */
  boomerang: {
    id: 'boomerang', name: '回旋镖', icon: '🪃', kind: 'boom', color: '#ffca28', shape: 'boom',
    desc: '掷出减速折返的回旋镖，全程穿透敌人并按间隔反复切割',
    maxLevel: 8,
    levels: [null,
      { dmg: 9,  cd: 2.20, count: 1, speed: 430, dist: 300, tick: 0.45, turns: 1, life: 3.6, area: 1.00, kb: 26, pierce: 99, text: '初始等级' },
      { dmg: 12, cd: 2.05, count: 1, speed: 445, dist: 315, tick: 0.42, turns: 1, life: 3.6, area: 1.00, kb: 28, pierce: 99, text: '伤害 +3，冷却 -0.15s' },
      { dmg: 12, cd: 1.90, count: 1, speed: 460, dist: 335, tick: 0.40, turns: 2, life: 4.0, area: 1.03, kb: 28, pierce: 99, text: '折返点 +1（多飞一个来回）' },
      { dmg: 16, cd: 1.80, count: 1, speed: 475, dist: 350, tick: 0.38, turns: 2, life: 4.0, area: 1.05, kb: 30, pierce: 99, text: '伤害 +4，切割更频繁' },
      { dmg: 16, cd: 1.65, count: 2, speed: 490, dist: 365, tick: 0.36, turns: 2, life: 4.0, area: 1.06, kb: 30, pierce: 99, text: '回旋镖 +1，冷却 -0.15s' },
      { dmg: 20, cd: 1.55, count: 2, speed: 505, dist: 385, tick: 0.34, turns: 2, life: 4.2, area: 1.08, kb: 32, pierce: 99, text: '伤害 +4，冷却 -0.10s' },
      { dmg: 20, cd: 1.42, count: 2, speed: 525, dist: 400, tick: 0.30, turns: 3, life: 4.4, area: 1.10, kb: 34, pierce: 99, text: '折返点 +1，切割更频繁' },
      { dmg: 25, cd: 1.30, count: 2, speed: 545, dist: 425, tick: 0.28, turns: 3, life: 4.6, area: 1.14, kb: 36, pierce: 99, text: '伤害 +5，回旋镖 +1，体积 +4%' },
    ],
  },
  /* ============================================================
   * 进化超武（evolved:true，不进入三选一抽取池，只能由宝箱进化获得）
   * ============================================================ */
  holywand: {
    id: 'holywand', name: '圣魔杖', icon: '🌟', kind: 'shot', color: '#ffd54f', shape: 'orb',
    evolved: true, from: 'wand', desc: '魔杖的进化形态：双发圣光弹，无限穿透',
    maxLevel: 1,
    levels: [null,
      { dmg: 58, cd: 0.44, count: 4, multi: 2, speed: 540, pierce: 99, area: 1.30, kb: 70, life: 1.8, text: '超武形态' },
    ],
  },
  thousandEdge: {
    id: 'thousandEdge', name: '千刃', icon: '⚔️', kind: 'aimed', color: '#fff176', shape: 'blade',
    evolved: true, from: 'knife', desc: '飞刀的进化形态：刃光扇面倾泻而出',
    maxLevel: 1,
    levels: [null,
      { dmg: 30, cd: 0.34, count: 8, spread: 0.15, speed: 840, pierce: 4, area: 1.20, kb: 40, life: 1.2, text: '超武形态' },
    ],
  },
  corruptAura: {
    id: 'corruptAura', name: '腐化领域', icon: '☣️', kind: 'aura', color: '#c0ca33', shape: 'aura',
    evolved: true, from: 'garlic', desc: '大蒜的进化形态：吞噬一切的腐化光环',
    maxLevel: 1,
    levels: [null,
      { dmg: 32, cd: 0.26, radius: 188, area: 1.30, kb: 120, pierce: 99, text: '超武形态' },
    ],
  },
  thunderWrath: {
    id: 'thunderWrath', name: '雷霆之怒', icon: '⚡', kind: 'nova', color: '#b388ff', shape: 'nova',
    evolved: true, from: 'nova', desc: '雷电环的进化形态：巨型电环后接三道链式闪电跳跃',
    maxLevel: 1,
    levels: [null,
      { dmg: 44, cd: 1.95, radius: 300, expand: 0.34, slow: 1.00, rings: 2, area: 1.30, kb: 90, pierce: 99,
        chain: 3, chainDmg: 0.60, chainRange: 260, text: '超武形态' },
    ],
  },
  bladeFan: {
    id: 'bladeFan', name: '刃扇', icon: '🌪️', kind: 'boom', color: '#fff176', shape: 'boom',
    evolved: true, from: 'boomerang', desc: '回旋镖的进化形态：三向同掷的巨大刃扇，折返更凶',
    maxLevel: 1,
    levels: [null,
      { dmg: 30, cd: 1.55, count: 3, spread: 0.44, speed: 600, dist: 470, tick: 0.26, turns: 3, life: 4.4, rMul: 1.55, area: 1.25, kb: 60, pierce: 99, text: '超武形态' },
    ],
  },

};

/** 普通（可抽取）武器 id 列表；进化武器带 evolved:true 不进入抽取池 */
export const WEAPON_IDS = Object.keys(WEAPONS).filter(k => !WEAPONS[k].evolved);
export const MAX_WEAPONS = 6;

/** 取某武器某级的属性快照（自动夹取等级范围） */
export function weaponStats(id, level) {
  const w = WEAPONS[id];
  if (!w) return null;
  const lv = Math.max(1, Math.min(level, w.maxLevel));
  return w.levels[lv] || w.levels[1];
}
