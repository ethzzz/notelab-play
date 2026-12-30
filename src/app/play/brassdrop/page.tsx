"use client"
// 《黄铜落珠》（/play/brassdrop）
// - 胡桃木柜体 + 拉丝黄铜边框 + 墨绿/羊皮纸台呢实体手感弹珠撞钉肉鸽；
// - 支持键鼠瞄准投放、触控拖拽瞄准松手发射，双轨存档（登录云端 / 游客本地）。

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Coins,
  FastForward,
  Pause,
  Play,
  PlusCircle,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react"
import { track } from "@shared/track"
import { BrassDropEngine } from "@play/lib/brassdrop-engine"
import { ORB_DEFS, RELIC_DEFS, rollShopOptions } from "@play/lib/brassdrop-meta"
import { blankBrassSave, loadBrassSave, saveBrassSave } from "@play/lib/brassdrop-save"
import {
  GAME_CODE,
  type BrassDropSave,
  type HudSnapshot,
  type ShopOption,
} from "@play/lib/brassdrop-types"
import "./brassdrop.css"

const INIT_HUD: HudSnapshot = {
  phase: "title",
  stageIndex: 1,
  stageTotal: 8,
  stageName: "初探木榫",
  stageSubtitle: "点亮黄铜核心钉或击破目标分",
  stageTheme: "walnut",
  isBoss: false,
  score: 0,
  stageScore: 0,
  targetScore: 520,
  ballsLeft: 8,
  maxBalls: 8,
  brassLeft: 8,
  brassTotal: 8,
  coins: 0,
  curBase: 0,
  curMult: 1.0,
  curHits: 0,
  comboPeak: 0,
  bestDrop: 0,
  pegsClearedTotal: 0,
  currentOrb: "brass",
  nextOrb: "brass",
  orbBag: ["brass", "brass", "heavy"],
  relics: [],
  muted: false,
  lastDrop: null,
  aimDeg: 90,
  savedBestScore: 0,
  savedBestDrop: 0,
  savedWins: 0,
  isNewBest: false,
  stageRewardCoins: 0,
  clearBonusScore: 0,
  leftoverBallBonus: 0,
}

export default function BrassDropPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<BrassDropEngine | null>(null)
  const saveRef = useRef<BrassDropSave>(blankBrassSave())
  const [hud, setHud] = useState<HudSnapshot>(INIT_HUD)
  const [shopOptions, setShopOptions] = useState<ShopOption[]>([])
  const [fastMode, setFastMode] = useState(false)
  const [shopMsg, setShopMsg] = useState("")
  const relicsRef = useRef<HudSnapshot["relics"]>([])
  const stageIdxRef = useRef(1)

  relicsRef.current = hud.relics
  stageIdxRef.current = hud.stageIndex

  // 初始化引擎与双轨存档
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const engine = new BrassDropEngine(canvas, {
      onHud: (snap) => setHud(snap),
      onShopReady: () => {
        setShopOptions(rollShopOptions(relicsRef.current, stageIdxRef.current))
      },
      onPersist: (patch) => {
        const cur = saveRef.current
        const next: BrassDropSave = {
          ...cur,
          runs: cur.runs + (patch.finished ? 1 : 0),
          wins: cur.wins + (patch.won ? 1 : 0),
          bestScore: Math.max(cur.bestScore, patch.bestScore),
          bestDropScore: Math.max(cur.bestDropScore, patch.bestDropScore),
          bestCombo: Math.max(cur.bestCombo, patch.bestCombo),
          bestStage: Math.max(cur.bestStage, patch.bestStage),
          totalPegsCleared: cur.totalPegsCleared + patch.pegsClearedDelta,
          updatedAt: Date.now(),
        }
        saveRef.current = next
        void saveBrassSave(next)
      },
    })
    engineRef.current = engine

    let alive = true
    loadBrassSave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        engine.setSavedMeta(s)
      })
      .catch(() => {})

    const onResize = () => engine.resize()
    window.addEventListener("resize", onResize)

    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault()
      }
      engine.setKey(e.code, true)
      if (e.code === "Space") engine.launch()
      else if (e.code === "KeyQ") engine.cycleOrb()
      else if (e.code === "KeyP" || e.code === "Escape") engine.togglePause()
      else if (e.code === "KeyM") engine.toggleMute()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      engine.setKey(e.code, false)
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)

    return () => {
      alive = false
      window.removeEventListener("resize", onResize)
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
      engine.destroy()
      engineRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleStart = useCallback(() => {
    track("game_start", { game: GAME_CODE })
    engineRef.current?.startNewRun()
  }, [])

  const handlePickShop = useCallback((opt: ShopOption) => {
    setShopMsg("")
    engineRef.current?.applyShopChoice(opt)
  }, [])

  const handleSkipShop = useCallback(() => {
    setShopMsg("")
    engineRef.current?.skipShop()
  }, [])

  const handleRerollShop = useCallback(() => {
    if (!engineRef.current?.spendCoins(20)) return
    setShopOptions(rollShopOptions(relicsRef.current, stageIdxRef.current))
    setShopMsg("已耗 20 金币更换一批工坊选项")
  }, [])

  const handleBuyCoinBall = useCallback(() => {
    if (!engineRef.current?.buyExtraBallWithCoins(35)) return
    setShopMsg("已购入永久弹珠 +1，下关生效！")
  }, [])

  const toggleFast = useCallback(() => {
    setFastMode((prev) => {
      const next = !prev
      engineRef.current?.setFastForward(next)
      return next
    })
  }, [])

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    engineRef.current?.onPointerDown(e.clientX, e.clientY)
  }, [])

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    engineRef.current?.onPointerMove(e.clientX, e.clientY)
  }, [])

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    engineRef.current?.onPointerUp(true)
  }, [])

  const progressPct = Math.min(100, Math.round((hud.stageScore / Math.max(1, hud.targetScore)) * 100))
  const isCleared = hud.stageScore >= hud.targetScore || (hud.brassTotal > 0 && hud.brassLeft === 0)
  const curOrbDef = ORB_DEFS[hud.currentOrb]
  const nextOrbDef = ORB_DEFS[hud.nextOrb]

  return (
    <div className="bd-root">
      <div className="bd-layout">
        {/* ==================== 移动端顶部紧凑铭牌 ==================== */}
        <div className="bd-mobile-top">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="bd-eyebrow shrink-0">
                第 {hud.stageIndex}/{hud.stageTotal} 关
              </span>
              <span className="truncate text-xs font-bold text-[#f7ecd6]">{hud.stageName}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="bd-mono inline-flex items-center gap-1 text-[11px] text-[#f5d07a]">
                <Coins size={11} />
                {hud.coins}
              </span>
              <button
                type="button"
                aria-pressed={fastMode}
                aria-label="切换落珠倍速"
                onClick={toggleFast}
                className={`bd-icon-btn !h-7 !w-8 text-[10px] font-bold ${fastMode ? "!border-[#fde047] !text-[#fef08a]" : ""}`}
              >
                {fastMode ? "2×" : "1×"}
              </button>
              <button
                type="button"
                aria-label={hud.muted ? "取消静音" : "静音"}
                onClick={() => engineRef.current?.setMuted(!hud.muted)}
                className="bd-icon-btn !h-7 !w-7"
              >
                {hud.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
              <button
                type="button"
                aria-label="暂停"
                onClick={() => engineRef.current?.togglePause()}
                className="bd-icon-btn !h-7 !w-7"
              >
                {hud.phase === "paused" ? <Play size={13} /> : <Pause size={13} />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="bd-meter-track flex-1">
              <div
                className={`bd-meter-fill ${isCleared ? "bd-meter-fill-clear" : ""}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="bd-mono shrink-0 text-[11px] font-bold text-[#fde68a]">
              {hud.stageScore.toLocaleString("en-US")}/{hud.targetScore.toLocaleString("en-US")}
            </span>
          </div>

          <div className="flex items-center justify-between text-[10.5px] text-[#d9c39b]">
            <span>剩余弹珠 {hud.ballsLeft} · 核心钉 {hud.brassLeft}/{hud.brassTotal}</span>
            <span className="bd-mono font-bold text-[#fef3c7]">总分 {hud.score.toLocaleString("en-US")}</span>
          </div>
        </div>

        {/* ==================== 主实体胡桃木弹珠柜 ==================== */}
        <div className="bd-board-frame">
          <canvas
            ref={canvasRef}
            className="bd-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => engineRef.current?.onPointerUp(false)}
          />

          {/* —— 标题浮层 —— */}
          {hud.phase === "title" && (
            <div className="bd-overlay">
              <div className="bd-sheet text-center">
                <div className="bd-eyebrow">BRASS DROP · WORKSHOP</div>
                <h1 className="mt-1.5 text-3xl font-black tracking-tight text-[#fef3c7]">
                  黄铜落珠
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-[#e2cfa9]">
                  瞄准投出黄铜弹珠，撞亮核心钉、引爆爆裂链与分裂齿轮，落入金杯返球再暴击。
                </p>

                {hud.savedBestScore > 0 && (
                  <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl border border-[#d4a24c]/25 bg-black/35 px-2.5 py-2">
                    <div>
                      <div className="text-[10px] text-[#cbb082]">最高分</div>
                      <div className="bd-mono text-xs font-bold text-[#fde68a]">
                        {hud.savedBestScore.toLocaleString("en-US")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#cbb082]">单球纪录</div>
                      <div className="bd-mono text-xs font-bold text-[#fde68a]">
                        {hud.savedBestDrop.toLocaleString("en-US")}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#cbb082]">通关</div>
                      <div className="bd-mono text-xs font-bold text-[#fde68a]">
                        {hud.savedWins} 次
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-[11px] text-[#dcc49a]">
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#e8b449]" /> 核心黄铜
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#10b981]" /> 翡翠倍钉
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" /> 齿轮分裂
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <i className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> 琥珀爆裂
                  </span>
                </div>

                <button type="button" onClick={handleStart} className="bd-brass-btn mt-5 w-full">
                  <Play size={16} fill="currentColor" />
                  开始落珠
                </button>
              </div>
            </div>
          )}

          {/* —— 过关工坊改装台（遗物 / 特种球 / 强化 3 选 1） —— */}
          {hud.phase === "shop" && (
            <div className="bd-overlay">
              <div className="bd-sheet">
                <div className="flex items-center justify-between">
                  <span className="bd-eyebrow">第 {hud.stageIndex} 关达成</span>
                  <span className="bd-mono inline-flex items-center gap-1 text-xs font-bold text-[#fde68a]">
                    <Coins size={13} /> {hud.coins}（+{hud.stageRewardCoins}）
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-black text-[#fef3c7]">工坊改装台</h2>
                <p className="mt-0.5 text-[11.5px] text-[#d9c39b]">
                  {hud.clearBonusScore > 0 ? `核心全清 +${hud.clearBonusScore} · ` : ""}
                  余珠折算 +{hud.leftoverBallBonus} 分，免费选一项带入下一关：
                </p>
                {shopMsg && (
                  <div className="mt-2 rounded-lg border border-emerald-400/35 bg-emerald-950/55 px-2.5 py-1 text-[11px] text-emerald-200">
                    {shopMsg}
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-2">
                  {shopOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handlePickShop(opt)}
                      className="bd-relic-card"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#fef3c7]">{opt.title}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            background: `${opt.accent}2c`,
                            color: "#fef3c7",
                            border: `1px solid ${opt.accent}88`,
                          }}
                        >
                          {opt.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] leading-snug text-[#d7c097]">{opt.desc}</p>
                    </button>
                  ))}
                </div>

                {/* 金币消费扩展区 */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={hud.coins < 20}
                    onClick={handleRerollShop}
                    className="bd-wood-btn py-2 text-[11px] disabled:opacity-40"
                  >
                    <RefreshCw size={12} />
                    换一批（20金）
                  </button>
                  <button
                    type="button"
                    disabled={hud.coins < 35}
                    onClick={handleBuyCoinBall}
                    className="bd-wood-btn py-2 text-[11px] disabled:opacity-40"
                  >
                    <PlusCircle size={12} />
                    加铜珠（35金）
                  </button>
                </div>

                <button type="button" onClick={handleSkipShop} className="bd-wood-btn mt-2 w-full py-2">
                  跳过免费改装 · 换取 +25 金币
                </button>
              </div>
            </div>
          )}

          {/* —— 暂停浮层 —— */}
          {hud.phase === "paused" && (
            <div className="bd-overlay">
              <div className="bd-sheet text-center">
                <div className="bd-eyebrow">PAUSED</div>
                <h2 className="mt-1 text-2xl font-black text-[#fef3c7]">工坊小憩</h2>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                    <div className="text-[10px] text-[#cbb082]">当前总分</div>
                    <div className="bd-mono font-bold text-[#fde68a]">{hud.score.toLocaleString("en-US")}</div>
                  </div>
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                    <div className="text-[10px] text-[#cbb082]">最高连击</div>
                    <div className="bd-mono font-bold text-[#fde68a]">{hud.comboPeak} 击</div>
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  <button type="button" onClick={() => engineRef.current?.togglePause()} className="bd-brass-btn w-full">
                    <Play size={15} fill="currentColor" />
                    继续落珠
                  </button>
                  <button type="button" onClick={() => engineRef.current?.restartStage()} className="bd-wood-btn w-full py-2.5">
                    <RotateCcw size={14} />
                    重开本关
                  </button>
                  <Link href="/games" className="bd-wood-btn w-full py-2.5">
                    <ArrowLeft size={14} />
                    返回游戏大厅
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* —— 通关 / 失败结算 —— */}
          {(hud.phase === "victory" || hud.phase === "gameover") && (
            <div className="bd-overlay">
              <div className="bd-sheet text-center">
                <div className="bd-eyebrow">
                  {hud.phase === "victory" ? "WORKSHOP CLEARED" : "OUT OF MARBLES"}
                </div>
                <h2 className="mt-1 flex items-center justify-center gap-2 text-2xl font-black text-[#fef3c7]">
                  {hud.phase === "victory" && <Trophy size={22} className="text-[#facc15]" />}
                  {hud.phase === "victory" ? "全关制霸" : "弹珠耗尽"}
                </h2>
                {hud.isNewBest && (
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#fde047]/55 bg-[#ca8a04]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#fef08a]">
                    <Sparkles size={11} /> 刷新最高分纪录
                  </span>
                )}

                <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2.5">
                    <div className="text-[10px] text-[#cbb082]">总得分</div>
                    <div className="bd-mono mt-0.5 text-base font-black text-[#fde68a]">
                      {hud.score.toLocaleString("en-US")}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2.5">
                    <div className="text-[10px] text-[#cbb082]">单球最高爆分</div>
                    <div className="bd-mono mt-0.5 text-base font-black text-[#6ee7b7]">
                      {hud.bestDrop.toLocaleString("en-US")}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                    <div className="text-[10px] text-[#cbb082]">最高连击</div>
                    <div className="bd-mono font-bold text-[#fef3c7]">{hud.comboPeak} 击</div>
                  </div>
                  <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                    <div className="text-[10px] text-[#cbb082]">抵至关卡</div>
                    <div className="bd-mono font-bold text-[#fef3c7]">
                      {hud.stageIndex}/{hud.stageTotal} 关
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <button type="button" onClick={handleStart} className="bd-brass-btn w-full">
                    <RotateCcw size={15} />
                    再来一局
                  </button>
                  <Link href="/games" className="bd-wood-btn w-full py-2.5">
                    <ArrowLeft size={14} />
                    返回游戏大厅
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ==================== 移动端底部紧凑操作轨 ==================== */}
        <div className="bd-mobile-bar">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="bd-mono text-xs font-extrabold text-[#fef08a]">
              {hud.curBase} × {hud.curMult.toFixed(1)}
            </span>
            <span className="truncate text-[10.5px] text-[#d9c39b]">
              {curOrbDef.name} · {curOrbDef.short}
            </span>
          </div>
          <button
            type="button"
            onClick={() => engineRef.current?.cycleOrb()}
            disabled={hud.phase !== "aim" || hud.orbBag.length <= 1}
            className="bd-wood-btn shrink-0 px-2.5 py-2 disabled:opacity-40"
            aria-label="切换弹珠"
          >
            <Repeat2 size={14} />
            切球
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.launch()}
            disabled={hud.phase !== "aim" || hud.ballsLeft <= 0}
            className="bd-brass-btn shrink-0 !min-h-[38px] !px-4 text-xs"
          >
            投放
          </button>
        </div>

        {/* ==================== 桌面端右侧黄铜工坊铭牌控制台 ==================== */}
        <aside className="bd-side-panel" aria-label="工坊计分面板">
          <div className="flex flex-col gap-3">
            {/* 关名与快捷钮 */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="bd-eyebrow">
                  {hud.isBoss ? "首领机关盘 · " : ""}第 {hud.stageIndex}/{hud.stageTotal} 关
                </div>
                <h1 className="mt-0.5 truncate text-xl font-black tracking-tight text-[#fef3c7]">
                  {hud.stageName}
                </h1>
                <p className="mt-0.5 text-[11px] leading-snug text-[#d4bd93]">
                  {hud.stageSubtitle}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  aria-pressed={fastMode}
                  title={fastMode ? "当前 2× 落珠倍速" : "切换 2× 落珠倍速"}
                  onClick={toggleFast}
                  className={`bd-icon-btn text-[11px] font-bold ${fastMode ? "!border-[#fde047] !text-[#fef08a]" : ""}`}
                >
                  <FastForward size={13} />
                </button>
                <button
                  type="button"
                  aria-label={hud.muted ? "取消静音" : "静音"}
                  title={hud.muted ? "开启音效 (M)" : "静音 (M)"}
                  onClick={() => engineRef.current?.setMuted(!hud.muted)}
                  className="bd-icon-btn"
                >
                  {hud.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                <button
                  type="button"
                  aria-label="暂停"
                  title="暂停 (P)"
                  onClick={() => engineRef.current?.togglePause()}
                  className="bd-icon-btn"
                >
                  {hud.phase === "paused" ? <Play size={14} /> : <Pause size={14} />}
                </button>
              </div>
            </div>

            {/* 目标分仪表盘 */}
            <div className="bd-plaque">
              <div className="flex items-baseline justify-between text-[11px] text-[#cbb082]">
                <span>本关目标</span>
                <span className="bd-mono text-sm font-black text-[#fde68a]">
                  {hud.stageScore.toLocaleString("en-US")} / {hud.targetScore.toLocaleString("en-US")}
                </span>
              </div>
              <div className="bd-meter-track mt-2">
                <div
                  className={`bd-meter-fill ${isCleared ? "bd-meter-fill-clear" : ""}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#d9c39b]">
                <span>黄铜核心剩 <strong className="bd-mono text-[#fef08a]">{hud.brassLeft}</strong>/{hud.brassTotal}</span>
                <span className="bd-mono inline-flex items-center gap-1 text-[#f5d07a]">
                  <Coins size={11} /> {hud.coins}
                </span>
              </div>
            </div>

            {/* 实时爆分算式 */}
            <div className="bd-plaque">
              <div className="flex items-center justify-between text-[10.5px] text-[#cbb082]">
                <span>当前连锁算式</span>
                <span>总分 <strong className="bd-mono text-[#fef3c7]">{hud.score.toLocaleString("en-US")}</strong></span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-center gap-2 py-1">
                <span className="bd-mono text-2xl font-black text-[#fef3c7]">
                  {hud.curBase}
                </span>
                <span className="text-sm font-bold text-[#d4a24c]">×</span>
                <span className="bd-mono text-2xl font-black text-[#6ee7b7]">
                  {hud.curMult.toFixed(1)}
                </span>
              </div>
              {hud.lastDrop ? (
                <div className="mt-1 border-t border-[#d4a24c]/20 pt-1.5 text-center text-[11px] text-[#e5cfa4]">
                  上球结算：<strong className="bd-mono text-[#fde047]">+{hud.lastDrop.total.toLocaleString("en-US")}</strong>
                  （{hud.lastDrop.pocketLabel}{hud.lastDrop.refunded ? " · 返球!" : ""}）
                </div>
              ) : (
                <div className="mt-1 border-t border-[#d4a24c]/20 pt-1.5 text-center text-[11px] text-[#a99470]">
                  拖曳或 A/D 瞄准 · 松手 / Space 投放
                </div>
              )}
            </div>

            {/* 弹珠木槽与当前球种 */}
            <div className="bd-plaque">
              <div className="flex items-center justify-between text-[10.5px] text-[#cbb082]">
                <span>剩余弹珠槽</span>
                <span className="bd-mono font-bold text-[#fef3c7]">{hud.ballsLeft} / {hud.maxBalls}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Array.from({ length: hud.maxBalls }).map((_, i) => (
                  <span
                    key={i}
                    className={`bd-tray-marble ${i >= hud.ballsLeft ? "bd-tray-marble-empty" : ""}`}
                  />
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#d4a24c]/20 pt-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-5 w-5 shrink-0 rounded-full ring-1 ring-white/40"
                    style={{
                      background: `radial-gradient(circle at 32% 30%, ${curOrbDef.coreColor}, ${curOrbDef.color} 60%, #1c130b 100%)`,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#fef3c7]">{curOrbDef.name}</div>
                    <div className="truncate text-[10.5px] text-[#cbb082]">{curOrbDef.short}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.cycleOrb()}
                  disabled={hud.phase !== "aim" || hud.orbBag.length <= 1}
                  className="bd-wood-btn shrink-0 px-2 py-1 text-[11px] disabled:opacity-40"
                  title="切换弹珠 (Q)"
                >
                  <Repeat2 size={12} /> 换 {nextOrbDef.name.slice(0, 2)}
                </button>
              </div>
            </div>

            {/* 遗物架 */}
            {hud.relics.length > 0 && (
              <div className="bd-plaque">
                <div className="mb-1.5 text-[10.5px] text-[#cbb082]">已装黄铜遗物</div>
                <div className="flex flex-wrap gap-1.5">
                  {hud.relics.map((rid) => {
                    const def = RELIC_DEFS[rid]
                    return (
                      <span
                        key={rid}
                        title={def.desc}
                        className="rounded border border-[#d4a24c]/40 bg-[#d4a24c]/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#fde68a]"
                      >
                        {def.name}
                      </span>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            {/* 钉种速记 */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 px-1 text-[10.5px] text-[#ccb792]">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#e8b449]" /> 黄铜核心 +25
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#10b981]" /> 翡翠倍钉 +0.5×
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#3b82f6]" /> 齿轮分裂 ×2球
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> 琥珀爆裂 连锁
              </span>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.launch()}
              disabled={hud.phase !== "aim" || hud.ballsLeft <= 0}
              className="bd-brass-btn w-full"
            >
              投放弹珠（Space）
            </button>
          </div>
        </aside>
      </div>
    </div>
  )
}
