// 《黄铜落珠》核心物理引擎与实体质感 Canvas2D 渲染器
// 架构要点：
// - 独立 rAF 驱动 + 固定时间步长（FIXED_DT = 1/120）防高速穿钉；
// - 木纹边框 / 呢绒底板 / 铆钉角铁预烘至离屏 Canvas（切换主题时仅烘一次），保证移动端稳帧；
// - 完整 Peggle/Peglin 连锁体验：点亮 → 爆裂钉连锁震爆 → 落入底槽倍率结算 → 连爆清钉；
// - 物理防卡死：滞留 >1.1s 自动轻推脱困；往复卡夹自动清除卡点钉。

import { brassAudio } from "./brassdrop-audio"
import { ORB_DEFS } from "./brassdrop-meta"
import { CABINET_THEMES, STAGES, type CabinetTheme } from "./brassdrop-stages"
import {
  BALL_R,
  BOARD_H,
  BOARD_W,
  BUMPER_R,
  BUMPER_RESTITUTION,
  FIXED_DT,
  GRAVITY,
  LAUNCH_Y,
  MAX_SPEED,
  PEG_R,
  PEG_RESTITUTION,
  WALL_PAD,
  WALL_RESTITUTION,
  type Ball,
  type BrassDropSave,
  type DropSummary,
  type FloatingPop,
  type GamePhase,
  type HudSnapshot,
  type OrbKind,
  type Particle,
  type Peg,
  type PegKind,
  type RelicId,
  type Shockwave,
  type ShopOption,
} from "./brassdrop-types"

const POCKET_BASE = [
  { label: "1×", mult: 1.0, tone: "oak" as const },
  { label: "1.5×", mult: 1.5, tone: "slate" as const },
  { label: "2×", mult: 2.0, tone: "jackpot" as const },
  { label: "1.5×", mult: 1.5, tone: "slate" as const },
  { label: "1×", mult: 1.0, tone: "oak" as const },
]

const POCKET_Y = 708
const CUP_Y = 674
const CUP_W = 86
const CUP_H = 26

const MIN_AIM_DEG = 16
const MAX_AIM_DEG = 164
const LAUNCH_SPEED = 590

export interface EngineCallbacks {
  onHud: (snap: HudSnapshot) => void
  onShopReady: (options: ShopOption[]) => void
  onPersist: (patch: {
    bestScore: number
    bestDropScore: number
    bestCombo: number
    bestStage: number
    pegsClearedDelta: number
    won: boolean
    finished: boolean
  }) => void
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

export class BrassDropEngine {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private cb: EngineCallbacks

  private bgCache: HTMLCanvasElement | null = null
  private bgCacheTheme: string = ""

  private raf = 0
  private lastTs = 0
  private accum = 0
  private time = 0
  private dpr = 1
  private viewW = BOARD_W
  private viewH = BOARD_H

  // 对局状态
  private phase: GamePhase = "title"
  private savedBestScore = 0
  private savedBestDrop = 0
  private savedWins = 0
  private isNewBest = false

  private stageIndex = 1
  private score = 0
  private stageScore = 0
  private coins = 0
  private ballsLeft = 8
  private maxBalls = 8
  private bonusBallsPerStage = 0
  private oakBonus = 0
  private extraBombPegs = 0

  private relics: RelicId[] = []
  private orbBag: OrbKind[] = ["brass", "brass", "brass"]
  private orbIdx = 0
  private currentOrb: OrbKind = "brass"
  private nextOrb: OrbKind = "brass"

  private pegs: Peg[] = []
  private balls: Ball[] = []
  private pops: FloatingPop[] = []
  private particles: Particle[] = []
  private waves: Shockwave[] = []
  private nextId = 1

  // 当发数据
  private curBase = 0
  private curMult = 1.0
  private curHits = 0
  private jadeUsedInDrop = false
  private comboPeak = 0
  private bestDrop = 0
  private pegsClearedRun = 0
  private pegsClearedStagePending = 0
  private lastDrop: DropSummary | null = null

  // 结算 / 清台 / 结算连爆动画状态
  private tallyTimer = 0
  private clearQueue: Peg[] = []
  private clearStepTimer = 0
  private clearCountDone = 0
  private pendingNextPhase: "aim" | "shop" | "victory" | "gameover" = "aim"
  private stageRewardCoins = 0
  private clearBonusScore = 0
  private leftoverBallBonus = 0

  // 物理手感（微停顿、慢动作、震屏）
  private hitStop = 0
  private slowMoTimer = 0
  private shake = 0
  private feverTriggered = false
  private fastForward = false

  // 瞄准与移动金杯
  private aimRad = Math.PI / 2 // 默认垂直向下
  private pointerAiming = false
  private keys = new Set<string>()
  private cupX = BOARD_W / 2
  private cupPhase = 0
  private cupFlash = 0
  private lastPocketIdx = -1
  private pocketFlash = 0

  // 节流推送 HUD
  private hudTimer = 0
  private hudDirty = true
  private pausedFrom: GamePhase = "aim"

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas2D unavailable")
    this.ctx = context
    this.cb = cb

    this.setupStage(1, true)
    this.phase = "title"
    this.resize()
    this.emitHud(true)
    this.lastTs = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
    this.bgCache = null
  }

  setSavedMeta(s: BrassDropSave): void {
    this.savedBestScore = s.bestScore
    this.savedBestDrop = s.bestDropScore
    this.savedWins = s.wins
    this.emitHud(true)
  }

  setMuted(m: boolean): void {
    brassAudio.setMuted(m)
    this.emitHud(true)
  }

  toggleMute(): void {
    brassAudio.setMuted(!brassAudio.muted)
    this.emitHud(true)
  }

  setFastForward(v: boolean): void {
    this.fastForward = v
  }

  spendCoins(cost: number): boolean {
    if (this.coins < cost) return false
    brassAudio.unlock()
    brassAudio.playSelect()
    this.coins -= cost
    this.emitHud(true)
    return true
  }

  buyExtraBallWithCoins(cost: number): boolean {
    if (this.coins < cost) return false
    brassAudio.unlock()
    brassAudio.playSelect()
    this.coins -= cost
    this.bonusBallsPerStage += 1
    this.emitHud(true)
    return true
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    const w = Math.max(260, rect.width || BOARD_W)
    const h = Math.max(360, rect.height || BOARD_H)
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.width = Math.round(w * this.dpr)
    this.canvas.height = Math.round(h * this.dpr)
    this.viewW = w
    this.viewH = h
  }

  // ==================== 外部控制接口 ====================

  startNewRun(): void {
    brassAudio.unlock()
    brassAudio.playSelect()
    this.score = 0
    this.stageScore = 0
    this.coins = 0
    this.bonusBallsPerStage = 0
    this.oakBonus = 0
    this.extraBombPegs = 0
    this.relics = []
    this.orbBag = ["brass", "brass", "heavy"]
    this.orbIdx = 0
    this.comboPeak = 0
    this.bestDrop = 0
    this.pegsClearedRun = 0
    this.pegsClearedStagePending = 0
    this.isNewBest = false
    this.lastDrop = null
    this.setupStage(1, false)
    this.phase = "aim"
    this.emitHud(true)
  }

  togglePause(): void {
    if (this.phase === "paused") {
      this.phase = this.pausedFrom
      this.emitHud(true)
      return
    }
    if (this.phase === "aim" || this.phase === "dropping" || this.phase === "tally") {
      this.pausedFrom = this.phase
      this.phase = "paused"
      this.emitHud(true)
    }
  }

  restartStage(): void {
    brassAudio.unlock()
    this.setupStage(this.stageIndex, false)
    this.phase = "aim"
    this.emitHud(true)
  }

  applyShopChoice(opt: ShopOption): void {
    brassAudio.unlock()
    brassAudio.playSelect()
    if (opt.kind === "relic" && opt.relicId) {
      if (!this.relics.includes(opt.relicId)) {
        this.relics.push(opt.relicId)
        if (opt.relicId === "spare_chute") this.bonusBallsPerStage += 1
      }
    } else if (opt.kind === "orb" && opt.orbKind) {
      this.orbBag.push(opt.orbKind)
    } else if (opt.kind === "upgrade") {
      if (opt.upgradeKey === "extra_ball") this.bonusBallsPerStage += 1
      else if (opt.upgradeKey === "oak_boost") this.oakBonus += 6
      else if (opt.upgradeKey === "bomb_peg") this.extraBombPegs += 1
    }
    const nextIdx = this.stageIndex + 1
    if (nextIdx > STAGES.length) {
      this.phase = "victory"
      this.emitHud(true)
      return
    }
    this.setupStage(nextIdx, false)
    this.phase = "aim"
    this.emitHud(true)
  }

  skipShop(): void {
    brassAudio.unlock()
    brassAudio.playSelect()
    this.coins += 25
    const nextIdx = this.stageIndex + 1
    if (nextIdx > STAGES.length) {
      this.phase = "victory"
    } else {
      this.setupStage(nextIdx, false)
      this.phase = "aim"
    }
    this.emitHud(true)
  }

  cycleOrb(): void {
    if (this.phase !== "aim") return
    if (this.orbBag.length <= 1) return
    brassAudio.unlock()
    brassAudio.playSelect()
    this.orbIdx = (this.orbIdx + 1) % this.orbBag.length
    this.syncOrbPreview()
    this.emitHud(true)
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code)
    else this.keys.delete(code)
  }

  /** 将屏幕指针坐标映射至逻辑棋盘坐标，更新发射角度 */
  aimAtClient(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const scale = Math.min(rect.width / BOARD_W, rect.height / BOARD_H)
    const offX = (rect.width - BOARD_W * scale) / 2
    const offY = (rect.height - BOARD_H * scale) / 2
    const bx = (clientX - rect.left - offX) / scale
    const by = (clientY - rect.top - offY) / scale
    const dx = bx - BOARD_W / 2
    const dy = Math.max(24, by - LAUNCH_Y)
    const raw = Math.atan2(dy, dx)
    this.aimRad = clamp(raw, (MIN_AIM_DEG * Math.PI) / 180, (MAX_AIM_DEG * Math.PI) / 180)
    this.hudDirty = true
  }

  onPointerDown(clientX: number, clientY: number): void {
    brassAudio.unlock()
    if (this.phase !== "aim") return
    this.pointerAiming = true
    this.aimAtClient(clientX, clientY)
  }

  onPointerMove(clientX: number, clientY: number): void {
    if (this.phase !== "aim") return
    if (!this.pointerAiming && clientY < 0) return
    this.aimAtClient(clientX, clientY)
  }

  onPointerUp(releaseFire: boolean): void {
    if (!this.pointerAiming) return
    this.pointerAiming = false
    if (releaseFire && this.phase === "aim") {
      this.launch()
    }
  }

  launch(): void {
    brassAudio.unlock()
    if (this.phase !== "aim" || this.ballsLeft <= 0) return

    this.ballsLeft -= 1
    this.curBase = this.hasRelic("flywheel") ? 45 : 0
    this.curMult = 1.0
    this.curHits = 0
    this.jadeUsedInDrop = false
    this.lastDrop = null

    const speed = LAUNCH_SPEED
    const ball: Ball = {
      id: this.nextId++,
      x: BOARD_W / 2 + Math.cos(this.aimRad) * 18,
      y: LAUNCH_Y + Math.sin(this.aimRad) * 18,
      vx: Math.cos(this.aimRad) * speed,
      vy: Math.sin(this.aimRad) * speed,
      r: BALL_R,
      orb: this.currentOrb,
      isClone: false,
      age: 0,
      hits: 0,
      splitDone: false,
      pyroUsed: false,
      stuckTime: 0,
      trail: [],
      active: true,
      spin: 0,
    }
    this.balls = [ball]
    this.phase = "dropping"
    brassAudio.playLaunch()
    this.spawnBurst(ball.x, ball.y, "#f6df9f", 7, "dust")

    // 轮换到下一颗珠袋弹珠
    this.orbIdx = (this.orbIdx + 1) % this.orbBag.length
    this.syncOrbPreview()
    this.emitHud(true)
  }

  // ==================== 内部辅助 ====================

  private hasRelic(id: RelicId): boolean {
    return this.relics.includes(id)
  }

  private syncOrbPreview(): void {
    if (this.orbBag.length === 0) {
      this.currentOrb = "brass"
      this.nextOrb = "brass"
      return
    }
    this.currentOrb = this.orbBag[this.orbIdx % this.orbBag.length]
    this.nextOrb = this.orbBag[(this.orbIdx + 1) % this.orbBag.length]
  }

  private setupStage(index: number, keepTitle: boolean): void {
    this.stageIndex = clamp(index, 1, STAGES.length)
    const def = STAGES[this.stageIndex - 1]
    this.stageScore = 0
    this.maxBalls = def.baseBalls + this.bonusBallsPerStage
    this.ballsLeft = this.maxBalls
    this.balls = []
    this.pops = []
    this.particles = []
    this.waves = []
    this.clearQueue = []
    this.curBase = 0
    this.curMult = 1.0
    this.curHits = 0
    this.feverTriggered = false
    this.slowMoTimer = 0
    this.hitStop = 0
    this.shake = 0
    this.cupFlash = 0
    this.pocketFlash = 0
    this.syncOrbPreview()

    this.pegs = def.pegs.map((p) => {
      const hasOrbit = p.orbitRadius && p.orbitPivotX !== undefined && p.orbitPivotY !== undefined
      const initAngle = hasOrbit ? Math.atan2(p.y - p.orbitPivotY!, p.x - p.orbitPivotX!) : undefined
      return {
        id: this.nextId++,
        x: p.x,
        y: p.y,
        baseX: p.x,
        baseY: p.y,
        orbitRadius: p.orbitRadius,
        orbitAngle: initAngle,
        orbitSpeed: p.orbitSpeed,
        orbitPivotX: p.orbitPivotX,
        orbitPivotY: p.orbitPivotY,
        r: p.kind === "bumper" ? BUMPER_R : PEG_R,
        kind: p.kind,
        lit: false,
        cleared: false,
        hitAnim: 0,
        litTime: 0,
        exploded: false,
        splitUsed: false,
        popAnim: 0,
      }
    })

    // 若玩家拥有「火药扩编」强化，随机把若干木钉升级为爆裂钉
    if (this.extraBombPegs > 0) {
      const oaks = this.pegs.filter((pg) => pg.kind === "oak")
      for (let i = 0; i < Math.min(this.extraBombPegs, oaks.length); i++) {
        const pickIdx = Math.floor(((i + 0.37) * 7.3) % oaks.length)
        oaks[pickIdx].kind = "amber"
        oaks.splice(pickIdx, 1)
      }
    }

    if (!keepTitle) {
      this.ensureBgCache(def.theme)
    }
  }

  private getStageDef() {
    return STAGES[this.stageIndex - 1]
  }

  private getTheme(): CabinetTheme {
    return CABINET_THEMES[this.getStageDef().theme]
  }

  private countBrass(): { left: number; total: number } {
    let total = 0
    let left = 0
    for (const p of this.pegs) {
      if (p.kind === "brass") {
        total += 1
        if (!p.cleared && !p.lit) left += 1
      }
    }
    return { left, total }
  }

  // ==================== 主循环 ====================

  private tick = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000
    this.lastTs = ts
    const dt = clamp(rawDt, 0, 0.05)

    this.update(dt)
    this.render()

    this.raf = requestAnimationFrame(this.tick)
  }

  private update(dt: number): void {
    if (this.phase === "paused") return

    // 键盘微调发射角
    if (this.phase === "aim") {
      const turn = 1.65 * dt
      if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) {
        this.aimRad = clamp(this.aimRad + turn, (MIN_AIM_DEG * Math.PI) / 180, (MAX_AIM_DEG * Math.PI) / 180)
        this.hudDirty = true
      }
      if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) {
        this.aimRad = clamp(this.aimRad - turn, (MIN_AIM_DEG * Math.PI) / 180, (MAX_AIM_DEG * Math.PI) / 180)
        this.hudDirty = true
      }
    }

    // 震屏与微停顿衰减
    this.shake = Math.max(0, this.shake - dt * 28)
    this.cupFlash = Math.max(0, this.cupFlash - dt * 2.2)
    this.pocketFlash = Math.max(0, this.pocketFlash - dt * 2.4)

    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt)
      this.updateVisualFx(dt * 0.35)
      return
    }

    const fastScale = this.fastForward && (this.phase === "dropping" || this.phase === "tally") ? 1.85 : 1.0
    const timeScale = this.slowMoTimer > 0 ? 0.38 : fastScale
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - dt)
    const simDt = dt * timeScale
    this.time += simDt

    // 移动金杯与旋转机关钉持续柔和运动
    this.cupPhase += simDt * 1.15
    this.cupX = BOARD_W / 2 + Math.sin(this.cupPhase) * 145

    for (const p of this.pegs) {
      if (p.cleared) continue
      if (p.orbitRadius && p.orbitSpeed && p.orbitPivotX !== undefined && p.orbitPivotY !== undefined && p.orbitAngle !== undefined) {
        p.orbitAngle += p.orbitSpeed * simDt
        p.x = p.orbitPivotX + Math.cos(p.orbitAngle) * p.orbitRadius
        p.y = p.orbitPivotY + Math.sin(p.orbitAngle) * p.orbitRadius
      }
      if (p.hitAnim > 0) p.hitAnim = Math.max(0, p.hitAnim - dt * 4.5)
      if (p.lit) p.litTime += dt
    }

    if (this.phase === "dropping") {
      this.accum += simDt
      let steps = 0
      const maxSteps = this.fastForward ? 15 : 8
      while (this.accum >= FIXED_DT && steps < maxSteps) {
        this.stepPhysics(FIXED_DT)
        this.accum -= FIXED_DT
        steps += 1
      }
    } else if (this.phase === "tally") {
      this.updateTally(dt * (this.fastForward ? 1.7 : 1.0))
    }

    this.updateVisualFx(dt)

    this.hudTimer += dt
    if (this.hudDirty || this.hudTimer >= 0.08) {
      this.hudTimer = 0
      this.emitHud(false)
    }
  }

  private stepPhysics(dt: number): void {
    const minX = WALL_PAD + BALL_R
    const maxX = BOARD_W - WALL_PAD - BALL_R

    // 记录黄铜核心钉是否清光（仅触发一次慢动作欢庆）
    const activeCountBefore = this.balls.filter((b) => b.active).length

    for (const b of this.balls) {
      if (!b.active) continue
      b.age += dt

      // 重力
      b.vy += GRAVITY * dt

      // 磁吸银球：微弱牵引附近未点亮的黄铜核心钉
      if (b.orb === "magnet") {
        let bestDist = 115
        let target: Peg | null = null
        for (const p of this.pegs) {
          if (p.cleared || p.lit || p.kind !== "brass") continue
          const d = Math.hypot(p.x - b.x, p.y - b.y)
          if (d < bestDist && d > 1) {
            bestDist = d
            target = p
          }
        }
        if (target) {
          const dx = target.x - b.x
          const dy = target.y - b.y
          const pull = (1 - bestDist / 115) * 420
          b.vx += (dx / bestDist) * pull * dt
          b.vy += (dy / bestDist) * pull * dt
        }
      }

      // 限速防隧道
      const spd = Math.hypot(b.vx, b.vy)
      if (spd > MAX_SPEED) {
        const k = MAX_SPEED / spd
        b.vx *= k
        b.vy *= k
      }

      b.x += b.vx * dt
      b.y += b.vy * dt
      b.spin += b.vx * dt * 0.06

      // 拖尾采样
      if (b.trail.length === 0 || Math.hypot(b.x - b.trail[0].x, b.y - b.trail[0].y) > 4.5) {
        b.trail.unshift({ x: b.x, y: b.y })
        if (b.trail.length > 13) b.trail.pop()
      }

      // 顶墙与侧墙反弹
      if (b.x < minX) {
        b.x = minX
        b.vx = Math.abs(b.vx) * WALL_RESTITUTION
        brassAudio.playWall()
      } else if (b.x > maxX) {
        b.x = maxX
        b.vx = -Math.abs(b.vx) * WALL_RESTITUTION
        brassAudio.playWall()
      }
      if (b.y < WALL_PAD + BALL_R) {
        b.y = WALL_PAD + BALL_R
        b.vy = Math.abs(b.vy) * WALL_RESTITUTION
      }

      // 钉盘碰撞检测
      for (const p of this.pegs) {
        if (p.cleared) continue
        const dx = b.x - p.x
        const dy = b.y - p.y
        const minDist = b.r + p.r
        const d2 = dx * dx + dy * dy
        if (d2 >= minDist * minDist) continue

        const d = Math.max(0.001, Math.sqrt(d2))
        const nx = dx / d
        const ny = dy / d
        const overlap = minDist - d
        b.x += nx * (overlap + 0.3)
        b.y += ny * (overlap + 0.3)

        const vn = b.vx * nx + b.vy * ny
        if (vn < 0) {
          const rest = p.kind === "bumper"
            ? (this.hasRelic("coil_spring") ? BUMPER_RESTITUTION + 0.1 : BUMPER_RESTITUTION)
            : PEG_RESTITUTION
          b.vx -= (1 + rest) * vn * nx
          b.vy -= (1 + rest) * vn * ny

          // 给极小水平偏置防止绝对垂直来回死弹
          if (Math.abs(nx) < 0.04) {
            b.vx += (Math.random() < 0.5 ? -1 : 1) * 18
          }
          // 缓冲鼓最小弹开速度
          if (p.kind === "bumper") {
            const newSpd = Math.hypot(b.vx, b.vy)
            if (newSpd < 460) {
              b.vx = nx * 460
              b.vy = ny * 460
            }
          }

          this.handlePegHit(b, p)
        }
      }

      // 防卡死检测：如果长时间低速滞留某处，轻推并消除最近一粒已点亮非缓冲钉
      if (Math.hypot(b.vx, b.vy) < 18 && b.y < CUP_Y - 12) {
        b.stuckTime += dt
        if (b.stuckTime > 0.95) {
          b.stuckTime = 0
          b.vx += (b.x < BOARD_W / 2 ? 1 : -1) * 145
          b.vy -= 140
          let nearest: Peg | null = null
          let nd = 42
          for (const p of this.pegs) {
            if (p.cleared || !p.lit || p.kind === "bumper") continue
            const dist = Math.hypot(p.x - b.x, p.y - b.y)
            if (dist < nd) {
              nd = dist
              nearest = p
            }
          }
          if (nearest) {
            nearest.cleared = true
            this.spawnBurst(nearest.x, nearest.y, "#f4dc9d", 6, "dust")
          }
        }
      } else {
        b.stuckTime = 0
      }

      // 检测是否落入底部移动金杯（仅主球或副球先触及即算接住，返还 1 颗弹珠！）
      if (
        b.vy > 0 &&
        b.y + b.r >= CUP_Y &&
        b.y - b.r <= CUP_Y + CUP_H &&
        Math.abs(b.x - this.cupX) <= CUP_W / 2
      ) {
        b.active = false
        this.finishBallCatch(b, true, 2)
        continue
      }

      // 落入底部五槽
      if (b.y > POCKET_Y + 6) {
        b.active = false
        const usableW = BOARD_W - WALL_PAD * 2
        const rel = clamp((b.x - WALL_PAD) / usableW, 0, 0.9999)
        const idx = Math.floor(rel * POCKET_BASE.length)
        this.finishBallCatch(b, false, idx)
      }
    }

    if (activeCountBefore > 0 && this.balls.every((b) => !b.active)) {
      this.enterTally()
    }
  }

  private handlePegHit(ball: Ball, peg: Peg): void {
    peg.hitAnim = 1.0
    const wasLit = peg.lit
    if (peg.kind !== "bumper") {
      peg.lit = true
    }

    ball.hits += 1
    this.curHits += 1
    this.comboPeak = Math.max(this.comboPeak, this.curHits)
    this.hudDirty = true

    // 计算基础分与倍率
    let gain = 0
    if (peg.kind === "bumper") {
      gain = 18 + (this.hasRelic("coil_spring") ? 12 : 0)
      brassAudio.playBumper()
      this.shake = Math.max(this.shake, 2.2)
      this.spawnBurst(peg.x, peg.y, "#f48a6b", 6, "spark")
    } else if (!wasLit) {
      if (peg.kind === "oak") {
        gain = 10 + this.oakBonus
        brassAudio.playOak(this.curHits)
        this.spawnBurst(peg.x, peg.y, "#f0d2a8", 5, "dust")
      } else if (peg.kind === "brass") {
        gain = 25
        brassAudio.playBrass(this.curHits - 1)
        this.spawnBurst(peg.x, peg.y, "#f8dc8c", 9, "spark")
      } else if (peg.kind === "jade") {
        gain = 16
        if (this.hasRelic("glass_prism") && !this.jadeUsedInDrop) {
          this.curMult = round1(this.curMult * 2)
          this.addPop(peg.x, peg.y - 16, "×2!", "#34d399", 1.32)
        } else {
          this.curMult = round1(this.curMult + 0.5)
          this.addPop(peg.x, peg.y - 16, "+0.5×", "#34d399", 1.12)
        }
        this.jadeUsedInDrop = true
        brassAudio.playJade(this.curHits)
        this.spawnBurst(peg.x, peg.y, "#52e5b2", 10, "spark")
        this.waves.push({ x: peg.x, y: peg.y, radius: 10, maxRadius: 46, color: "#34d399", life: 0.34, maxLife: 0.34 })
      } else if (peg.kind === "cobalt") {
        gain = 18
        if (!peg.splitUsed) {
          peg.splitUsed = true
          this.spawnSplitBall(ball, peg.x, peg.y)
        }
        brassAudio.playSplit()
        this.spawnBurst(peg.x, peg.y, "#7cc4ff", 11, "spark")
        this.waves.push({ x: peg.x, y: peg.y, radius: 8, maxRadius: 48, color: "#60a5fa", life: 0.32, maxLife: 0.32 })
      } else if (peg.kind === "amber") {
        gain = 30
        if (!peg.exploded) {
          this.detonateBomb(peg)
        }
      }
    } else {
      // 再次弹到已点亮钉子，给轻量回响保持节奏
      gain = 4
      brassAudio.playOak(this.curHits)
    }

    // 弹珠特性加成
    if (ball.orb === "heavy" && peg.kind !== "bumper") gain += 8
    if (ball.orb === "jade" && !wasLit) {
      this.curMult = round1(this.curMult + 0.08)
    }
    if (ball.orb === "clockwork" && !ball.splitDone && !ball.isClone && ball.hits >= 3) {
      ball.splitDone = true
      this.spawnSplitBall(ball, ball.x, ball.y)
      brassAudio.playSplit()
      this.addPop(ball.x, ball.y - 20, "分裂!", "#93c5fd", 1.18)
    }
    if (ball.orb === "pyro" && !ball.pyroUsed && (peg.kind === "brass" || peg.kind === "amber")) {
      ball.pyroUsed = true
      this.detonateMiniBlast(peg.x, peg.y, 78)
    }

    // 遗物：调音音叉每 5 击 +0.8×
    if (this.hasRelic("tuning_fork") && this.curHits % 5 === 0) {
      this.curMult = round1(this.curMult + 0.8)
      this.addPop(ball.x, ball.y - 24, "音叉 +0.8×", "#f6df9f", 1.05)
    }

    if (gain > 0) {
      this.curBase += gain
      if (!wasLit || peg.kind === "bumper") {
        const col = peg.kind === "brass" ? "#fde047" : peg.kind === "jade" ? "#6ee7b7" : peg.kind === "amber" ? "#fb923c" : "#f8fafc"
        this.addPop(peg.x, peg.y - 12, `+${gain}`, col, peg.kind === "brass" ? 1.08 : 0.92)
      }
    }

    // 检查是否刚刚击中最后一颗黄铜核心钉 → 触发清台慢动作！
    const { left, total } = this.countBrass()
    if (!this.feverTriggered && total > 0 && left === 0) {
      this.feverTriggered = true
      this.slowMoTimer = 0.7
      this.hitStop = 0.045
      this.shake = 5.5
      brassAudio.playStageClear()
      this.addPop(BOARD_W / 2, BOARD_H * 0.42, "核心全亮！", "#fde68a", 1.6)
      this.waves.push({ x: peg.x, y: peg.y, radius: 12, maxRadius: 210, color: "#facc15", life: 0.65, maxLife: 0.65 })
    }
  }

  private detonateBomb(origin: Peg): void {
    origin.exploded = true
    origin.lit = true
    brassAudio.playBomb()
    this.hitStop = 0.042
    this.shake = Math.max(this.shake, 7.5)
    const radius = this.hasRelic("brass_fuse") ? 132 : 102
    this.waves.push({ x: origin.x, y: origin.y, radius: 14, maxRadius: radius, color: "#f97316", life: 0.42, maxLife: 0.42 })
    this.spawnBurst(origin.x, origin.y, "#fb923c", 18, "spark")
    this.spawnBurst(origin.x, origin.y, "#fde68a", 10, "dust")
    this.addPop(origin.x, origin.y - 18, "连锁爆裂!", "#fdba74", 1.32)

    const fuseBonus = this.hasRelic("brass_fuse") ? 18 : 0
    for (const p of this.pegs) {
      if (p.id === origin.id || p.cleared || p.kind === "bumper") continue
      const d = Math.hypot(p.x - origin.x, p.y - origin.y)
      if (d <= radius) {
        const already = p.lit
        p.lit = true
        p.hitAnim = 1.0
        this.curHits += 1
        this.comboPeak = Math.max(this.comboPeak, this.curHits)
        if (!already) {
          const val = (p.kind === "brass" ? 28 : 16 + this.oakBonus) + fuseBonus
          this.curBase += val
          if (p.kind === "jade") {
            this.curMult = round1(this.curMult + 0.5)
            this.addPop(p.x, p.y - 14, "+0.5×", "#34d399", 1.1)
          } else {
            this.addPop(p.x, p.y - 12, `+${val}`, "#fdba74", 0.94)
          }
          if (p.kind === "amber" && !p.exploded) {
            // 递归链式引爆！
            this.detonateBomb(p)
          }
        }
      }
    }
  }

  private detonateMiniBlast(x: number, y: number, radius: number): void {
    brassAudio.playBomb()
    this.shake = Math.max(this.shake, 5)
    this.waves.push({ x, y, radius: 10, maxRadius: radius, color: "#ef4444", life: 0.36, maxLife: 0.36 })
    this.spawnBurst(x, y, "#fca5a5", 12, "spark")
    for (const p of this.pegs) {
      if (p.cleared || p.lit || p.kind === "bumper") continue
      if (Math.hypot(p.x - x, p.y - y) <= radius) {
        p.lit = true
        p.hitAnim = 1.0
        this.curBase += p.kind === "brass" ? 25 : 14
        this.curHits += 1
      }
    }
  }

  private spawnSplitBall(src: Ball, x: number, y: number): void {
    if (this.balls.length >= 6) return // 性能上限保护
    const speed = Math.max(360, Math.hypot(src.vx, src.vy))
    const baseAngle = Math.atan2(src.vy, src.vx)
    const offset = Math.random() < 0.5 ? 0.55 : -0.55
    const clone: Ball = {
      id: this.nextId++,
      x,
      y,
      vx: Math.cos(baseAngle + offset) * speed,
      vy: Math.min(-210, Math.sin(baseAngle + offset) * speed),
      r: BALL_R - 1,
      orb: src.orb,
      isClone: true,
      age: 0,
      hits: 0,
      splitDone: true,
      pyroUsed: true,
      stuckTime: 0,
      trail: [],
      active: true,
      spin: 0,
    }
    this.balls.push(clone)
  }

  private caughtMult = 1.0
  private caughtLabel = "1×"
  private caughtRefund = false

  private finishBallCatch(ball: Ball, inJackpotCup: boolean, pocketIdx: number): void {
    const pocket = POCKET_BASE[pocketIdx] ?? POCKET_BASE[0]
    let pMult = pocket.mult
    let label = pocket.label
    let refund = false

    if (inJackpotCup) {
      pMult = 2.5 + (this.hasRelic("velvet_cup") ? 0.5 : 0)
      label = `${pMult}× 金杯`
      refund = true
      this.cupFlash = 1.0
      brassAudio.playPocket(true)
      this.spawnBurst(ball.x, CUP_Y, "#fde68a", 18, "spark")
      this.addPop(ball.x, CUP_Y - 22, "返球!", "#fde047", 1.38)
    } else {
      this.lastPocketIdx = pocketIdx
      this.pocketFlash = 1.0
      brassAudio.playPocket(false)
      this.spawnBurst(ball.x, POCKET_Y - 6, "#d4a24c", 7, "dust")
    }

    // 仅取单次投放中最优的一次接球倍率（避免分裂副球覆盖金杯）
    if (this.balls.filter((b) => !b.active).length === 1 || pMult > this.caughtMult) {
      this.caughtMult = pMult
      this.caughtLabel = label
      this.caughtRefund = this.caughtRefund || refund
    }
  }

  private enterTally(): void {
    this.phase = "tally"
    const multFinal = round1(this.curMult)
    const pMult = this.caughtMult
    const total = Math.round(this.curBase * multFinal * pMult)

    if (this.caughtRefund) {
      this.ballsLeft += 1
    }

    this.stageScore += total
    this.score += total
    if (total > this.bestDrop) this.bestDrop = total
    if (this.score > this.savedBestScore) this.isNewBest = true

    const litPegs = this.pegs.filter((p) => p.lit && !p.cleared)
    this.clearQueue = litPegs
    this.clearCountDone = litPegs.length
    this.clearStepTimer = 0.04
    this.tallyTimer = Math.max(0.85, Math.min(1.65, 0.5 + litPegs.length * 0.032))

    this.lastDrop = {
      basePoints: this.curBase,
      mult: multFinal,
      pocketLabel: this.caughtLabel,
      pocketMult: pMult,
      refunded: this.caughtRefund,
      total,
      hits: this.curHits,
      clearedCount: litPegs.length,
      feverClear: this.feverTriggered,
    }

    if (total > 0) {
      const col = pMult >= 2.0 ? "#fde047" : "#f8fafc"
      this.addPop(BOARD_W / 2, BOARD_H * 0.52, `+${total.toLocaleString("en-US")}`, col, pMult >= 2.0 ? 1.55 : 1.28)
    }

    // 重置本发缓存，等待下一发或结算
    this.caughtMult = 1.0
    this.caughtLabel = "1×"
    this.caughtRefund = false

    const def = this.getStageDef()
    const { left, total: brassTotal } = this.countBrass()
    const clearedAllBrass = brassTotal > 0 && left === 0
    const passed = clearedAllBrass || this.stageScore >= def.targetScore

    if (passed) {
      const clearBonus = clearedAllBrass
        ? Math.round((this.hasRelic("clear_seal") ? 250 : 120) * (this.hasRelic("clear_seal") ? 1.25 : 1))
        : 0
      const ballBonus = this.ballsLeft * 65
      this.clearBonusScore = clearBonus
      this.leftoverBallBonus = ballBonus
      this.score += clearBonus + ballBonus
      this.stageScore += clearBonus + ballBonus
      this.stageRewardCoins = Math.round((30 + this.ballsLeft * 8 + (clearedAllBrass ? 20 : 0)) * (clearedAllBrass && this.hasRelic("clear_seal") ? 1.5 : 1))
      this.coins += this.stageRewardCoins

      if (this.stageIndex >= STAGES.length) {
        this.pendingNextPhase = "victory"
      } else {
        this.pendingNextPhase = "shop"
      }
    } else if (this.ballsLeft <= 0) {
      this.pendingNextPhase = "gameover"
    } else {
      this.pendingNextPhase = "aim"
    }

    this.emitHud(true)
  }

  private updateTally(dt: number): void {
    // 逐个连爆消除点亮的钉子，伴随五声音阶递增轻响
    if (this.clearQueue.length > 0) {
      this.clearStepTimer -= dt
      if (this.clearStepTimer <= 0) {
        const peg = this.clearQueue.shift()!
        peg.cleared = true
        this.pegsClearedRun += 1
        this.pegsClearedStagePending += 1
        const color = peg.kind === "brass" ? "#fde047" : peg.kind === "jade" ? "#34d399" : peg.kind === "amber" ? "#fb923c" : "#e7cfa7"
        this.spawnBurst(peg.x, peg.y, color, 6, "chip")
        brassAudio.playPop(this.clearCountDone - this.clearQueue.length)
        this.clearStepTimer = 0.028
      }
    }

    this.tallyTimer -= dt
    if (this.tallyTimer <= 0 && this.clearQueue.length === 0) {
      if (this.pendingNextPhase === "aim") {
        this.phase = "aim"
        this.curBase = 0
        this.curMult = 1.0
        this.curHits = 0
      } else if (this.pendingNextPhase === "shop") {
        brassAudio.playStageClear()
        this.persistSnapshot(false, false)
        this.phase = "shop"
        // 交由外部页调用 rollShopOptions
        this.cb.onShopReady([])
      } else if (this.pendingNextPhase === "victory") {
        brassAudio.playStageClear()
        this.persistSnapshot(true, true)
        this.phase = "victory"
      } else if (this.pendingNextPhase === "gameover") {
        this.persistSnapshot(false, true)
        this.phase = "gameover"
      }
      this.emitHud(true)
    }
  }

  private persistSnapshot(won: boolean, finished: boolean): void {
    const delta = this.pegsClearedStagePending
    this.pegsClearedStagePending = 0
    if (this.score > this.savedBestScore) {
      this.savedBestScore = this.score
      this.isNewBest = true
    }
    if (this.bestDrop > this.savedBestDrop) {
      this.savedBestDrop = this.bestDrop
    }
    if (won) this.savedWins += 1
    this.cb.onPersist({
      bestScore: this.score,
      bestDropScore: this.bestDrop,
      bestCombo: this.comboPeak,
      bestStage: this.stageIndex,
      pegsClearedDelta: delta,
      won,
      finished,
    })
  }

  // ==================== 特效粒子 ====================

  private addPop(x: number, y: number, text: string, color: string, scale: number): void {
    this.pops.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      vy: -52,
      text,
      color,
      scale,
      life: 0.78,
      maxLife: 0.78,
    })
    if (this.pops.length > 26) this.pops.shift()
  }

  private spawnBurst(x: number, y: number, color: string, count: number, kind: Particle["kind"]): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 160) break
      const a = Math.random() * Math.PI * 2
      const sp = kind === "chip" ? 65 + Math.random() * 140 : 45 + Math.random() * 165
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (kind === "chip" ? 55 : 15),
        size: kind === "dust" ? 2.5 + Math.random() * 2.5 : 2 + Math.random() * 3.2,
        color,
        life: 0.32 + Math.random() * 0.28,
        maxLife: 0.6,
        kind,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 9,
      })
    }
  }

  private updateVisualFx(dt: number): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]
      p.life -= dt
      p.y += p.vy * dt
      p.vy *= 0.94
      if (p.life <= 0) this.pops.splice(i, 1)
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]
      pt.life -= dt
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      pt.vy += (pt.kind === "chip" ? 360 : 120) * dt
      pt.rot += pt.vrot * dt
      if (pt.life <= 0) this.particles.splice(i, 1)
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]
      w.life -= dt
      const t = 1 - w.life / w.maxLife
      w.radius = w.maxRadius * (1 - Math.pow(1 - t, 3))
      if (w.life <= 0) this.waves.splice(i, 1)
    }
  }

  private emitHud(force: boolean): void {
    if (!force && !this.hudDirty && this.phase === "aim") return
    this.hudDirty = false
    const def = this.getStageDef()
    const brass = this.countBrass()
    this.cb.onHud({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageTotal: STAGES.length,
      stageName: def.name,
      stageSubtitle: def.subtitle,
      stageTheme: def.theme,
      isBoss: !!def.isBoss,
      score: this.score,
      stageScore: this.stageScore,
      targetScore: def.targetScore,
      ballsLeft: this.ballsLeft,
      maxBalls: this.maxBalls,
      brassLeft: brass.left,
      brassTotal: brass.total,
      coins: this.coins,
      curBase: this.curBase,
      curMult: round1(this.curMult),
      curHits: this.curHits,
      comboPeak: this.comboPeak,
      bestDrop: this.bestDrop,
      pegsClearedTotal: this.pegsClearedRun,
      currentOrb: this.currentOrb,
      nextOrb: this.nextOrb,
      orbBag: [...this.orbBag],
      relics: [...this.relics],
      muted: brassAudio.muted,
      lastDrop: this.lastDrop,
      aimDeg: Math.round((this.aimRad * 180) / Math.PI),
      savedBestScore: this.savedBestScore,
      savedBestDrop: this.savedBestDrop,
      savedWins: this.savedWins,
      isNewBest: this.isNewBest,
      stageRewardCoins: this.stageRewardCoins,
      clearBonusScore: this.clearBonusScore,
      leftoverBallBonus: this.leftoverBallBonus,
    })
  }

  // ==================== 离屏背景烘焙（木纹 + 台呢 + 黄铜嵌线 + 角铁铆钉） ====================

  private ensureBgCache(themeId: string): void {
    if (this.bgCache && this.bgCacheTheme === themeId) return
    const theme = CABINET_THEMES[themeId as keyof typeof CABINET_THEMES] ?? CABINET_THEMES.walnut
    const c = document.createElement("canvas")
    c.width = BOARD_W
    c.height = BOARD_H
    const g = c.getContext("2d")!

    // 1) 胡桃/红木柜体底色 + 细腻木纹
    const wGrad = g.createLinearGradient(0, 0, BOARD_W, BOARD_H)
    wGrad.addColorStop(0, theme.woodLight)
    wGrad.addColorStop(0.5, theme.woodMid)
    wGrad.addColorStop(1, theme.woodDark)
    g.fillStyle = wGrad
    g.fillRect(0, 0, BOARD_W, BOARD_H)

    g.strokeStyle = theme.woodGrain
    g.lineWidth = 1.2
    for (let i = 0; i < 65; i++) {
      const x = (i * 9.3) % BOARD_W
      g.beginPath()
      g.moveTo(x, 0)
      g.bezierCurveTo(
        x + Math.sin(i) * 14, BOARD_H * 0.35,
        x - Math.cos(i) * 14, BOARD_H * 0.7,
        x + Math.sin(i * 0.7) * 8, BOARD_H,
      )
      g.stroke()
    }

    // 2) 内嵌底板（羊皮纸 / 墨绿台呢 / 钟楼深蓝铜板）
    const pX = WALL_PAD
    const pY = WALL_PAD
    const pW = BOARD_W - WALL_PAD * 2
    const pH = BOARD_H - WALL_PAD * 2
    g.save()
    this.roundRect(g, pX, pY, pW, pH, 16)
    g.clip()

    const fGrad = g.createLinearGradient(0, pY, 0, pY + pH)
    fGrad.addColorStop(0, theme.feltTop)
    fGrad.addColorStop(0.55, theme.feltMid)
    fGrad.addColorStop(1, theme.feltBot)
    g.fillStyle = fGrad
    g.fillRect(pX, pY, pW, pH)

    // 极细腻手工网格纹理/台呢纤维点
    g.fillStyle = theme.feltGrid
    for (let y = pY + 8; y < pY + pH; y += 10) {
      for (let x = pX + ((y % 20 === 0) ? 4 : 9); x < pX + pW; x += 12) {
        g.fillRect(x, y, 1.5, 1.5)
      }
    }

    // 古典黄铜同心星盘装饰线（低对比度，不抢钉子主体）
    g.strokeStyle = theme.inlayStroke
    g.lineWidth = 1.2
    g.beginPath()
    g.arc(BOARD_W / 2, 342, 168, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.arc(BOARD_W / 2, 342, 108, 0, Math.PI * 2)
    g.stroke()
    g.setLineDash([4, 6])
    g.beginPath()
    g.arc(BOARD_W / 2, 342, 212, Math.PI * 1.15, Math.PI * 1.85)
    g.stroke()
    g.setLineDash([])

    // 顶部工坊暖光聚光灯晕
    const lamp = g.createRadialGradient(BOARD_W / 2, 54, 18, BOARD_W / 2, 220, 420)
    lamp.addColorStop(0, "rgba(255, 244, 210, 0.24)")
    lamp.addColorStop(0.55, "rgba(255, 232, 180, 0.06)")
    lamp.addColorStop(1, "rgba(0, 0, 0, 0.16)")
    g.fillStyle = lamp
    g.fillRect(pX, pY, pW, pH)

    // 凹槽内阴影（让盘面呈现真正「陷进木框里」的厚度感）
    g.strokeStyle = "rgba(0, 0, 0, 0.48)"
    g.lineWidth = 14
    this.roundRect(g, pX - 1, pY - 1, pW + 2, pH + 2, 16)
    g.stroke()
    g.restore()

    // 3) 嵌入木框边缘的拉丝黄铜压条
    const bGrad = g.createLinearGradient(pX, pY, pX + pW, pY + pH)
    bGrad.addColorStop(0, theme.brassLight)
    bGrad.addColorStop(0.35, theme.brassMid)
    bGrad.addColorStop(0.65, theme.brassDark)
    bGrad.addColorStop(1, theme.brassLight)
    g.strokeStyle = bGrad
    g.lineWidth = 3.2
    this.roundRect(g, pX, pY, pW, pH, 16)
    g.stroke()

    // 4) 四角黄铜铆钉角铁
    const rivets = [
      [11, 11], [BOARD_W - 11, 11],
      [11, BOARD_H - 11], [BOARD_W - 11, BOARD_H - 11],
      [BOARD_W / 2, 11], [BOARD_W / 2, BOARD_H - 11],
      [11, BOARD_H * 0.5], [BOARD_W - 11, BOARD_H * 0.5],
    ]
    for (const [rx, ry] of rivets) {
      g.beginPath()
      g.arc(rx + 0.8, ry + 1.2, 4.4, 0, Math.PI * 2)
      g.fillStyle = "rgba(0,0,0,0.45)"
      g.fill()
      const rg = g.createRadialGradient(rx - 1.4, ry - 1.4, 0.6, rx, ry, 4.4)
      rg.addColorStop(0, theme.brassLight)
      rg.addColorStop(0.6, theme.brassMid)
      rg.addColorStop(1, theme.brassDark)
      g.beginPath()
      g.arc(rx, ry, 4.2, 0, Math.PI * 2)
      g.fillStyle = rg
      g.fill()
    }

    // 5) 底部金杯水平黄铜导轨
    const railGrad = g.createLinearGradient(0, CUP_Y + CUP_H / 2 - 4, 0, CUP_Y + CUP_H / 2 + 4)
    railGrad.addColorStop(0, "#5c4319")
    railGrad.addColorStop(0.5, "#f0d394")
    railGrad.addColorStop(1, "#3b290f")
    g.fillStyle = railGrad
    g.fillRect(WALL_PAD + 4, CUP_Y + CUP_H / 2 - 2.5, BOARD_W - WALL_PAD * 2 - 8, 5)

    this.bgCache = c
    this.bgCacheTheme = themeId
  }

  // ==================== 绘制 ====================

  private render(): void {
    const theme = this.getTheme()
    this.ensureBgCache(theme.id)
    const ctx = this.ctx

    ctx.save()
    ctx.scale(this.dpr, this.dpr)
    ctx.clearRect(0, 0, this.viewW, this.viewH)

    // 居中按比例映射逻辑棋盘 560x760
    const scale = Math.min(this.viewW / BOARD_W, this.viewH / BOARD_H)
    const offX = (this.viewW - BOARD_W * scale) / 2
    const offY = (this.viewH - BOARD_H * scale) / 2
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0

    ctx.translate(offX + sx, offY + sy)
    ctx.scale(scale, scale)

    // 底板缓存
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0)
    }

    // 底部 5 槽倍率袋
    this.drawPockets(ctx, theme)

    // 轨道上的移动黄铜金杯（2.5× 返球！）
    this.drawJackpotCup(ctx, theme)

    // 冲击波环
    for (const w of this.waves) {
      const alpha = Math.max(0, w.life / w.maxLife)
      ctx.save()
      ctx.globalAlpha = alpha * 0.85
      ctx.strokeStyle = w.color
      ctx.lineWidth = 4.5 * alpha + 1.2
      ctx.beginPath()
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // 发射预测虚线弧（仅瞄准阶段）
    if (this.phase === "aim") {
      this.drawTrajectoryPreview(ctx)
    }

    // 钉子群
    for (const p of this.pegs) {
      if (p.cleared) continue
      this.drawPeg(ctx, p, theme)
    }

    // 顶部黄铜发球器炮口
    this.drawLauncher(ctx, theme)

    // 弹珠拖尾与本体
    for (const b of this.balls) {
      if (!b.active) continue
      this.drawBall(ctx, b)
    }

    // 粒子
    for (const pt of this.particles) {
      const a = Math.max(0, pt.life / pt.maxLife)
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(pt.x, pt.y)
      ctx.rotate(pt.rot)
      ctx.fillStyle = pt.color
      if (pt.kind === "chip") {
        ctx.fillRect(-pt.size, -pt.size * 0.55, pt.size * 2, pt.size * 1.1)
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }

    // 飘浮数值
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    for (const p of this.pops) {
      const a = clamp(p.life / (p.maxLife * 0.55), 0, 1)
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(p.x, p.y)
      const sc = p.scale * (0.9 + 0.14 * Math.sin((1 - p.life / p.maxLife) * Math.PI))
      ctx.scale(sc, sc)
      ctx.font = '800 16px ui-monospace, "SF Mono", Menlo, monospace'
      ctx.lineWidth = 4
      ctx.strokeStyle = "rgba(18, 12, 8, 0.85)"
      ctx.strokeText(p.text, 0, 0)
      ctx.fillStyle = p.color
      ctx.fillText(p.text, 0, 0)
      ctx.restore()
    }

    ctx.restore()
  }

  private drawLauncher(ctx: CanvasRenderingContext2D, theme: CabinetTheme): void {
    const cx = BOARD_W / 2
    const cy = LAUNCH_Y

    ctx.save()
    // 顶部黄铜基座阴影
    ctx.beginPath()
    ctx.arc(cx, cy + 3, 24, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(0,0,0,0.34)"
    ctx.fill()

    // 旋转炮管指向瞄准方向
    ctx.translate(cx, cy)
    ctx.rotate(this.aimRad - Math.PI / 2)
    const barrelG = ctx.createLinearGradient(-9, 0, 9, 0)
    barrelG.addColorStop(0, theme.brassDark)
    barrelG.addColorStop(0.45, theme.brassLight)
    barrelG.addColorStop(1, theme.brassDark)
    ctx.fillStyle = barrelG
    this.roundRect(ctx, -9, 2, 18, 28, 5)
    ctx.fill()
    ctx.strokeStyle = "#2b1c08"
    ctx.lineWidth = 1.6
    ctx.stroke()

    // 炮口亮环
    ctx.fillStyle = theme.brassLight
    ctx.fillRect(-11, 24, 22, 5)
    ctx.restore()

    // 中心黄铜圆盘
    const hubG = ctx.createRadialGradient(cx - 5, cy - 6, 3, cx, cy, 22)
    hubG.addColorStop(0, theme.brassLight)
    hubG.addColorStop(0.65, theme.brassMid)
    hubG.addColorStop(1, theme.brassDark)
    ctx.beginPath()
    ctx.arc(cx, cy, 20, 0, Math.PI * 2)
    ctx.fillStyle = hubG
    ctx.fill()
    ctx.strokeStyle = "#2b1c08"
    ctx.lineWidth = 2
    ctx.stroke()

    // 瞄准阶段在炮口内显露待发弹珠材质
    if (this.phase === "aim" && this.ballsLeft > 0) {
      this.drawMarbleSprite(ctx, cx, cy, 10, this.currentOrb)
    }
  }

  private drawTrajectoryPreview(ctx: CanvasRenderingContext2D): void {
    let x = BOARD_W / 2 + Math.cos(this.aimRad) * 28
    let y = LAUNCH_Y + Math.sin(this.aimRad) * 28
    let vx = Math.cos(this.aimRad) * LAUNCH_SPEED
    let vy = Math.sin(this.aimRad) * LAUNCH_SPEED
    const simStep = 1 / 90
    const minX = WALL_PAD + BALL_R
    const maxX = BOARD_W - WALL_PAD - BALL_R

    ctx.save()
    let hitFound = false
    for (let i = 0; i < 66; i++) {
      vy += GRAVITY * simStep
      x += vx * simStep
      y += vy * simStep

      if (x < minX) {
        x = minX
        vx = Math.abs(vx) * WALL_RESTITUTION
      } else if (x > maxX) {
        x = maxX
        vx = -Math.abs(vx) * WALL_RESTITUTION
      }

      if (i % 3 === 0) {
        const alpha = (1 - i / 66) * 0.92
        const rad = i % 6 === 0 ? 3.5 : 2.3
        ctx.beginPath()
        ctx.arc(x, y, rad, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255, 245, 206, ${alpha.toFixed(2)})`
        ctx.fill()
        ctx.lineWidth = 1.4
        ctx.strokeStyle = `rgba(42, 24, 10, ${(alpha * 0.78).toFixed(2)})`
        ctx.stroke()
      }

      // 检测首颗碰撞钉 → 画双环高对比撞击圈与反弹方向暗示
      if (!hitFound) {
        for (const p of this.pegs) {
          if (p.cleared) continue
          const dx = x - p.x
          const dy = y - p.y
          const d = Math.hypot(dx, dy)
          if (d <= BALL_R + p.r) {
            hitFound = true
            ctx.strokeStyle = "rgba(42, 24, 10, 0.72)"
            ctx.lineWidth = 4
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2)
            ctx.stroke()
            ctx.strokeStyle = "rgba(250, 204, 21, 0.95)"
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2)
            ctx.stroke()

            const nx = dx / Math.max(0.001, d)
            const ny = dy / Math.max(0.001, d)
            const vn = vx * nx + vy * ny
            const rvx = vx - (1 + PEG_RESTITUTION) * vn * nx
            const rvy = vy - (1 + PEG_RESTITUTION) * vn * ny
            const rLen = Math.max(1, Math.hypot(rvx, rvy))
            ctx.strokeStyle = "rgba(42, 24, 10, 0.65)"
            ctx.lineWidth = 3.2
            ctx.setLineDash([4, 4])
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x + (rvx / rLen) * 48, y + (rvy / rLen) * 48)
            ctx.stroke()
            ctx.strokeStyle = "rgba(253, 224, 71, 0.92)"
            ctx.lineWidth = 1.6
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(x + (rvx / rLen) * 48, y + (rvy / rLen) * 48)
            ctx.stroke()
            ctx.setLineDash([])
            break
          }
        }
      }
      if (hitFound) break
    }
    ctx.restore()
  }

  private drawPeg(ctx: CanvasRenderingContext2D, p: Peg, theme: CabinetTheme): void {
    const bounce = 1 + p.hitAnim * 0.24
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(bounce, bounce)

    // 接触投影（让每颗钉子稳稳立在台呢/木板上）
    ctx.beginPath()
    ctx.arc(2, 3.2, p.r + 0.5, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(12, 8, 4, 0.34)"
    ctx.fill()

    if (p.lit && p.kind !== "bumper") {
      // 点亮光晕
      ctx.beginPath()
      ctx.arc(0, 0, p.r + 4.5, 0, Math.PI * 2)
      ctx.fillStyle = p.kind === "jade"
        ? "rgba(52, 211, 153, 0.36)"
        : p.kind === "cobalt"
          ? "rgba(96, 165, 250, 0.36)"
          : p.kind === "amber"
            ? "rgba(251, 146, 60, 0.42)"
            : "rgba(253, 224, 71, 0.38)"
      ctx.fill()
    }

    if (p.kind === "bumper") {
      this.drawBumper(ctx, p, theme)
    } else if (p.kind === "oak") {
      const g = ctx.createRadialGradient(-3, -3.5, 1.2, 0, 0, p.r)
      g.addColorStop(0, p.lit ? "#fff1c7" : theme.oakLight)
      g.addColorStop(0.7, p.lit ? "#d4a44a" : theme.oakDark)
      g.addColorStop(1, "#3e2412")
      ctx.beginPath()
      ctx.arc(0, 0, p.r, 0, Math.PI * 2)
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = p.lit ? "#fde68a" : "rgba(35, 20, 10, 0.68)"
      ctx.lineWidth = 1.6
      ctx.stroke()
      // 中心黄铜小顶帽
      ctx.beginPath()
      ctx.arc(-1, -1, 3.2, 0, Math.PI * 2)
      ctx.fillStyle = p.lit ? "#fffbeb" : theme.brassMid
      ctx.fill()
    } else if (p.kind === "brass") {
      const g = ctx.createRadialGradient(-3.5, -3.5, 1.5, 0, 0, p.r)
      g.addColorStop(0, p.lit ? "#fff8d6" : "#fce29d")
      g.addColorStop(0.55, p.lit ? "#fbbf24" : "#cf8e26")
      g.addColorStop(1, "#6b430e")
      ctx.beginPath()
      ctx.arc(0, 0, p.r + 0.8, 0, Math.PI * 2)
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = p.lit ? "#fef08a" : "#3a2206"
      ctx.lineWidth = 1.8
      ctx.stroke()
      // 车削同心凹环
      ctx.beginPath()
      ctx.arc(0, 0, p.r * 0.56, 0, Math.PI * 2)
      ctx.strokeStyle = p.lit ? "rgba(255,255,255,0.7)" : "rgba(92, 54, 8, 0.55)"
      ctx.lineWidth = 1.2
      ctx.stroke()
    } else if (p.kind === "jade") {
      // 八角翡翠宝石倍钉
      this.octPath(ctx, p.r + 1.2)
      const g = ctx.createRadialGradient(-3, -3.5, 1, 0, 0, p.r + 1)
      g.addColorStop(0, p.lit ? "#d1fae5" : "#6ee7b7")
      g.addColorStop(0.6, "#059669")
      g.addColorStop(1, "#064e3b")
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = p.lit ? "#a7f3d0" : theme.brassLight
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.fillStyle = "rgba(255,255,255,0.85)"
      ctx.font = '800 9px ui-monospace, monospace'
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText("×", 0, 0.5)
    } else if (p.kind === "cobalt") {
      // 钴蓝发条分裂齿轮钉
      const teeth = 8
      ctx.beginPath()
      for (let i = 0; i < teeth * 2; i++) {
        const a = (Math.PI * i) / teeth + this.time * 0.9
        const rr = i % 2 === 0 ? p.r + 1.8 : p.r - 1.2
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
      }
      ctx.closePath()
      const g = ctx.createRadialGradient(-2, -2, 1, 0, 0, p.r + 2)
      g.addColorStop(0, "#bfdbfe")
      g.addColorStop(0.6, "#2563eb")
      g.addColorStop(1, "#1e3a8a")
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = "#e0f2fe"
      ctx.lineWidth = 1.1
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2)
      ctx.fillStyle = "#f8fafc"
      ctx.fill()
    } else if (p.kind === "amber") {
      // 琥珀爆裂火漆钉
      const pulse = 1 + Math.sin(this.time * 5.2) * 0.06
      ctx.scale(pulse, pulse)
      const g = ctx.createRadialGradient(-3, -3, 1.5, 0, 0, p.r + 1.5)
      g.addColorStop(0, "#fed7aa")
      g.addColorStop(0.55, "#dc2626")
      g.addColorStop(1, "#7f1d1d")
      ctx.beginPath()
      ctx.arc(0, 0, p.r + 1.4, 0, Math.PI * 2)
      ctx.fillStyle = g
      ctx.fill()
      ctx.strokeStyle = "#fde68a"
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2)
      ctx.fillStyle = "#fef08a"
      ctx.fill()
    }

    ctx.restore()
  }

  private drawBumper(ctx: CanvasRenderingContext2D, p: Peg, theme: CabinetTheme): void {
    // 红色橡胶外圈
    ctx.beginPath()
    ctx.arc(0, 0, p.r, 0, Math.PI * 2)
    ctx.fillStyle = "#a32e24"
    ctx.fill()
    ctx.strokeStyle = theme.brassLight
    ctx.lineWidth = 2.6
    ctx.stroke()

    // 奶油白弹珠台面内盘
    const inner = ctx.createRadialGradient(-4, -4, 2, 0, 0, p.r * 0.72)
    inner.addColorStop(0, "#fff8e6")
    inner.addColorStop(0.75, "#e6c78f")
    inner.addColorStop(1, "#9a6b28")
    ctx.beginPath()
    ctx.arc(0, 0, p.r * 0.72, 0, Math.PI * 2)
    ctx.fillStyle = inner
    ctx.fill()

    // 中心星章
    ctx.beginPath()
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2)
    ctx.fillStyle = p.hitAnim > 0.2 ? "#fde047" : "#a32e24"
    ctx.fill()
  }

  private drawPockets(ctx: CanvasRenderingContext2D, theme: CabinetTheme): void {
    const startX = WALL_PAD
    const totalW = BOARD_W - WALL_PAD * 2
    const w = totalW / POCKET_BASE.length
    const h = BOARD_H - WALL_PAD - POCKET_Y + 4

    POCKET_BASE.forEach((pk, idx) => {
      const x = startX + idx * w
      const flashed = idx === this.lastPocketIdx && this.pocketFlash > 0.05
      const fill = pk.tone === "jackpot"
        ? (flashed ? "#9f1239" : "#6c1f2e")
        : pk.tone === "slate"
          ? (flashed ? "#1e4b52" : "#1f3a40")
          : (flashed ? "#6d4c2d" : "#402a18")

      ctx.fillStyle = fill
      this.roundRect(ctx, x + 2, POCKET_Y - 4, w - 4, h, 8)
      ctx.fill()
      ctx.strokeStyle = flashed ? "#fde68a" : theme.brassMid
      ctx.lineWidth = flashed ? 2.4 : 1.4
      ctx.stroke()

      ctx.fillStyle = pk.tone === "jackpot" ? "#fde68a" : "#f5ebd6"
      ctx.font = '800 13px ui-monospace, "SF Mono", Menlo, monospace'
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(pk.label, x + w / 2, POCKET_Y + h / 2 - 4)
    })
  }

  private drawJackpotCup(ctx: CanvasRenderingContext2D, theme: CabinetTheme): void {
    const x = this.cupX - CUP_W / 2
    const y = CUP_Y
    const bonusMult = 2.5 + (this.hasRelic("velvet_cup") ? 0.5 : 0)

    ctx.save()
    // 阴影
    ctx.fillStyle = "rgba(0,0,0,0.38)"
    this.roundRect(ctx, x + 2, y + 4, CUP_W, CUP_H, 10)
    ctx.fill()

    // 深绯红天鹅绒杯身 + 黄铜镶边
    const bodyG = ctx.createLinearGradient(0, y, 0, y + CUP_H)
    bodyG.addColorStop(0, this.cupFlash > 0.1 ? "#e11d48" : "#9f2238")
    bodyG.addColorStop(1, "#5c0f1f")
    ctx.fillStyle = bodyG
    this.roundRect(ctx, x, y, CUP_W, CUP_H, 10)
    ctx.fill()

    ctx.strokeStyle = this.cupFlash > 0.1 ? "#fef08a" : theme.brassLight
    ctx.lineWidth = this.cupFlash > 0.1 ? 3 : 2.2
    ctx.stroke()

    // 左右黄铜滑套耳环
    ctx.fillStyle = theme.brassMid
    ctx.fillRect(x - 4, y + CUP_H / 2 - 5, 5, 10)
    ctx.fillRect(x + CUP_W - 1, y + CUP_H / 2 - 5, 5, 10)

    ctx.fillStyle = "#fef3c7"
    ctx.font = '800 11px ui-monospace, "SF Mono", Menlo, monospace'
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(`${bonusMult}× · 返球`, this.cupX, y + CUP_H / 2 + 0.5)
    ctx.restore()
  }

  private drawBall(ctx: CanvasRenderingContext2D, b: Ball): void {
    const def = ORB_DEFS[b.orb]
    // 流畅运动拖尾
    for (let i = 0; i < b.trail.length; i++) {
      const pt = b.trail[i]
      const a = (1 - i / b.trail.length) * 0.38
      const rr = b.r * (1 - i / b.trail.length * 0.65)
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2)
      ctx.fillStyle = def.color
      ctx.globalAlpha = a
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // 投影
    ctx.beginPath()
    ctx.arc(b.x + 2, b.y + 3.2, b.r, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(10, 6, 4, 0.38)"
    ctx.fill()

    this.drawMarbleSprite(ctx, b.x, b.y, b.r, b.orb)
  }

  private drawMarbleSprite(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, orb: OrbKind): void {
    const def = ORB_DEFS[orb]
    const g = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.12, x, y, r)
    g.addColorStop(0, def.coreColor)
    g.addColorStop(0.55, def.color)
    g.addColorStop(1, "#1e160d")
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = g
    ctx.fill()
    ctx.strokeStyle = "rgba(255, 250, 232, 0.55)"
    ctx.lineWidth = 1
    ctx.stroke()

    // 玻璃/抛光铜高光点
    ctx.beginPath()
    ctx.arc(x - r * 0.32, y - r * 0.35, r * 0.24, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)"
    ctx.fill()
  }

  private octPath(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (Math.PI * 2 * i) / 8
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.closePath()
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }
}
