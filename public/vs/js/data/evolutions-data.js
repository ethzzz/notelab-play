/**
 * 武器进化公式表（5 条）
 * 规则：满级武器(baseLevel) + 对应满级被动(passiveLevel) + 开宝箱 → 进化为超武
 * 其余组合开宝箱只给普通奖励（金币 / 回血 / 随机升级）
 */
export const EVOLUTIONS = [
  {
    result: 'holywand', base: 'wand', baseLevel: 8,
    passive: 'proj', passiveLevel: 5,
    name: '圣魔杖', icon: '🌟',
    desc: '魔杖 + 破空晶片 Lv5 → 双发圣光弹，无限穿透、射速大幅提升',
  },
  {
    result: 'thousandEdge', base: 'knife', baseLevel: 8,
    passive: 'might', passiveLevel: 5,
    name: '千刃', icon: '⚔️',
    desc: '飞刀 + 空洞之心 Lv5 → 一次掷出 8 把刃光扇，刀刀穿甲',
  },
  {
    result: 'corruptAura', base: 'garlic', baseLevel: 8,
    passive: 'area', passiveLevel: 5,
    name: '腐化领域', icon: '☣️',
    desc: '大蒜 + 扩张护符 Lv5 → 巨大腐化光环，高频高额持续伤害并强力击退',
  },
  {
    result: 'thunderWrath', base: 'nova', baseLevel: 8,
    passive: 'might', passiveLevel: 5,
    name: '雷霆之怒', icon: '⚡',
    desc: '雷电环 + 空洞之心 Lv5 → 巨型双重电环，环后接 3 道链式闪电跳跃',
  },
  {
    result: 'bladeFan', base: 'boomerang', baseLevel: 8,
    passive: 'area', passiveLevel: 5,
    name: '刃扇', icon: '🌪️',
    desc: '回旋镖 + 扩张护符 Lv5 → 三向同掷的巨大刃扇，折返更多、切割更密',
  },
];

/** 查找当前满足条件的进化公式（按表顺序取第一个） */
export function findEvolution(g, EVOS) {
  const list = EVOS || EVOLUTIONS;
  for (const f of list) {
    if (g.weapons.some(w => w.id === f.result)) continue;            // 已进化过
    const w = g.weapons.find(x => x.id === f.base);
    if (!w || w.level < f.baseLevel) continue;                       // 武器未满级
    if ((g.passives[f.passive] || 0) < f.passiveLevel) continue;      // 被动未满级
    return f;
  }
  return null;
}
