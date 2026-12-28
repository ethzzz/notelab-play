// 《黄铜落珠》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_brassdrop）

import { loadGame, saveGame } from "@shared/gameSave"
import { GAME_CODE } from "./brassdrop-types"
import type { BrassDropSave } from "./brassdrop-types"

export function blankBrassSave(): BrassDropSave {
  return {
    version: 1,
    runs: 0,
    wins: 0,
    bestScore: 0,
    bestDropScore: 0,
    bestCombo: 0,
    bestStage: 0,
    totalPegsCleared: 0,
    updatedAt: 0,
  }
}

export function normalizeBrassSave(raw: unknown): BrassDropSave {
  const b = blankBrassSave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  return {
    version: 1,
    runs: num(r.runs),
    wins: num(r.wins),
    bestScore: num(r.bestScore),
    bestDropScore: num(r.bestDropScore),
    bestCombo: num(r.bestCombo),
    bestStage: num(r.bestStage),
    totalPegsCleared: num(r.totalPegsCleared),
    updatedAt: num(r.updatedAt),
  }
}

export async function loadBrassSave(): Promise<BrassDropSave> {
  return normalizeBrassSave(await loadGame(GAME_CODE))
}

export async function saveBrassSave(s: BrassDropSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
