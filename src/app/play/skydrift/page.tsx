"use client"
// 《星海巡航》主游玩页（/play/skydrift）
// - 全屏 Three.js WebGL 实时 3D 追尾空战射击 + 零 React 重渲染 2D 矢量航空 HUD；
// - 航空倒角战术 UI（非通用 SaaS 圆角玻璃风），鼠标视差机库检视，五境独立环境/敌机/弹幕/BOSS；
// - 复用 @shared/gameSave（game_code="skydrift"）双轨存档。

import { useCallback, useEffect, useRef, useState } from "react"
import {
  AlertTriangle,
  Award,
  CalendarCheck,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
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
import { isSkyMuted, setSkyMuted, sfxSectorSwitch, sfxUiConfirm, sfxUiSelect } from "@play/lib/skydrift-audio"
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
import "./skydrift-hud.css"

const CRAFT_TAIL_CODE: Record<CraftId, string> = {
  zephyr: "ZP-01",
  solaris: "SL-07",
  astral: "AS-09",
}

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
    return { grade: "S", label: "ACE // 苍穹王牌", colorClass: "border-amber-300 bg-amber-400/20 text-amber-200 shadow-[0_0_28px_rgba(251,191,36,0.45)]" }
  }
  if (sum.score >= 16000 || sum.bosses >= 1 || sum.kills >= 30) {
    return { grade: "A", label: "STRIKER // 星际突击", colorClass: "border-cyan-300 bg-cyan-400/20 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.38)]" }
  }
  if (sum.score >= 5000 || sum.kills >= 10) {
    return { grade: "B", label: "HUNTER // 巡航猎手", colorClass: "border-sky-300 bg-sky-400/18 text-sky-200 shadow-[0_0_18px_rgba(56,189,248,0.3)]" }
  }
  return { grade: "C", label: "CADET // 见习飞手", colorClass: "border-white/35 bg-white/10 text-white/80" }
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
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null)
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
      version: 4,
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

  // 挂载 Three.js 引擎 + 2D 矢量战术 HUD 画布 + 切后台自动暂停
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const engine = new SkyDriftEngine(el, "zephyr", setSnap, handleFinish, handleBossClear)
    engine.setUpgrades(saveRef.current.upgrades)
    engine.attachHudCanvas(hudCanvasRef.current)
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

  const pointerCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return {
      nx: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      ny: -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    }
  }

  const pickCraft = useCallback((id: CraftId) => {
    if (id !== craft) sfxUiSelect()
    setCraft(id)
    engineRef.current?.setCraft(id)
  }, [craft])

  const pickSector = useCallback((stageNum: number) => {
    if (stageNum !== sector) sfxSectorSwitch()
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
        } else if (k === "q" || k === "e") {
          const curIdx = CRAFT_ORDER.indexOf(craft)
          const nextIdx = (curIdx + (k === "e" ? 1 : CRAFT_ORDER.length - 1)) % CRAFT_ORDER.length
          pickCraft(CRAFT_ORDER[nextIdx])
        }
      } else if (snap.phase === "gameover" && k === "r") {
        e.preventDefault()
        startGame()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [snap.phase, modal, craft, startGame, pickSector, pickCraft])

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
  const curScene = SCENES[SCENE_ORDER[sector - 1]]
  const activeCraftSpec = CRAFT_SPECS[craft]

  return (
    <div
      className="sd-root relative h-full w-full overflow-hidden bg-[#040812] select-none"
      onPointerMove={(e) => {
        if (snap.phase !== "menu" || e.pointerType !== "mouse") return
        const el = stageRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
        engineRef.current?.setMenuParallax(nx, ny)
      }}
      onPointerLeave={() => {
        if (snap.phase === "menu") engineRef.current?.setMenuParallax(0, 0)
      }}
    >
      {/* 全屏 Three.js WebGL 3D 舞台 */}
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

      {/* 零 React 重渲染 2D 矢量航空 HUD 画布（锁定框/地平线刻度/标尺/飘浮战果数字） */}
      <canvas ref={hudCanvasRef} className="pointer-events-none absolute inset-0 z-[5] h-full w-full" />

      {/* 极克制光学暗角与微扫描线（消除裸 WebGL 生硬边感） */}
      <div className="sd-vignette pointer-events-none absolute inset-0 z-[6]" />
      <div className="sd-scanlines pointer-events-none absolute inset-0 z-[7]" />

      {/* 战斗态顶部战术 HUD（留出 top-14 避开 PlayShell 导航胶囊） */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-20 px-3 md:px-6">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-2">
            {/* 左：斜切分段装甲格 + 得分/击毁/战区 */}
            <div className="flex flex-wrap items-stretch gap-1.5 sm:gap-2">
              <div className="sd-panel-sm flex items-center gap-2 px-2.5 py-1.5">
                <span className="font-mono text-[8.5px] font-bold tracking-[0.18em] text-sky-300/70">SHD</span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: snap.maxShield }).map((_, i) => (
                    <span
                      key={i}
                      className={`sd-seg h-2.5 w-3.5 transition-all sm:w-4 ${
                        i < snap.shield
                          ? snap.shield === 1
                            ? "bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.85)]"
                            : "bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.75)]"
                          : "bg-white/14"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="sd-panel-sm flex items-baseline gap-1.5 px-2.5 py-1 text-white">
                <span className="font-mono text-[8.5px] font-bold tracking-[0.16em] text-amber-300/75">SCR</span>
                <span className="font-mono text-xs font-black tracking-tight sm:text-sm">
                  {snap.score.toLocaleString("en-US")}
                </span>
              </div>

              <div className="sd-panel-sm flex items-baseline gap-1.5 px-2.5 py-1 text-rose-200">
                <span className="font-mono text-[8.5px] font-bold tracking-[0.16em] text-rose-400/80">KO</span>
                <span className="font-mono text-xs font-bold sm:text-sm">{snap.kills}</span>
              </div>

              <div className="sd-panel-sm hidden items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-white/85 sm:inline-flex">
                <span className="text-sky-300">SEC-0{((snap.stage - 1) % 5) + 1}</span>
                <span className="text-white/30">//</span>
                <span>{snap.biomeName}</span>
              </div>
            </div>

            {/* 右：连击倍率 + 暂停 + 静音 */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {snap.combo >= 2 && (
                <div className="sd-panel-sm flex items-baseline gap-1 border-amber-300/60 bg-amber-500/20 px-2.5 py-1 font-mono text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.28)]">
                  <span className="text-[8.5px] font-bold tracking-widest text-amber-300/80">CHAIN</span>
                  <span className="text-xs font-black sm:text-sm">×{snap.combo}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={snap.phase === "paused" ? "继续" : "暂停"}
                className="sd-panel-sm grid h-8 w-8 cursor-pointer place-items-center text-white/85 transition hover:border-sky-300/65 hover:text-white sm:h-9 sm:w-9"
              >
                {snap.phase === "paused" ? <Play size={14} fill="currentColor" /> : <Pause size={14} />}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "开启音效" : "静音"}
                className="sd-panel-sm grid h-8 w-8 cursor-pointer place-items-center text-white/85 transition hover:border-sky-300/65 hover:text-white sm:h-9 sm:w-9"
              >
                {muted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} />}
              </button>
            </div>
          </div>

          {/* 顶部居中：BOSS 血条（带伤害延迟残影条）/ 警报斜纹带 / 接触进度 */}
          <div className="mx-auto mt-2.5 flex max-w-md flex-col items-center">
            {snap.bossActive && (
              <div className="sd-panel-sm w-full border-rose-400/55 px-3 py-2">
                <div className="flex items-center justify-between font-mono text-[10.5px] font-bold">
                  <span className="truncate tracking-wider text-rose-200">{snap.bossName}</span>
                  <span className={snap.bossPhase === 2 ? "text-amber-300" : "text-white/75"}>
                    {snap.bossPhase === 2 ? "OVERDRIVE // P2" : `${snap.bossHp} / ${snap.bossMaxHp}`}
                  </span>
                </div>
                <div className="relative mt-1.5 h-2 w-full overflow-hidden bg-white/12">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-100/65 transition-all duration-500 ease-out"
                    style={{ width: `${bossPct}%` }}
                  />
                  <div
                    className={`relative h-full transition-all duration-75 ${
                      snap.bossPhase === 2
                        ? "bg-gradient-to-r from-rose-500 via-orange-400 to-amber-300 shadow-[0_0_12px_rgba(251,146,60,0.85)]"
                        : "bg-gradient-to-r from-rose-600 to-rose-400"
                    }`}
                    style={{ width: `${bossPct}%` }}
                  />
                </div>
              </div>
            )}

            {snap.bossWarning && !snap.bossActive && (
              <div className="sd-hazard-strip inline-flex animate-pulse items-center gap-2 border border-rose-400/80 bg-rose-950/78 px-4 py-1.5 font-mono text-xs font-black tracking-[0.2em] text-rose-100 backdrop-blur-sm">
                <AlertTriangle size={14} className="text-amber-300" />
                WARNING // 旗舰接近
              </div>
            )}

            {!snap.bossActive && !snap.bossWarning && (
              <div className="flex w-48 items-center gap-2">
                <span className="font-mono text-[8.5px] font-bold tracking-[0.2em] text-white/55">TGT</span>
                <div className="h-[3px] flex-1 overflow-hidden bg-white/16">
                  <div
                    className="h-full bg-gradient-to-r from-sky-300 to-rose-400 transition-all duration-200"
                    style={{ width: `${Math.round(snap.waveProgress * 100)}%` }}
                  />
                </div>
                <span className="font-mono text-[8.5px] text-white/45">{Math.round(snap.waveProgress * 100)}%</span>
              </div>
            )}

            {snap.sectorBanner && (
              <div className="sd-panel-sm sd-brackets mt-8 border-sky-300/45 px-6 py-1.5 font-mono text-xs font-black tracking-[0.24em] text-sky-100 sm:text-sm">
                {snap.sectorBanner}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 低护盾 / BOSS 来袭边缘脉冲 */}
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

      {/* 战斗态底部武器与双格 EMP 超能条 */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 px-3 sm:bottom-5 sm:px-6">
          {touchHintVisible && snap.phase === "playing" && !snap.toast && (
            <div className="mx-auto mb-2 flex justify-center sm:hidden">
              <div className="sd-panel-sm px-3 py-0.5 font-mono text-[10px] tracking-wider text-sky-100/85">
                单指相对拖拽机动 · 不遮挡战机
              </div>
            </div>
          )}
          {snap.toast && (
            <div className="mx-auto mb-2.5 flex justify-center">
              <div className="sd-panel-sm border-amber-300/55 px-4 py-1 font-mono text-[11px] font-bold tracking-[0.12em] text-amber-200">
                {snap.toast}
              </div>
            </div>
          )}
          <div className="mx-auto flex max-w-2xl items-end justify-between gap-2 sm:gap-3">
            <div className="sd-panel-sm flex flex-1 flex-col gap-1.5 px-3.5 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-white">
                  <span
                    className="h-2 w-2"
                    style={{ background: wSpec.color, boxShadow: `0 0 8px ${wSpec.color}` }}
                  />
                  <span className="tracking-wide">{wSpec.name}</span>
                  <span className="bg-white/12 px-1.5 py-0.2 font-mono text-[9.5px] font-black text-amber-300">
                    {snap.weaponLevel >= 4 ? "LV.4 MAX" : `LV.${snap.weaponLevel}`}
                  </span>
                </span>
                <span className={`font-mono text-[10px] font-bold tracking-wider ${empCharges > 0 ? "text-sky-200" : "text-white/45"}`}>
                  {snap.empActive ? (
                    "OVERDRIVE ACTIVE"
                  ) : empCharges > 0 ? (
                    <>
                      EMP ×{empCharges}
                      <span className="hidden sm:inline"> [SPACE]</span>
                    </>
                  ) : (
                    `CHG ${snap.overdrive}%`
                  )}
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden bg-white/12">
                <div
                  className={`h-full transition-all duration-100 ${
                    snap.empActive
                      ? "bg-gradient-to-r from-amber-200 via-sky-300 to-cyan-200 shadow-[0_0_12px_rgba(125,211,252,0.95)]"
                      : empCharges > 0
                        ? "bg-gradient-to-r from-sky-400 to-amber-300"
                        : "bg-sky-400/85"
                  }`}
                  style={{ width: `${snap.overdrive}%` }}
                />
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#040812]" />
              </div>
            </div>

            <button
              type="button"
              disabled={empCharges < 1 || snap.empActive}
              onClick={() => engineRef.current?.triggerEmp()}
              className={`pointer-events-auto inline-flex h-[50px] shrink-0 items-center gap-1.5 px-4 font-mono text-xs font-black tracking-[0.14em] transition active:scale-95 disabled:cursor-not-allowed sm:px-5 sm:text-sm ${
                empCharges > 0 && !snap.empActive ? "sd-emp-ready cursor-pointer hover:brightness-110" : "sd-emp-idle"
              }`}
            >
              <Zap size={15} fill="currentColor" />
              <span>EMP{empCharges > 0 ? ` ×${empCharges}` : ""}</span>
            </button>
          </div>
        </div>
      )}

      {/* 极简通透商业级机库主界面（零冗长文案，突出战机与深空巨构） */}
      {snap.phase === "menu" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 pt-14 sm:p-7 sm:pt-18">
          {/* 顶部左侧：标识 + 极短副标；右侧：紧凑战术功能条 + 记录 + 特遣简报 */}
          <div className="mx-auto flex w-full max-w-6xl items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.32em] text-sky-300/90">
                <span className="h-[1px] w-5 bg-sky-300/80" />
                SKYDRIFT // VANGUARD
              </div>
              <h1 className="sd-hero-title mt-1 text-4xl font-black tracking-[0.08em] text-white sm:text-6xl">
                星海巡航
              </h1>
              <div className="mt-1.5 font-mono text-[10.5px] font-medium tracking-[0.2em] text-white/78 sm:text-xs">
                高空追尾空战 · 五境舰队讨伐
              </div>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { sfxUiSelect(); setModal("upgrades") }}
                  aria-label="机库改装"
                  className="sd-panel-sm relative inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 font-mono text-[10.5px] font-bold tracking-wider text-amber-200 transition hover:border-amber-300/70 sm:h-9"
                >
                  {canAffordUpgrade && (
                    <span className="h-1.5 w-1.5 animate-pulse bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.95)]" />
                  )}
                  <Wrench size={12} className="text-amber-300" />
                  <span>{save.shards}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { sfxUiSelect(); setModal("badges") }}
                  aria-label="飞行勋章墙"
                  className="sd-panel-sm inline-flex h-8 cursor-pointer items-center gap-1.5 px-2.5 font-mono text-[10.5px] font-bold tracking-wider text-sky-100 transition hover:border-sky-300/65 sm:h-9"
                >
                  <Award size={12} className="text-sky-300" />
                  <span>{save.achievements.length}/{ACHIEVEMENTS.length}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? "开启音效" : "静音"}
                  className="sd-panel-sm grid h-8 w-8 cursor-pointer place-items-center text-white/85 transition hover:border-sky-300/65 hover:text-white sm:h-9 sm:w-9"
                >
                  {muted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} />}
                </button>
              </div>

              {save.bestScore > 0 && (
                <div className="sd-panel-sm px-3 py-2 text-right font-mono text-white">
                  <div className="text-[8.5px] font-bold tracking-[0.22em] text-sky-300/70">PERSONAL BEST</div>
                  <div className="mt-0.5 whitespace-nowrap text-sm font-black text-amber-300 sm:text-base">
                    {save.bestScore.toLocaleString("en-US")}
                  </div>
                  <div className="whitespace-nowrap text-[10px] text-white/70">
                    KO {save.bestKills} · SHIPS {save.totalBosses}
                    {save.sectorCleared.length > 0 && (
                      <span className="ml-1.5 text-amber-200">· {save.sectorCleared.length}/5</span>
                    )}
                  </div>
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
                    className={`sd-panel-sm hidden max-w-[204px] cursor-pointer flex-col items-end px-3 py-2 text-right transition sm:flex ${
                      done ? "border-emerald-400/45" : "border-amber-300/45 hover:border-amber-300/85"
                    }`}
                  >
                    <div className={`inline-flex items-center gap-1 font-mono text-[9.5px] font-black tracking-[0.14em] ${done ? "text-emerald-300" : "text-amber-300"}`}>
                      <CalendarCheck size={11} />
                      <span>{done ? "DAILY COMPLETE" : `OPS // +${daily.rewardShards}`}</span>
                    </div>
                    <div className="mt-0.5 whitespace-nowrap text-[10.5px] font-bold text-white/92">
                      0{daily.sector} {dScene.short} · {dCraft.name}
                    </div>
                    <div className="font-mono text-[9.5px] text-white/60">{daily.goalText}</div>
                  </button>
                )
              })()}
            </div>
          </div>

          {/* 底部倒角机库坞：紧凑通透，绝不遮挡 3D 战机 */}
          <div className="pointer-events-auto relative z-30 mx-auto flex w-full max-w-4xl flex-col gap-2">
            {daily && (() => {
              const done = save.dailyClearedKey === daily.dateKey
              const dScene = SCENES[SCENE_ORDER[daily.sector - 1]]
              const dCraft = CRAFT_SPECS[daily.craft]
              return (
                <button
                  type="button"
                  onClick={launchDaily}
                  className={`sd-panel-sm flex items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-[10px] sm:hidden ${
                    done ? "border-emerald-400/45 text-emerald-100" : "border-amber-300/45 text-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 truncate font-bold">
                    <CalendarCheck size={12} className={done ? "text-emerald-300" : "text-amber-300"} />
                    <span className={done ? "text-emerald-300" : "text-amber-300"}>
                      {done ? "特遣完成" : "每日特遣"}
                    </span>
                    <span className="text-white/75">0{daily.sector} {dScene.short} · {dCraft.name}</span>
                  </span>
                  <span className="shrink-0 font-bold text-amber-200">{done ? "✓" : `+${daily.rewardShards}`}</span>
                </button>
              )
            })()}

            <div className="sd-panel sd-brackets relative overflow-hidden p-3 sm:p-3.5">
              {/* 切换战区时的航母甲板扫光动效 */}
              <div
                key={sector}
                className="sd-sector-sweep pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                style={{ background: `linear-gradient(90deg, transparent, ${curScene.accentGlow}, transparent)` }}
              />
              {/* 行 1：5 战区编号条 + 当前战区目标简报 */}
              <div className="flex flex-col gap-1.5 border-b border-sky-200/12 pb-2.5">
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
                        className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 border px-1.5 py-1.5 font-mono transition sm:flex-row sm:gap-1.5 ${
                          active
                            ? "bg-white/[0.12] text-white"
                            : "border-white/10 bg-white/[0.02] text-white/60 hover:border-white/30 hover:bg-white/[0.06] hover:text-white"
                        }`}
                        style={{
                          borderColor: active ? sc.accentGlow : undefined,
                          borderTopWidth: 2,
                          borderTopColor: active ? sc.accentGlow : `${sc.accentGlow}55`,
                        }}
                      >
                        {cleared && (
                          <Star
                            size={8}
                            className="absolute top-0.5 right-0.5 fill-amber-300 text-amber-200"
                          />
                        )}
                        <span className="text-[9.5px] font-bold opacity-70 sm:text-[10px]">0{stageNum}</span>
                        <span className="whitespace-nowrap font-sans text-[10.5px] font-bold sm:text-[11px]">
                          {sc.short}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 px-0.5 font-mono text-[10px] text-white/68">
                  <span className="truncate">
                    <span style={{ color: curScene.accentGlow }} className="font-bold">{curScene.code}</span>
                    <span className="mx-1.5 text-white/25">//</span>
                    <span>{curScene.bossName}</span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    {save.sectorCleared.includes(sector) ? (
                      <span className="font-bold text-amber-300">CLEARED</span>
                    ) : (
                      <span className="text-white/45">ACTIVE</span>
                    )}
                    {(save.sectorBestScore[String(sector)] ?? 0) > 0 && (
                      <span className="ml-1.5 text-sky-200">
                        BEST {(save.sectorBestScore[String(sector)] ?? 0).toLocaleString("en-US")}
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* 行 2：三型翼艇切换 + 分段属性条 + 倒角出击按钮 */}
              <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-stretch sm:justify-between">
                <div className="grid grid-cols-3 gap-1.5 sm:flex-1 sm:gap-2">
                  {CRAFT_ORDER.map((id) => {
                    const c = CRAFT_SPECS[id]
                    const active = craft === id
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pickCraft(id)}
                        className={`flex cursor-pointer flex-col justify-between border px-2.5 py-2 text-left transition ${
                          active
                            ? "border-sky-200/75 bg-white/[0.12]"
                            : "border-white/10 bg-white/[0.025] hover:border-white/30 hover:bg-white/[0.06]"
                        }`}
                        style={{
                          borderLeftWidth: 2,
                          borderLeftColor: active ? c.glowColor : "rgba(255,255,255,0.18)",
                        }}
                      >
                        <div className="flex w-full items-baseline justify-between gap-1">
                          <span className="text-xs font-black tracking-wide text-white sm:text-[13px]">
                            {c.name}
                          </span>
                          <span className="hidden font-mono text-[9px] font-bold text-white/45 sm:inline">
                            {CRAFT_TAIL_CODE[id]}
                          </span>
                        </div>
                        <span className="mt-0.5 font-mono text-[9.5px] text-white/65 sm:text-[10px]">
                          {c.tag}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={startGame}
                  className="sd-launch-btn inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 px-7 font-mono text-sm font-black tracking-[0.18em] sm:min-w-[152px]"
                >
                  <Play size={14} fill="currentColor" />
                  <span>出击</span>
                </button>
              </div>

              {/* 行 3：分段机能遥测条（实值映射改装加成） */}
              <div
                className="mt-2.5 flex flex-col gap-1.5 border-t border-white/10 pt-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                title="快捷键：1-5 切换战区 · Enter 出击"
              >
                <div className="flex items-center gap-2 truncate font-mono text-[10px] text-white/68">
                  <span className="text-sky-300/80">{CRAFT_TAIL_CODE[craft]}</span>
                  <span className="truncate font-sans">{activeCraftSpec.desc}</span>
                  {upBonus.dmgMult > 1 && (
                    <span className="shrink-0 font-bold text-amber-300">
                      DMG+{Math.round((upBonus.dmgMult - 1) * 100)}%
                    </span>
                  )}
                </div>

                <div className="grid shrink-0 grid-cols-3 gap-3 sm:w-[276px]">
                  {[
                    {
                      label: "ARM",
                      val: `${activeCraftSpec.maxShield + upBonus.extraShield}`,
                      boosted: upBonus.extraShield > 0,
                      filled: Math.min(5, activeCraftSpec.maxShield + upBonus.extraShield),
                    },
                    {
                      label: "AGI",
                      val: `${Math.round(activeCraftSpec.handling * 100)}%`,
                      boosted: false,
                      filled: Math.min(5, Math.round((activeCraftSpec.handling / 1.25) * 5)),
                    },
                    {
                      label: "CHG",
                      val: `${Math.round(activeCraftSpec.boostRate * upBonus.boostMult * 100)}%`,
                      boosted: upBonus.boostMult > 1,
                      filled: Math.min(5, Math.round(((activeCraftSpec.boostRate * upBonus.boostMult) / 1.75) * 5)),
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between font-mono text-[9px]">
                        <span className="text-white/50">{stat.label}</span>
                        <span className={`font-bold ${stat.boosted ? "text-emerald-300" : "text-white/90"}`}>
                          {stat.val}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-0.5">
                        {[0, 1, 2, 3, 4].map((seg) => (
                          <span
                            key={seg}
                            className="sd-seg h-1.5"
                            style={{
                              background: seg < stat.filled
                                ? stat.boosted
                                  ? "#34d399"
                                  : activeCraftSpec.glowColor
                                : "rgba(255,255,255,0.12)",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 暂停覆盖层（战术中断终端） */}
      {snap.phase === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/62 p-4 backdrop-blur-sm">
          <div className="sd-panel-heavy sd-brackets w-full max-w-xs p-5 text-white">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.26em] text-sky-300/80">
              SYS // PAUSED
            </div>
            <h2 className="mt-0.5 text-xl font-black tracking-wide">空战已暂停</h2>
            <p className="mt-1 whitespace-nowrap font-mono text-[10px] text-white/55">
              WASD / 触控拖拽 · SPACE EMP
            </p>
            <div className="mt-4 grid grid-cols-3 gap-1.5 border border-sky-200/12 bg-white/[0.03] p-2.5 text-center font-mono">
              <div>
                <div className="text-[8.5px] tracking-widest text-white/45">SCR</div>
                <div className="mt-0.5 text-xs font-black text-amber-300">{snap.score.toLocaleString("en-US")}</div>
              </div>
              <div>
                <div className="text-[8.5px] tracking-widest text-white/45">KO</div>
                <div className="mt-0.5 text-xs font-black text-rose-300">{snap.kills}</div>
              </div>
              <div>
                <div className="text-[8.5px] tracking-widest text-white/45">SEC</div>
                <div className="mt-0.5 text-xs font-black text-sky-200">0{((snap.stage - 1) % 5) + 1}</div>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="sd-launch-btn inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 font-mono text-xs font-black tracking-[0.18em]"
              >
                <Play size={14} fill="currentColor" />
                继续作战
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="sd-panel-sm inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 font-mono text-[11px] font-bold text-white/85 transition hover:border-sky-300/60 hover:text-white"
                >
                  <RotateCcw size={12} />
                  重开
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.backToMenu()}
                  className="sd-panel-sm inline-flex min-h-[38px] cursor-pointer items-center justify-center font-mono text-[11px] font-bold text-white/85 transition hover:border-sky-300/60 hover:text-white"
                >
                  返回机库
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 战后简报终端（街机 6 项结算指标 + 动态评级印章） */}
      {snap.phase === "gameover" && finish && (() => {
        const rank = calcFlightRank(finish)
        return (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/66 p-4 backdrop-blur-sm">
            <div className="sd-panel-heavy sd-brackets w-full max-w-sm p-5 text-white">
              <div className="flex items-start justify-between gap-3 border-b border-sky-200/15 pb-3">
                <div>
                  <div className="font-mono text-[9.5px] font-bold tracking-[0.26em] text-sky-300/80">
                    SORTIE // DEBRIEF
                  </div>
                  <h2 className="mt-0.5 text-2xl font-black tracking-wide">战局结算</h2>
                  <div className="mt-1 font-mono text-[10.5px] text-sky-200/85">
                    {CRAFT_TAIL_CODE[finish.craftId]} {CRAFT_SPECS[finish.craftId].name} · {rank.label}
                  </div>
                </div>
                <div
                  className={`sd-rank-stamp grid h-14 w-14 shrink-0 place-items-center border-2 font-mono text-3xl font-black ${rank.colorClass}`}
                >
                  {rank.grade}
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-2 font-mono">
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">SCORE{finish.newBestScore ? " ★" : ""}</div>
                  <div className="mt-0.5 text-sm font-black text-amber-300">{finish.score.toLocaleString("en-US")}</div>
                </div>
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">KILLS{finish.newBestKills ? " ★" : ""}</div>
                  <div className="mt-0.5 text-sm font-black text-rose-300">{finish.kills}</div>
                </div>
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">SHIPS</div>
                  <div className="mt-0.5 text-sm font-black text-emerald-300">{finish.bosses}</div>
                </div>
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">CHAIN</div>
                  <div className="mt-0.5 text-xs font-bold text-purple-300">×{Math.max(1, finish.bestCombo)}</div>
                </div>
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">GRAZE</div>
                  <div className="mt-0.5 text-xs font-bold text-sky-300">{finish.grazes ?? 0}</div>
                </div>
                <div className="border border-white/10 bg-white/[0.03] px-2.5 py-2 text-center">
                  <div className="text-[8.5px] tracking-widest text-white/45">DIST</div>
                  <div className="mt-0.5 text-xs font-bold text-white/85">{finish.distance}m</div>
                </div>
              </div>

              {finish.newBestSector && !finish.newBestScore && (
                <div className="mt-2.5 text-center font-mono text-[10.5px] font-bold text-sky-300">
                  NEW SECTOR 0{Math.max(1, Math.min(5, finish.startStage ?? sector))} RECORD
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 border border-amber-300/45 bg-amber-400/12 px-2 py-0.5 text-amber-200">
                  <Sparkles size={10} />
                  +{finish.shardsEarned} 星辉核心
                </span>
                {finish.dailyBonus > 0 && (
                  <span className="inline-flex items-center gap-1 border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                    <CalendarCheck size={10} />
                    每日特遣达成
                  </span>
                )}
                {finish.unlockedBadges.map((b) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1 border px-2 py-0.5"
                    style={{ borderColor: `${b.accent}77`, background: `${b.accent}20`, color: b.accent }}
                  >
                    <Award size={10} />
                    {b.name}
                  </span>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFinish(null)
                    engineRef.current?.backToMenu()
                  }}
                  className="sd-panel-sm min-h-[42px] cursor-pointer font-mono text-xs font-bold text-white/85 transition hover:border-sky-300/60 hover:text-white"
                >
                  返回机库
                </button>
                <button
                  type="button"
                  onClick={startGame}
                  className="sd-launch-btn inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 font-mono text-xs font-black tracking-[0.14em]"
                >
                  <RotateCcw size={13} />
                  再次出击
                </button>
              </div>
              <div className="mt-2.5 text-center font-mono text-[9.5px] tracking-widest text-white/40">
                AUTO-SAVED // CLOUD SYNC
              </div>
            </div>
          </div>
        )
      })()}

      {/* 机库改装与勋章墙弹窗 */}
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
