// 《赤线突击》零 React 开销 2D 矢量战术叠加层（动态准星、爆头双 ×、360° 受击方向弧、3D 投影飘字与子弹时间暗角）

import type { WeaponId } from "./redline-types"

export interface DamageArc {
  /** 攻击来源相对于当前视角的方位角（弧度：0=正前，π/2=右，-π/2=左，π=正后） */
  relAngle: number
  life: number
  maxLife: number
}

export interface ScreenPopup {
  sx: number
  sy: number
  vy: number
  text: string
  color: string
  scale: number
  life: number
  maxLife: number
}

export interface HudCanvasFrame {
  active: boolean
  weapon: WeaponId
  ads: boolean
  spreadPx: number
  reloading: boolean
  reloadProgress: number
  hitMarkerLife: number
  hitMarkerCrit: boolean
  headshotBannerLife: number
  hurtFlash: number
  focusActive: boolean
  hpRatio: number
  arcs: DamageArc[]
  popups: ScreenPopup[]
}

export class RedlineHudCanvas {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private w = 1280
  private h = 720
  private dpr = 1

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("2D HUD context unavailable")
    this.ctx = ctx
    this.resize()
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    this.w = Math.max(300, rect.width || window.innerWidth)
    this.h = Math.max(240, rect.height || window.innerHeight)
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
  }

  render(f: HudCanvasFrame): void {
    const ctx = this.ctx
    const w = this.w
    const h = this.h
    const cx = w / 2
    const cy = h / 2

    ctx.save()
    ctx.scale(this.dpr, this.dpr)
    ctx.clearRect(0, 0, w, h)

    if (!f.active) {
      ctx.restore()
      return
    }

    // 1) 子弹时间金琥珀视界框
    if (f.focusActive) {
      const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.max(w, h) * 0.68)
      vg.addColorStop(0, "rgba(245, 158, 11, 0)")
      vg.addColorStop(1, "rgba(180, 83, 9, 0.26)")
      ctx.fillStyle = vg
      ctx.fillRect(0, 0, w, h)
    }

    // 2) 低血量脉冲 + 受击红闪暗角
    const lowHpAlpha = f.hpRatio < 0.35 ? (0.35 - f.hpRatio) * 0.62 : 0
    const hurtAlpha = Math.max(lowHpAlpha, f.hurtFlash * 0.42)
    if (hurtAlpha > 0.01) {
      const rg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.24, cx, cy, Math.max(w, h) * 0.65)
      rg.addColorStop(0, "rgba(220, 38, 38, 0)")
      rg.addColorStop(1, `rgba(220, 38, 38, ${Math.min(0.65, hurtAlpha).toFixed(3)})`)
      ctx.fillStyle = rg
      ctx.fillRect(0, 0, w, h)
    }

    // 3) 磁轨狙击开镜精简战术镜圈
    if (f.ads && f.weapon === "railgun") {
      const r = Math.min(w, h) * 0.34
      ctx.save()
      ctx.strokeStyle = "rgba(125, 211, 252, 0.42)"
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = "rgba(125, 211, 252, 0.35)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx - r, cy); ctx.lineTo(cx - 12, cy)
      ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + r, cy)
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy - 12)
      ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + r)
      ctx.stroke()

      // 密位刻度
      for (const off of [-60, -30, 30, 60]) {
        ctx.beginPath()
        ctx.moveTo(cx + off, cy - 4); ctx.lineTo(cx + off, cy + 4)
        ctx.moveTo(cx - 4, cy + off); ctx.lineTo(cx + 4, cy + off)
        ctx.stroke()
      }
      ctx.restore()
    }

    // 4) 360° 受击方向红色弧形指示器
    for (const arc of f.arcs) {
      const a = Math.max(0, arc.life / arc.maxLife)
      const screenAngle = arc.relAngle - Math.PI / 2
      const rad = Math.min(w, h) * 0.17
      ctx.save()
      ctx.globalAlpha = a * 0.92
      ctx.strokeStyle = "#ef4444"
      ctx.lineWidth = 5.5
      ctx.lineCap = "round"
      ctx.beginPath()
      ctx.arc(cx, cy, rad, screenAngle - 0.32, screenAngle + 0.32)
      ctx.stroke()
      ctx.restore()
    }

    // 5) 飘浮伤害数字
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    for (const p of f.popups) {
      const a = Math.min(1, p.life / (p.maxLife * 0.5))
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(p.sx, p.sy)
      ctx.scale(p.scale, p.scale)
      ctx.font = '900 15px ui-monospace, "SF Mono", Menlo, monospace'
      ctx.lineWidth = 3.5
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)"
      ctx.strokeText(p.text, 0, 0)
      ctx.fillStyle = p.color
      ctx.fillText(p.text, 0, 0)
      ctx.restore()
    }

    // 6) 动态准星（霰弹圆环 / 步枪四向十字 / 磁轨精密点）
    const gap = Math.max(4, Math.min(44, f.spreadPx))
    ctx.save()
    if (f.weapon === "shotgun") {
      const sr = Math.max(16, gap * 1.15)
      ctx.strokeStyle = "rgba(15, 23, 42, 0.72)"
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.arc(cx, cy, sr, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = "rgba(255, 255, 255, 0.94)"
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(cx, cy, sr, 0, Math.PI * 2)
      ctx.stroke()
    } else {
      const len = f.ads ? 7 : 10
      const segs: Array<[number, number, number, number]> = [
        [cx - gap - len, cy, cx - gap, cy],
        [cx + gap, cy, cx + gap + len, cy],
        [cx, cy - gap - len, cx, cy - gap],
        [cx, cy + gap, cx, cy + gap + len],
      ]
      ctx.lineCap = "round"
      ctx.strokeStyle = "rgba(15, 23, 42, 0.72)"
      ctx.lineWidth = 3.6
      for (const [x1, y1, x2, y2] of segs) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
      }
      ctx.strokeStyle = f.focusActive ? "#fde047" : "#ffffff"
      ctx.lineWidth = 1.7
      for (const [x1, y1, x2, y2] of segs) {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
      }
    }

    // 中心红点
    ctx.fillStyle = f.ads ? "#ef4444" : "#ffffff"
    ctx.beginPath()
    ctx.arc(cx, cy, f.ads ? 2.2 : 1.7, 0, Math.PI * 2)
    ctx.fill()

    // 换弹环形进度条
    if (f.reloading) {
      ctx.strokeStyle = "rgba(15, 23, 42, 0.55)"
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.arc(cx, cy, 22, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = "#f59e0b"
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.arc(cx, cy, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f.reloadProgress)
      ctx.stroke()
    }

    // 7) 命中 × / 爆头绯红双 ×
    if (f.hitMarkerLife > 0) {
      const a = Math.min(1, f.hitMarkerLife / 0.14)
      const inR = f.hitMarkerCrit ? 6 : 5
      const outR = f.hitMarkerCrit ? 16 : 12
      ctx.globalAlpha = a
      ctx.strokeStyle = f.hitMarkerCrit ? "#ef4444" : "#ffffff"
      ctx.lineWidth = f.hitMarkerCrit ? 2.8 : 2.1
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        ctx.beginPath()
        ctx.moveTo(cx + dx * inR, cy + dy * inR)
        ctx.lineTo(cx + dx * outR, cy + dy * outR)
        ctx.stroke()
      }
    }

    // 爆头战术徽标跳字
    if (f.headshotBannerLife > 0) {
      const a = Math.min(1, f.headshotBannerLife / 0.25)
      ctx.globalAlpha = a
      ctx.font = '900 12px ui-monospace, "SF Mono", Menlo, monospace'
      ctx.fillStyle = "#ef4444"
      ctx.strokeStyle = "rgba(15, 23, 42, 0.85)"
      ctx.lineWidth = 3
      ctx.strokeText("HEADSHOT ×2", cx, cy + 36)
      ctx.fillText("HEADSHOT ×2", cx, cy + 36)
    }

    ctx.restore()
    ctx.restore()
  }
}
