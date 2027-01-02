"use client"
// 《赤线突击》（/play/redline）
// - Three.js 3D 第一人称单机战术射击：3 张日光/暗室立体竞技场、3 把 3D 手持枪械、4 类敌兵 + 首领、
//   独立爆头判定、滑铲冲刺、子弹时间与波间 3 选 1 战术改装；
// - 桌面端 Pointer Lock 鼠键直控 + 移动端双区虚拟摇杆/滑屏瞄准，双轨云端/本地存档。

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react"
import { track } from "@shared/track"
import { RedlineEngine } from "@play/lib/redline-engine"
import { ARENA_MAPS, MAP_ORDER } from "@play/lib/redline-maps"
import { blankRedlineSave, loadRedlineSave, saveRedlineSave } from "@play/lib/redline-save"
import {
  GAME_CODE,
  WEAPON_ORDER,
  WEAPON_SPECS,
  type FpsHudSnapshot,
  type MapId,
  type PerkDef,
  type RedlineSave,
} from "@play/lib/redline-types"
import "./redline.css"

const INIT_HUD: FpsHudSnapshot = {
  phase: "title",
  pointerLocked: false,
  mapId: "atrium",
  mapName: ARENA_MAPS.atrium.name,
  wave: 1,
  totalWaves: 4,
  enemiesAlive: 0,
  enemiesRemaining: 6,
  score: 0,
  hp: 100,
  maxHp: 100,
  armor: 60,
  maxArmor: 60,
  focus: 45,
  focusActive: false,
  dashReady: 1,
  weapon: "rifle",
  ammo: 30,
  magSize: 30,
  reloading: false,
  reloadProgress: 0,
  ads: false,
  aimMode: "hip",
  combo: 0,
  kills: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  bossName: "",
  bossHp: 0,
  bossMaxHp: 0,
  perks: [],
  killFeed: [],
  muted: false,
  sensitivity: 1.0,
  savedBestScore: 0,
  savedBestKills: 0,
  savedClearedMaps: [],
  isNewBest: false,
  assetsReady: false,
  assetsProgress: 0,
}

export default function RedlinePage() {
  const webglRef = useRef<HTMLCanvasElement | null>(null)
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<RedlineEngine | null>(null)
  const saveRef = useRef<RedlineSave>(blankRedlineSave())

  const [hud, setHud] = useState<FpsHudSnapshot>(INIT_HUD)
  const [perkChoices, setPerkChoices] = useState<PerkDef[]>([])
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 })

  // 触控状态 ref
  const joyTouchId = useRef<number | null>(null)
  const joyOrigin = useRef({ x: 0, y: 0 })
  const lookTouchId = useRef<number | null>(null)
  const lookLast = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const glCanvas = webglRef.current
    const hudCanvas = hudCanvasRef.current
    if (!glCanvas || !hudCanvas) return

    const engine = new RedlineEngine(glCanvas, hudCanvas, {
      onHud: (snap) => setHud(snap),
      onPerkChoices: (opts) => setPerkChoices(opts),
      onPersist: (patch) => {
        const cur = saveRef.current
        const cleared = patch.clearedMap && !cur.clearedMaps.includes(patch.clearedMap)
          ? [...cur.clearedMaps, patch.clearedMap]
          : cur.clearedMaps
        const next: RedlineSave = {
          ...cur,
          runs: cur.runs + (patch.finished ? 1 : 0),
          wins: cur.wins + (patch.won ? 1 : 0),
          bestScore: Math.max(cur.bestScore, patch.score),
          bestKills: Math.max(cur.bestKills, patch.kills),
          bestHeadshots: Math.max(cur.bestHeadshots, patch.headshots),
          totalKills: cur.totalKills + patch.kills,
          totalHeadshots: cur.totalHeadshots + patch.headshots,
          clearedMaps: cleared,
          updatedAt: Date.now(),
        }
        saveRef.current = next
        void saveRedlineSave(next)
      },
    })
    engineRef.current = engine

    let alive = true
    loadRedlineSave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        engine.setSavedMeta(s)
      })
      .catch(() => {})

    const onResize = () => engine.resize()
    window.addEventListener("resize", onResize)

    return () => {
      alive = false
      window.removeEventListener("resize", onResize)
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  const handleStart = useCallback((map?: MapId) => {
    track("game_start", { game: GAME_CODE })
    engineRef.current?.startMatch(map)
  }, [])

  // ==================== 移动端虚拟摇杆与滑屏视角 ====================

  const onJoyStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0]
    if (!t) return
    joyTouchId.current = t.identifier
    const rect = e.currentTarget.getBoundingClientRect()
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }, [])

  const onJoyMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchId.current === null) return
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]
      if (t.identifier !== joyTouchId.current) continue
      const dx = t.clientX - joyOrigin.current.x
      const dy = t.clientY - joyOrigin.current.y
      const maxR = 38
      const d = Math.hypot(dx, dy)
      const scale = d > maxR ? maxR / d : 1
      const ox = dx * scale
      const oy = dy * scale
      setKnobOffset({ x: ox, y: oy })
      engineRef.current?.setTouchMove(ox / maxR, -oy / maxR)
    }
  }, [])

  const onJoyEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null
        setKnobOffset({ x: 0, y: 0 })
        engineRef.current?.setTouchMove(0, 0)
      }
    }
  }, [])

  const onLookStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0]
    if (!t) return
    lookTouchId.current = t.identifier
    lookLast.current = { x: t.clientX, y: t.clientY }
  }, [])

  const onLookMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (lookTouchId.current === null) return
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i]
      if (t.identifier !== lookTouchId.current) continue
      const dx = t.clientX - lookLast.current.x
      const dy = t.clientY - lookLast.current.y
      lookLast.current = { x: t.clientX, y: t.clientY }
      engineRef.current?.addTouchLook(dx, dy)
    }
  }, [])

  const onLookEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId.current) {
        lookTouchId.current = null
      }
    }
  }, [])

  const accuracy = hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0
  const hsRate = hud.kills > 0 ? Math.round((hud.headshots / hud.kills) * 100) : 0
  const curWeaponSpec = WEAPON_SPECS[hud.weapon]
  const nextMapId = MAP_ORDER[(MAP_ORDER.indexOf(hud.mapId) + 1) % MAP_ORDER.length]

  return (
    <div className="rl-root">
      <canvas ref={webglRef} className="rl-webgl" />
      <canvas ref={hudCanvasRef} className="rl-hud-canvas" />

      {/* ==================== 战斗中战术 HUD ==================== */}
      {hud.phase === "playing" && (
        <>
          {/* 顶部波次 / 得分 / 首领血条 */}
          <div className="rl-top-hud">
            <div className="rl-panel rl-wave-bar">
              <span className="font-black tracking-wide text-red-400">
                WAVE {hud.wave}/{hud.totalWaves}
              </span>
              <span className="hidden text-slate-300 sm:inline">{hud.mapName}</span>
              <span className="rl-mono text-slate-200">
                敌方 <strong className="text-white">{hud.enemiesRemaining}</strong>
              </span>
              <span className="rl-mono text-amber-300">
                {hud.score.toLocaleString("en-US")}
              </span>
              {hud.combo >= 2 && (
                <span className="rl-mono rounded bg-red-600/90 px-1.5 py-0.5 text-[10px] font-black text-white">
                  ×{hud.combo} 连杀
                </span>
              )}
            </div>

            {hud.bossMaxHp > 0 && (
              <div className="rl-panel rl-boss-bar">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-rose-300">{hud.bossName}</span>
                  <span className="rl-mono text-white">
                    {hud.bossHp} / {hud.bossMaxHp}
                  </span>
                </div>
                <div className="rl-bar-track mt-1">
                  <div
                    className="rl-bar-fill bg-gradient-to-r from-rose-600 to-amber-400"
                    style={{ width: `${Math.round((hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 右上角控制快捷按钮与击杀播报 */}
          <div className="rl-topright">
            <div className="pointer-events-auto flex items-center gap-1.5">
              {!hud.pointerLocked && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.requestPointerLock()}
                  className="hidden items-center gap-1 rounded border border-red-400/50 bg-red-950/80 px-2.5 py-1 text-[11px] font-bold text-red-100 sm:inline-flex"
                >
                  <Crosshair size={12} /> 锁定鼠标瞄准
                </button>
              )}
              <button
                type="button"
                aria-label={hud.muted ? "取消静音" : "静音"}
                onClick={() => engineRef.current?.setMuted(!hud.muted)}
                className="grid h-8 w-8 place-items-center rounded border border-white/20 bg-slate-950/75 text-slate-200 hover:text-white"
              >
                {hud.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button
                type="button"
                aria-label="暂停"
                onClick={() => engineRef.current?.pauseMatch()}
                className="grid h-8 w-8 place-items-center rounded border border-white/20 bg-slate-950/75 text-slate-200 hover:text-white"
              >
                <Pause size={14} />
              </button>
            </div>

            <div className="flex flex-col items-end gap-1">
              {hud.killFeed.map((item) => (
                <div key={item.id} className={`rl-feed-item ${item.headshot ? "rl-feed-hs" : ""}`}>
                  {item.text}
                </div>
              ))}
            </div>
          </div>

          {/* 左下角生命 / 护甲 / 子弹时间 / 滑铲状态 */}
          <div className="rl-panel rl-bottom-left">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-sky-300">
                <Shield size={11} /> 护甲
              </span>
              <span className="rl-mono text-sky-200">
                {hud.armor}/{hud.maxArmor}
              </span>
            </div>
            <div className="rl-bar-track mt-1">
              <div
                className="rl-bar-fill bg-sky-400"
                style={{ width: `${Math.round((hud.armor / Math.max(1, hud.maxArmor)) * 100)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
              <span className={hud.hp <= 30 ? "text-red-400" : "text-slate-200"}>生命</span>
              <span className={`rl-mono ${hud.hp <= 30 ? "text-red-400" : "text-white"}`}>
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="rl-bar-track mt-1">
              <div
                className={`rl-bar-fill ${hud.hp <= 30 ? "bg-red-500" : "bg-white"}`}
                style={{ width: `${Math.round((hud.hp / Math.max(1, hud.maxHp)) * 100)}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[10px] font-bold">
              <span className={`inline-flex items-center gap-1 ${hud.focus >= 25 ? "text-amber-300" : "text-slate-400"}`}>
                <Zap size={10} /> 子弹时间 (Q)
              </span>
              <span className="rl-mono text-amber-200">
                {hud.focus}% · {hud.dashReady >= 1 ? "滑铲就绪" : "滑铲充能"}
              </span>
            </div>
            <div className="rl-bar-track mt-1">
              <div
                className={`rl-bar-fill ${hud.focusActive ? "bg-yellow-300" : "bg-amber-500"}`}
                style={{ width: `${hud.focus}%` }}
              />
            </div>
          </div>

          {/* 右下角武器栏与超大弹药表 */}
          <div className="rl-panel rl-bottom-right">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-bold text-slate-300">{curWeaponSpec.name}</span>
              <span
                className={`rl-mono text-[10px] font-bold ${
                  hud.reloading
                    ? "text-amber-300"
                    : hud.aimMode === "ads"
                      ? "text-red-400"
                      : hud.aimMode === "tactical"
                        ? "text-sky-300"
                        : "text-slate-400"
                }`}
              >
                {hud.reloading
                  ? "换弹中…"
                  : hud.aimMode === "ads"
                    ? "精准瞄准"
                    : hud.aimMode === "tactical"
                      ? "战术腰射"
                      : "R 换弹"}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-end gap-1.5">
              <span className={`rl-mono text-3xl font-black leading-none ${hud.ammo <= Math.ceil(hud.magSize * 0.25) ? "text-red-400" : "text-white"}`}>
                {hud.ammo}
              </span>
              <span className="rl-mono text-xs font-bold text-slate-400">/ {hud.magSize}</span>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1">
              {WEAPON_ORDER.map((id) => {
                const sp = WEAPON_SPECS[id]
                const active = hud.weapon === id
                return (
                  <div
                    key={id}
                    className={`rounded px-1 py-0.5 text-center text-[10px] font-bold ${
                      active ? "bg-red-600 text-white" : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {sp.slot} {sp.short}
                  </div>
                )
              })}
            </div>
          </div>

          {/* 移动端双区虚拟操控层 */}
          <div className="rl-touch-layer">
            <div
              className="rl-look-zone"
              onTouchStart={onLookStart}
              onTouchMove={onLookMove}
              onTouchEnd={onLookEnd}
              onTouchCancel={onLookEnd}
            />
            <div
              className="rl-joystick"
              onTouchStart={onJoyStart}
              onTouchMove={onJoyMove}
              onTouchEnd={onJoyEnd}
              onTouchCancel={onJoyEnd}
            >
              <div
                className="rl-joystick-knob"
                style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
              />
            </div>

            <div className="rl-touch-actions">
              <button type="button" onClick={() => engineRef.current?.toggleAds()} className="rl-touch-btn">
                {hud.aimMode === "ads" ? "收镜" : hud.aimMode === "tactical" ? "精准" : "腰射"}
              </button>
              <button type="button" onClick={() => engineRef.current?.triggerDash()} className="rl-touch-btn">
                滑铲
              </button>
              <button type="button" onClick={() => engineRef.current?.toggleFocus()} className="rl-touch-btn">
                慢动作
              </button>
              <button type="button" onClick={() => engineRef.current?.cycleWeapon(1)} className="rl-touch-btn">
                切枪
              </button>
              <button
                type="button"
                onTouchStart={(e) => { e.preventDefault(); engineRef.current?.setTouchFire(true) }}
                onTouchEnd={(e) => { e.preventDefault(); engineRef.current?.setTouchFire(false) }}
                onTouchCancel={() => engineRef.current?.setTouchFire(false)}
                className="rl-touch-btn rl-touch-fire"
              >
                开火
              </button>
            </div>
          </div>
        </>
      )}

      {/* ==================== 标题与战区选择界面 ==================== */}
      {hud.phase === "title" && (
        <div className="rl-overlay">
          <div className="rl-panel w-full max-w-[30rem] border-l-4 border-l-red-600 p-5 sm:p-6">
            <div className="rl-mono text-[10.5px] font-bold tracking-[0.18em] text-red-400">
              REDLINE BREACH · SINGLE-PLAYER 3D FPS
            </div>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">
              赤线突击
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              高模写实单机 3D 战术 FPS：AK-47 / M3-12 霰弹 / AWP 狙击高精 PBR 模型、动作捕捉骨骼士兵、实拍 HDRI 光照与照片扫描混凝土战场、弹孔硝烟、爆破油桶与 360° 战术雷达。
            </p>

            {/* 3 张地图选择 */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MAP_ORDER.map((id) => {
                const m = ARENA_MAPS[id]
                const active = hud.mapId === id
                const cleared = hud.savedClearedMaps.includes(id)
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => engineRef.current?.selectMap(id)}
                    className={`rl-map-btn ${active ? "rl-map-btn-active" : ""}`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="rl-mono text-red-400">SECTOR {m.code}</span>
                      {cleared && <CheckCircle2 size={12} className="text-emerald-400" />}
                    </div>
                    <div className="mt-0.5 text-sm font-black text-white">{m.name}</div>
                    <div className="mt-0.5 line-clamp-1 text-[10.5px] text-slate-400">{m.subtitle}</div>
                  </button>
                )
              })}
            </div>

            {hud.savedBestScore > 0 && (
              <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-center text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">最高战绩</div>
                  <div className="rl-mono font-black text-amber-300">{hud.savedBestScore.toLocaleString("en-US")}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">单局最高击毁</div>
                  <div className="rl-mono font-black text-white">{hud.savedBestKills}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">已制霸战区</div>
                  <div className="rl-mono font-black text-emerald-400">{hud.savedClearedMaps.length}/3</div>
                </div>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span><strong className="text-slate-200">WASD</strong> 移动</span>
              <span><strong className="text-slate-200">左键</strong> 开火</span>
              <span><strong className="text-slate-200">右键单击</strong> 精准瞄准 / <strong className="text-slate-200">长按</strong> 战术腰射</span>
              <span><strong className="text-slate-200">R</strong> 换弹</span>
              <span><strong className="text-slate-200">Shift</strong> 滑铲</span>
              <span><strong className="text-slate-200">Q</strong> 子弹时间</span>
              <span><strong className="text-slate-200">1–3 / 滚轮</strong> 切枪</span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!hud.assetsReady}
                onClick={() => handleStart(hud.mapId)}
                className="rl-red-btn flex-1 disabled:cursor-wait disabled:opacity-75"
              >
                <Target size={16} />
                {hud.assetsReady ? "部署进入战区" : `加载高清 3D 模型与贴图 ${Math.round(hud.assetsProgress * 100)}%…`}
              </button>
              <Link href="/games" className="rl-ghost-btn">
                <ArrowLeft size={14} />
                大厅
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 波间 3 选 1 战术改装 ==================== */}
      {hud.phase === "perk" && (
        <div className="rl-overlay rl-overlay-center">
          <div className="rl-panel w-full max-w-[40rem] border-t-2 border-t-red-500 p-5 sm:p-6">
            <div className="rl-mono text-[10.5px] font-bold tracking-[0.16em] text-emerald-400">
              WAVE {hud.wave} CLEARED · TACTICAL UPGRADE
            </div>
            <h2 className="mt-1 text-2xl font-black text-white">选择一项战地改装</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              已补充基础生命与护甲；选定后立刻迎战第 {hud.wave + 1} 波{hud.wave + 1 === hud.totalWaves ? "（含首领赤铁霸主）" : ""}。
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {perkChoices.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => engineRef.current?.applyPerk(p.id)}
                  className="rl-perk-card"
                >
                  <span
                    className="inline-block self-start rounded px-1.5 py-0.5 text-[10px] font-black text-white"
                    style={{ backgroundColor: p.accent }}
                  >
                    {p.badge}
                  </span>
                  <div className="text-sm font-black text-white">{p.name}</div>
                  <p className="text-[11.5px] leading-relaxed text-slate-300">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 暂停与灵敏度设置 ==================== */}
      {hud.phase === "paused" && (
        <div className="rl-overlay rl-overlay-center">
          <div className="rl-panel w-full max-w-[23rem] border-t-2 border-t-red-500 p-5 text-center">
            <div className="rl-mono text-[10.5px] font-bold tracking-[0.18em] text-slate-400">TACTICAL PAUSE</div>
            <h2 className="mt-1 text-2xl font-black text-white">战术暂停</h2>

            <div className="mt-4 rounded-lg border border-white/10 bg-black/35 p-3 text-left">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>鼠标灵敏度</span>
                <span className="rl-mono text-amber-300">{hud.sensitivity.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.05}
                value={hud.sensitivity}
                onChange={(e) => engineRef.current?.setSensitivity(Number(e.target.value))}
                className="mt-2 w-full accent-red-500"
              />
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => engineRef.current?.resumeFromPause()} className="rl-red-btn w-full">
                <Play size={15} fill="currentColor" />
                继续交火（锁定鼠标）
              </button>
              <button type="button" onClick={() => handleStart(hud.mapId)} className="rl-ghost-btn w-full">
                <RotateCcw size={14} />
                重开本战区
              </button>
              <button type="button" onClick={() => engineRef.current?.returnToTitle()} className="rl-ghost-btn w-full">
                切换地图
              </button>
              <Link href="/games" className="rl-ghost-btn w-full">
                <ArrowLeft size={14} />
                返回游戏大厅
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 胜利 / 阵亡结算 ==================== */}
      {(hud.phase === "victory" || hud.phase === "gameover") && (
        <div className="rl-overlay rl-overlay-center">
          <div className="rl-panel w-full max-w-[26rem] border-t-2 border-t-red-500 p-5 text-center sm:p-6">
            <div className="rl-mono text-[10.5px] font-bold tracking-[0.18em] text-red-400">
              {hud.phase === "victory" ? "SECTOR SECURED" : "OPERATOR DOWN"}
            </div>
            <h2 className="mt-1 flex items-center justify-center gap-2 text-2xl font-black text-white">
              {hud.phase === "victory" && <Trophy size={22} className="text-amber-400" />}
              {hud.phase === "victory" ? `${hud.mapName} 制霸` : "行动中止"}
            </h2>
            {hud.isNewBest && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                <Sparkles size={11} /> 刷新最高战绩
              </span>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-white/10 bg-black/40 p-2.5">
                <div className="text-[10px] text-slate-400">战区得分</div>
                <div className="rl-mono mt-0.5 text-lg font-black text-amber-300">
                  {hud.score.toLocaleString("en-US")}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/40 p-2.5">
                <div className="text-[10px] text-slate-400">击毁 / 爆头</div>
                <div className="rl-mono mt-0.5 text-lg font-black text-white">
                  {hud.kills} <span className="text-xs text-red-400">({hud.headshots} 爆头)</span>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                <div className="text-[10px] text-slate-400">爆头率</div>
                <div className="rl-mono font-bold text-red-300">{hsRate}%</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/40 p-2">
                <div className="text-[10px] text-slate-400">命中率</div>
                <div className="rl-mono font-bold text-sky-300">{accuracy}%</div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              {hud.phase === "victory" && (
                <button type="button" onClick={() => handleStart(nextMapId)} className="rl-red-btn w-full">
                  <Target size={15} />
                  部署下一战区（{ARENA_MAPS[nextMapId].name}）
                </button>
              )}
              <button
                type="button"
                onClick={() => handleStart(hud.mapId)}
                className={hud.phase === "victory" ? "rl-ghost-btn w-full" : "rl-red-btn w-full"}
              >
                <RotateCcw size={14} />
                再战本战区
              </button>
              <Link href="/games" className="rl-ghost-btn w-full">
                <ArrowLeft size={14} />
                返回游戏大厅
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
