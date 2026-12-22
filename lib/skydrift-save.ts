// 《星海巡航》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_skydrift）
// 向后兼容旧版竞速存档字段，安全增量扩展空战击毁/波次/BOSS 记录。

import { loadGame, saveGame } from "@shared/gameSave"
import { GAME_CODE } from "./skydrift-types"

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
  updatedAt: number
}

export function blankSkySave(): SkyDriftSave {
  return {
    version: 2,
    runs: 0,
    bestScore: 0,
    bestDist: 0,
    bestCombo: 0,
    totalRings: 0,
    bestKills: 0,
    bestStage: 0,
    totalKills: 0,
    totalBosses: 0,
    updatedAt: 0,
  }
}

export function normalizeSkySave(raw: unknown): SkyDriftSave {
  const b = blankSkySave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  return {
    version: 2,
    runs: num(r.runs),
    bestScore: num(r.bestScore),
    bestDist: num(r.bestDist),
    bestCombo: num(r.bestCombo),
    totalRings: num(r.totalRings),
    bestKills: num(r.bestKills),
    bestStage: num(r.bestStage),
    totalKills: num(r.totalKills),
    totalBosses: num(r.totalBosses),
    updatedAt: num(r.updatedAt),
  }
}

export async function loadSkySave(): Promise<SkyDriftSave> {
  return normalizeSkySave(await loadGame(GAME_CODE))
}

export async function saveSkySave(s: SkyDriftSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
