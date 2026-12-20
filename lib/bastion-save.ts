// 《星港防线》双轨战绩存档
// 复用 @notelab/shared/gameSave：登录态落 MySQL（c_game_save, game_code="bastion"），游客态落 localStorage（c_game_bastion）。

import { loadGame, saveGame } from "@notelab/shared/gameSave"
import { GAME_CODE } from "./bastion-types"

export interface BastionSave {
  version: number
  runs: number
  wins: number
  bestWave: number
  bestScore: number
  totalKills: number
  /** 已通关地图 id 列表 */
  clearedMaps: string[]
  updatedAt: number
}

export function blankBastionSave(): BastionSave {
  return {
    version: 1,
    runs: 0,
    wins: 0,
    bestWave: 0,
    bestScore: 0,
    totalKills: 0,
    clearedMaps: [],
    updatedAt: 0,
  }
}

export function normalizeBastionSave(raw: unknown): BastionSave {
  const b = blankBastionSave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  return {
    version: 1,
    runs: num(r.runs),
    wins: num(r.wins),
    bestWave: num(r.bestWave),
    bestScore: num(r.bestScore),
    totalKills: num(r.totalKills),
    clearedMaps: Array.isArray(r.clearedMaps)
      ? [...new Set(r.clearedMaps.filter((x): x is string => typeof x === "string"))]
      : [],
    updatedAt: num(r.updatedAt),
  }
}

export async function loadBastionSave(): Promise<BastionSave> {
  return normalizeBastionSave(await loadGame(GAME_CODE))
}

export async function saveBastionSave(s: BastionSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
