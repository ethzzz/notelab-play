// 《星棋弈阵》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_tactics）

import { loadGame, saveGame } from "@notelab/shared/gameSave"
import { GAME_CODE } from "./tactics-types"

export interface TacticsSave {
  version: number
  runs: number
  wins: number
  bestStage: number
  bestScore: number
  totalMerges: number
  updatedAt: number
}

export function blankTacticsSave(): TacticsSave {
  return {
    version: 1,
    runs: 0,
    wins: 0,
    bestStage: 0,
    bestScore: 0,
    totalMerges: 0,
    updatedAt: 0,
  }
}

export function normalizeTacticsSave(raw: unknown): TacticsSave {
  const b = blankTacticsSave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  return {
    version: 1,
    runs: num(r.runs),
    wins: num(r.wins),
    bestStage: num(r.bestStage),
    bestScore: num(r.bestScore),
    totalMerges: num(r.totalMerges),
    updatedAt: num(r.updatedAt),
  }
}

export async function loadTacticsSave(): Promise<TacticsSave> {
  return normalizeTacticsSave(await loadGame(GAME_CODE))
}

export async function saveTacticsSave(s: TacticsSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
