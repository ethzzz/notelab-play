// 《黄铜落珠》程序化物理拟真音效（Web Audio 合成，零外部素材依赖）
// 涵盖木钉清脆敲击、黄铜钟琴五声音阶递增、翡翠晶响、发条分裂弹跳、爆裂沉响与出杯铃声。

const PENTATONIC_HZ = [
  330.0, 392.0, 440.0, 493.88, 587.33,
  659.25, 783.99, 880.0, 987.77, 1174.66,
  1318.51, 1567.98, 1760.0,
]

class BrassDropAudio {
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
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1
        }
        this.noiseBuf = buf
      }
    } catch {
      /* 忽略受限环境 */
    }
  }

  setMuted(m: boolean): void {
    this.muted = m
  }

  private ready(): AudioContext | null {
    if (this.muted) return null
    if (!this.ctx) return null
    if (this.ctx.state === "suspended") return null
    return this.ctx
  }

  /** 发球：黄铜卡扣弹开 + 轻微落珠声 */
  playLaunch(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = "triangle"
    osc.frequency.setValueAtTime(240, t)
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.09)
    g.gain.setValueAtTime(0.18, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.11)
    this.noiseBurst(0.03, 1800, 2.2, 0.06)
  }

  /** 木钉撞击：短促温暖木质叩击 */
  playOak(combo: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const base = 340 + Math.min(14, combo) * 28
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(base * 1.35, t)
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.055)
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.07)
    this.noiseBurst(0.022, 1200 + combo * 40, 3.0, 0.04)
  }

  /** 黄铜核心钉：五声音阶上升铜铃，越连越高越悦耳 */
  playBrass(combo: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo))]
    const o1 = ctx.createOscillator()
    const o2 = ctx.createOscillator()
    const g = ctx.createGain()
    o1.type = "sine"
    o2.type = "triangle"
    o1.frequency.setValueAtTime(hz, t)
    o2.frequency.setValueAtTime(hz * 2.01, t)
    g.gain.setValueAtTime(0.16, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
    o1.connect(g)
    const g2 = ctx.createGain()
    g2.gain.setValueAtTime(0.055, t)
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
    o2.connect(g2).connect(ctx.destination)
    g.connect(ctx.destination)
    o1.start(t)
    o2.start(t)
    o1.stop(t + 0.3)
    o2.stop(t + 0.16)
  }

  /** 翡翠倍钉：晶亮高音双泛音 */
  playJade(combo: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(2, combo + 2))] * 1.5
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(hz, t)
    o.frequency.exponentialRampToValueAtTime(hz * 1.03, t + 0.18)
    g.gain.setValueAtTime(0.13, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.26)
  }

  /** 钴蓝分裂钉：发条弹开双跳音 */
  playSplit(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[420, 630, 840].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(f, t + i * 0.035)
      o.frequency.exponentialRampToValueAtTime(f * 1.25, t + i * 0.035 + 0.06)
      g.gain.setValueAtTime(0.11, t + i * 0.035)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.035 + 0.085)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.035)
      o.stop(t + i * 0.035 + 0.095)
    })
  }

  /** 琥珀爆裂钉：厚重闷响 + 火花噪点 */
  playBomb(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(145, t)
    o.frequency.exponentialRampToValueAtTime(38, t + 0.28)
    const f = ctx.createBiquadFilter()
    f.type = "lowpass"
    f.frequency.setValueAtTime(480, t)
    f.frequency.exponentialRampToValueAtTime(120, t + 0.26)
    g.gain.setValueAtTime(0.28, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    o.connect(f).connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.32)
    this.noiseBurst(0.18, 900, 0.8, 0.16)
  }

  /** 缓冲鼓反弹：饱满橡皮低频 */
  playBumper(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(185, t)
    o.frequency.exponentialRampToValueAtTime(92, t + 0.09)
    g.gain.setValueAtTime(0.2, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.12)
  }

  /** 墙壁轻碰 */
  playWall(): void {
    this.noiseBurst(0.02, 700, 2.5, 0.03)
  }

  /** 落入底槽（金杯返球有亮丽琶音） */
  playPocket(jackpot: boolean): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    if (jackpot) {
      ;[523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = "triangle"
        o.frequency.setValueAtTime(hz, t + i * 0.055)
        g.gain.setValueAtTime(0.14, t + i * 0.055)
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.34)
        o.connect(g).connect(ctx.destination)
        o.start(t + i * 0.055)
        o.stop(t + i * 0.055 + 0.36)
      })
    } else {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(220, t)
      o.frequency.exponentialRampToValueAtTime(150, t + 0.12)
      g.gain.setValueAtTime(0.13, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.16)
    }
  }

  /** 结算消除钉子的轻巧连爆声 */
  playPop(index: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = 420 + Math.min(20, index) * 35
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(hz, t)
    o.frequency.exponentialRampToValueAtTime(hz * 1.35, t + 0.04)
    g.gain.setValueAtTime(0.055, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.06)
  }

  /** 清台欢庆和弦 */
  playStageClear(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[392.0, 493.88, 587.33, 783.99, 987.77].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.07)
      g.gain.setValueAtTime(0.14, t + i * 0.07)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.55)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.07)
      o.stop(t + i * 0.07 + 0.58)
    })
  }

  /** 选中遗物 / 按钮机械轻响 */
  playSelect(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(520, t)
    o.frequency.exponentialRampToValueAtTime(360, t + 0.05)
    g.gain.setValueAtTime(0.1, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.07)
  }

  /** 滤波噪声脉冲 */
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

export const brassAudio = new BrassDropAudio()
