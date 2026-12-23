// 《星海巡航》轻量局外成长（星辉改装）、每日特遣挑战与飞行勋章定义
// 全程纯前端确定性计算，零后端依赖，兼容 v1/v2/v3 存档平滑升级。

import { CRAFT_ORDER, type CraftId, type SkyFinishSummary } from "./skydrift-types"

export type UpgradeKey = "firepower" | "capacitor" | "armor"

export interface UpgradeLevels {
  firepower: number // 0..3
  capacitor: number // 0..3
  armor: number // 0..3
}

export interface UpgradeSpec {
  key: UpgradeKey
  name: string
  short: string
  accent: string
  costs: [number, number, number]
  effectLabels: [string, string, string, string]
}

export const MAX_UPGRADE_LEVEL = 3

export const UPGRADE_SPECS: UpgradeSpec[] = [
  {
    key: "firepower",
    name: "火力核心",
    short: "伤害",
    accent: "#fb923c",
    costs: [60, 120, 220],
    effectLabels: ["基础伤害", "主炮伤害 +10%", "主炮伤害 +20%", "主炮伤害 +32%"],
  },
  {
    key: "capacitor",
    name: "超能电容",
    short: "充能",
    accent: "#38bdf8",
    costs: [50, 100, 180],
    effectLabels: ["基础充能", "充能 +12% · 初始 +8", "充能 +24% · 初始 +16", "充能 +38% · 初始 +24"],
  },
  {
    key: "armor",
    name: "护甲镀层",
    short: "生存",
    accent: "#34d399",
    costs: [70, 140, 240],
    effectLabels: ["基础护盾", "缓冲 +0.25s", "最大护盾 +1 · 缓冲 +0.5s", "最大护盾 +1 · 缓冲 +0.75s"],
  },
]

export interface UpgradeBonuses {
  dmgMult: number
  boostMult: number
  startOverdriveBonus: number
  extraShield: number
  extraInvuln: number
}

export function blankUpgrades(): UpgradeLevels {
  return { firepower: 0, capacitor: 0, armor: 0 }
}

export function calcUpgradeBonuses(u: UpgradeLevels): UpgradeBonuses {
  const fp = Math.max(0, Math.min(3, Math.floor(u.firepower)))
  const cap = Math.max(0, Math.min(3, Math.floor(u.capacitor)))
  const arm = Math.max(0, Math.min(3, Math.floor(u.armor)))
  return {
    dmgMult: [1, 1.1, 1.2, 1.32][fp],
    boostMult: [1, 1.12, 1.24, 1.38][cap],
    startOverdriveBonus: cap * 8,
    extraShield: arm >= 2 ? 1 : 0,
    extraInvuln: arm * 0.25,
  }
}

// ==================== 每日特遣挑战（基于本地 YYYY-MM-DD 确定性生成） ====================

export type DailyGoalKind = "score" | "kills" | "boss" | "combo"

export interface DailyChallenge {
  dateKey: string
  sector: number // 1..5
  craft: CraftId
  goalKind: DailyGoalKind
  goalTarget: number
  goalText: string
  rewardShards: number
}

export function getTodayKey(now = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function hashDateKey(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h >>> 0)
}

export function getDailyChallenge(dateKey = getTodayKey()): DailyChallenge {
  const h = hashDateKey(dateKey)
  const sector = (h % 5) + 1
  const craft = CRAFT_ORDER[(h >> 3) % CRAFT_ORDER.length]
  const pick = (h >> 6) % 4
  if (pick === 0) {
    const target = 15000 + ((h >> 9) % 3) * 5000
    return {
      dateKey,
      sector,
      craft,
      goalKind: "score",
      goalTarget: target,
      goalText: `单局达到 ${target.toLocaleString("en-US")} 分`,
      rewardShards: 120,
    }
  }
  if (pick === 1) {
    const target = 18 + ((h >> 9) % 3) * 6
    return {
      dateKey,
      sector,
      craft,
      goalKind: "kills",
      goalTarget: target,
      goalText: `单局击毁 ${target} 架敌机`,
      rewardShards: 120,
    }
  }
  if (pick === 2) {
    return {
      dateKey,
      sector,
      craft,
      goalKind: "boss",
      goalTarget: 1,
      goalText: "击沉 1 艘守关战舰 BOSS",
      rewardShards: 140,
    }
  }
  const target = 10 + ((h >> 9) % 3) * 4
  return {
    dateKey,
    sector,
    craft,
    goalKind: "combo",
    goalTarget: target,
    goalText: `达成 ×${target} 连击`,
    rewardShards: 120,
  }
}

export function isDailyGoalMet(ch: DailyChallenge, sum: SkyFinishSummary): boolean {
  if ((sum.startStage ?? 1) !== ch.sector || sum.craftId !== ch.craft) return false
  if (ch.goalKind === "score") return sum.score >= ch.goalTarget
  if (ch.goalKind === "kills") return sum.kills >= ch.goalTarget
  if (ch.goalKind === "boss") return sum.bosses >= ch.goalTarget
  return sum.bestCombo >= ch.goalTarget
}

export function calcRunShards(sum: SkyFinishSummary, dailyReward = 0): number {
  const base = Math.floor(sum.score / 900) + sum.kills * 2 + sum.bosses * 25
  return Math.max(8, Math.min(260, base)) + dailyReward
}

// ==================== 飞行勋章墙（8 枚里程碑成就） ====================

export interface AchievementStats {
  runs: number
  bestScore: number
  bestCombo: number
  totalKills: number
  totalBosses: number
  sectorClearedCount: number
  dailyStreak: number
}

export interface AchievementSpec {
  id: string
  name: string
  desc: string
  accent: string
  check: (s: AchievementStats) => boolean
}

export const ACHIEVEMENTS: AchievementSpec[] = [
  { id: "first_sortie", name: "初试锋芒", desc: "完成首场巡航作战", accent: "#38bdf8", check: (s) => s.runs >= 1 || s.bestScore > 0 },
  { id: "boss_slayer", name: "战舰猎手", desc: "累计击沉 1 艘巨型战舰", accent: "#fb7185", check: (s) => s.totalBosses >= 1 },
  { id: "dreadnought_bane", name: "无畏屠舰", desc: "累计击沉 5 艘巨型战舰", accent: "#f97316", check: (s) => s.totalBosses >= 5 },
  { id: "centurion", name: "百机斩", desc: "累计击毁 100 架敌机", accent: "#f43f5e", check: (s) => s.totalKills >= 100 },
  { id: "combo_master", name: "连击大师", desc: "单局最高连击达到 ×15", accent: "#c084fc", check: (s) => s.bestCombo >= 15 },
  { id: "ace_rank", name: "苍穹王牌", desc: "单局得分达到 45,000 分", accent: "#facc15", check: (s) => s.bestScore >= 45000 },
  { id: "sector_ruler", name: "五境制霸", desc: "击沉全部 5 个战区的守关战舰", accent: "#2dd4bf", check: (s) => s.sectorClearedCount >= 5 },
  { id: "daily_hero", name: "日巡尖兵", desc: "完成至少 1 次每日特遣挑战", accent: "#34d399", check: (s) => s.dailyStreak >= 1 },
]

export function evaluateAchievements(existing: string[], stats: AchievementStats): { all: string[]; newlyUnlocked: AchievementSpec[] } {
  const set = new Set(existing)
  const newlyUnlocked: AchievementSpec[] = []
  for (const a of ACHIEVEMENTS) {
    if (!set.has(a.id) && a.check(stats)) {
      set.add(a.id)
      newlyUnlocked.push(a)
    }
  }
  return { all: Array.from(set), newlyUnlocked }
}
