// 《黄铜落珠》工坊遗物、特种弹珠与过关选配池

import type { OrbKind, RelicId, ShopOption } from "./brassdrop-types"

export interface RelicDef {
  id: RelicId
  name: string
  short: string
  desc: string
  accent: string
  cost: number
}

export interface OrbDef {
  kind: OrbKind
  name: string
  short: string
  desc: string
  color: string
  coreColor: string
  cost: number
}

export const RELIC_DEFS: Record<RelicId, RelicDef> = {
  tuning_fork: {
    id: "tuning_fork",
    name: "调音音叉",
    short: "5 击 +0.8×",
    desc: "单球每完成 5 次有效撞钉，倍率额外 +0.8×。",
    accent: "#c8963e",
    cost: 42,
  },
  coil_spring: {
    id: "coil_spring",
    name: "精密弹簧",
    short: "缓冲鼓 +12",
    desc: "缓冲鼓弹力更足，每次击中额外 +12 基础分。",
    accent: "#b94a3e",
    cost: 36,
  },
  velvet_cup: {
    id: "velvet_cup",
    name: "加厚呢绒",
    short: "金杯 +0.5×",
    desc: "底部中央黄铜金杯倍率永久 +0.5×。",
    accent: "#9b3348",
    cost: 40,
  },
  brass_fuse: {
    id: "brass_fuse",
    name: "引信铜管",
    short: "爆径 +30%",
    desc: "爆裂钉冲击范围扩大 30%，每波及 1 钉额外 +18 分。",
    accent: "#d97706",
    cost: 44,
  },
  spare_chute: {
    id: "spare_chute",
    name: "备用钢槽",
    short: "弹珠 +1",
    desc: "之后每一关初始可发弹珠上限永久 +1。",
    accent: "#546e7a",
    cost: 52,
  },
  flywheel: {
    id: "flywheel",
    name: "黄铜飞轮",
    short: "起手 +45",
    desc: "每发新弹珠落出前自带 45 基础分惯性。",
    accent: "#ca8a04",
    cost: 38,
  },
  clear_seal: {
    id: "clear_seal",
    name: "清台火漆",
    short: "清台 1.5×",
    desc: "清光黄铜核心钉时额外奖励 +250 分与 1.5× 赏金。",
    accent: "#a16207",
    cost: 46,
  },
  glass_prism: {
    id: "glass_prism",
    name: "玻璃棱镜",
    short: "首翡 ×2",
    desc: "每球击中的首颗翡翠倍钉改为直接 ×2 倍率。",
    accent: "#0d9488",
    cost: 50,
  },
}

export const ORB_DEFS: Record<OrbKind, OrbDef> = {
  brass: {
    kind: "brass",
    name: "铜芯球",
    short: "标准均衡",
    desc: "经典精车黄铜弹珠，弹道稳定易控。",
    color: "#d4a24c",
    coreColor: "#fff2c6",
    cost: 0,
  },
  heavy: {
    kind: "heavy",
    name: "重铸铜球",
    short: "撞钉 +8",
    desc: "密度更高的厚壁铜球，每次撞钉额外 +8 基础分。",
    color: "#9a6234",
    coreColor: "#f3c79b",
    cost: 28,
  },
  jade: {
    kind: "jade",
    name: "翡翠琉璃",
    short: "每击 +0.08×",
    desc: "通透绿釉弹珠，每次撞钉都会额外叠加 +0.08× 倍率。",
    color: "#159a74",
    coreColor: "#b8ffe4",
    cost: 34,
  },
  clockwork: {
    kind: "clockwork",
    name: "双生发条",
    short: "3 击分裂",
    desc: "内藏精密发条，第 3 次有效撞钉自动分裂为双球。",
    color: "#2563ab",
    coreColor: "#bae0ff",
    cost: 36,
  },
  pyro: {
    kind: "pyro",
    name: "火漆爆竹",
    short: "首爆震荡",
    desc: "首次命中黄铜核心钉或爆裂钉时释放小型爆震连锁。",
    color: "#c94332",
    coreColor: "#ffd0b5",
    cost: 38,
  },
  magnet: {
    kind: "magnet",
    name: "磁吸银球",
    short: "牵引核心",
    desc: "下落时轻柔牵引向附近未点亮的黄铜核心钉。",
    color: "#94a3b8",
    coreColor: "#f1f5f9",
    cost: 32,
  },
}

export const ALL_RELIC_IDS: RelicId[] = Object.keys(RELIC_DEFS) as RelicId[]
export const SPECIAL_ORBS: OrbKind[] = ["heavy", "jade", "clockwork", "pyro", "magnet"]

/** 生成过关工坊 3 选 1 奖励（保证混合遗物、特种弹珠与常驻强化，避免空池） */
export function rollShopOptions(ownedRelics: RelicId[], stageIndex: number): ShopOption[] {
  const options: ShopOption[] = []
  const unowned = ALL_RELIC_IDS.filter((id) => !ownedRelics.includes(id))

  // 1) 优先抽 1 个未拥有遗物
  if (unowned.length > 0) {
    const pick = unowned[Math.floor(Math.random() * unowned.length)]
    const def = RELIC_DEFS[pick]
    options.push({
      id: `relic_${pick}_${stageIndex}`,
      kind: "relic",
      title: def.name,
      badge: `遗物 · ${def.short}`,
      desc: def.desc,
      cost: 0,
      relicId: pick,
      accent: def.accent,
    })
  }

  // 2) 抽 1 颗特种弹珠加入珠袋
  const orbPick = SPECIAL_ORBS[Math.floor(Math.random() * SPECIAL_ORBS.length)]
  const orb = ORB_DEFS[orbPick]
  options.push({
    id: `orb_${orbPick}_${stageIndex}`,
    kind: "orb",
    title: orb.name,
    badge: `特种球 · ${orb.short}`,
    desc: `${orb.desc}（加入循环珠袋）`,
    cost: 0,
    orbKind: orbPick,
    accent: orb.color,
  })

  // 3) 抽 1 个工坊常驻强化（或第 2 个遗物）
  const upgrades: ShopOption[] = [
    {
      id: `up_oak_${stageIndex}`,
      kind: "upgrade",
      title: "精抛木钉",
      badge: "强化 · 木钉 +6",
      desc: "之后所有关卡的木钉基础分永久 +6。",
      cost: 0,
      upgradeKey: "oak_boost",
      accent: "#a47148",
    },
    {
      id: `up_ball_${stageIndex}`,
      kind: "upgrade",
      title: "加配铜珠",
      badge: "强化 · 弹珠 +1",
      desc: "每关初始可发射弹珠数量永久 +1。",
      cost: 0,
      upgradeKey: "extra_ball",
      accent: "#c8963e",
    },
    {
      id: `up_bomb_${stageIndex}`,
      kind: "upgrade",
      title: "火药扩编",
      badge: "强化 · 爆裂钉 +1",
      desc: "后续关卡盘面额外嵌入 1 颗琥珀爆裂钉。",
      cost: 0,
      upgradeKey: "bomb_peg",
      accent: "#d97706",
    },
  ]
  const pickUp = upgrades[Math.floor(Math.random() * upgrades.length)]
  options.push(pickUp)

  return options
}
