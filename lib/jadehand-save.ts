// 《翡翠牌局》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_jadehand）

import { loadGame, saveGame } from "@shared/gameSave"
import { GAME_CODE, type JadeHandSave } from "./jadehand-types"

export function blankJadeSave(): JadeHandSave {
  return {
    version: 1,
    runs: 0,
    wins: 0,
    bestScore: 0,
    bestHandScore: 0,
    bestHandName: "",
    bestAnte: 0,
    totalHandsPlayed: 0,
    updatedAt: 0,
  }
}

export function normalizeJadeSave(raw: unknown): JadeHandSave {
  const b = blankJadeSave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  return {
    version: 1,
    runs: num(r.runs),
    wins: num(r.wins),
    bestScore: num(r.bestScore),
    bestHandScore: num(r.bestHandScore),
    bestHandName: typeof r.bestHandName === "string" ? r.bestHandName : "",
    bestAnte: num(r.bestAnte),
    totalHandsPlayed: num(r.totalHandsPlayed),
    updatedAt: num(r.updatedAt),
  }
}

export async function loadJadeSave(): Promise<JadeHandSave> {
  return normalizeJadeSave(await loadGame(GAME_CODE))
}

export async function saveJadeSave(s: JadeHandSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
