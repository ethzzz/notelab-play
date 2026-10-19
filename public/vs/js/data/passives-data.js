/**
 * 被动数值表（8 种，等级 1-5）
 * 每级为"累计加成"快照：might 攻击% / cd 冷却缩减% / move 移速% / area 范围% /
 * proj 弹速% / hp 生命上限 / regen 每秒回复 / magnet 拾取半径% / armor 减伤%
 * crit 暴击率（暴击固定 1.5×，走 damageEnemy 统一结算） / vamp 击杀回血概率（回 1 HP）
 */
export const PASSIVES = {
  might: {
    id: 'might', name: '空洞之心', icon: '💪', desc: '提升所有武器造成的伤害',
    maxLevel: 5,
    levels: [null,
      { might: 0.10, text: '攻击 +10%' },
      { might: 0.20, text: '攻击 +20%（累计）' },
      { might: 0.30, text: '攻击 +30%（累计）' },
      { might: 0.40, text: '攻击 +40%（累计）' },
      { might: 0.50, text: '攻击 +50%（累计）' },
    ],
  },
  cooldown: {
    id: 'cooldown', name: '时之沙漏', icon: '⏳', desc: '缩短所有武器的攻击冷却',
    maxLevel: 5,
    levels: [null,
      { cd: 0.06, text: '冷却 -6%' },
      { cd: 0.12, text: '冷却 -12%（累计）' },
      { cd: 0.18, text: '冷却 -18%（累计）' },
      { cd: 0.24, text: '冷却 -24%（累计）' },
      { cd: 0.30, text: '冷却 -30%（累计）' },
    ],
  },
  move: {
    id: 'move', name: '疾风之靴', icon: '👟', desc: '提升移动速度',
    maxLevel: 5,
    levels: [null,
      { move: 0.06, text: '移速 +6%' },
      { move: 0.12, text: '移速 +12%（累计）' },
      { move: 0.18, text: '移速 +18%（累计）' },
      { move: 0.24, text: '移速 +24%（累计）' },
      { move: 0.30, text: '移速 +30%（累计）' },
    ],
  },
  area: {
    id: 'area', name: '扩张护符', icon: '🔮', desc: '扩大武器攻击范围与体积',
    maxLevel: 5,
    levels: [null,
      { area: 0.08, text: '范围 +8%' },
      { area: 0.16, text: '范围 +16%（累计）' },
      { area: 0.24, text: '范围 +24%（累计）' },
      { area: 0.32, text: '范围 +32%（累计）' },
      { area: 0.40, text: '范围 +40%（累计）' },
    ],
  },
  proj: {
    id: 'proj', name: '破空晶片', icon: '🌀', desc: '提升弹道飞行速度（更易命中）',
    maxLevel: 5,
    levels: [null,
      { proj: 0.10, text: '弹速 +10%' },
      { proj: 0.20, text: '弹速 +20%（累计）' },
      { proj: 0.30, text: '弹速 +30%（累计）' },
      { proj: 0.40, text: '弹速 +40%（累计）' },
      { proj: 0.50, text: '弹速 +50%（累计）' },
    ],
  },
  vitality: {
    id: 'vitality', name: '生命之心', icon: '❤️', desc: '提升生命上限并持续回复生命',
    maxLevel: 5,
    levels: [null,
      { hp: 20, regen: 0.25, text: '上限 +20，每秒回复 +0.25' },
      { hp: 40, regen: 0.50, text: '上限 +40，每秒回复 +0.5（累计）' },
      { hp: 60, regen: 0.80, magnet: 0.10, text: '上限 +60，回复 +0.8，拾取范围 +10%' },
      { hp: 85, regen: 1.15, magnet: 0.20, armor: 0.04, text: '上限 +85，回复 +1.15，减伤 +4%' },
      { hp: 115, regen: 1.60, magnet: 0.35, armor: 0.08, text: '上限 +115，回复 +1.6，减伤 +8%' },
    ],
  },
  crit: {
    id: 'crit', name: '暴击符', icon: '✴️', desc: '所有伤害有概率暴击（1.5 倍，飘字加大变金）',
    maxLevel: 5,
    levels: [null,
      { crit: 0.10, text: '暴击率 +10%（暴击 1.5×）' },
      { crit: 0.20, text: '暴击率 +20%（累计）' },
      { crit: 0.30, text: '暴击率 +30%（累计）' },
      { crit: 0.40, text: '暴击率 +40%（累计）' },
      { crit: 0.50, text: '暴击率 +50%（累计）' },
    ],
  },
  vamp: {
    id: 'vamp', name: '吸血牙', icon: '🩸', desc: '击杀敌人时有概率回复 1 点生命',
    maxLevel: 5,
    levels: [null,
      { vamp: 0.02, text: '击杀回血概率 +2%' },
      { vamp: 0.04, text: '击杀回血概率 +4%（累计）' },
      { vamp: 0.06, text: '击杀回血概率 +6%（累计）' },
      { vamp: 0.08, text: '击杀回血概率 +8%（累计）' },
      { vamp: 0.10, text: '击杀回血概率 +10%（累计）' },
    ],
  },
};

export const PASSIVE_IDS = Object.keys(PASSIVES);
export const MAX_PASSIVES = 6;

