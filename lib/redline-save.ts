// 《赤线突击》双轨存档读写（登录态 MySQL c_game_save / 游客态 localStorage c_game_redline）

import { loadGame, saveGame } from "@shared/gameSave"
import { GAME_CODE, type MapId, type RedlineSave } from "./redline-types"

const VALID_MAPS: MapId[] = ["atrium", "skybridge", "vault"]

export function blankRedlineSave(): RedlineSave {
  return {
    version: 1,
    runs: 0,
    wins: 0,
    bestScore: 0,
    bestKills: 0,
    bestHeadshots: 0,
    totalKills: 0,
    totalHeadshots: 0,
    clearedMaps: [],
    updatedAt: 0,
  }
}

export function normalizeRedlineSave(raw: unknown): RedlineSave {
  const b = blankRedlineSave()
  if (!raw || typeof raw !== "object") return b
  const r = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  const cleared = Array.isArray(r.clearedMaps)
    ? Array.from(new Set(r.clearedMaps.filter((m): m is MapId => typeof m === "string" && VALID_MAPS.includes(m as MapId))))
    : []
  return {
    version: 1,
    runs: num(r.runs),
    wins: num(r.wins),
    bestScore: num(r.bestScore),
    bestKills: num(r.bestKills),
    bestHeadshots: num(r.bestHeadshots),
    totalKills: num(r.totalKills),
    totalHeadshots: num(r.totalHeadshots),
    clearedMaps: cleared,
    updatedAt: num(r.updatedAt),
  }
}

export async function loadRedlineSave(): Promise<RedlineSave> {
  return normalizeRedlineSave(await loadGame(GAME_CODE))
}

export async function saveRedlineSave(s: RedlineSave): Promise<void> {
  await saveGame(GAME_CODE, { ...s, updatedAt: Date.now() })
}
