// 《星海巡航》零 React 重渲染 2D 矢量战术 HUD 叠加层（Ace Combat / Sky Force 风格）
// 绘制内容：
//  - 机库态极微弱光学取景框角标
//  - 战斗态两侧微透速度/高度标尺 + 随滚转俯仰联动的地平线刻度
//  - 3D 目标精确投影的菱形锁定框 + 四角卡钳 + 血量弧 + 识别代号
//  - 3D 世界坐标投影的飘浮战果数字（+180 / CRIT / GRAZE / BREAK / CLEAR）

import * as THREE from "three"

export interface FloatingCallout {
  world: THREE.Vector3
  text: string
  color: string
  life: number
  maxLife: number
  scale: number
}

export interface HudLockInfo {
  world: THREE.Vector3
  label: string
  hpRatio: number
  isBoss: boolean
}

export interface HudHitMarker {
  world: THREE.Vector3
  life: number
  maxLife: number
  isCrit: boolean
}

export interface HudRenderState {
  phase: "menu" | "playing" | "paused" | "gameover"
  camera: THREE.PerspectiveCamera
  playerWorld: THREE.Vector3
  speedKmh: number
  altitudeM: number
  bankRad: number
  pitchRad: number
  accentHex: string
  empActive: boolean
  empFlash: number // 0..1
  bossWarning: boolean
  grazeFlash: number // 0..1
  hitFlash: number // 0..1
  lock: HudLockInfo | null
  hitMarker: HudHitMarker | null
  callouts: FloatingCallout[]
}

const vProj = new THREE.Vector3()

function projectToScreen(
  world: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  w: number,
  h: number,
): { x: number; y: number; visible: boolean } {
  vProj.copy(world).project(camera)
  const visible = vProj.z >= -1 && vProj.z <= 1
  return {
    x: (vProj.x * 0.5 + 0.5) * w,
    y: (-vProj.y * 0.5 + 0.5) * h,
    visible,
  }
}

export class SkyDriftHudCanvas {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D | null
  private w = 1
  private h = 1
  private dpr = 1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d")
    this.resize(canvas.clientWidth || 1, canvas.clientHeight || 1)
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.w = Math.max(1, width)
    this.h = Math.max(1, height)
    this.dpr = dpr
    this.canvas.width = Math.round(this.w * dpr)
    this.canvas.height = Math.round(this.h * dpr)
  }

  public clear(): void {
    const ctx = this.ctx
    if (!ctx) return
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
  }

  public render(state: HudRenderState, timeSec: number): void {
    const ctx = this.ctx
    if (!ctx) return
    const { w, h } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    // 极轻柔边角取景线（菜单与战斗统一航空质感）
    this.drawFrameTicks(ctx, w, h, state.phase === "playing" ? 0.24 : 0.14)

    if (state.phase === "menu" || state.phase === "gameover") return

    // 1. 擦弹 / 受击瞬态边缘矢量闪光
    if (state.grazeFlash > 0.01) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.65)
      g.addColorStop(0, "rgba(56, 189, 248, 0)")
      g.addColorStop(1, `rgba(125, 211, 252, ${(state.grazeFlash * 0.28).toFixed(3)})`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
    if (state.hitFlash > 0.01) {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.64)
      g.addColorStop(0, "rgba(244, 63, 94, 0)")
      g.addColorStop(1, `rgba(244, 63, 94, ${(state.hitFlash * 0.42).toFixed(3)})`)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
    if (state.empFlash > 0.01) {
      ctx.fillStyle = `rgba(186, 230, 253, ${(state.empFlash * 0.34).toFixed(3)})`
      ctx.fillRect(0, 0, w, h)
    }

    // 2. 战斗态航空姿态地平线刻度（随滚转与俯仰微动，极淡不挡弹幕）
    this.drawAttitudeLadder(ctx, w, h, state.bankRad, state.pitchRad, state.empActive)

    // 3. 宽屏两侧微透速度/高度滚动标尺（手机窄屏自动隐去防拥挤）
    if (w >= 700) {
      this.drawTelemetryTapes(ctx, w, h, state.speedKmh, state.altitudeM, state.empActive)
    }

    // 3.5 BOSS 警报前向来袭标定双尖括号
    if (state.bossWarning && !state.lock?.isBoss) {
      const pulse = 0.45 + 0.55 * Math.sin(timeSec * 14)
      ctx.save()
      ctx.strokeStyle = `rgba(251, 113, 133, ${(pulse * 0.72).toFixed(3)})`
      ctx.lineWidth = 1.6
      const cx = w * 0.5
      const cy = h * 0.41
      const sp = 42 + (1 - pulse) * 14
      ctx.beginPath()
      ctx.moveTo(cx - sp, cy - 16); ctx.lineTo(cx - sp - 12, cy); ctx.lineTo(cx - sp, cy + 16)
      ctx.moveTo(cx + sp, cy - 16); ctx.lineTo(cx + sp + 12, cy); ctx.lineTo(cx + sp, cy + 16)
      ctx.stroke()
      ctx.restore()
    }

    // 4. 精确 3D 投影目标锁定框 + 机头至目标虚线牵引向量
    if (state.lock) {
      const p = projectToScreen(state.lock.world, state.camera, w, h)
      if (p.visible && p.x > -40 && p.x < w + 40 && p.y > -40 && p.y < h + 40) {
        const pp = projectToScreen(state.playerWorld, state.camera, w, h)
        if (pp.visible) {
          ctx.save()
          ctx.strokeStyle = state.lock.isBoss ? "rgba(251, 191, 36, 0.22)" : "rgba(251, 113, 133, 0.16)"
          ctx.lineWidth = 1
          ctx.setLineDash([4, 6])
          ctx.beginPath()
          ctx.moveTo(pp.x, pp.y - 18)
          ctx.lineTo(p.x, p.y)
          ctx.stroke()
          ctx.restore()
        }
        this.drawLockReticle(ctx, p.x, p.y, state.lock, timeSec)
      }
    }

    // 4.5 命中瞬态对角 × 反馈标记（白=命中，金=核心暴击）
    if (state.hitMarker && state.hitMarker.life > 0) {
      const hm = state.hitMarker
      const p = projectToScreen(hm.world, state.camera, w, h)
      if (p.visible) {
        const a = Math.max(0, Math.min(1, hm.life / hm.maxLife))
        const inner = hm.isCrit ? 5 : 4
        const outer = (hm.isCrit ? 14 : 10) + (1 - a) * 5
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.strokeStyle = hm.isCrit
          ? `rgba(253, 224, 71, ${(a * 0.95).toFixed(3)})`
          : `rgba(255, 255, 255, ${(a * 0.85).toFixed(3)})`
        ctx.lineWidth = hm.isCrit ? 2.1 : 1.5
        ctx.beginPath()
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.moveTo(sx * inner, sy * inner)
          ctx.lineTo(sx * outer, sy * outer)
        }
        ctx.stroke()
        ctx.restore()
      }
    }

    // 5. 飘浮战果数字（3D 世界坐标实时追踪上浮淡出）
    for (let i = 0; i < state.callouts.length; i++) {
      const c = state.callouts[i]
      const p = projectToScreen(c.world, state.camera, w, h)
      if (!p.visible) continue
      const t = 1 - c.life / c.maxLife
      const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.4)
      const rise = t * 34
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
      const fontSize = Math.round(12 * c.scale)
      ctx.font = `800 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.shadowColor = "rgba(0,0,0,0.85)"
      ctx.shadowBlur = 6
      ctx.fillStyle = c.color
      ctx.fillText(c.text, p.x, p.y - rise)
      ctx.restore()
    }
  }

  private drawFrameTicks(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number): void {
    const pad = w < 640 ? 12 : 22
    const len = w < 640 ? 12 : 18
    ctx.save()
    ctx.strokeStyle = `rgba(186, 230, 253, ${alpha})`
    ctx.lineWidth = 1
    // 四角 L 光学框（避开顶部游戏中心按钮）
    const topY = h < 520 ? 12 : 52
    const botY = h - pad
    ctx.beginPath()
    // 左下
    ctx.moveTo(pad, botY - len); ctx.lineTo(pad, botY); ctx.lineTo(pad + len, botY)
    // 右下
    ctx.moveTo(w - pad - len, botY); ctx.lineTo(w - pad, botY); ctx.lineTo(w - pad, botY - len)
    // 左上（内缩）
    ctx.moveTo(pad, topY + len); ctx.lineTo(pad, topY); ctx.lineTo(pad + len, topY)
    // 右上
    ctx.moveTo(w - pad - len, topY); ctx.lineTo(w - pad, topY); ctx.lineTo(w - pad, topY + len)
    ctx.stroke()
    ctx.restore()
  }

  private drawAttitudeLadder(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    bankRad: number,
    pitchRad: number,
    empActive: boolean,
  ): void {
    const cx = w * 0.5
    const cy = h * 0.45
    const span = Math.min(w * 0.24, 210)
    const gap = Math.min(w * 0.14, 118)
    ctx.save()
    ctx.translate(cx, cy + pitchRad * 75)
    ctx.rotate(bankRad * 0.35)
    ctx.strokeStyle = empActive ? "rgba(253, 224, 71, 0.28)" : "rgba(186, 230, 253, 0.16)"
    ctx.lineWidth = 1
    ctx.beginPath()
    // 水平中心地平线（留空中心视野）
    ctx.moveTo(-span, 0); ctx.lineTo(-gap, 0)
    ctx.moveTo(gap, 0); ctx.lineTo(span, 0)
    // 端头微折角
    ctx.moveTo(-gap, 0); ctx.lineTo(-gap, 6)
    ctx.moveTo(gap, 0); ctx.lineTo(gap, 6)
    // 上下 ±10° 短刻度
    for (const dy of [-38, 38]) {
      ctx.moveTo(-gap - 26, dy); ctx.lineTo(-gap - 6, dy)
      ctx.moveTo(gap + 6, dy); ctx.lineTo(gap + 26, dy)
    }
    ctx.stroke()
    ctx.restore()
  }

  private drawTelemetryTapes(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    speedKmh: number,
    altM: number,
    empActive: boolean,
  ): void {
    const cy = h * 0.48
    const halfH = 74
    const lx = 34
    const rx = w - 34
    const color = empActive ? "rgba(253, 224, 71, 0.52)" : "rgba(186, 230, 253, 0.28)"
    ctx.save()
    ctx.strokeStyle = color
    ctx.fillStyle = empActive ? "rgba(253, 224, 71, 0.72)" : "rgba(186, 230, 253, 0.46)"
    ctx.lineWidth = 1
    ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace"

    // 左：速度标尺 SPD
    ctx.beginPath()
    ctx.moveTo(lx, cy - halfH); ctx.lineTo(lx, cy + halfH)
    const spdOff = ((speedKmh % 20) / 20) * 18
    for (let i = -3; i <= 3; i++) {
      const y = cy + i * 18 + spdOff - 9
      if (y < cy - halfH || y > cy + halfH) continue
      const major = Math.abs(i) % 2 === 0
      ctx.moveTo(lx, y); ctx.lineTo(lx + (major ? 8 : 4), y)
    }
    ctx.stroke()
    ctx.textAlign = "left"
    ctx.textBaseline = "middle"
    ctx.fillText(`SPD ${Math.round(speedKmh)}`, lx + 12, cy)

    // 右：高度标尺 ALT
    ctx.beginPath()
    ctx.moveTo(rx, cy - halfH); ctx.lineTo(rx, cy + halfH)
    const altOff = ((altM % 20) / 20) * 18
    for (let i = -3; i <= 3; i++) {
      const y = cy + i * 18 + altOff - 9
      if (y < cy - halfH || y > cy + halfH) continue
      const major = Math.abs(i) % 2 === 0
      ctx.moveTo(rx, y); ctx.lineTo(rx - (major ? 8 : 4), y)
    }
    ctx.stroke()
    ctx.textAlign = "right"
    ctx.fillText(`ALT ${Math.round(altM)}`, rx - 12, cy)
    ctx.restore()
  }

  private drawLockReticle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    lock: HudLockInfo,
    timeSec: number,
  ): void {
    const r = lock.isBoss ? 28 : 20 + Math.sin(timeSec * 11) * 1.4
    const stroke = lock.isBoss ? "rgba(251, 146, 60, 0.92)" : "rgba(251, 113, 133, 0.9)"
    ctx.save()
    ctx.translate(x, y)

    // 血量外圆弧
    if (lock.hpRatio > 0 && lock.hpRatio < 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.18)"
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, r + 6, -Math.PI * 0.5, Math.PI * 1.5)
      ctx.stroke()
      ctx.strokeStyle = lock.isBoss ? "#fbbf24" : "#fb7185"
      ctx.beginPath()
      ctx.arc(0, 0, r + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.02, lock.hpRatio))
      ctx.stroke()
    }

    // 旋转微菱形 + 四角战术卡钳
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1.4
    ctx.beginPath()
    const c = r * 0.55
    ctx.moveTo(-r, -c); ctx.lineTo(-r, -r); ctx.lineTo(-c, -r)
    ctx.moveTo(c, -r); ctx.lineTo(r, -r); ctx.lineTo(r, -c)
    ctx.moveTo(r, c); ctx.lineTo(r, r); ctx.lineTo(c, r)
    ctx.moveTo(-c, r); ctx.lineTo(-r, r); ctx.lineTo(-r, c)
    ctx.stroke()

    ctx.save()
    ctx.rotate(Math.PI * 0.25 + timeSec * (lock.isBoss ? 1.4 : 0.7))
    const d = lock.isBoss ? 8 : 5.5
    ctx.strokeRect(-d, -d, d * 2, d * 2)
    ctx.restore()

    // 极简准星心点
    ctx.fillStyle = "#fff"
    ctx.fillRect(-1, -1, 2, 2)

    // 识别标签
    ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace"
    ctx.textAlign = "left"
    ctx.textBaseline = "bottom"
    ctx.fillStyle = lock.isBoss ? "rgba(253, 224, 71, 0.92)" : "rgba(254, 205, 211, 0.88)"
    ctx.shadowColor = "rgba(0,0,0,0.85)"
    ctx.shadowBlur = 4
    ctx.fillText(lock.label, r + 9, -r + 4)

    ctx.restore()
  }
}
