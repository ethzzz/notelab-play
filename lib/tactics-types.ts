// 《星棋弈阵》核心类型、棋子图鉴、羁绊、遗物与关卡定义（单一真相源）

export const GAME_CODE = "tactics"
export const BOARD_COLS = 6
export const BOARD_ROWS = 4 // 0..1 敌方半场，2..3 我方布阵区
export const BENCH_SIZE = 5
export const TOTAL_STAGES = 10
export const MAX_LEVEL = 6
export const MAX_COMMANDER_HP = 3
export const SHOP_SIZE = 4

export type TraitKey = "iron" | "swift" | "arcane" | "light"
export type UnitRole = "vanguard" | "ranger" | "cleric" | "mage" | "assassin" | "paladin" | "storm" | "knight"
export type FoeKind = "imp" | "brute" | "hex" | "boss"
export type GamePhase = "menu" | "prep" | "combat" | "round_end" | "relic" | "victory" | "defeat"

export interface TraitDef {
  key: TraitKey
  name: string
  color: string
  thresholds: [number, number]
  bonusDesc: [string, string]
}

export const TRAIT_ORDER: TraitKey[] = ["iron", "swift", "arcane", "light"]

export const TRAITS: Record<TraitKey, TraitDef> = {
  iron: {
    key: "iron",
    name: "铁壁",
    color: "#60a5fa",
    thresholds: [2, 3],
    bonusDesc: ["开局 +120 护盾", "开局 +280 盾，减伤 20%"],
  },
  swift: {
    key: "swift",
    name: "疾锋",
    color: "#34d399",
    thresholds: [2, 3],
    bonusDesc: ["攻速 +25%", "攻速 +55%"],
  },
  arcane: {
    key: "arcane",
    name: "秘法",
    color: "#c084fc",
    thresholds: [2, 3],
    bonusDesc: ["技能伤 +30%，初始 +25 蓝", "技能伤 +65%，初始 +50 蓝"],
  },
  light: {
    key: "light",
    name: "圣光",
    color: "#facc15",
    thresholds: [2, 3],
    bonusDesc: ["每秒全队回 14 HP", "每秒全队回 34 HP"],
  },
}

export interface UnitSpec {
  id: UnitRole
  name: string
  cost: 1 | 2 | 3
  traits: TraitKey[]
  sprite: string
  color: string
  hp: number
  atk: number
  atkSpeed: number // 次/秒
  range: number // 格距（1.5 = 近战，4.5+ = 远程）
  maxMana: number
  skillName: string
  skillDesc: string
  /** 是否开局跃迁切入敌方后排 */
  leap?: boolean
}

export const UNIT_ORDER: UnitRole[] = [
  "vanguard",
  "ranger",
  "cleric",
  "mage",
  "assassin",
  "paladin",
  "storm",
  "knight",
]

export const UNIT_SPECS: Record<UnitRole, UnitSpec> = {
  vanguard: {
    id: "vanguard",
    name: "先锋",
    cost: 1,
    traits: ["iron"],
    sprite: "/tactics/unit-vanguard.webp",
    color: "#60a5fa",
    hp: 460,
    atk: 32,
    atkSpeed: 0.72,
    range: 1.5,
    maxMana: 80,
    skillName: "震荡嘲讽",
    skillDesc: "对相邻敌人造成 180% 伤害并自获 140 护盾",
  },
  ranger: {
    id: "ranger",
    name: "游侠",
    cost: 1,
    traits: ["swift"],
    sprite: "/tactics/unit-ranger.webp",
    color: "#34d399",
    hp: 250,
    atk: 42,
    atkSpeed: 1.05,
    range: 5.5,
    maxMana: 75,
    skillName: "连珠箭",
    skillDesc: "向目标连射 3 支箭，共造成 240% 伤害",
  },
  cleric: {
    id: "cleric",
    name: "牧师",
    cost: 1,
    traits: ["light"],
    sprite: "/tactics/unit-cleric.webp",
    color: "#4ade80",
    hp: 270,
    atk: 26,
    atkSpeed: 0.8,
    range: 5.0,
    maxMana: 70,
    skillName: "圣光沐浴",
    skillDesc: "为生命最低友军恢复 175 HP 并加 60 护盾",
  },
  mage: {
    id: "mage",
    name: "焰法",
    cost: 2,
    traits: ["arcane"],
    sprite: "/tactics/unit-mage.webp",
    color: "#fb923c",
    hp: 280,
    atk: 46,
    atkSpeed: 0.78,
    range: 5.2,
    maxMana: 85,
    skillName: "熔火新星",
    skillDesc: "轰击目标及其周围敌人，造成 155% 范围伤害",
  },
  assassin: {
    id: "assassin",
    name: "刺客",
    cost: 2,
    traits: ["swift"],
    sprite: "/tactics/unit-assassin.webp",
    color: "#c084fc",
    hp: 310,
    atk: 62,
    atkSpeed: 1.15,
    range: 1.5,
    maxMana: 65,
    skillName: "影袭",
    skillDesc: "瞬闪至敌方后排，大招造成 260% 暴击斩击",
    leap: true,
  },
  paladin: {
    id: "paladin",
    name: "圣盾",
    cost: 2,
    traits: ["iron", "light"],
    sprite: "/tactics/unit-paladin.webp",
    color: "#facc15",
    hp: 560,
    atk: 38,
    atkSpeed: 0.72,
    range: 1.5,
    maxMana: 90,
    skillName: "金盾庇护",
    skillDesc: "为全体存活友军施加 135 护盾并回复 45 HP",
  },
  storm: {
    id: "storm",
    name: "雷尊",
    cost: 3,
    traits: ["arcane", "swift"],
    sprite: "/tactics/unit-storm.webp",
    color: "#38bdf8",
    hp: 360,
    atk: 62,
    atkSpeed: 0.92,
    range: 5.5,
    maxMana: 85,
    skillName: "连锁雷暴",
    skillDesc: "召唤闪电弹射最多 3 名敌人，各造成 175% 伤害",
  },
  knight: {
    id: "knight",
    name: "星辰骑士",
    cost: 3,
    traits: ["iron", "arcane"],
    sprite: "/tactics/unit-knight.webp",
    color: "#e879f9",
    hp: 680,
    atk: 66,
    atkSpeed: 0.82,
    range: 1.5,
    maxMana: 95,
    skillName: "星辉审判",
    skillDesc: "对目标及周围敌人造成 210% 伤害并眩晕 1.4 秒",
  },
}

export interface FoeSpec {
  id: FoeKind
  name: string
  sprite: string
  color: string
  hp: number
  atk: number
  atkSpeed: number
  range: number
}

export const FOE_SPECS: Record<FoeKind, FoeSpec> = {
  imp: {
    id: "imp",
    name: "暗影爪兵",
    sprite: "/tactics/foe-imp.webp",
    color: "#fb7185",
    hp: 250,
    atk: 26,
    atkSpeed: 0.85,
    range: 1.5,
  },
  brute: {
    id: "brute",
    name: "骨甲重卫",
    sprite: "/tactics/foe-brute.webp",
    color: "#f97316",
    hp: 520,
    atk: 34,
    atkSpeed: 0.65,
    range: 1.5,
  },
  hex: {
    id: "hex",
    name: "虚空术士",
    sprite: "/tactics/foe-hex.webp",
    color: "#d946ef",
    hp: 280,
    atk: 42,
    atkSpeed: 0.8,
    range: 4.8,
  },
  boss: {
    id: "boss",
    name: "深渊领主",
    sprite: "/tactics/foe-boss.webp",
    color: "#f43f5e",
    hp: 1380,
    atk: 68,
    atkSpeed: 0.72,
    range: 2.2,
  },
}

export interface OwnedUnit {
  uid: string
  role: UnitRole
  star: 1 | 2 | 3
  /** location: board 或 bench */
  loc: "board" | "bench"
  /** board: c=0..5, r=2..3；bench: slot=0..4 */
  c: number
  r: number
  slot: number
}

export interface RelicDef {
  id: string
  name: string
  desc: string
  accent: string
}

export const RELICS: RelicDef[] = [
  { id: "war_drum", name: "战争鼓舞", desc: "全体友军攻速额外 +20%", accent: "#34d399" },
  { id: "steel_forge", name: "铁甲锻造", desc: "战斗开局全队额外 +160 护盾", accent: "#60a5fa" },
  { id: "gold_glass", name: "炼金沙漏", desc: "每回合结束额外获得 +3 金币", accent: "#facc15" },
  { id: "mana_spring", name: "秘法源泉", desc: "全体友军开局额外获得 +40 初始蓝量", accent: "#c084fc" },
  { id: "blood_fang", name: "吸血之牙", desc: "普攻回复所造成伤害 20% 的生命值", accent: "#fb7185" },
  { id: "army_banner", name: "扩军令", desc: "可上阵人数上限永久 +1", accent: "#38bdf8" },
  { id: "flame_sigil", name: "烈焰印记", desc: "全体友军攻击力 +22%", accent: "#fb923c" },
  { id: "lucky_roll", name: "幸运刷新", desc: "商店刷新费用永久降至 1 金币", accent: "#4ade80" },
]

export function relicById(id: string): RelicDef | null {
  return RELICS.find((r) => r.id === id) ?? null
}

/** 等级对应的上阵上限、升级费用与 1/2/3 费刷新权重 */
export const LEVEL_TABLE: Record<number, { cap: number; xpCost: number; odds: [number, number, number] }> = {
  1: { cap: 3, xpCost: 4, odds: [75, 25, 0] },
  2: { cap: 4, xpCost: 6, odds: [60, 32, 8] },
  3: { cap: 5, xpCost: 8, odds: [45, 38, 17] },
  4: { cap: 6, xpCost: 12, odds: [32, 42, 26] },
  5: { cap: 7, xpCost: 16, odds: [22, 40, 38] },
  6: { cap: 8, xpCost: 0, odds: [15, 35, 50] },
}

export function starMultiplier(star: 1 | 2 | 3): { hp: number; atk: number } {
  if (star === 2) return { hp: 1.75, atk: 1.68 }
  if (star === 3) return { hp: 2.85, atk: 2.65 }
  return { hp: 1, atk: 1 }
}

export function sellValueOf(role: UnitRole, star: 1 | 2 | 3): number {
  const cost = UNIT_SPECS[role].cost
  if (star === 1) return cost
  if (star === 2) return cost * 3 - 1
  return cost * 7
}

export interface EnemyPlacement {
  kind: FoeKind
  c: number
  r: number
  hpScale: number
  atkScale: number
  star: 1 | 2 | 3
}

/** 生成第 1..10 关的敌方阵型（3/6/9/10 为精英或终极首领战） */
export function buildStageEnemies(stage: number): EnemyPlacement[] {
  const list: EnemyPlacement[] = []
  const hpS = Math.pow(1.16, stage - 1) * (stage > TOTAL_STAGES ? Math.pow(1.08, stage - TOTAL_STAGES) : 1)
  const atkS = Math.pow(1.12, stage - 1) * (stage > TOTAL_STAGES ? Math.pow(1.06, stage - TOTAL_STAGES) : 1)
  const star: 1 | 2 | 3 = stage >= 8 ? 3 : stage >= 4 ? 2 : 1

  if (stage === 1) {
    list.push({ kind: "imp", c: 1, r: 1, hpScale: 0.72, atkScale: 0.75, star: 1 })
    list.push({ kind: "imp", c: 4, r: 1, hpScale: 0.72, atkScale: 0.75, star: 1 })
  } else if (stage === 2) {
    list.push({ kind: "brute", c: 2, r: 1, hpScale: 0.72, atkScale: 0.78, star: 1 })
    list.push({ kind: "imp", c: 1, r: 0, hpScale: 0.8, atkScale: 0.8, star: 1 })
    list.push({ kind: "imp", c: 4, r: 1, hpScale: 0.8, atkScale: 0.8, star: 1 })
  } else if (stage === 3) {
    // 精英关：触发遗物三选一
    list.push({ kind: "brute", c: 2, r: 1, hpScale: hpS * 0.95, atkScale: atkS * 0.95, star: 2 })
    list.push({ kind: "brute", c: 3, r: 1, hpScale: hpS * 0.9, atkScale: atkS * 0.92, star: 1 })
    list.push({ kind: "hex", c: 1, r: 0, hpScale: hpS * 0.85, atkScale: atkS * 0.92, star: 1 })
    list.push({ kind: "hex", c: 4, r: 0, hpScale: hpS * 0.85, atkScale: atkS * 0.92, star: 1 })
  } else if (stage === 6) {
    // 中期精英：双骨甲 + 小领主
    list.push({ kind: "boss", c: 2, r: 1, hpScale: hpS * 0.56, atkScale: atkS * 0.65, star: 2 })
    list.push({ kind: "brute", c: 1, r: 1, hpScale: hpS * 0.88, atkScale: atkS * 0.88, star: 2 })
    list.push({ kind: "brute", c: 4, r: 1, hpScale: hpS * 0.88, atkScale: atkS * 0.88, star: 2 })
    list.push({ kind: "hex", c: 0, r: 0, hpScale: hpS * 0.88, atkScale: atkS * 0.9, star: 2 })
    list.push({ kind: "hex", c: 5, r: 0, hpScale: hpS * 0.88, atkScale: atkS * 0.9, star: 2 })
  } else if (stage === TOTAL_STAGES) {
    // 终极关：深渊领主 + 满编护卫
    list.push({ kind: "boss", c: 2, r: 1, hpScale: hpS * 0.72, atkScale: atkS * 0.78, star: 3 })
    list.push({ kind: "brute", c: 1, r: 1, hpScale: hpS * 0.92, atkScale: atkS * 0.9, star: 3 })
    list.push({ kind: "brute", c: 4, r: 1, hpScale: hpS * 0.92, atkScale: atkS * 0.9, star: 3 })
    list.push({ kind: "hex", c: 0, r: 0, hpScale: hpS * 0.9, atkScale: atkS * 0.95, star: 3 })
    list.push({ kind: "hex", c: 3, r: 0, hpScale: hpS * 0.9, atkScale: atkS * 0.95, star: 3 })
    list.push({ kind: "hex", c: 5, r: 0, hpScale: hpS * 0.9, atkScale: atkS * 0.95, star: 3 })
  } else if (stage > TOTAL_STAGES && stage % 5 === 0) {
    // 无尽每 5 关：双领主压境
    list.push({ kind: "boss", c: 1, r: 1, hpScale: hpS * 0.62, atkScale: atkS * 0.72, star: 3 })
    list.push({ kind: "boss", c: 4, r: 1, hpScale: hpS * 0.62, atkScale: atkS * 0.72, star: 3 })
    list.push({ kind: "brute", c: 2, r: 1, hpScale: hpS * 0.85, atkScale: atkS * 0.85, star: 3 })
    list.push({ kind: "hex", c: 0, r: 0, hpScale: hpS * 0.88, atkScale: atkS * 0.9, star: 3 })
    list.push({ kind: "hex", c: 3, r: 0, hpScale: hpS * 0.88, atkScale: atkS * 0.9, star: 3 })
    list.push({ kind: "hex", c: 5, r: 0, hpScale: hpS * 0.88, atkScale: atkS * 0.9, star: 3 })
  } else {
    const frontCols = [1, 2, 3, 4, 0, 5]
    const backCols = [2, 3, 1, 4, 0, 5]
    const fronts = Math.min(4, 2 + Math.floor(stage / 3))
    const backs = Math.min(3, Math.floor((stage - 1) / 2))
    for (let i = 0; i < fronts; i++) {
      list.push({
        kind: i % 2 === 0 ? "brute" : "imp",
        c: frontCols[i],
        r: 1,
        hpScale: hpS * 0.86,
        atkScale: atkS * 0.86,
        star,
      })
    }
    for (let i = 0; i < backs; i++) {
      list.push({
        kind: i % 2 === 0 ? "hex" : "imp",
        c: backCols[i],
        r: 0,
        hpScale: hpS * 0.84,
        atkScale: atkS * 0.88,
        star,
      })
    }
  }
  return list
}

export function isEliteStage(stage: number): boolean {
  return stage === 3 || stage === 6 || (stage > TOTAL_STAGES && stage % 3 === 0)
}

export function isBossStage(stage: number): boolean {
  return stage === 6 || stage === TOTAL_STAGES || (stage > TOTAL_STAGES && stage % 5 === 0)
}

/** 计算当前上阵棋子的羁绊激活等级 */
export function computeTraitCounts(boardUnits: OwnedUnit[]): Record<TraitKey, { count: number; tier: 0 | 1 | 2 }> {
  // 按棋种去重计数（自走棋经典规则）
  const uniqueRoles = new Set<UnitRole>(boardUnits.map((u) => u.role))
  const out = {} as Record<TraitKey, { count: number; tier: 0 | 1 | 2 }>
  for (const key of TRAIT_ORDER) {
    let count = 0
    for (const r of uniqueRoles) {
      if (UNIT_SPECS[r].traits.includes(key)) count++
    }
    const [t1, t2] = TRAITS[key].thresholds
    const tier: 0 | 1 | 2 = count >= t2 ? 2 : count >= t1 ? 1 : 0
    out[key] = { count, tier }
  }
  return out
}

/** 抽一张商店棋子 */
export function rollUnitRole(level: number): UnitRole {
  const odds = (LEVEL_TABLE[level] ?? LEVEL_TABLE[1]).odds
  const r = Math.random() * 100
  const tier: 1 | 2 | 3 = r < odds[0] ? 1 : r < odds[0] + odds[1] ? 2 : 3
  const pool = UNIT_ORDER.filter((id) => UNIT_SPECS[id].cost === tier)
  return pool[Math.floor(Math.random() * pool.length)] ?? "vanguard"
}

export function rollShop(level: number): Array<UnitRole | null> {
  return Array.from({ length: SHOP_SIZE }, () => rollUnitRole(level))
}

export function pickThreeRelics(ownedIds: string[]): RelicDef[] {
  const pool = RELICS.filter((r) => !ownedIds.includes(r.id))
  const shuffled = [...(pool.length >= 3 ? pool : RELICS)].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, 3)
}
