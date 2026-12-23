// 《星海巡航》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_skydrift）
// 向后兼容旧版竞速存档字段，安全增量扩展空战击毁/波次/BOSS 记录。

import { loadGame, saveGame } from "@shared/gameSave"
import { GAME_CODE } from "./skydrift-types"
import { blankUpgrades, MAX_UPGRADE_LEVEL, type UpgradeLevels } from "./skydrift-meta"

export interface SkyDriftSave {
  version: number
  runs: number
  bestScore: number
  bestDist: number
  bestCombo: number
  totalRings: number
  bestKills: number
  bestStage: number
  totalKills: number
  totalBosses: number
  /** 已击沉 BOSS 的战区编号（1..5） */
  sectorCleared: number[]
  /** 各战区起始出击最高得分（键 "1".."5"） */
  sectorBestScore: Record<string, number>
  /** 可用于机库改装的星辉核心 */
  shards: number
  totalShardsEarned: number
  /** 机库三项永久改装等级（0..3） */
  upgrades: UpgradeLevels
  /** 已解锁勋章 ID 列表 */
  achievements: string[]
  /** 最近一次完成每日特遣的日期 YYYY-MM-DD */
  dailyClearedKey: string
  /** 累计完成每日特遣次数 */
  dailyStreak: number
  updatedAt: number
}

export function blankSkySave(): SkyDriftSave {
  return {
    version: 4,
    runs: 0,
    bestScore: 0,
    bestDist: 0,
    bestCombo: 0,
    totalRings: 0,
    bestKills: 0,
    bestStage: 0,
    totalKills: 0,
    totalBosses: 0,
    sectorCleared: [],
    sectorBestScore: {},
    shards: 0,
    totalShardsEarned: 0,
    upgrades: blankUpgrades(),
    achievements: [],
    dailyClearedKey: "",
    dailyStreak: 0,
    updatedAt: 0,
  }
}

export function normalizeSkySave(raw: unknown): SkyDriftSave {
  const b = blankSkySave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  const lv = (v: unknown) => Math.min(MAX_UPGRADE_LEVEL, num(v))
  const clearedSet = new Set<number>()
  if (Array.isArray(r.sectorCleared)) {
    for (const v of r.sectorCleared) {
      const n = num(v)
      if (n >= 1 && n <= 5) clearedSet.add(n)
    }
  }
  const bestMap: Record<string, number> = {}
  if (r.sectorBestScore && typeof r.sectorBestScore === "object") {
    for (const [k, v] of Object.entries(r.sectorBestScore as Record<string, unknown>)) {
      if (["1", "2", "3", "4", "5"].includes(k)) {
        const val = num(v)
        if (val > 0) bestMap[k] = val
      }
    }
  }
  const up = (r.upgrades && typeof r.upgrades === "object" ? r.upgrades : {}) as Record<string, unknown>
  const achievements = Array.isArray(r.achievements)
    ? Array.from(new Set(r.achievements.filter((x): x is string => typeof x === "string")))
    : []
  return {
    version: 4,
    runs: num(r.runs),
    bestScore: num(r.bestScore),
    bestDist: num(r.bestDist),
    bestCombo: num(r.bestCombo),
    totalRings: num(r.totalRings),
    bestKills: num(r.bestKills),
    bestStage: num(r.bestStage),
    totalKills: num(r.totalKills),
    totalBosses: num(r.totalBosses),
    sectorCleared: Array.from(clearedSet).sort((a, b2) => a - b2),
    sectorBestScore: bestMap,
    shards: num(r.shards),
    totalShardsEarned: num(r.totalShardsEarned),
    upgrades: {
      firepower: lv(up.firepower),
      capacitor: lv(up.capacitor),
      armor: lv(up.armor),
    },
    achievements,
    dailyClearedKey: typeof r.dailyClearedKey === "string" ? r.dailyClearedKey : "",
    dailyStreak: num(r.dailyStreak),
    updatedAt: num(r.updatedAt),
  }
}

export async function loadSkySave(): Promise<SkyDriftSave> {
  return normalizeSkySave(await loadGame(GAME_CODE))
}

export async function saveSkySave(s: SkyDriftSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
