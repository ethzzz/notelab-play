"use client"
// 《星海巡航》主游玩页（/play/skydrift）
// - 全屏 Three.js WebGL 实时 3D 云端滑翔竞速，零方块风（PBR 金属/玻璃 + FBM 云海 + 大气散射天空）；
// - 复用 @shared/gameSave（game_code="skydrift"）双轨存档；
// - 菜单态保持通透开阔，第一眼即可欣赏 3D 飞艇与晨曦金海。

import { useCallback, useEffect, useRef, useState } from "react"
import {
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from "lucide-react"
import { track } from "@shared/track"
import { SkyDriftEngine } from "@play/lib/skydrift-engine"
import {
  CRAFT_ORDER,
  CRAFT_SPECS,
  GAME_CODE,
  type CraftId,
  type SkyFinishSummary,
  type SkySnapshot,
} from "@play/lib/skydrift-types"
import { isSkyMuted, setSkyMuted } from "@play/lib/skydrift-audio"
import { blankSkySave, loadSkySave, saveSkySave, type SkyDriftSave } from "@play/lib/skydrift-save"

const INIT_SNAP: SkySnapshot = {
  phase: "menu",
  craftId: "zephyr",
  biomeName: "晨曦金海",
  score: 0,
  distance: 0,
  speedKmh: 390,
  combo: 0,
  bestCombo: 0,
  rings: 0,
  shield: 3,
  maxShield: 3,
  boost: 45,
  boosting: false,
}

export default function SkyDriftPage() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<SkyDriftEngine | null>(null)
  const saveRef = useRef<SkyDriftSave>(blankSkySave())

  const [snap, setSnap] = useState<SkySnapshot>(INIT_SNAP)
  const [craft, setCraft] = useState<CraftId>("zephyr")
  const [save, setSave] = useState<SkyDriftSave>(blankSkySave())
  const [finish, setFinish] = useState<(SkyFinishSummary & { newBest: boolean }) | null>(null)
  const [muted, setMuted] = useState(false)

  useEffect(() => {
    setMuted(isSkyMuted())
    let alive = true
    loadSkySave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        setSave(s)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const handleFinish = useCallback((sum: SkyFinishSummary) => {
    const prev = saveRef.current
    const newBest = sum.score > prev.bestScore || sum.distance > prev.bestDist
    const next: SkyDriftSave = {
      version: 1,
      runs: prev.runs + 1,
      bestScore: Math.max(prev.bestScore, sum.score),
      bestDist: Math.max(prev.bestDist, sum.distance),
      bestCombo: Math.max(prev.bestCombo, sum.bestCombo),
      totalRings: prev.totalRings + sum.rings,
      updatedAt: Date.now(),
    }
    saveRef.current = next
    setSave(next)
    setFinish({ ...sum, newBest })
    saveSkySave(next).catch(() => {})
    track("game_over", {
      game_code: GAME_CODE,
      craft: sum.craftId,
      score: sum.score,
      distance: sum.distance,
    })
  }, [])

  // 挂载 Three.js 引擎
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const engine = new SkyDriftEngine(el, "zephyr", setSnap, handleFinish)
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [handleFinish])

  // 触控与鼠标指针拖动操控飞艇
  const updatePointer = (e: React.PointerEvent<HTMLDivElement>, active: boolean) => {
    const el = stageRef.current
    const eng = engineRef.current
    if (!el || !eng || snap.phase !== "playing") return
    if (!active) {
      eng.setPointerNormalized(0, 0, false)
      return
    }
    const rect = el.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)
    eng.setPointerNormalized(nx, ny, true)
  }

  const pickCraft = (id: CraftId) => {
    setCraft(id)
    engineRef.current?.setCraft(id)
  }

  const startGame = () => {
    setFinish(null)
    engineRef.current?.startRun()
    track("game_start", { game_code: GAME_CODE, craft })
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setSkyMuted(next)
  }

  const inPlay = snap.phase === "playing" || snap.phase === "paused"

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1e3a5f] select-none">
      {/* 全屏 Three.js WebGL 3D 舞台 */}
      <div
        ref={stageRef}
        className="absolute inset-0 cursor-crosshair"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          if (snap.phase !== "playing") return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          updatePointer(e, true)
        }}
        onPointerMove={(e) => {
          if (snap.phase !== "playing") return
          if (e.pointerType === "mouse" && e.buttons === 0) return
          updatePointer(e, true)
        }}
        onPointerUp={(e) => updatePointer(e, false)}
        onPointerCancel={(e) => updatePointer(e, false)}
      />

      {/* 游玩态轻盈浮层 HUD（留出 top-14 避开 PlayShell「游戏中心 / 全屏」胶囊） */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-20 px-3 md:px-5">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-2">
            {/* 左：护盾 + 天域 + 里程/得分 */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <div className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-slate-950/38 px-2.5 py-1.5 text-white backdrop-blur-md">
                {Array.from({ length: snap.maxShield }).map((_, i) => (
                  <Shield
                    key={i}
                    size={14}
                    className={
                      i < snap.shield
                        ? "fill-sky-300/80 text-sky-200 drop-shadow-[0_0_6px_rgba(125,211,252,0.8)]"
                        : "text-white/25"
                    }
                  />
                ))}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/38 px-2.5 py-1.5 font-mono text-xs font-bold text-white backdrop-blur-md sm:text-sm">
                <Trophy size={13} className="text-amber-300" />
                {snap.score.toLocaleString("en-US")}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/38 px-2.5 py-1.5 font-mono text-xs font-semibold text-sky-100 backdrop-blur-md">
                {snap.distance}m
              </div>
              <div className="hidden items-center gap-1 rounded-xl border border-white/20 bg-slate-950/30 px-2.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md sm:inline-flex">
                <Wind size={12} className="text-amber-200" />
                {snap.biomeName}
              </div>
            </div>

            {/* 右：连击 + 暂停 + 静音 */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {snap.combo >= 2 && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-amber-300/60 bg-amber-500/35 px-2.5 py-1.5 font-mono text-xs font-black text-amber-100 shadow-lg backdrop-blur-md sm:text-sm">
                  <Flame size={13} className="text-amber-200" />
                  ×{snap.combo}
                </div>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={snap.phase === "paused" ? "继续" : "暂停"}
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-slate-950/40 text-white backdrop-blur-md transition hover:bg-slate-950/60"
              >
                {snap.phase === "paused" ? <Play size={15} fill="currentColor" /> : <Pause size={15} />}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "开启音效" : "静音"}
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/25 bg-slate-950/40 text-white backdrop-blur-md transition hover:bg-slate-950/60"
              >
                {muted ? <VolumeX size={15} className="text-rose-300" /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 游玩态底部：速度表 + 氮气能量条 + 冲刺大按钮 */}
      {inPlay && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 px-4 md:bottom-6">
          <div className="mx-auto flex max-w-2xl items-end justify-between gap-3">
            {/* 时速 + 氮气条 */}
            <div className="flex flex-1 flex-col gap-1.5 rounded-2xl border border-white/22 bg-slate-950/38 px-3.5 py-2.5 backdrop-blur-md">
              <div className="flex items-center justify-between text-[11px] font-semibold text-white/90">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Gauge size={13} className="text-sky-300" />
                  {snap.speedKmh} km/h
                </span>
                <span className={snap.boosting ? "text-amber-300" : snap.boost >= 28 ? "text-sky-200" : "text-white/50"}>
                  {snap.boosting ? "星轨冲刺中！" : snap.boost >= 28 ? "氮气就绪 (Space)" : "充能中…"}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    snap.boosting
                      ? "bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 shadow-[0_0_12px_rgba(251,191,36,0.9)]"
                      : "bg-gradient-to-r from-sky-400 to-cyan-200"
                  }`}
                  style={{ width: `${snap.boost}%` }}
                />
              </div>
            </div>

            {/* 触控/鼠标氮气冲刺按钮 */}
            <button
              type="button"
              disabled={snap.boost < 28 || snap.boosting}
              onClick={() => engineRef.current?.triggerBoost()}
              className="pointer-events-auto inline-flex h-[54px] shrink-0 items-center gap-1.5 rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-400/90 to-orange-500/90 px-4 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 backdrop-blur transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:border-white/20 disabled:bg-slate-950/35 disabled:bg-none disabled:text-white/45"
            >
              <Zap size={16} fill="currentColor" />
              冲刺
            </button>
          </div>
        </div>
      )}

      {/* 通透主菜单：零遮挡欣赏 3D 飞艇与晨曦云海 */}
      {snap.phase === "menu" && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 pt-16 sm:p-8 sm:pt-20">
          {/* 顶部左侧：轻盈标题与历史最佳 */}
          <div className="mx-auto flex w-full max-w-5xl items-start justify-between gap-4">
            <div className="drop-shadow-[0_2px_16px_rgba(15,23,42,0.55)]">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-slate-950/30 px-3 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-amber-100 backdrop-blur-md">
                <Sparkles size={11} />
                3D SKY GLIDER
              </div>
              <h1 className="mt-2 text-4xl font-black tracking-tight text-white sm:text-5xl">
                星海巡航
              </h1>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-white/90 sm:text-sm">
                驾驭流线金属翼艇穿梭云海，连环穿越浮空星门、躲避磁能浮标，尽览晨曦、碧空与紫霞三境。
              </p>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "开启音效" : "静音"}
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/30 bg-slate-950/35 text-white backdrop-blur-md transition hover:bg-slate-950/55"
              >
                {muted ? <VolumeX size={15} className="text-rose-300" /> : <Volume2 size={15} />}
              </button>
              {save.bestScore > 0 && (
                <div className="rounded-xl border border-white/25 bg-slate-950/38 px-3 py-2 text-right text-white backdrop-blur-md">
                  <div className="text-[10px] text-white/70">最佳纪录</div>
                  <div className="font-mono text-sm font-black text-amber-300">
                    {save.bestScore.toLocaleString("en-US")}
                  </div>
                  <div className="font-mono text-[10.5px] text-sky-200">{save.bestDist}m · 穿环 {save.totalRings}</div>
                </div>
              )}
            </div>
          </div>

          {/* 底部：3 架流线飞艇涂装切换 + 起飞按钮 */}
          <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-2xl border border-white/28 bg-slate-950/42 p-3.5 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="grid grid-cols-3 gap-2 sm:flex sm:gap-2">
              {CRAFT_ORDER.map((id) => {
                const c = CRAFT_SPECS[id]
                const active = craft === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => pickCraft(id)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition sm:min-w-[126px] ${
                      active
                        ? "border-white/80 bg-white/18 shadow-md"
                        : "border-white/15 bg-white/5 hover:border-white/40 hover:bg-white/10"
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
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 px-7 text-sm font-black text-white shadow-lg shadow-sky-500/35 transition hover:brightness-110 active:scale-[0.98]"
            >
              <Play size={16} fill="currentColor" />
              开始巡航
            </button>
          </div>
        </div>
      )}

      {/* 暂停覆盖层 */}
      {snap.phase === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-white/25 bg-slate-950/75 p-6 text-center text-white shadow-2xl backdrop-blur-xl">
            <h2 className="text-xl font-black">巡航已暂停</h2>
            <p className="mt-1 text-xs text-white/70">键盘 WASD / 方向键 或 触控拖动操控飞艇</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-sky-500 text-sm font-bold text-white transition hover:bg-sky-400"
              >
                <Play size={15} fill="currentColor" />
                继续飞行
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.backToMenu()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 text-xs font-semibold text-white/90 hover:bg-white/20"
              >
                返回机库
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 结算覆盖层 */}
      {snap.phase === "gameover" && finish && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/48 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/25 bg-slate-950/78 p-6 text-center text-white shadow-2xl backdrop-blur-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400/25 to-amber-400/25 ring-1 ring-white/25">
              <Trophy size={26} className="text-amber-300" />
            </div>
            <h2 className="mt-3 text-2xl font-black">巡航结束</h2>
            <p className="mt-1 text-xs text-sky-200">
              {CRAFT_SPECS[finish.craftId].name} · {finish.newBest ? "刷新个人最佳纪录！" : "护盾已耗尽"}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-white/15 bg-white/5 p-3">
              <div>
                <div className="text-[10.5px] text-white/65">最终得分</div>
                <div className="font-mono text-lg font-black text-amber-300">{finish.score.toLocaleString("en-US")}</div>
              </div>
              <div>
                <div className="text-[10.5px] text-white/65">航行里程</div>
                <div className="font-mono text-lg font-black text-sky-300">{finish.distance}m</div>
              </div>
              <div>
                <div className="text-[10.5px] text-white/65">穿过星环</div>
                <div className="font-mono text-sm font-bold text-emerald-300">{finish.rings} 个</div>
              </div>
              <div>
                <div className="text-[10.5px] text-white/65">最高连击</div>
                <div className="font-mono text-sm font-bold text-purple-300">×{Math.max(1, finish.bestCombo)}</div>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setFinish(null)
                  engineRef.current?.backToMenu()
                }}
                className="min-h-[42px] rounded-xl border border-white/20 bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
              >
                更换飞艇
              </button>
              <button
                type="button"
                onClick={startGame}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 text-xs font-bold text-white hover:brightness-110"
              >
                <RotateCcw size={13} />
                再次起飞
              </button>
            </div>
            <p className="mt-3 text-[10.5px] text-white/50">
              战绩已自动保存（登录状态实时同步云端）
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
