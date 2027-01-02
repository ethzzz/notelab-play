// 《赤线突击》零 React 开销 2D 矢量战术叠加层
// 包含：360° 随视角旋转战术小地图雷达、受损敌兵投影血条、多杀/空杀/油桶连爆横幅、动态准星、爆头双 ×、360° 受击弧与飘字。

import type { AimMode, EnemyKind, WeaponId } from "./redline-types"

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

export interface StreakBanner {
  title: string
  subtitle: string
  color: string
  life: number
  maxLife: number
}

export interface EnemyBarProjection {
  sx: number
  sy: number
  ratio: number
  isBoss: boolean
}

export interface RadarData {
  px: number
  pz: number
  yaw: number
  halfW: number
  halfD: number
  blocks: Array<{ x: number; z: number; w: number; d: number }>
  enemies: Array<{ x: number; z: number; kind: EnemyKind }>
  barrels: Array<{ x: number; z: number }>
  pads: Array<{ x: number; z: number }>
  pickups: Array<{ x: number; z: number }>
}

export interface HudCanvasFrame {
  active: boolean
  weapon: WeaponId
  ads: boolean
  aimMode: AimMode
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
  streak: StreakBanner | null
  enemyBars: EnemyBarProjection[]
  radar: RadarData | null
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
      vg.addColorStop(1, "rgba(180, 83, 9, 0.28)")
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

    // 3) 受损敌兵 3D 投影微型血条
    for (const eb of f.enemyBars) {
      const bw = eb.isBoss ? 56 : 36
      const bh = eb.isBoss ? 5 : 4
      const bx = eb.sx - bw / 2
      const by = eb.sy
      ctx.fillStyle = "rgba(10, 14, 20, 0.78)"
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2)
      ctx.fillStyle = eb.isBoss ? "#f43f5e" : "#ef4444"
      ctx.fillRect(bx, by, Math.max(2, bw * eb.ratio), bh)
    }

    // 4) AWP 战术狙击镜真实光学黑圈 + 密位分化线 + 微红中心光点
    if (f.ads && f.weapon === "railgun") {
      const r = Math.min(w, h) * 0.42
      ctx.save()
      // 镜筒外缘全暗遮罩（even-odd 抠出中间圆形目镜）
      ctx.fillStyle = "rgba(4, 6, 10, 0.94)"
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true)
      ctx.fill("evenodd")

      // 目镜边缘柔和暗角与金属内框反光
      const innerVig = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r)
      innerVig.addColorStop(0, "rgba(0,0,0,0)")
      innerVig.addColorStop(0.88, "rgba(0,0,0,0.38)")
      innerVig.addColorStop(1, "rgba(0,0,0,0.92)")
      ctx.fillStyle = innerVig
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()

      ctx.strokeStyle = "rgba(186, 200, 220, 0.25)"
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()

      // 细密黑色密位分化线（外粗内细，还原真实军用狙击镜！）
      ctx.strokeStyle = "rgba(8, 10, 14, 0.92)"
      ctx.lineWidth = 2.8
      ctx.beginPath()
      ctx.moveTo(cx - r, cy); ctx.lineTo(cx - r * 0.45, cy)
      ctx.moveTo(cx + r * 0.45, cy); ctx.lineTo(cx + r, cy)
      ctx.moveTo(cx, cy + r * 0.45); ctx.lineTo(cx, cy + r)
      ctx.stroke()

      ctx.lineWidth = 1.15
      ctx.beginPath()
      ctx.moveTo(cx - r * 0.45, cy); ctx.lineTo(cx + r * 0.45, cy)
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r * 0.45)
      ctx.stroke()

      // 密位刻度短横线
      for (const frac of [-0.32, -0.22, -0.12, 0.12, 0.22, 0.32]) {
        const off = r * frac
        const tick = Math.abs(frac) === 0.22 ? 7 : 4.5
        ctx.beginPath()
        ctx.moveTo(cx + off, cy - tick); ctx.lineTo(cx + off, cy + tick)
        ctx.moveTo(cx - tick, cy + off); ctx.lineTo(cx + tick, cy + off)
        ctx.stroke()
      }

      // 中心微发光红点
      ctx.fillStyle = "#ef4444"
      ctx.beginPath()
      ctx.arc(cx, cy, 2.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 5) 360° 受击方向红色弧形指示器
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

    // 6) 飘浮伤害数字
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

    // 7) 动态准星（AWP 开镜时由密位光学镜替代，避免双重准星重叠）
    const gap = Math.max(4, Math.min(44, f.spreadPx))
    ctx.save()
    if (!(f.ads && f.weapon === "railgun")) {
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
        const len = f.ads ? 7 : f.aimMode === "tactical" ? 8.5 : 10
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
        ctx.strokeStyle = f.focusActive ? "#fde047" : f.aimMode === "tactical" ? "#38bdf8" : "#ffffff"
        ctx.lineWidth = 1.7
        for (const [x1, y1, x2, y2] of segs) {
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
        }

        // 战术腰射（长按右键）专属斜向稳枪定位角标
        if (f.aimMode === "tactical") {
          const br = gap + 12
          ctx.strokeStyle = "rgba(56, 189, 248, 0.78)"
          ctx.lineWidth = 1.5
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            ctx.beginPath()
            ctx.moveTo(cx + sx * br, cy + sy * (br - 5))
            ctx.lineTo(cx + sx * br, cy + sy * br)
            ctx.lineTo(cx + sx * (br - 5), cy + sy * br)
            ctx.stroke()
          }
        }
      }

      ctx.fillStyle = f.ads ? "#ef4444" : f.aimMode === "tactical" ? "#38bdf8" : "#ffffff"
      ctx.beginPath()
      ctx.arc(cx, cy, f.ads ? 2.2 : 1.9, 0, Math.PI * 2)
      ctx.fill()
    }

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

    // 8) 命中 × / 爆头绯红双 ×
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

    // 9) 连杀 / 空中狙杀 / 油桶连爆播报印章
    if (f.streak && f.streak.life > 0) {
      const t = 1 - f.streak.life / f.streak.maxLife
      const fade = Math.min(1, f.streak.life / 0.35)
      const popScale = t < 0.15 ? 1.25 - (t / 0.15) * 0.25 : 1.0
      const sy = Math.max(94, cy - Math.min(148, h * 0.22))
      ctx.save()
      ctx.globalAlpha = fade
      ctx.translate(cx, sy)
      ctx.scale(popScale, popScale)

      ctx.font = '900 19px ui-monospace, "SF Mono", Menlo, monospace'
      ctx.lineWidth = 5
      ctx.strokeStyle = "rgba(10, 14, 22, 0.88)"
      ctx.strokeText(f.streak.title, 0, 0)
      ctx.fillStyle = f.streak.color
      ctx.fillText(f.streak.title, 0, 0)

      ctx.font = '800 11px ui-sans-serif, system-ui, sans-serif'
      ctx.lineWidth = 3
      ctx.strokeText(f.streak.subtitle, 0, 18)
      ctx.fillStyle = "#f8fafc"
      ctx.fillText(f.streak.subtitle, 0, 18)
      ctx.restore()
    }

    // 10) 左上角 360° 随视角旋转战术小地图雷达
    if (f.radar) {
      this.drawRadar(ctx, f.radar, w)
    }

    ctx.restore()
  }

  private drawRadar(ctx: CanvasRenderingContext2D, r: RadarData, viewW: number): void {
    const compact = viewW < 640
    const rad = compact ? 42 : 58
    const cx = compact ? 12 + rad : 16 + rad
    const cy = compact ? 92 + rad : 62 + rad
    const rangeMeters = 28
    const scale = rad / rangeMeters

    // 世界偏移 → 玩家朝上局部坐标（Three.js 朝 -Z 时 forward = (-sin(yaw), -cos(yaw))，right = (cos(yaw), -sin(yaw))）
    const sinY = Math.sin(r.yaw)
    const cosY = Math.cos(r.yaw)
    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - r.px
      const dz = wz - r.pz
      const right = dx * cosY - dz * sinY
      const forward = -dx * sinY - dz * cosY
      return [right * scale, -forward * scale]
    }

    ctx.save()
    ctx.translate(cx, cy)

    // 底盘暗圆 + 裁切区
    ctx.beginPath()
    ctx.arc(0, 0, rad, 0, Math.PI * 2)
    ctx.fillStyle = "rgba(10, 14, 21, 0.78)"
    ctx.fill()
    ctx.save()
    ctx.clip()

    // 距离标尺同心环与十字线
    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(0, 0, rad * 0.5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(-rad, 0); ctx.lineTo(rad, 0)
    ctx.moveTo(0, -rad); ctx.lineTo(0, rad)
    ctx.stroke()

    // 视野扇形（朝正上方）
    ctx.fillStyle = "rgba(248, 250, 252, 0.08)"
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, rad, -Math.PI / 2 - 0.56, -Math.PI / 2 + 0.56)
    ctx.closePath()
    ctx.fill()

    // 竞技场掩体轮廓（随玩家视角反向旋转）
    ctx.save()
    ctx.rotate(r.yaw)
    ctx.fillStyle = "rgba(203, 213, 225, 0.2)"
    for (const b of r.blocks) {
      const bx = (b.x - r.px) * scale
      const bz = (b.z - r.pz) * scale
      ctx.fillRect(bx - (b.w * scale) / 2, bz - (b.d * scale) / 2, b.w * scale, b.d * scale)
    }
    // 竞技场外框
    ctx.strokeStyle = "rgba(220, 38, 38, 0.45)"
    ctx.lineWidth = 1.5
    ctx.strokeRect((-r.halfW - r.px) * scale, (-r.halfD - r.pz) * scale, r.halfW * 2 * scale, r.halfD * 2 * scale)
    ctx.restore()

    // 跳板（青色小点）
    ctx.fillStyle = "#22d3ee"
    for (const pad of r.pads) {
      const [px, py] = toRadar(pad.x, pad.z)
      ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fill()
    }

    // 未引爆油桶（橙红小点）
    ctx.fillStyle = "#fb923c"
    for (const bar of r.barrels) {
      const [bx, by] = toRadar(bar.x, bar.z)
      ctx.fillRect(bx - 2, by - 2, 4, 4)
    }

    // 补给包（翠绿圆点）
    ctx.fillStyle = "#34d399"
    for (const pk of r.pickups) {
      const [kx, ky] = toRadar(pk.x, pk.z)
      ctx.beginPath(); ctx.arc(kx, ky, 3, 0, Math.PI * 2); ctx.fill()
    }

    // 敌方雷达信号（超出范围则贴边指示方向！）
    for (const e of r.enemies) {
      let [ex, ey] = toRadar(e.x, e.z)
      const d = Math.hypot(ex, ey)
      if (d > rad - 5) {
        ex = (ex / d) * (rad - 5)
        ey = (ey / d) * (rad - 5)
      }
      if (e.kind === "boss") {
        ctx.fillStyle = "#f43f5e"
        ctx.beginPath()
        ctx.moveTo(ex, ey - 5.5)
        ctx.lineTo(ex + 5, ey)
        ctx.lineTo(ex, ey + 5.5)
        ctx.lineTo(ex - 5, ey)
        ctx.closePath()
        ctx.fill()
      } else if (e.kind === "juggernaut") {
        ctx.fillStyle = "#f59e0b"
        ctx.fillRect(ex - 3.5, ey - 3.5, 7, 7)
      } else {
        ctx.fillStyle = e.kind === "marksman" ? "#fb7185" : "#ef4444"
        ctx.beginPath()
        ctx.arc(ex, ey, 3.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 玩家中心指向三角
    ctx.fillStyle = "#ffffff"
    ctx.beginPath()
    ctx.moveTo(0, -5.5)
    ctx.lineTo(4, 4.5)
    ctx.lineTo(0, 2.2)
    ctx.lineTo(-4, 4.5)
    ctx.closePath()
    ctx.fill()

    ctx.restore()

    // 外圈工业金属描边 + 北向红刻点
    ctx.beginPath()
    ctx.arc(0, 0, rad, 0, Math.PI * 2)
    ctx.strokeStyle = "rgba(248, 250, 252, 0.28)"
    ctx.lineWidth = 1.6
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(0, 0, rad, -Math.PI / 2 - 0.35, -Math.PI / 2 + 0.35)
    ctx.strokeStyle = "#dc2626"
    ctx.lineWidth = 2.6
    ctx.stroke()

    ctx.restore()
  }
}
