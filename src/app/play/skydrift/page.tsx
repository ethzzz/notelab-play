"use client"
// 《星海巡航》主游玩页（/play/skydrift）
// - 全屏 Three.js WebGL 实时 3D 追尾空战射击（Star Fox × 雷霆战机风格）；
// - 自动连射主炮 + 3 种可升星武器 + 敌机编队/重装炮艇 + 多阶段巨型战舰 BOSS + EMP 清屏星爆；
// - 复用 @shared/gameSave（game_code="skydrift"）双轨存档。

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  Award,
  CalendarCheck,
  Crosshair,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  Zap,
} from "lucide-react"
import { track } from "@shared/track"
import { SkyDriftEngine } from "@play/lib/skydrift-engine"
import {
  CRAFT_ORDER,
  CRAFT_SPECS,
  EMP_COST,
  GAME_CODE,
  WEAPON_SPECS,
  type CraftId,
  type SkyFinishSummary,
  type SkySnapshot,
} from "@play/lib/skydrift-types"
import { isSkyMuted, setSkyMuted, sfxUiConfirm, sfxUiSelect } from "@play/lib/skydrift-audio"
import { blankSkySave, loadSkySave, saveSkySave, type SkyDriftSave } from "@play/lib/skydrift-save"
import { SCENES, SCENE_ORDER } from "@play/lib/skydrift-scenes"
import {
  ACHIEVEMENTS,
  calcRunShards,
  calcUpgradeBonuses,
  evaluateAchievements,
  getDailyChallenge,
  getTodayKey,
  isDailyGoalMet,
  MAX_UPGRADE_LEVEL,
  UPGRADE_SPECS,
  type AchievementSpec,
  type DailyChallenge,
  type UpgradeKey,
} from "@play/lib/skydrift-meta"
import { AchievementsModal, UpgradesModal } from "./HangarModals"

interface FinishView extends SkyFinishSummary {
  newBest: boolean
  newBestScore: boolean
  newBestKills: boolean
  newBestSector: boolean
  shardsEarned: number
  dailyBonus: number
  unlockedBadges: AchievementSpec[]
}

function calcFlightRank(sum: SkyFinishSummary): { grade: string; label: string; colorClass: string } {
  if (sum.score >= 45000 || sum.bosses >= 2) {
    return { grade: "S", label: "苍穹王牌", colorClass: "from-amber-300 via-yellow-400 to-orange-500 text-slate-950 shadow-amber-400/45" }
  }
  if (sum.score >= 16000 || sum.bosses >= 1 || sum.kills >= 30) {
    return { grade: "A", label: "星际突击", colorClass: "from-fuchsia-400 via-purple-500 to-cyan-400 text-white shadow-purple-500/40" }
  }
  if (sum.score >= 5000 || sum.kills >= 10) {
    return { grade: "B", label: "巡航猎手", colorClass: "from-sky-400 to-blue-500 text-white shadow-sky-500/35" }
  }
  return { grade: "C", label: "见习飞手", colorClass: "from-slate-500 to-slate-600 text-white shadow-slate-500/20" }
}

const INIT_SNAP: SkySnapshot = {
  phase: "menu",
  craftId: "zephyr",
  biomeName: "星轨夜航",
  stageTitle: "SECTOR 01 · 星轨夜航",
  stage: 1,
  score: 0,
  distance: 0,
  speedKmh: 390,
  combo: 0,
  bestCombo: 0,
  rings: 0,
  kills: 0,
  bosses: 0,
  shield: 4,
  maxShield: 4,
  weapon: "pulse",
  weaponLevel: 1,
  overdrive: 60,
  empActive: false,
  waveProgress: 0,
  sectorBanner: "",
  toast: "",
  bossActive: false,
  bossWarning: false,
  bossName: "",
  bossHp: 0,
  bossMaxHp: 0,
  bossPhase: 1,
}

export default function SkyDriftPage() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<SkyDriftEngine | null>(null)
  const saveRef = useRef<SkyDriftSave>(blankSkySave())

  const [snap, setSnap] = useState<SkySnapshot>(INIT_SNAP)
  const [craft, setCraft] = useState<CraftId>("zephyr")
  const [sector, setSector] = useState(1)
  const [save, setSave] = useState<SkyDriftSave>(blankSkySave())
  const [finish, setFinish] = useState<FinishView | null>(null)
  const [muted, setMuted] = useState(false)
  const [touchHintVisible, setTouchHintVisible] = useState(true)
  const [modal, setModal] = useState<"none" | "upgrades" | "badges">("none")
  const [daily, setDaily] = useState<DailyChallenge | null>(null)

  useEffect(() => {
    setMuted(isSkyMuted())
    setDaily(getDailyChallenge(getTodayKey()))
    let alive = true
    loadSkySave()
      .then((s) => {
        if (!alive) return
        // 老存档仅在内存补算星辉核心与已达标勋章，不主动覆盖云端/本地存档
        const retroShards =
          s.totalShardsEarned === 0 && (s.totalKills > 0 || s.totalBosses > 0)
            ? Math.min(320, s.totalKills + s.totalBosses * 25)
            : s.shards
        const { all } = evaluateAchievements(s.achievements, {
          runs: s.runs,
          bestScore: s.bestScore,
          bestCombo: s.bestCombo,
          totalKills: s.totalKills,
          totalBosses: s.totalBosses,
          sectorClearedCount: s.sectorCleared.length,
          dailyStreak: s.dailyStreak,
        })
        const hydrated: SkyDriftSave = {
          ...s,
          shards: retroShards,
          totalShardsEarned: s.totalShardsEarned === 0 ? retroShards : s.totalShardsEarned,
          achievements: all,
        }
        saveRef.current = hydrated
        setSave(hydrated)
        engineRef.current?.setUpgrades(hydrated.upgrades)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const handleBossClear = useCallback((sectorIdx: number) => {
    const prev = saveRef.current
    if (prev.sectorCleared.includes(sectorIdx)) return
    const nextCleared = [...prev.sectorCleared, sectorIdx].sort((a, b) => a - b)
    const next: SkyDriftSave = {
      ...prev,
      version: 3,
      sectorCleared: nextCleared,
      updatedAt: Date.now(),
    }
    saveRef.current = next
    setSave(next)
    saveSkySave(next).catch(() => {})
  }, [])

  const handleFinish = useCallback((sum: SkyFinishSummary) => {
    const prev = saveRef.current
    const startKey = String(Math.max(1, Math.min(5, sum.startStage ?? 1)))
    const prevSectorBest = prev.sectorBestScore[startKey] ?? 0
    const newBestScore = sum.score > prev.bestScore
    const newBestKills = sum.kills > prev.bestKills
    const newBestSector = sum.score > prevSectorBest && sum.score > 0
    const clearedSet = new Set<number>(prev.sectorCleared)
    for (const c of sum.clearedStages ?? []) {
      if (c >= 1 && c <= 5) clearedSet.add(c)
    }
    const nextSectorBest = { ...prev.sectorBestScore }
    if (sum.score > prevSectorBest) nextSectorBest[startKey] = sum.score

    const today = getDailyChallenge(getTodayKey())
    const dailyClearedNow = prev.dailyClearedKey !== today.dateKey && isDailyGoalMet(today, sum)
    const dailyBonus = dailyClearedNow ? today.rewardShards : 0
    const shardsEarned = calcRunShards(sum, dailyBonus)
    const nextDailyStreak = dailyClearedNow ? prev.dailyStreak + 1 : prev.dailyStreak
    const nextClearedList = Array.from(clearedSet).sort((a, b) => a - b)

    const ach = evaluateAchievements(prev.achievements, {
      runs: prev.runs + 1,
      bestScore: Math.max(prev.bestScore, sum.score),
      bestCombo: Math.max(prev.bestCombo, sum.bestCombo),
      totalKills: prev.totalKills + sum.kills,
      totalBosses: prev.totalBosses + sum.bosses,
      sectorClearedCount: nextClearedList.length,
      dailyStreak: nextDailyStreak,
    })

    const next: SkyDriftSave = {
      version: 4,
      runs: prev.runs + 1,
      bestScore: Math.max(prev.bestScore, sum.score),
      bestDist: Math.max(prev.bestDist, sum.distance),
      bestCombo: Math.max(prev.bestCombo, sum.bestCombo),
      totalRings: prev.totalRings + sum.rings,
      bestKills: Math.max(prev.bestKills, sum.kills),
      bestStage: Math.max(prev.bestStage, sum.stage),
      totalKills: prev.totalKills + sum.kills,
      totalBosses: prev.totalBosses + sum.bosses,
      sectorCleared: nextClearedList,
      sectorBestScore: nextSectorBest,
      shards: prev.shards + shardsEarned,
      totalShardsEarned: prev.totalShardsEarned + shardsEarned,
      upgrades: prev.upgrades,
      achievements: ach.all,
      dailyClearedKey: dailyClearedNow ? today.dateKey : prev.dailyClearedKey,
      dailyStreak: nextDailyStreak,
      updatedAt: Date.now(),
    }
    saveRef.current = next
    setSave(next)
    setFinish({
      ...sum,
      newBest: newBestScore || newBestKills || newBestSector,
      newBestScore,
      newBestKills,
      newBestSector,
      shardsEarned,
      dailyBonus,
      unlockedBadges: ach.newlyUnlocked,
    })
    saveSkySave(next).catch(() => {})
    track("game_over", {
      game_code: GAME_CODE,
      craft: sum.craftId,
      score: sum.score,
      kills: sum.kills,
      stage: sum.stage,
      bosses: sum.bosses,
    })
  }, [])

  // 挂载 Three.js 引擎 + 切后台自动暂停保护
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const engine = new SkyDriftEngine(el, "zephyr", setSnap, handleFinish, handleBossClear)
    engine.setUpgrades(saveRef.current.upgrades)
    engineRef.current = engine
    const onVis = () => {
      if (document.hidden) engine.pauseIfPlaying()
    }
    document.addEventListener("visibilitychange", onVis)
    return () => {
      document.removeEventListener("visibilitychange", onVis)
      engine.dispose()
      engineRef.current = null
    }
  }, [handleFinish, handleBossClear])

  // 相对拖拽操控（手机单指/鼠标按住任意处拖动，避免手指遮挡战机与跳点）
  const pointerCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return {
      nx: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      ny: -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    }
  }

  const pickCraft = (id: CraftId) => {
    if (id !== craft) sfxUiSelect()
    setCraft(id)
    engineRef.current?.setCraft(id)
  }

  const pickSector = useCallback((stageNum: number) => {
    if (stageNum !== sector) sfxUiSelect()
    setSector(stageNum)
    engineRef.current?.previewStage(stageNum)
  }, [sector])

  const startGame = useCallback(() => {
    sfxUiConfirm()
    setFinish(null)
    engineRef.current?.startRun(sector)
    track("game_start", { game_code: GAME_CODE, craft, stage: sector })
  }, [craft, sector])

  const buyUpgrade = (key: UpgradeKey) => {
    const prev = saveRef.current
    const spec = UPGRADE_SPECS.find((u) => u.key === key)
    if (!spec) return
    const cur = prev.upgrades[key]
    if (cur >= MAX_UPGRADE_LEVEL) return
    const cost = spec.costs[cur]
    if (prev.shards < cost) return
    const nextUpgrades = { ...prev.upgrades, [key]: cur + 1 }
    const next: SkyDriftSave = {
      ...prev,
      version: 4,
      shards: prev.shards - cost,
      upgrades: nextUpgrades,
      updatedAt: Date.now(),
    }
    saveRef.current = next
    setSave(next)
    engineRef.current?.setUpgrades(nextUpgrades)
    sfxUiConfirm()
    saveSkySave(next).catch(() => {})
  }

  const launchDaily = () => {
    if (!daily) return
    sfxUiConfirm()
    setModal("none")
    setCraft(daily.craft)
    setSector(daily.sector)
    setFinish(null)
    engineRef.current?.setCraft(daily.craft)
    engineRef.current?.previewStage(daily.sector)
    engineRef.current?.startRun(daily.sector)
    track("game_start", { game_code: GAME_CODE, craft: daily.craft, stage: daily.sector, daily: true })
  }

  // 快捷启动、选关、关弹窗与重开
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (modal !== "none") {
        if (k === "escape") setModal("none")
        return
      }
      if (snap.phase === "menu") {
        if (k === "enter") {
          e.preventDefault()
          startGame()
        } else if (["1", "2", "3", "4", "5"].includes(k)) {
          pickSector(Number(k))
        }
      } else if (snap.phase === "gameover" && k === "r") {
        e.preventDefault()
        startGame()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [snap.phase, modal, startGame, pickSector])

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setSkyMuted(next)
  }

  const inPlay = snap.phase === "playing" || snap.phase === "paused"
  const empCharges = Math.floor(snap.overdrive / EMP_COST)
  const wSpec = WEAPON_SPECS[snap.weapon]
  const bossPct = snap.bossMaxHp > 0 ? Math.max(0, Math.min(100, (snap.bossHp / snap.bossMaxHp) * 100)) : 0
  const upBonus = calcUpgradeBonuses(save.upgrades)
  const canAffordUpgrade = UPGRADE_SPECS.some((s) => {
    const lv = save.upgrades[s.key]
    return lv < MAX_UPGRADE_LEVEL && save.shards >= s.costs[lv]
  })

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060d1f] select-none">
      {/* 全屏 Three.js WebGL 3D 空战舞台 */}
      <div
        ref={stageRef}
        className="absolute inset-0 z-0 cursor-crosshair"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          if (snap.phase !== "playing") return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          const pt = pointerCoords(e)
          if (pt) {
            setTouchHintVisible(false)
            engineRef.current?.beginTouchDrag(pt.nx, pt.ny)
          }
        }}
        onPointerMove={(e) => {
          if (snap.phase !== "playing") return
          if (e.pointerType === "mouse" && e.buttons === 0) return
          const pt = pointerCoords(e)
          if (pt) engineRef.current?.moveTouchDrag(pt.nx, pt.ny)
        }}
        onPointerUp={() => engineRef.current?.endTouchDrag()}
        onPointerCancel={() => engineRef.current?.endTouchDrag()}
      />

      {/* 游玩态顶部 HUD（留出 top-14 避开 PlayShell「游戏中心 / 全屏」胶囊） */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-20 px-3 md:px-5">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-2">
            {/* 左：护盾 + 得分 + 击毁 + 关卡/空域 */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-slate-950/42 px-2.5 py-1.5 text-white backdrop-blur-md">
                {Array.from({ length: snap.maxShield }).map((_, i) => (
                  <Shield
                    key={i}
                    size={14}
                    className={
                      i < snap.shield
                        ? "fill-sky-300/85 text-sky-200 drop-shadow-[0_0_6px_rgba(125,211,252,0.8)]"
                        : "text-white/22"
                    }
                  />
                ))}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/42 px-2.5 py-1.5 font-mono text-xs font-bold text-white backdrop-blur-md sm:text-sm">
                <Trophy size={13} className="text-amber-300" />
                {snap.score.toLocaleString("en-US")}
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-slate-950/42 px-2.5 py-1.5 font-mono text-xs font-semibold text-rose-200 backdrop-blur-md">
                <Crosshair size={12} className="text-rose-400" />
                {snap.kills}
              </div>
              <div className="hidden items-center gap-1 rounded-xl border border-white/20 bg-slate-950/32 px-2.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md sm:inline-flex">
                <Wind size={12} className="text-amber-200" />
                第 {snap.stage} 域 · {snap.biomeName}
              </div>
            </div>

            {/* 右：连击 + 暂停 + 静音 */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {snap.combo >= 2 && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-amber-300/60 bg-amber-500/38 px-2.5 py-1.5 font-mono text-xs font-black text-amber-100 shadow-lg backdrop-blur-md sm:text-sm">
                  <Flame size={13} className="text-amber-200" />
                  ×{snap.combo}
                </div>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={snap.phase === "paused" ? "继续" : "暂停"}
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-slate-950/42 text-white backdrop-blur-md transition hover:bg-slate-950/65"
              >
                {snap.phase === "paused" ? <Play size={15} fill="currentColor" /> : <Pause size={15} />}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "开启音效" : "静音"}
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-slate-950/42 text-white backdrop-blur-md transition hover:bg-slate-950/65"
              >
                {muted ? <VolumeX size={15} className="text-rose-300" /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>

          {/* 顶部居中：BOSS 血条 / 来袭警报 / 空域波次进度 */}
          <div className="mx-auto mt-2.5 flex max-w-md flex-col items-center">
            {snap.bossActive && (
              <div className="w-full rounded-xl border border-rose-400/55 bg-slate-950/62 px-3 py-2 shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="inline-flex items-center gap-1 text-rose-200">
                    <Skull size={12} className="text-rose-400" />
                    {snap.bossName}
                  </span>
                  <span className={`font-mono ${snap.bossPhase === 2 ? "text-amber-300" : "text-white/75"}`}>
                    {snap.bossPhase === 2 ? "PHASE II · 狂暴" : `${snap.bossHp} / ${snap.bossMaxHp}`}
                  </span>
                </div>
                <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-amber-100/60 transition-all duration-500 ease-out"
                    style={{ width: `${bossPct}%` }}
                  />
                  <div
                    className={`relative h-full rounded-full transition-all duration-75 ${
                      snap.bossPhase === 2
                        ? "bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 shadow-[0_0_12px_rgba(251,146,60,0.85)]"
                        : "bg-gradient-to-r from-rose-600 to-pink-400"
                    }`}
                    style={{ width: `${bossPct}%` }}
                  />
                </div>
              </div>
            )}

            {snap.bossWarning && !snap.bossActive && (
              <div className="inline-flex animate-pulse items-center gap-2 rounded-xl border border-rose-400/80 bg-rose-950/75 px-4 py-1.5 text-xs font-black tracking-wider text-rose-100 shadow-lg shadow-rose-600/35 backdrop-blur-md sm:text-sm">
                <AlertTriangle size={15} className="text-amber-300" />
                WARNING · 巨型战舰来袭！
              </div>
            )}

            {!snap.bossActive && !snap.bossWarning && (
              <div className="flex w-52 items-center gap-2 rounded-full border border-white/20 bg-slate-950/32 px-2.5 py-1 backdrop-blur-sm">
                <span className="font-mono text-[9.5px] font-bold text-white/75">BOSS</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-300 to-rose-400 transition-all duration-200"
                    style={{ width: `${Math.round(snap.waveProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {snap.sectorBanner && (
              <div className="mt-8 rounded-full border border-sky-300/45 bg-slate-950/62 px-5 py-1.5 font-mono text-xs font-black tracking-[0.22em] text-sky-100 shadow-lg shadow-sky-500/20 backdrop-blur-md sm:text-sm">
                {snap.sectorBanner}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 低护盾警示红晕 / BOSS 警报红边脉冲（不遮挡弹幕视线） */}
      {snap.phase === "playing" && (snap.shield === 1 || (snap.bossWarning && !snap.bossActive)) && (
        <div
          className="pointer-events-none absolute inset-0 z-10 animate-pulse"
          style={{
            boxShadow: snap.shield === 1
              ? "inset 0 0 88px rgba(244,63,94,0.42)"
              : "inset 0 0 72px rgba(244,63,94,0.28)",
          }}
        />
      )}

      {/* 游玩态底部：当前武器与等级 + 双格 EMP 能量条 + 清屏大招按钮 */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 px-3 sm:bottom-5 sm:px-4">
          {touchHintVisible && snap.phase === "playing" && !snap.toast && (
            <div className="mx-auto mb-2 flex justify-center sm:hidden">
              <div className="rounded-full border border-white/20 bg-slate-950/55 px-3 py-0.5 text-[10.5px] font-medium text-sky-100/90 backdrop-blur-sm">
                单指相对拖拽操控 · 不遮挡战机
              </div>
            </div>
          )}
          {snap.toast && (
            <div className="mx-auto mb-2.5 flex justify-center">
              <div className="rounded-full border border-amber-300/55 bg-slate-950/70 px-4 py-1 text-xs font-bold tracking-wide text-amber-200 shadow-lg backdrop-blur-md">
                {snap.toast}
              </div>
            </div>
          )}
          <div className="mx-auto flex max-w-2xl items-end justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-1 flex-col gap-1.5 rounded-2xl border border-white/25 bg-slate-950/42 px-3.5 py-2.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] font-semibold text-white/95">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: wSpec.color, boxShadow: `0 0 8px ${wSpec.color}` }}
                  />
                  <span>{wSpec.name}</span>
                  <span className="rounded bg-white/15 px-1.5 py-0.2 font-mono text-[10px] font-bold text-amber-200">
                    {snap.weaponLevel >= 4 ? "Lv.4 MAX" : `Lv.${snap.weaponLevel}`}
                  </span>
                </span>
                <span className={empCharges > 0 ? "text-sky-200" : "text-white/50"}>
                  {snap.empActive ? (
                    "EMP 星爆中！"
                  ) : empCharges > 0 ? (
                    <>
                      EMP 就绪 ×{empCharges}
                      <span className="hidden sm:inline"> (Space)</span>
                    </>
                  ) : (
                    "超能充能中…"
                  )}
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    snap.empActive
                      ? "bg-gradient-to-r from-cyan-200 via-sky-400 to-indigo-400 shadow-[0_0_12px_rgba(125,211,252,0.95)]"
                      : empCharges > 0
                        ? "bg-gradient-to-r from-sky-400 to-amber-300"
                        : "bg-gradient-to-r from-sky-500 to-cyan-300"
                  }`}
                  style={{ width: `${snap.overdrive}%` }}
                />
                {/* 50% 双格充能刻度线 */}
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-slate-950/75" />
              </div>
            </div>

            <button
              type="button"
              disabled={empCharges < 1 || snap.empActive}
              onClick={() => engineRef.current?.triggerEmp()}
              className={`pointer-events-auto inline-flex h-[54px] shrink-0 items-center gap-1.5 rounded-2xl border border-sky-300/60 bg-gradient-to-br from-sky-400/95 via-blue-500/95 to-indigo-500/95 px-4 text-sm font-black text-white shadow-lg shadow-sky-500/35 backdrop-blur transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:border-white/20 disabled:bg-slate-950/38 disabled:bg-none disabled:text-white/40 ${
                empCharges > 0 && !snap.empActive ? "ring-2 ring-sky-300/60 ring-offset-1 ring-offset-slate-950/40" : ""
              }`}
            >
              <Zap size={16} fill="currentColor" />
              EMP{empCharges > 0 ? ` ×${empCharges}` : ""}
            </button>
          </div>
        </div>
      )}

      {/* 通透主菜单：零遮挡欣赏 3D 飞艇与浮空群岛 */}
      {snap.phase === "menu" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 pt-14 sm:p-8 sm:pt-20">
          {/* 顶部左侧轻柔渐暗晕影，保障明亮天穹下标题与副标题清晰易读 */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-56"
            style={{ background: "radial-gradient(ellipse 60% 100% at 14% 18%, rgba(4,9,22,0.52) 0%, rgba(4,9,22,0.0) 100%)" }}
          />
          <div className="mx-auto flex w-full max-w-5xl items-start justify-between gap-3 sm:gap-4">
            <div className="drop-shadow-[0_2px_16px_rgba(15,23,42,0.55)]">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-slate-950/35 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-100 backdrop-blur-md sm:px-3 sm:text-[10.5px]">
                <Sparkles size={11} />
                3D SKY COMBAT
              </div>
              <h1 className="mt-1.5 text-3xl font-black tracking-tight text-white sm:mt-2 sm:text-5xl">
                星海巡航
              </h1>
              <p className="mt-1 max-w-[235px] text-[11px] leading-relaxed text-white/92 sm:mt-1.5 sm:max-w-md sm:text-sm">
                驾驭未来翼艇穿梭星轨夜航、量子霓城、苍穹裂隙、渊海磁暴与恒星日冕，迎击六类敌机、五型弹幕与五大巨型战舰 BOSS。
              </p>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { sfxUiSelect(); setModal("upgrades") }}
                  aria-label="机库改装"
                  className="relative inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-amber-300/35 bg-slate-950/48 px-2.5 font-mono text-[11px] font-bold text-amber-200 backdrop-blur-md transition hover:border-amber-300/70 hover:bg-slate-950/68"
                >
                  {canAffordUpgrade && (
                    <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.95)] ring-2 ring-slate-950/80 animate-pulse" />
                  )}
                  <Wrench size={13} className="text-amber-300" />
                  <span>{save.shards}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { sfxUiSelect(); setModal("badges") }}
                  aria-label="飞行勋章墙"
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-white/25 bg-slate-950/48 px-2.5 font-mono text-[11px] font-bold text-sky-100 backdrop-blur-md transition hover:border-white/55 hover:bg-slate-950/68"
                >
                  <Award size={13} className="text-sky-300" />
                  <span>{save.achievements.length}/{ACHIEVEMENTS.length}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? "开启音效" : "静音"}
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-white/30 bg-slate-950/42 text-white backdrop-blur-md transition hover:bg-slate-950/65"
                >
                  {muted ? <VolumeX size={15} className="text-rose-300" /> : <Volume2 size={15} />}
                </button>
              </div>
              {save.bestScore > 0 && (
                <div className="rounded-xl border border-white/25 bg-slate-950/42 px-3 py-2 text-right text-white backdrop-blur-md">
                  <div className="text-[10px] text-white/70">最佳战绩</div>
                  <div className="whitespace-nowrap font-mono text-sm font-black text-amber-300">
                    {save.bestScore.toLocaleString("en-US")}
                  </div>
                  <div className="whitespace-nowrap font-mono text-[10.5px] text-sky-200">
                    击毁 {save.bestKills} · 战舰 {save.totalBosses}
                  </div>
                  {save.sectorCleared.length > 0 && (
                    <div className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10px] font-bold text-amber-200">
                      <Star size={10} className="fill-amber-300 text-amber-300" />
                      战区制霸 {save.sectorCleared.length}/5
                    </div>
                  )}
                </div>
              )}
              {daily && (() => {
                const done = save.dailyClearedKey === daily.dateKey
                const dScene = SCENES[SCENE_ORDER[daily.sector - 1]]
                const dCraft = CRAFT_SPECS[daily.craft]
                return (
                  <button
                    type="button"
                    onClick={launchDaily}
                    className={`hidden max-w-[196px] cursor-pointer flex-col items-end rounded-xl border px-3 py-2 text-right backdrop-blur-md transition sm:flex ${
                      done
                        ? "border-emerald-400/40 bg-emerald-950/45 text-emerald-100 hover:bg-emerald-950/65"
                        : "border-amber-300/45 bg-slate-950/52 text-white hover:border-amber-300/80 hover:bg-slate-950/72"
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wide text-amber-300">
                      <CalendarCheck size={11} />
                      {done ? "今日特遣已完成" : `每日特遣 · +${daily.rewardShards}`}
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-[10.5px] font-semibold text-white/90">
                      0{daily.sector} {dScene.short} · {dCraft.name}
                    </div>
                    <div className="text-[10px] text-white/65">{daily.goalText}</div>
                  </button>
                )
              })()}
            </div>
          </div>

          {/* 底部：移动端每日特遣快捷入口 + 5 战区直选预览 + 当前战区情报 + 3 架战机切换 + 出击按钮 */}
          <div className="pointer-events-auto relative z-30 mx-auto flex w-full max-w-3xl flex-col gap-2">
            {daily && (() => {
              const done = save.dailyClearedKey === daily.dateKey
              const dScene = SCENES[SCENE_ORDER[daily.sector - 1]]
              const dCraft = CRAFT_SPECS[daily.craft]
              return (
                <button
                  type="button"
                  onClick={launchDaily}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-[10.5px] backdrop-blur-md transition sm:hidden ${
                    done
                      ? "border-emerald-400/40 bg-emerald-950/55 text-emerald-100"
                      : "border-amber-300/45 bg-slate-950/60 text-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate font-semibold">
                    <CalendarCheck size={12} className={done ? "text-emerald-300" : "text-amber-300"} />
                    <span className={done ? "text-emerald-200" : "text-amber-300"}>
                      {done ? "今日特遣完成" : "每日特遣"}
                    </span>
                    <span className="text-white/75">0{daily.sector} {dScene.short} · {dCraft.name}</span>
                  </span>
                  <span className="shrink-0 font-mono font-bold text-amber-200">
                    {done ? "✓" : `+${daily.rewardShards}`}
                  </span>
                </button>
              )
            })()}
          <div className="flex w-full flex-col gap-2 rounded-2xl border border-white/28 bg-slate-950/52 p-3 shadow-2xl backdrop-blur-xl sm:gap-2.5 sm:p-4">
            <div className="flex flex-col gap-1.5 border-b border-white/10 pb-2">
              <div className="grid grid-cols-5 gap-1.5">
                {SCENE_ORDER.map((id, idx) => {
                  const sc = SCENES[id]
                  const stageNum = idx + 1
                  const active = sector === stageNum
                  const cleared = save.sectorCleared.includes(stageNum)
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pickSector(stageNum)}
                      title={`${sc.code} · ${sc.name}（BOSS：${sc.bossName}）`}
                      className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center transition sm:flex-row sm:gap-1.5 ${
                        active
                          ? "bg-white/18 text-white shadow-sm"
                          : "border-white/12 bg-white/5 text-white/70 hover:border-white/35 hover:bg-white/10 hover:text-white"
                      }`}
                      style={
                        active
                          ? {
                              borderColor: sc.accentGlow,
                              boxShadow: `0 0 12px ${sc.accentGlow}44`,
                            }
                          : undefined
                      }
                    >
                      {cleared && (
                        <Star
                          size={9}
                          className="absolute -top-1 -right-1 fill-amber-300 text-amber-200 drop-shadow-[0_0_4px_rgba(251,191,36,0.9)]"
                        />
                      )}
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{
                            background: sc.accentGlow,
                            boxShadow: active ? `0 0 6px ${sc.accentGlow}` : undefined,
                          }}
                        />
                        <span className="font-mono text-[9.5px] font-bold opacity-75 sm:text-[10px]">
                          0{stageNum}
                        </span>
                      </span>
                      <span className="whitespace-nowrap text-[10.5px] font-bold sm:text-[11px]">
                        {sc.short}
                      </span>
                    </button>
                  )
                })}
              </div>

              {(() => {
                const sc = SCENES[SCENE_ORDER[sector - 1]]
                const sBest = save.sectorBestScore[String(sector)] ?? 0
                const sCleared = save.sectorCleared.includes(sector)
                return (
                  <div className="flex items-center justify-between gap-2 px-0.5 text-[10.5px] text-white/72">
                    <span className="truncate font-mono">
                      <span style={{ color: sc.accentGlow }} className="font-bold">{sc.code}</span>
                      {" · "}
                      {sc.bossName}
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono">
                      {sCleared ? (
                        <span className="font-bold text-amber-300">已制霸</span>
                      ) : (
                        <span className="text-white/50">未攻克</span>
                      )}
                      {sBest > 0 ? ` · 最高 ${sBest.toLocaleString("en-US")}` : ""}
                    </span>
                  </div>
                )
              })()}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-3 gap-2 sm:flex sm:gap-2">
                {CRAFT_ORDER.map((id) => {
                  const c = CRAFT_SPECS[id]
                  const active = craft === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => pickCraft(id)}
                      className={`flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition sm:min-w-[132px] ${
                        active
                          ? "border-white/85 bg-white/20 shadow-md"
                          : "border-white/15 bg-white/5 hover:border-white/40 hover:bg-white/12"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-white sm:text-[13px]">{c.name}</span>
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ background: c.accentColor, boxShadow: `0 0 8px ${c.glowColor}` }}
                        />
                      </div>
                      <span className="mt-0.5 text-[10.5px] text-white/75">{c.tag}</span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                onClick={startGame}
                className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 px-7 text-sm font-black text-white shadow-lg shadow-sky-500/35 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Play size={16} fill="currentColor" />
                开始巡航
              </button>
            </div>

            <div
              className="flex flex-col gap-2 border-t border-white/10 pt-2 text-[11px] text-white/80 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              title="快捷键：1-5 切换战区 · Enter 开始巡航"
            >
              <span className="truncate">
                {CRAFT_SPECS[craft].desc}
                {upBonus.dmgMult > 1 && (
                  <span className="ml-1.5 font-mono text-[10px] font-bold text-amber-300">
                    · 火力+{Math.round((upBonus.dmgMult - 1) * 100)}%
                  </span>
                )}
              </span>
              <div className="grid shrink-0 grid-cols-3 gap-2.5 sm:w-[270px]">
                {[
                  {
                    label: "护盾",
                    val: `${CRAFT_SPECS[craft].maxShield + upBonus.extraShield}`,
                    boosted: upBonus.extraShield > 0,
                    pct: Math.min(100, ((CRAFT_SPECS[craft].maxShield + upBonus.extraShield) / 5) * 100),
                  },
                  {
                    label: "机动",
                    val: `${Math.round(CRAFT_SPECS[craft].handling * 100)}%`,
                    boosted: false,
                    pct: Math.min(100, (CRAFT_SPECS[craft].handling / 1.25) * 100),
                  },
                  {
                    label: "充能",
                    val: `${Math.round(CRAFT_SPECS[craft].boostRate * upBonus.boostMult * 100)}%`,
                    boosted: upBonus.boostMult > 1,
                    pct: Math.min(100, (CRAFT_SPECS[craft].boostRate * upBonus.boostMult / 1.75) * 100),
                  },
                ].map((stat) => (
                  <div key={stat.label} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[9.5px] font-mono">
                      <span className="text-white/60">{stat.label}</span>
                      <span className={`font-bold ${stat.boosted ? "text-emerald-300" : "text-white/90"}`}>
                        {stat.val}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round(stat.pct)}%`,
                          background: `linear-gradient(90deg, ${CRAFT_SPECS[craft].accentColor}, ${CRAFT_SPECS[craft].glowColor})`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* 暂停覆盖层 */}
      {snap.phase === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/48 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-white/25 bg-slate-950/78 p-6 text-center text-white shadow-2xl backdrop-blur-xl">
            <h2 className="text-xl font-black">空战已暂停</h2>
            <p className="mt-1 whitespace-nowrap text-xs text-white/70">WASD / 方向键 / 触控机动 · Space 清屏</p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5 text-center font-mono">
              <div>
                <div className="text-[9.5px] text-white/55">当前得分</div>
                <div className="text-xs font-bold text-amber-300">{snap.score.toLocaleString("en-US")}</div>
              </div>
              <div>
                <div className="text-[9.5px] text-white/55">击毁</div>
                <div className="text-xs font-bold text-rose-300">{snap.kills}</div>
              </div>
              <div>
                <div className="text-[9.5px] text-white/55">当前战区</div>
                <div className="text-xs font-bold text-sky-200">0{((snap.stage - 1) % 5) + 1}</div>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-sky-500 text-sm font-bold text-white transition hover:bg-sky-400"
              >
                <Play size={15} fill="currentColor" />
                继续作战
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 text-xs font-semibold text-white/90 hover:bg-white/20"
                >
                  <RotateCcw size={13} />
                  重新出击
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.backToMenu()}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-white/20 bg-white/10 text-xs font-semibold text-white/90 hover:bg-white/20"
                >
                  返回机库
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 结算覆盖层 */}
      {snap.phase === "gameover" && finish && (() => {
        const rank = calcFlightRank(finish)
        return (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/52 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-white/25 bg-slate-950/84 p-6 text-center text-white shadow-2xl backdrop-blur-xl">
              <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl font-black shadow-lg ring-1 ring-white/25 ${rank.colorClass}`}>
                {rank.grade}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-0.5 text-[11px] font-bold text-amber-200">
                <Trophy size={11} className="text-amber-300" />
                {rank.label}
              </div>
              <h2 className="mt-2 text-2xl font-black">战局结束</h2>
              <p className="mt-1 text-xs text-sky-200">
                {CRAFT_SPECS[finish.craftId].name} · {finish.newBest ? "刷新个人最佳战绩！" : `抵达第 ${finish.stage} 空域`}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-white/15 bg-white/5 p-3">
                <div>
                  <div className="flex items-center justify-center gap-1 text-[10.5px] text-white/65">
                    最终得分
                    {finish.newBestScore && (
                      <span className="rounded bg-amber-400/25 px-1 text-[9px] font-bold text-amber-200">NEW</span>
                    )}
                  </div>
                  <div className="font-mono text-lg font-black text-amber-300">{finish.score.toLocaleString("en-US")}</div>
                </div>
                <div>
                  <div className="flex items-center justify-center gap-1 text-[10.5px] text-white/65">
                    击毁敌机
                    {finish.newBestKills && (
                      <span className="rounded bg-rose-400/25 px-1 text-[9px] font-bold text-rose-200">NEW</span>
                    )}
                  </div>
                  <div className="font-mono text-lg font-black text-rose-300">{finish.kills} 架</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-white/65">击沉战舰</div>
                  <div className="font-mono text-sm font-bold text-emerald-300">{finish.bosses} 艘</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-white/65">最高连击</div>
                  <div className="font-mono text-sm font-bold text-purple-300">×{Math.max(1, finish.bestCombo)}</div>
                </div>
              </div>
              {finish.newBestSector && !finish.newBestScore && (
                <div className="mt-2 text-[11px] font-bold text-sky-300">
                  刷新 SECTOR 0{Math.max(1, Math.min(5, finish.startStage ?? sector))} 最高得分！
                </div>
              )}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-amber-200">
                  <Sparkles size={10} className="text-amber-300" />
                  +{finish.shardsEarned} 星辉核心
                </span>
                {finish.dailyBonus > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-200">
                    <CalendarCheck size={10} />
                    每日特遣达成！
                  </span>
                )}
                {finish.unlockedBadges.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                    style={{ borderColor: `${b.accent}77`, background: `${b.accent}22`, color: b.accent }}
                  >
                    <Award size={10} />
                    {b.name}
                  </span>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setFinish(null)
                    engineRef.current?.backToMenu()
                  }}
                  className="min-h-[42px] rounded-xl border border-white/20 bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
                >
                  返回机库
                </button>
                <button
                  type="button"
                  onClick={startGame}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-xs font-bold text-white hover:brightness-110"
                >
                  <RotateCcw size={13} />
                  再次出击
                </button>
              </div>
              <p className="mt-3 text-[10.5px] text-white/50">
                战绩已自动保存（登录状态实时同步云端）
              </p>
            </div>
          </div>
        )
      })()}
      {/* 机库改装与飞行勋章墙弹窗 */}
      {snap.phase === "menu" && modal === "upgrades" && (
        <UpgradesModal
          shards={save.shards}
          upgrades={save.upgrades}
          onBuy={buyUpgrade}
          onClose={() => setModal("none")}
        />
      )}
      {snap.phase === "menu" && modal === "badges" && (
        <AchievementsModal
          unlocked={save.achievements}
          onClose={() => setModal("none")}
        />
      )}
    </div>
  )
}
