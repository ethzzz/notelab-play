// 游戏中心大厅数据层：聚合本地战绩、云端存档、TRPG 对局、登录墙配置与大厅偏好
//
// 约束：
// 1. 首帧必须保持常量空态（不直接读 localStorage），避免 SSR / Hydration 不一致；
// 2. 仅当 fetchMe() 确认已登录后才请求鉴权接口（/api/c/me/saves、/api/c/trpg/plays 等），
//    避免游客进入大厅产生 401 噪音；
// 3. 单个接口或单份本地存档损坏绝不阻塞整页（只读解析 + 独立兜底）。

import { apiJson } from "@shared/api"
import type { CUser } from "@shared/auth"
import { fetchGameAccess, type GameAccessMap } from "@shared/gameAccess"
import { parseTime, timeAgo } from "@shared/community"

// ==================== 本地存储键（与各游戏保持一处对齐） ====================

const LS_FAVS = "notelab_games_favs_v1"
const LS_RECENT = "notelab_games_recent_v1"

const LS_SPIRE_BEST = "spire-best"
const LS_VS_SAVE = "vs-h5-save-v1"
const LS_THUNDER_HISCORE = "thunder-hiscore-v1"
const LS_THUNDER_PROGRESS = "thunder-progress-v1"
const LS_THUNDER_STATS = "thunder-stats-v1"
const LS_LOOT_LOCAL = "c_game_loot"
const LS_BASTION_LOCAL = "c_game_bastion"
const LS_TACTICS_LOCAL = "c_game_tactics"
const LS_SKYDRIFT_LOCAL = "c_game_skydrift"
const LS_BRASSDROP_LOCAL = "c_game_brassdrop"
const LS_JADEHAND_LOCAL = "c_game_jadehand"
const LS_REDLINE_LOCAL = "c_game_redline"
const LS_DUNGEON_LOCAL = "c_dungeon_save_v1"

const SPIRE_MAX_FLOOR = 16
const SPIRE_TOTAL_ACTS = 3
const DUNGEON_OFFLINE_CAP_SEC = 12 * 3600
const DUNGEON_REMIND_MIN_SEC = 10 * 60

// ==================== 类型定义 ====================

export interface ProgressMetric {
  label: string
  value: string
}

export interface ProgressBadge {
  text: string
  tone: "emerald" | "amber" | "sky"
}

export interface GameProgress {
  hasProgress: boolean
  /** 卡片数据带展示的核心指标（最多 3 项） */
  metrics: ProgressMetric[]
  /** 高亮状态徽章（如「待收菜」「冒险中」「云端已同步」） */
  badge?: ProgressBadge
  /** 是否存在待处理的即时行动（地牢待收派遣 / 满离线收益 / TRPG 进行中） */
  urgent?: boolean
  /** 最近活跃时间戳（ms），0 表示未知 */
  lastPlayedAt: number
  /** 云端/本地存储说明，用于详情弹窗与提示 */
  sourceLabel?: string
  /** 快捷续玩直达链接（未填则走默认 gameHref(code)） */
  resumeHref?: string
  /** 顶部「继续上次游玩」的上下文一句话 */
  resumeHint?: string
}

export interface LobbyRuntime {
  loaded: boolean
  access: GameAccessMap
  progress: Record<string, GameProgress>
  /** 云端已同步存档的游戏数量（c_game_save + 进行中/有记录的 trpg） */
  cloudCount: number
}

export const EMPTY_RUNTIME: LobbyRuntime = {
  loaded: false,
  access: {},
  progress: {},
  cloudCount: 0,
}

// ==================== 格式化与安全读取工具 ====================

function readJson<T = unknown>(key: string): T | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function safeNum(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0
}

function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return "0"
  return Math.round(n).toLocaleString("en-US")
}

function fmtMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function fmtDurationCN(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  if (s < 60) return `${s} 秒`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`
  return `${m} 分钟`
}

function spireDepthLabel(depth: number): string {
  if (!Number.isFinite(depth) || depth <= 0) return "—"
  const act = Math.min(SPIRE_TOTAL_ACTS, Math.floor((depth - 1) / SPIRE_MAX_FLOOR) + 1)
  const floor = depth - (act - 1) * SPIRE_MAX_FLOOR
  return `第 ${act} 幕 · ${floor} 层`
}

// ==================== 大厅本地偏好：收藏与最近点击 ====================

export function readFavGames(): string[] {
  const arr = readJson<unknown>(LS_FAVS)
  if (!Array.isArray(arr)) return []
  return arr.filter((x): x is string => typeof x === "string")
}

export function writeFavGames(codes: string[]): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(LS_FAVS, JSON.stringify([...new Set(codes)]))
  } catch {
    /* 忽略无痕/配额异常 */
  }
}

export function readRecentClicks(): Record<string, number> {
  const obj = readJson<Record<string, unknown>>(LS_RECENT)
  if (!obj || typeof obj !== "object") return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v
  }
  return out
}

export function recordGameClick(code: string): Record<string, number> {
  const next = { ...readRecentClicks(), [code]: Date.now() }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_RECENT, JSON.stringify(next))
    } catch {
      /* 忽略存储异常 */
    }
  }
  return next
}

// ==================== 各游戏进度纯解析函数 ====================

function parseSpireLocal(): GameProgress {
  if (typeof window === "undefined") return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  let best = 0
  try {
    best = Number(window.localStorage.getItem(LS_SPIRE_BEST) || 0)
  } catch {
    best = 0
  }
  if (!Number.isFinite(best) || best <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const totalFloors = SPIRE_TOTAL_ACTS * SPIRE_MAX_FLOOR
  const cleared = best >= totalFloors
  const label = spireDepthLabel(best)
  return {
    hasProgress: true,
    metrics: [
      { label: "最深纪录", value: label },
      { label: "总进度", value: `${Math.min(best, totalFloors)}/${totalFloors} 层` },
    ],
    badge: cleared ? { text: "已登顶", tone: "amber" } : undefined,
    lastPlayedAt: 0,
    sourceLabel: "本机纪录",
    resumeHint: cleared ? `已通关全部 ${SPIRE_TOTAL_ACTS} 幕，可挑战新流派` : `历史最深纪录：${label}`,
  }
}

function parseVsLocal(): GameProgress {
  const raw = readJson<{ coins?: number; stats?: { runs?: number; wins?: number; bestTime?: number; totalKills?: number } }>(LS_VS_SAVE)
  if (!raw || typeof raw !== "object") return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  const s = raw.stats ?? {}
  const runs = safeNum(s.runs)
  const wins = safeNum(s.wins)
  const bestTime = safeNum(s.bestTime)
  const kills = safeNum(s.totalKills)
  const coins = safeNum(raw.coins)
  if (runs <= 0 && bestTime <= 0 && kills <= 0 && coins <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const metrics: ProgressMetric[] = [
    { label: "最长生存", value: bestTime > 0 ? fmtMMSS(bestTime) : "—" },
    { label: "累计击杀", value: fmtInt(kills) },
    { label: "出战", value: `${fmtInt(runs)} 局` },
  ]
  return {
    hasProgress: true,
    metrics,
    badge: wins > 0 ? { text: `通关 ${wins} 次`, tone: "emerald" } : undefined,
    lastPlayedAt: 0,
    sourceLabel: "本机存档",
    resumeHint: bestTime > 0 ? `最长生存 ${fmtMMSS(bestTime)} · 累计击杀 ${fmtInt(kills)}` : `已游玩 ${fmtInt(runs)} 局`,
  }
}

function parseThunderLocal(): GameProgress {
  const hi = readJson<Record<string, unknown>>(LS_THUNDER_HISCORE)
  const prog = readJson<{ unlocked?: number; cleared?: Record<string, boolean> }>(LS_THUNDER_PROGRESS)
  const stats = readJson<{ runs?: number; kills?: number }>(LS_THUNDER_STATS)

  let bestScore = 0
  if (hi && typeof hi === "object") {
    for (const v of Object.values(hi)) bestScore = Math.max(bestScore, safeNum(v))
  }
  const clearedCount = prog?.cleared && typeof prog.cleared === "object"
    ? Object.values(prog.cleared).filter(Boolean).length
    : 0
  const unlocked = Math.max(1, Math.min(3, Math.floor(safeNum(prog?.unlocked) || 1)))
  const runs = safeNum(stats?.runs)

  if (bestScore <= 0 && clearedCount <= 0 && runs <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  return {
    hasProgress: true,
    metrics: [
      { label: "最高分", value: fmtInt(bestScore) },
      { label: "关卡进度", value: clearedCount > 0 ? `已通 ${clearedCount}/3 关` : `解锁第 ${unlocked} 关` },
      ...(runs > 0 ? [{ label: "出击", value: `${fmtInt(runs)} 次` }] : []),
    ],
    badge: clearedCount >= 3 ? { text: "全关制霸", tone: "amber" } : undefined,
    lastPlayedAt: 0,
    sourceLabel: "本机存档",
    resumeHint: bestScore > 0 ? `最高分 ${fmtInt(bestScore)} · 已解锁至第 ${unlocked} 关` : `已出击 ${fmtInt(runs)} 次`,
  }
}

function parseLootData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    if (updatedAtMs > 0) {
      return {
        hasProgress: true,
        metrics: [{ label: "存档状态", value: isCloud ? "云端已保存" : "本地已保存" }],
        badge: isCloud ? { text: "云端同步", tone: "sky" } : undefined,
        lastPlayedAt: updatedAtMs,
        sourceLabel: isCloud ? "云端存档" : "游客本地档",
        resumeHint: "已有摸金行动进度，点击直接返回仓库出击",
      }
    }
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const s = obj.stats ?? {}
  const runs = safeNum(s.runs)
  const extracts = safeNum(s.extracts)
  const coins = safeNum(obj.coins)
  const stashCount = Array.isArray(obj.stash) ? obj.stash.length : 0
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && stashCount <= 0 && updatedAtMs <= 0 && coins <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const rate = runs > 0 ? `${Math.round((extracts / runs) * 100)}%` : "—"
  return {
    hasProgress: true,
    metrics: [
      { label: "金币", value: fmtInt(coins) },
      { label: "出击", value: `${fmtInt(runs)} 次` },
      { label: "撤离率", value: rate },
    ],
    badge: isCloud ? { text: "云端已同步", tone: "sky" } : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: runs > 0 ? `资产 ${fmtInt(coins)} 金币 · 累计撤离 ${fmtInt(extracts)}/${fmtInt(runs)} 次` : `仓库已有 ${fmtInt(coins)} 金币，随时准备入场`,
  }
}

function parseBastionData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const wins = safeNum(obj.wins)
  const bestWave = safeNum(obj.bestWave)
  const bestScore = safeNum(obj.bestScore)
  const totalKills = safeNum(obj.totalKills)
  const clearedCount = Array.isArray(obj.clearedMaps) ? obj.clearedMaps.length : 0
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestWave <= 0 && bestScore <= 0 && totalKills <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  return {
    hasProgress: true,
    metrics: [
      { label: "最高波次", value: `第 ${bestWave} 波` },
      { label: "最高分", value: fmtInt(bestScore) },
      { label: "累计击杀", value: fmtInt(totalKills) },
    ],
    badge: clearedCount >= 3
      ? { text: "全图通关", tone: "amber" }
      : wins > 0
        ? { text: `已通 ${clearedCount}/3 图`, tone: "emerald" }
        : isCloud
          ? { text: "云端已同步", tone: "sky" }
          : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: bestScore > 0 ? `最高分 ${fmtInt(bestScore)} · 累计击杀 ${fmtInt(totalKills)}（已通 ${clearedCount}/3 图）` : `已出战 ${fmtInt(runs)} 局`,
  }
}

function parseTacticsData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const wins = safeNum(obj.wins)
  const bestStage = safeNum(obj.bestStage)
  const bestScore = safeNum(obj.bestScore)
  const totalMerges = safeNum(obj.totalMerges)
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestStage <= 0 && bestScore <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const stageLabel = bestStage > 10 ? `无尽 ${bestStage} 关` : `第 ${bestStage}/10 关`
  return {
    hasProgress: true,
    metrics: [
      { label: "最高关卡", value: stageLabel },
      { label: "最高分", value: fmtInt(bestScore) },
      { label: "累计升星", value: `${fmtInt(totalMerges)} 次` },
    ],
    badge: wins > 0
      ? { text: `已通关 ${wins} 次`, tone: "amber" }
      : isCloud
        ? { text: "云端已同步", tone: "sky" }
        : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: wins > 0 ? `已通关 ${wins} 次 · 最高 ${stageLabel} · 最高分 ${fmtInt(bestScore)}` : `最高抵至${stageLabel} · 最高分 ${fmtInt(bestScore)}`,
  }
}

function parseSkyDriftData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const bestScore = safeNum(obj.bestScore)
  const bestDist = safeNum(obj.bestDist)
  const bestCombo = safeNum(obj.bestCombo)
  const totalKills = safeNum(obj.totalKills)
  const totalBosses = safeNum(obj.totalBosses)
  const clearedSectors = Array.isArray(obj.sectorCleared)
    ? new Set(obj.sectorCleared.filter((n: unknown) => typeof n === "number" && n >= 1 && n <= 5)).size
    : 0
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestScore <= 0 && bestDist <= 0 && totalKills <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const hasCombatStats = totalKills > 0 || totalBosses > 0 || clearedSectors > 0
  const metrics: ProgressMetric[] = hasCombatStats
    ? [
        { label: "最高分", value: fmtInt(bestScore) },
        { label: "累计击毁", value: fmtInt(totalKills) },
        { label: clearedSectors > 0 ? "制霸战区" : "击沉首领", value: clearedSectors > 0 ? `${clearedSectors}/5` : `${fmtInt(totalBosses)} 艘` },
      ]
    : [
        { label: "最高分", value: fmtInt(bestScore) },
        { label: "最远航程", value: `${fmtInt(bestDist)}m` },
        { label: "最高连击", value: `×${Math.max(1, bestCombo)}` },
      ]
  return {
    hasProgress: true,
    metrics,
    badge: clearedSectors >= 5
      ? { text: "五境制霸", tone: "amber" }
      : totalBosses > 0
        ? { text: `击沉 ${totalBosses} 首领`, tone: "emerald" }
        : bestDist >= 1300
          ? { text: "云端老鸟", tone: "amber" }
          : isCloud
            ? { text: "云端同步", tone: "sky" }
            : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: hasCombatStats
      ? `最佳 ${fmtInt(bestScore)} 分 · 累计击毁 ${fmtInt(totalKills)} 架 · 已制霸 ${clearedSectors}/5 战区`
      : `最佳 ${fmtInt(bestScore)} 分 · 最远 ${fmtInt(bestDist)}m`,
  }
}

function parseBrassDropData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const wins = safeNum(obj.wins)
  const bestScore = safeNum(obj.bestScore)
  const bestDrop = safeNum(obj.bestDropScore)
  const bestStage = safeNum(obj.bestStage)
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestScore <= 0 && bestStage <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  return {
    hasProgress: true,
    metrics: [
      { label: "最高分", value: fmtInt(bestScore) },
      { label: "单球纪录", value: fmtInt(bestDrop) },
      { label: "最高关数", value: `第 ${Math.max(1, bestStage)}/8 关` },
    ],
    badge: wins > 0
      ? { text: `通关 ${wins} 次`, tone: "amber" }
      : isCloud
        ? { text: "云端同步", tone: "sky" }
        : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: `最高总分 ${fmtInt(bestScore)} · 单球爆分 ${fmtInt(bestDrop)}`,
  }
}

function parseJadeHandData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const wins = safeNum(obj.wins)
  const bestScore = safeNum(obj.bestScore)
  const bestHand = safeNum(obj.bestHandScore)
  const bestAnte = safeNum(obj.bestAnte)
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestScore <= 0 && bestAnte <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  return {
    hasProgress: true,
    metrics: [
      { label: "最高总分", value: fmtInt(bestScore) },
      { label: "最强一手", value: fmtInt(bestHand) },
      { label: "最高幕次", value: `第 ${Math.max(1, bestAnte)}/6 幕` },
    ],
    badge: wins > 0
      ? { text: `满贯 ${wins} 次`, tone: "emerald" }
      : isCloud
        ? { text: "云端同步", tone: "sky" }
        : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: `最高总分 ${fmtInt(bestScore)} · 单手纪录 ${fmtInt(bestHand)}`,
  }
}

function parseRedlineData(raw: any, updatedAtMs: number, isCloud: boolean): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  if (!obj || typeof obj !== "object") {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const runs = safeNum(obj.runs)
  const bestScore = safeNum(obj.bestScore)
  const totalKills = safeNum(obj.totalKills)
  const clearedCount = Array.isArray(obj.clearedMaps) ? obj.clearedMaps.length : 0
  const ts = Math.max(updatedAtMs, safeNum(obj.updatedAt))
  if (runs <= 0 && bestScore <= 0 && totalKills <= 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  return {
    hasProgress: true,
    metrics: [
      { label: "最高战绩", value: fmtInt(bestScore) },
      { label: "累计击毁", value: fmtInt(totalKills) },
      { label: "制霸战区", value: `${clearedCount}/3` },
    ],
    badge: clearedCount >= 3
      ? { text: "全图制霸", tone: "amber" }
      : clearedCount > 0
        ? { text: `已制霸 ${clearedCount}/3`, tone: "emerald" }
        : isCloud
          ? { text: "云端同步", tone: "sky" }
          : undefined,
    lastPlayedAt: ts,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint: `最高战绩 ${fmtInt(bestScore)} · 累计击毁 ${fmtInt(totalKills)} 敌`,
  }
}

function parseDungeonData(
  raw: any,
  offlineSec: number,
  updatedAtMs: number,
  serverNowMs: number,
  isCloud: boolean,
): GameProgress {
  const obj = typeof raw === "string"
    ? (() => { try { return JSON.parse(raw) } catch { return null } })()
    : raw
  const now = serverNowMs > 0 ? serverNowMs : Date.now()
  if (!obj || typeof obj !== "object") {
    if (updatedAtMs > 0) {
      const capped = offlineSec >= DUNGEON_OFFLINE_CAP_SEC
      const remind = offlineSec >= DUNGEON_REMIND_MIN_SEC
      return {
        hasProgress: true,
        metrics: [
          { label: "存档", value: "云端已保存" },
          ...(remind ? [{ label: "已离线", value: fmtDurationCN(offlineSec) }] : []),
        ],
        badge: remind ? { text: capped ? "离线已满 12h" : "离线收益待领", tone: "amber" } : { text: "云端已同步", tone: "sky" },
        urgent: remind,
        lastPlayedAt: updatedAtMs,
        sourceLabel: "云端存档",
        resumeHint: remind ? `离线已累计 ${fmtDurationCN(offlineSec)}，上线即可结算收益` : "地牢正在运转中，点击巡视领地",
      }
    }
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }

  const gold = safeNum(obj.res?.gold)
  const deepest = safeNum(obj.stats?.deepestFloor)
  const heroes = Array.isArray(obj.heroes) ? obj.heroes.length : 0
  const parties: Array<{ endsAt?: number; collected?: boolean }> = Array.isArray(obj.parties) ? obj.parties : []
  const readyParties = parties.filter((p) => !p.collected && safeNum(p.endsAt) > 0 && safeNum(p.endsAt) <= now).length
  const activeParties = parties.filter((p) => !p.collected && safeNum(p.endsAt) > now).length

  const capped = offlineSec >= DUNGEON_OFFLINE_CAP_SEC
  const remindOffline = isCloud && offlineSec >= DUNGEON_REMIND_MIN_SEC

  let badge: ProgressBadge | undefined
  let urgent = false
  let resumeHint = `持有 ${fmtInt(gold)} 金币 · 已探至第 ${Math.max(1, deepest)} 层`

  if (readyParties > 0) {
    badge = { text: `${readyParties} 队已凯旋`, tone: "emerald" }
    urgent = true
    resumeHint = `${readyParties} 支派遣小队已完成探索，上线领取战利品`
  } else if (remindOffline) {
    badge = { text: capped ? "离线已满 12h" : "离线收益待领", tone: "amber" }
    urgent = true
    resumeHint = `离线已累计 ${fmtDurationCN(offlineSec)}，上线一键结算产金`
  } else if (activeParties > 0) {
    badge = { text: `${activeParties} 队探索中`, tone: "sky" }
    resumeHint = `${activeParties} 支小队正在深入地牢 · 当前 ${fmtInt(gold)} 金币`
  } else if (isCloud) {
    badge = { text: "云端已同步", tone: "sky" }
  }

  return {
    hasProgress: true,
    metrics: [
      { label: "金币", value: fmtInt(gold) },
      { label: "最深探索", value: deepest > 0 ? `第 ${deepest} 层` : "刚起步" },
      { label: "英雄", value: `${heroes} 名` },
    ],
    badge,
    urgent,
    lastPlayedAt: updatedAtMs,
    sourceLabel: isCloud ? "云端存档" : "游客本地档",
    resumeHint,
  }
}

type TrpgPlayRow = {
  id: number
  scenario_title?: string
  state?: string
  steps?: number
  updated_at?: string
  created_at?: string
}

function parseTrpgPlays(plays: TrpgPlayRow[]): GameProgress {
  if (!Array.isArray(plays) || plays.length === 0) {
    return { hasProgress: false, metrics: [], lastPlayedAt: 0 }
  }
  const sorted = [...plays].sort(
    (a, b) => parseTime(b.updated_at || b.created_at) - parseTime(a.updated_at || a.created_at),
  )
  const playing = sorted.filter((p) => p.state === "playing")
  const endedCount = sorted.filter((p) => p.state === "ended").length
  const latest = playing[0] ?? sorted[0]
  const latestTs = parseTime(latest?.updated_at || latest?.created_at)

  if (playing.length > 0) {
    const cur = playing[0]
    const title = cur.scenario_title || "未命名剧本"
    const steps = safeNum(cur.steps)
    return {
      hasProgress: true,
      metrics: [
        { label: "进行中", value: `${playing.length} 场` },
        { label: "最近进度", value: `第 ${steps} 步` },
        ...(endedCount > 0 ? [{ label: "已完结", value: `${endedCount} 场` }] : []),
      ],
      badge: { text: `${playing.length} 场冒险中`, tone: "emerald" },
      urgent: true,
      lastPlayedAt: latestTs,
      sourceLabel: `云端对局 · ${timeAgo(cur.updated_at || cur.created_at)}`,
      resumeHref: "/play/trpg/play",
      resumeHint: `继续《${title}》（第 ${steps} 步）`,
    }
  }

  return {
    hasProgress: true,
    metrics: [
      { label: "已完成", value: `${endedCount} 场冒险` },
      { label: "最近游玩", value: timeAgo(latest?.updated_at || latest?.created_at) },
    ],
    badge: { text: "云端记录", tone: "sky" },
    lastPlayedAt: latestTs,
    sourceLabel: "云端对局",
    resumeHint: `已完成 ${endedCount} 场冒险，挑选新剧本开启下一段剧情`,
  }
}

// ==================== 聚合拉取入口 ====================

type SaveSummaryRow = { game_code: string; updated_at: string }

/**
 * 加载大厅运行时数据：
 * - 始终匿名拉取 `/api/c/game/access` + 读取本地各游戏存档；
 * - 仅在已登录时拉取 `/api/c/me/saves` 与 `/api/c/trpg/plays`；
 * - 仅当云端摘要中存在 `loot` / `dungeon` 时，才并发补拉详情以呈现精准指标与离线时长。
 */
export async function loadLobbyRuntime(user: CUser | null): Promise<LobbyRuntime> {
  const progress: Record<string, GameProgress> = {
    spire: parseSpireLocal(),
    vs: parseVsLocal(),
    thunder: parseThunderLocal(),
  }

  const accessPromise = fetchGameAccess().catch(() => ({} as GameAccessMap))

  if (!user) {
    // 游客态：直接读取本地游客档，不触发任何需要登录的接口
    const localLoot = readJson(LS_LOOT_LOCAL)
    progress.loot = parseLootData(localLoot, 0, false)
    const localBastion = readJson(LS_BASTION_LOCAL)
    progress.bastion = parseBastionData(localBastion, 0, false)
    const localTactics = readJson(LS_TACTICS_LOCAL)
    progress.tactics = parseTacticsData(localTactics, 0, false)
    const localSky = readJson(LS_SKYDRIFT_LOCAL)
    progress.skydrift = parseSkyDriftData(localSky, 0, false)
    const localBrass = readJson(LS_BRASSDROP_LOCAL)
    progress.brassdrop = parseBrassDropData(localBrass, 0, false)
    const localJade = readJson(LS_JADEHAND_LOCAL)
    progress.jadehand = parseJadeHandData(localJade, 0, false)
    const localRedline = readJson(LS_REDLINE_LOCAL)
    progress.redline = parseRedlineData(localRedline, 0, false)
    const localDungeon = readJson(LS_DUNGEON_LOCAL)
    progress.dungeon = parseDungeonData(localDungeon, 0, 0, 0, false)
    progress.trpg = { hasProgress: false, metrics: [], lastPlayedAt: 0 }
    return {
      loaded: true,
      access: await accessPromise,
      progress,
      cloudCount: 0,
    }
  }

  // 登录态：并发拉取游戏权限、云端存档摘要与 TRPG 对局列表
  const [access, savesRes, trpgRes] = await Promise.all([
    accessPromise,
    apiJson<{ saves?: SaveSummaryRow[] }>("/api/c/me/saves").catch(() => null),
    apiJson<{ plays?: TrpgPlayRow[] }>("/api/c/trpg/plays").catch(() => null),
  ])

  const savesMap = new Map<string, number>()
  for (const row of savesRes?.saves ?? []) {
    if (row?.game_code) savesMap.set(row.game_code, parseTime(row.updated_at))
  }

  progress.trpg = parseTrpgPlays(trpgRes?.plays ?? [])

  // 按需补拉 loot / bastion / tactics / skydrift / dungeon 详情（无云端记录时不发冗余请求）
  const hasCloudLoot = savesMap.has("loot")
  const hasCloudBastion = savesMap.has("bastion")
  const hasCloudTactics = savesMap.has("tactics")
  const hasCloudSky = savesMap.has("skydrift")
  const hasCloudBrass = savesMap.has("brassdrop")
  const hasCloudJade = savesMap.has("jadehand")
  const hasCloudRedline = savesMap.has("redline")
  const hasCloudDungeon = savesMap.has("dungeon")

  const [lootRes, bastionRes, tacticsRes, skyRes, brassRes, jadeRes, redlineRes, dungeonRes] = await Promise.all([
    hasCloudLoot
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=loot").catch(() => null)
      : Promise.resolve(null),
    hasCloudBastion
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=bastion").catch(() => null)
      : Promise.resolve(null),
    hasCloudTactics
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=tactics").catch(() => null)
      : Promise.resolve(null),
    hasCloudSky
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=skydrift").catch(() => null)
      : Promise.resolve(null),
    hasCloudBrass
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=brassdrop").catch(() => null)
      : Promise.resolve(null),
    hasCloudJade
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=jadehand").catch(() => null)
      : Promise.resolve(null),
    hasCloudRedline
      ? apiJson<{ data?: string | object }>("/api/c/game/save?game=redline").catch(() => null)
      : Promise.resolve(null),
    hasCloudDungeon
      ? apiJson<{ data?: unknown; offlineSec?: number; lastSeenAt?: number; serverNow?: number }>("/api/c/dungeon/save").catch(() => null)
      : Promise.resolve(null),
  ])

  if (hasCloudLoot) {
    progress.loot = parseLootData(lootRes?.data, savesMap.get("loot") ?? 0, true)
  } else {
    progress.loot = parseLootData(readJson(LS_LOOT_LOCAL), 0, false)
  }

  if (hasCloudBastion) {
    progress.bastion = parseBastionData(bastionRes?.data, savesMap.get("bastion") ?? 0, true)
  } else {
    progress.bastion = parseBastionData(readJson(LS_BASTION_LOCAL), 0, false)
  }

  if (hasCloudTactics) {
    progress.tactics = parseTacticsData(tacticsRes?.data, savesMap.get("tactics") ?? 0, true)
  } else {
    progress.tactics = parseTacticsData(readJson(LS_TACTICS_LOCAL), 0, false)
  }

  if (hasCloudSky) {
    progress.skydrift = parseSkyDriftData(skyRes?.data, savesMap.get("skydrift") ?? 0, true)
  } else {
    progress.skydrift = parseSkyDriftData(readJson(LS_SKYDRIFT_LOCAL), 0, false)
  }

  if (hasCloudBrass) {
    progress.brassdrop = parseBrassDropData(brassRes?.data, savesMap.get("brassdrop") ?? 0, true)
  } else {
    progress.brassdrop = parseBrassDropData(readJson(LS_BRASSDROP_LOCAL), 0, false)
  }

  if (hasCloudJade) {
    progress.jadehand = parseJadeHandData(jadeRes?.data, savesMap.get("jadehand") ?? 0, true)
  } else {
    progress.jadehand = parseJadeHandData(readJson(LS_JADEHAND_LOCAL), 0, false)
  }

  if (hasCloudRedline) {
    progress.redline = parseRedlineData(redlineRes?.data, savesMap.get("redline") ?? 0, true)
  } else {
    progress.redline = parseRedlineData(readJson(LS_REDLINE_LOCAL), 0, false)
  }

  if (hasCloudDungeon) {
    const lastSeen = safeNum(dungeonRes?.lastSeenAt) || (savesMap.get("dungeon") ?? 0)
    const offlineSec = safeNum(dungeonRes?.offlineSec)
    const serverNow = safeNum(dungeonRes?.serverNow)
    progress.dungeon = parseDungeonData(dungeonRes?.data, offlineSec, lastSeen, serverNow, true)
  } else {
    progress.dungeon = parseDungeonData(readJson(LS_DUNGEON_LOCAL), 0, 0, 0, false)
  }

  const cloudCodes = new Set<string>([...savesMap.keys()])
  if (progress.trpg.hasProgress) cloudCodes.add("trpg")

  return {
    loaded: true,
    access,
    progress,
    cloudCount: cloudCodes.size,
  }
}

/** 获取某款游戏综合活跃时间（结合服务端存档时间与本地点击进入时间） */
export function activityTimeOf(
  code: string,
  progress: Record<string, GameProgress>,
  recentClicks: Record<string, number>,
): number {
  return Math.max(progress[code]?.lastPlayedAt ?? 0, recentClicks[code] ?? 0)
}

/** 格式化大厅时间提示（如「3 分钟前」） */
export function fmtActivityAgo(ts: number): string {
  if (!ts || ts <= 0) return ""
  const diff = Date.now() - ts
  if (diff < 60_000) return "刚刚玩过"
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 小时前`
  if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)} 天前`
  const d = new Date(ts)
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
