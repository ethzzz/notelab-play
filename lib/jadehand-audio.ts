// 《翡翠牌局》俱乐部牌桌程序化拟真音效（Web Audio API）
// 涵盖纸牌摩擦切牌、木桌落牌脆响、瓷土筹码叠击、链条计分五声音阶上扬、结算重锤与账房铜币铃。

const CHAIN_HZ = [
  293.66, 329.63, 392.0, 440.0, 493.88,
  587.33, 659.25, 783.99, 880.0, 987.77,
  1174.66, 1318.51, 1567.98,
]

class JadeHandAudio {
  private ctx: AudioContext | null = null
  private noiseBuf: AudioBuffer | null = null
  muted = false

  unlock(): void {
    if (typeof window === "undefined") return
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return
        this.ctx = new Ctor()
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume()
      }
      if (!this.noiseBuf && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.25)
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
        const data = buf.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
        this.noiseBuf = buf
      }
    } catch {
      /* 忽略受限浏览器环境 */
    }
  }

  setMuted(m: boolean): void {
    this.muted = m
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state === "suspended") return null
    return this.ctx
  }

  /** 选牌 / 取消选牌：清脆纸牌拨动声 */
  playSelect(up = true): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(up ? 480 : 340, t)
    o.frequency.exponentialRampToValueAtTime(up ? 640 : 260, t + 0.045)
    g.gain.setValueAtTime(0.08, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.06)
    this.noiseBurst(0.028, up ? 2900 : 2100, 1.8, 0.055)
  }

  /** 发牌 / 弃牌叠洗 */
  playShuffle(): void {
    const ctx = this.ready()
    if (!ctx) return
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        this.noiseBurst(0.036, 2200 + i * 380, 1.5, 0.06)
      }, i * 38)
    }
  }

  /** 计分步：筹码咔哒 + 上升五声音阶 */
  playChipStep(stepIdx: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = CHAIN_HZ[Math.min(CHAIN_HZ.length - 1, Math.max(0, stepIdx))]
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(hz, t)
    g.gain.setValueAtTime(0.11, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.18)
    this.noiseBurst(0.018, 3600, 4.0, 0.05)
  }

  /** 倍率叠加：清亮黄铜泛音 */
  playMultStep(stepIdx: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = CHAIN_HZ[Math.min(CHAIN_HZ.length - 1, Math.max(2, stepIdx + 2))]
    const o1 = ctx.createOscillator()
    const o2 = ctx.createOscillator()
    const g = ctx.createGain()
    o1.type = "triangle"
    o2.type = "sine"
    o1.frequency.setValueAtTime(hz, t)
    o2.frequency.setValueAtTime(hz * 1.5, t)
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
    o1.connect(g)
    o2.connect(g)
    g.connect(ctx.destination)
    o1.start(t)
    o2.start(t)
    o1.stop(t + 0.26)
    o2.stop(t + 0.26)
  }

  /** 乘区暴击（×1.5 / ×2.0 / ×2.5）：厚重铜锣颤鸣 */
  playXMult(stepIdx: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = CHAIN_HZ[Math.min(CHAIN_HZ.length - 1, Math.max(4, stepIdx + 3))]
    ;[1, 1.5, 2].forEach((ratio, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = i === 0 ? "sawtooth" : "triangle"
      const f = ctx.createBiquadFilter()
      f.type = "lowpass"
      f.frequency.setValueAtTime(2400, t)
      f.frequency.exponentialRampToValueAtTime(900, t + 0.34)
      o.frequency.setValueAtTime(hz * ratio, t)
      g.gain.setValueAtTime(i === 0 ? 0.08 : 0.07, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
      o.connect(f).connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.36)
    })
  }

  /** 总分拍入盲注进度槽：低沉瓷土筹码砸桌声 */
  playSlam(big: boolean): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(big ? 165 : 195, t)
    o.frequency.exponentialRampToValueAtTime(52, t + 0.22)
    g.gain.setValueAtTime(big ? 0.28 : 0.18, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.28)
    this.noiseBurst(0.07, 1600, 1.2, big ? 0.14 : 0.08)
  }

  /** 账房购入 / 卖出金币清响 */
  playCoin(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[987.77, 1318.51].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "sine"
      o.frequency.setValueAtTime(hz, t + i * 0.06)
      g.gain.setValueAtTime(0.11, t + i * 0.06)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.24)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.06)
      o.stop(t + i * 0.06 + 0.26)
    })
  }

  /** 盲注达成 / 通关欢庆琶音 */
  playClear(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[392.0, 493.88, 587.33, 783.99, 987.77].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.065)
      g.gain.setValueAtTime(0.12, t + i * 0.065)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.48)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.065)
      o.stop(t + i * 0.065 + 0.5)
    })
  }

  /** 失败低音 */
  playFail(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[293.66, 261.63, 220.0].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.14)
      g.gain.setValueAtTime(0.14, t + i * 0.14)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 0.34)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.14)
      o.stop(t + i * 0.14 + 0.36)
    })
  }

  private noiseBurst(dur: number, freq: number, q: number, gain: number): void {
    const ctx = this.ready()
    if (!ctx || !this.noiseBuf) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuf
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.setValueAtTime(freq, t)
    filter.Q.setValueAtTime(q, t)
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    src.connect(filter).connect(g).connect(ctx.destination)
    src.start(t)
    src.stop(t + dur + 0.01)
  }
}

export const jadeAudio = new JadeHandAudio()
