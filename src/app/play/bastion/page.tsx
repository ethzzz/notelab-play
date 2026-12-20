"use client"
// 《星港防线》主游玩页（/play/bastion）
// - 固定 11×7 战术沙盘 Canvas 2D 高清自适应（PC 横屏 / 手机竖屏完整可见）；
// - 复用 @notelab/shared/gameSave 实现云端 / 本地双轨存档；
// - 顶部留出 pt-14 避开 PlayShell 浮层「游戏中心 / 全屏」胶囊。

import { useCallback, useEffect, useRef, useState } from "react"
import {
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  FastForward,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react"
import { track } from "@notelab/shared/track"
import {
  BastionEngine,
  type BastionSnapshot,
  type FinishSummary,
} from "@play/lib/bastion-engine"
import {
  isBastionMuted,
  setBastionMuted,
} from "@play/lib/bastion-audio"
import {
  blankBastionSave,
  loadBastionSave,
  saveBastionSave,
  type BastionSave,
} from "@play/lib/bastion-save"
import {
  GAME_CODE,
  mapById,
  MAPS,
  TOWER_ORDER,
  TOWER_SPECS,
  type MapDef,
  type TowerType,
} from "@play/lib/bastion-types"
import { BASTION_ASSET_URLS, TOWER_ASSET_KEY } from "@play/lib/bastion-assets"

const INIT_SNAP: BastionSnapshot = {
  phase: "menu",
  mapId: MAPS[0].id,
  gold: MAPS[0].startGold,
  lives: MAPS[0].startLives,
  maxLives: MAPS[0].startLives,
  wave: 0,
  totalWaves: MAPS[0].waves,
  waveActive: false,
  nextWaveIn: 0,
  earlyBonus: 0,
  score: 0,
  kills: 0,
  speed: 1,
  selectedBuild: "pulse",
  selectedTower: null,
  enemiesAlive: 0,
}

export default function BastionPage() {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<BastionEngine | null>(null)
  const sizeRef = useRef({ w: 880, h: 560 })
  const saveRef = useRef<BastionSave>(blankBastionSave())

  const [snap, setSnap] = useState<BastionSnapshot>(INIT_SNAP)
  const [selectedMap, setSelectedMap] = useState<MapDef>(MAPS[0])
  const [save, setSave] = useState<BastionSave>(blankBastionSave())
  const [finish, setFinish] = useState<(FinishSummary & { newBest: boolean }) | null>(null)
  const [muted, setMuted] = useState(false)

  // 初始化读取存档与静音偏好
  useEffect(() => {
    setMuted(isBastionMuted())
    let alive = true
    loadBastionSave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        setSave(s)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  // 结算写档回调（登录态 MySQL / 游客态 localStorage）
  const handleFinish = useCallback((sum: FinishSummary) => {
    const prev = saveRef.current
    const isNewBest = sum.score > prev.bestScore || sum.wave > prev.bestWave
    const cleared = new Set(prev.clearedMaps)
    if (sum.victory) cleared.add(sum.mapId)
    const next: BastionSave = {
      version: 1,
      runs: prev.runs + 1,
      wins: prev.wins + (sum.victory ? 1 : 0),
      bestWave: Math.max(prev.bestWave, sum.wave),
      bestScore: Math.max(prev.bestScore, sum.score),
      totalKills: prev.totalKills + sum.kills,
      clearedMaps: [...cleared],
      updatedAt: Date.now(),
    }
    saveRef.current = next
    setSave(next)
    setFinish({ ...sum, newBest: isNewBest })
    saveBastionSave(next).catch(() => {})
    track(sum.victory ? "game_win" : "game_over", {
      game_code: GAME_CODE,
      map: sum.mapId,
      wave: sum.wave,
      score: sum.score,
    })
  }, [])

  // 初始化仿真引擎与 RAF 渲染循环
  useEffect(() => {
    const engine = new BastionEngine(MAPS[0], setSnap, handleFinish)
    engineRef.current = engine

    let rafId = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      engine.step(dt)
      const canvas = canvasRef.current
      if (canvas) {
        const ctx = canvas.getContext("2d")
        if (ctx) {
          engine.render(ctx, sizeRef.current.w, sizeRef.current.h)
        }
      }
      rafId = requestAnimationFrame(loop)
    }
    rafId = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(rafId)
      engineRef.current = null
    }
  }, [handleFinish])

  // 监听舞台尺寸变化，按 DPR 高清调整 Canvas
  useEffect(() => {
    const el = wrapRef.current
    const canvas = canvasRef.current
    if (!el || !canvas) return

    const resize = () => {
      const rect = el.getBoundingClientRect()
      const w = Math.max(240, Math.floor(rect.width))
      const h = Math.max(180, Math.floor(rect.height))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { w, h }
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      const ctx = canvas.getContext("2d")
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // 键盘快捷键：1-4 选塔、Space 开波/暂停、F 切倍速、Esc 取消选择
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const eng = engineRef.current
      if (!eng) return
      const s = eng.getSnapshot()
      if (s.phase !== "playing" && s.phase !== "paused") return

      if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        const type = TOWER_ORDER[Number(e.key) - 1]
        if (type) eng.selectBuild(type)
      } else if (e.key === "Escape") {
        eng.clearSelection()
      } else if (e.key.toLowerCase() === "f") {
        eng.toggleSpeed()
      } else if (e.key === " ") {
        e.preventDefault()
        if (!s.waveActive && s.phase === "playing") eng.callNextWave()
        else eng.togglePause()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const pickMap = (m: MapDef) => {
    setSelectedMap(m)
    engineRef.current?.previewMap(m)
  }

  const startMap = (m: MapDef) => {
    setFinish(null)
    setSelectedMap(m)
    engineRef.current?.startGame(m)
    track("game_start", { game_code: GAME_CODE, map: m.id })
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setBastionMuted(next)
  }

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "touch") return
    const canvas = canvasRef.current
    const eng = engineRef.current
    if (!canvas || !eng) return
    const rect = canvas.getBoundingClientRect()
    const cell = eng.pixelToCell(e.clientX - rect.left, e.clientY - rect.top, sizeRef.current.w, sizeRef.current.h)
    eng.setHoverCell(cell)
  }

  const handleCanvasLeave = () => {
    engineRef.current?.setHoverCell(null)
  }

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const eng = engineRef.current
    if (!canvas || !eng) return
    const rect = canvas.getBoundingClientRect()
    const cell = eng.pixelToCell(e.clientX - rect.left, e.clientY - rect.top, sizeRef.current.w, sizeRef.current.h)
    if (cell) eng.handleCellClick(cell.c, cell.r)
  }

  const inPlay = snap.phase === "playing" || snap.phase === "paused"
  const activeTowerSpec = snap.selectedTower ? TOWER_SPECS[snap.selectedTower.type] : null
  const activeMap = mapById(snap.mapId)

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#080d1a] text-slate-100 select-none">
      {/* 顶部 HUD 栏：留出 pt-14 避开 PlayShell 浮层「游戏中心 / 全屏」胶囊 */}
      <header className="shrink-0 border-b border-slate-800/90 bg-slate-950/90 px-2.5 pb-2 pt-14 backdrop-blur md:px-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          {/* 左侧：地图名 + 核心资源指标 */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:gap-2 sm:text-[13px]">
            <span className="hidden items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-semibold text-sky-300 sm:inline-flex">
              <Shield size={13} />
              星港防线 · {activeMap.name}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono font-semibold text-rose-300">
              <Heart size={13} className="fill-rose-400/30" />
              {snap.lives}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono font-semibold text-amber-300">
              <Coins size={13} />
              {snap.gold}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono font-semibold text-sky-300">
              波 {snap.wave}/{snap.totalWaves}
            </span>
            <span className="hidden items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2 py-1 font-mono font-semibold text-emerald-300 sm:inline-flex">
              <Trophy size={13} />
              {snap.score}
            </span>
          </div>

          {/* 右侧：倍速 / 静音 / 暂停 / 选图 */}
          <div className="flex items-center gap-1.5">
            {inPlay && (
              <>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleSpeed()}
                  aria-label="切换倍速"
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                    snap.speed === 2
                      ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  <FastForward size={13} />
                  {snap.speed}×
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label={snap.phase === "paused" ? "继续游戏" : "暂停游戏"}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-slate-500"
                >
                  {snap.phase === "paused" ? <Play size={14} /> : <Pause size={14} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFinish(null)
                    engineRef.current?.backToMenu()
                  }}
                  aria-label="返回选图"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-500"
                >
                  <RotateCcw size={13} />
                  <span className="hidden sm:inline">重选</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "开启音效" : "静音"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-slate-500"
            >
              {muted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} />}
            </button>
          </div>
        </div>
      </header>

      {/* 中间：Canvas 战术沙盘舞台 */}
      <main ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerMove={handleCanvasMove}
          onPointerLeave={handleCanvasLeave}
          onPointerDown={handleCanvasClick}
          className="block h-full w-full cursor-crosshair"
          style={{ touchAction: "manipulation" }}
        />

        {/* 选中已建防御塔时的紧凑管理浮条 */}
        {inPlay && snap.selectedTower && activeTowerSpec && (
          <div className="absolute bottom-2.5 left-1/2 z-20 flex w-[calc(100%-1rem)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-xl border border-slate-600/80 bg-slate-950/92 px-3 py-2 shadow-2xl backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={BASTION_ASSET_URLS[TOWER_ASSET_KEY[activeTowerSpec.type]]}
                alt={activeTowerSpec.name}
                className="h-9 w-9 shrink-0 rounded-lg border border-slate-700/80 bg-slate-900 p-0.5 object-contain"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white sm:text-sm">
                  <span>{activeTowerSpec.name}</span>
                  <span className="font-mono text-amber-300">Lv.{snap.selectedTower.level}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 font-mono text-[10.5px] text-slate-400">
                  <span>伤 {snap.selectedTower.damage}</span>
                  <span>速 {snap.selectedTower.fireRate}/s</span>
                  <span>程 {snap.selectedTower.range}</span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {snap.selectedTower.upgradeCost !== null ? (
                <button
                  type="button"
                  disabled={snap.gold < snap.selectedTower.upgradeCost}
                  onClick={() => engineRef.current?.upgradeSelectedTower()}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  <ArrowUpCircle size={13} />
                  {snap.selectedTower.upgradeCost}
                </button>
              ) : (
                <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-300">
                  已满级
                </span>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.sellSelectedTower()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
              >
                <Trash2 size={13} />
                +{snap.selectedTower.sellValue}
              </button>
              <button
                type="button"
                aria-label="关闭塔管理"
                onClick={() => engineRef.current?.clearSelection()}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* 暂停提示层 */}
        {snap.phase === "paused" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px]">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 px-7 py-6 shadow-2xl">
              <div className="text-lg font-black text-white">已暂停</div>
              <p className="text-xs text-slate-400">可继续调整防御塔布局或按 Space 恢复</p>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-sky-500"
              >
                <Play size={15} fill="currentColor" />
                继续防守
              </button>
            </div>
          </div>
        )}

        {/* 主菜单 / 选图覆盖层 */}
        {snap.phase === "menu" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/68 p-3 backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-2xl border border-slate-700/90 bg-slate-900/92 p-4 shadow-2xl sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-sky-400">
                    TACTICAL DEFENSE · MVP
                  </div>
                  <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white sm:text-3xl">
                    星港防线
                  </h1>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
                  <Shield size={12} />
                  游客可玩 · 登录云同步
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                沿能量航道布置 4 类防御塔、升级核心火力，阻截全部波次的敌方突袭。提前召唤下一波可获得额外金币奖励！
              </p>

              {/* 历史战绩条 */}
              {(save.runs > 0 || save.bestScore > 0) && (
                <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl border border-slate-700/80 bg-slate-950/70 p-2.5 text-center">
                  <div>
                    <div className="text-[10.5px] text-slate-400">最高波次</div>
                    <div className="font-mono text-sm font-bold text-sky-300">{save.bestWave}</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-400">最高分</div>
                    <div className="font-mono text-sm font-bold text-amber-300">{save.bestScore.toLocaleString("en-US")}</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-400">累计击杀</div>
                    <div className="font-mono text-sm font-bold text-emerald-300">{save.totalKills.toLocaleString("en-US")}</div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-slate-400">通关地图</div>
                    <div className="font-mono text-sm font-bold text-purple-300">{save.clearedMaps.length}/{MAPS.length}</div>
                  </div>
                </div>
              )}

              {/* 三张地图选择 */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {MAPS.map((m) => {
                  const active = selectedMap.id === m.id
                  const cleared = save.clearedMaps.includes(m.id)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => pickMap(m)}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-sky-400 bg-sky-500/15 shadow-[0_0_20px_rgba(14,165,233,0.18)]"
                          : "border-slate-700/80 bg-slate-950/55 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="text-sm font-bold text-white">{m.name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: m.accent,
                            background: `${m.accent}22`,
                            border: `1px solid ${m.accent}55`,
                          }}
                        >
                          {m.diff}
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-snug text-slate-400">{m.desc}</p>
                      <div className="mt-auto flex w-full items-center justify-between pt-1 font-mono text-[10.5px] text-slate-400">
                        <span>{m.waves} 波 · {m.startGold} 金</span>
                        {cleared && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-300">
                            <CheckCircle2 size={11} />
                            已通
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="hidden text-[11.5px] text-slate-400 sm:block">
                  快捷键：<kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200">1-4</kbd> 选塔 ·{" "}
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200">Space</kbd> 开波/暂停 ·{" "}
                  <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200">F</kbd> 倍速
                </div>
                <button
                  type="button"
                  onClick={() => startMap(selectedMap)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 text-sm font-bold text-white shadow-lg shadow-sky-600/30 transition hover:brightness-110 active:scale-[0.98] sm:w-auto"
                >
                  <Play size={16} fill="currentColor" />
                  开始防守 · {selectedMap.name}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 结算覆盖层 */}
        {(snap.phase === "victory" || snap.phase === "defeat") && finish && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/72 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900/95 p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 ring-1 ring-white/15">
                {finish.victory ? (
                  <Trophy size={26} className="text-amber-300" />
                ) : (
                  <Shield size={26} className="text-rose-400" />
                )}
              </div>
              <h2 className={`mt-3 text-2xl font-black ${finish.victory ? "text-amber-300" : "text-rose-300"}`}>
                {finish.victory ? "防线守住 · 胜利！" : "核心失守 · 失败"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {mapById(finish.mapId).name} · 坚持 {finish.wave}/{finish.totalWaves} 波
                {finish.newBest ? " · 刷新纪录！" : ""}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
                <div>
                  <div className="text-[10.5px] text-slate-400">得分</div>
                  <div className="font-mono text-base font-bold text-amber-300">{finish.score.toLocaleString("en-US")}</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-400">击杀</div>
                  <div className="font-mono text-base font-bold text-emerald-300">{finish.kills}</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-400">余命</div>
                  <div className="font-mono text-base font-bold text-sky-300">{finish.livesLeft}</div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setFinish(null)
                    engineRef.current?.backToMenu()
                  }}
                  className="min-h-[42px] rounded-xl border border-slate-600 bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  切换地图
                </button>
                <button
                  type="button"
                  onClick={() => startMap(mapById(finish.mapId))}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-3 text-xs font-bold text-white transition hover:brightness-110"
                >
                  <RotateCcw size={13} />
                  再来一局
                </button>
              </div>
              <p className="mt-3 text-[10.5px] text-slate-500">
                战绩已自动保存（登录状态实时同步云端，大厅可直接查看）
              </p>
            </div>
          </div>
        )}
      </main>

      {/* 底部战术建造与召波栏 */}
      <footer className="shrink-0 border-t border-slate-800/90 bg-slate-950/95 px-2 py-2 md:px-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {/* 4 类防御塔选塔按钮（直接展示高清炮塔缩略图） */}
          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
            {TOWER_ORDER.map((type: TowerType) => {
              const spec = TOWER_SPECS[type]
              const active = snap.selectedBuild === type
              const canAfford = snap.gold >= spec.cost
              return (
                <button
                  key={type}
                  type="button"
                  disabled={!inPlay}
                  onClick={() => engineRef.current?.selectBuild(active ? null : type)}
                  title={`${spec.name}（${spec.hotkey}）：${spec.desc}`}
                  className={`relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 transition sm:min-h-[52px] sm:min-w-[126px] sm:flex-row sm:justify-start sm:gap-2 sm:px-2.5 sm:py-1 ${
                    active
                      ? "bg-slate-800/95 shadow-lg"
                      : "border-slate-700/80 bg-slate-900/90 hover:border-slate-500"
                  } ${!canAfford ? "opacity-55" : ""} disabled:opacity-40`}
                  style={
                    active
                      ? {
                          borderColor: spec.color,
                          boxShadow: `0 0 16px ${spec.color}44`,
                        }
                      : undefined
                  }
                >
                  <img
                    src={BASTION_ASSET_URLS[TOWER_ASSET_KEY[type]]}
                    alt={spec.name}
                    className="h-7 w-7 shrink-0 object-contain sm:h-9 sm:w-9"
                  />
                  <div className="flex min-w-0 flex-col items-center sm:items-start">
                    <div className="flex w-full items-center justify-center gap-1 sm:justify-start">
                      <span className="text-[11px] font-bold leading-tight text-white sm:hidden">{spec.short}</span>
                      <span className="hidden text-xs font-bold leading-tight text-white sm:inline">{spec.name}</span>
                    </div>
                    <div className="mt-0.5 flex w-full items-center justify-center gap-1.5 font-mono text-[10px] leading-tight sm:justify-start sm:text-[10.5px]">
                      <span className={canAfford ? "text-amber-300" : "text-rose-400"}>{spec.cost}金</span>
                      <span className="hidden rounded bg-slate-800 px-1 text-[9.5px] text-slate-400 sm:inline">
                        {spec.hotkey}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* 召唤下一波 / 当前波次状态按钮 */}
          <button
            type="button"
            disabled={!inPlay || snap.waveActive || snap.wave >= snap.totalWaves}
            onClick={() => engineRef.current?.callNextWave()}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition sm:min-w-[168px] sm:text-[13px] ${
              !inPlay || snap.waveActive || snap.wave >= snap.totalWaves
                ? "cursor-default border border-slate-700 bg-slate-900 text-slate-400"
                : "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/25 hover:brightness-110 active:scale-[0.98]"
            }`}
          >
            {snap.waveActive ? (
              <>
                <Zap size={14} className="animate-pulse text-amber-300" />
                第 {snap.wave} 波交战中 · 剩 {snap.enemiesAlive}
              </>
            ) : snap.wave === 0 ? (
              <>
                <Play size={14} fill="currentColor" />
                开始第 1 波
              </>
            ) : snap.wave < snap.totalWaves ? (
              <>
                <Play size={14} fill="currentColor" />
                第 {snap.wave + 1} 波（{snap.nextWaveIn}s）
                {snap.earlyBonus > 0 ? ` +${snap.earlyBonus}金` : ""}
              </>
            ) : (
              "全部波次已清空"
            )}
          </button>
        </div>
      </footer>
    </div>
  )
}
