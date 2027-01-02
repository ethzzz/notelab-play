// 《赤线突击》程序化拟真 FPS 枪械与战术音效（Web Audio 合成，零外链依赖）
// 涵盖步枪击发、破门霰弹重轰+拉栓、磁轨狙充能音爆、金属爆头 CRACK-DING、换弹插匣、滑铲与子弹时间低通！

class RedlineAudio {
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
      if (this.ctx.state === "suspended") void this.ctx.resume()
      if (!this.noiseBuf && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.45)
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
        const data = buf.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
        this.noiseBuf = buf
      }
    } catch {
      /* 忽略音频受限环境 */
    }
  }

  setMuted(m: boolean): void {
    this.muted = m
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state === "suspended") return null
    return this.ctx
  }

  /** MK-4 步枪：高频干脆膛爆 + 金属枪机回弹 */
  playRifle(slowMo = false): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const rate = slowMo ? 0.68 : 1.0

    // 低频膛压冲击
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(195 * rate, t)
    o.frequency.exponentialRampToValueAtTime(48 * rate, t + 0.085)
    g.gain.setValueAtTime(0.24, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.1)

    // 脆裂枪声噪点
    this.noiseBurst(0.085, 1900 * rate, 0.9, 0.22)
    this.noiseBurst(0.032, 4200 * rate, 1.8, 0.1)
  }

  /** BREACH-12 破门霰弹：重低音轰鸣 + 0.24s 后清脆泵动拉栓咔嚓 */
  playShotgun(slowMo = false): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const rate = slowMo ? 0.68 : 1.0

    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(128 * rate, t)
    o.frequency.exponentialRampToValueAtTime(30 * rate, t + 0.22)
    const lp = ctx.createBiquadFilter()
    lp.type = "lowpass"
    lp.frequency.setValueAtTime(520 * rate, t)
    g.gain.setValueAtTime(0.34, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
    o.connect(lp).connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.26)

    this.noiseBurst(0.2, 850 * rate, 0.65, 0.3)

    // 泵动拉栓“咔-嚓”
    setTimeout(() => {
      this.noiseBurst(0.035, 2800, 3.2, 0.085)
    }, slowMo ? 310 : 210)
    setTimeout(() => {
      this.noiseBurst(0.04, 3400, 3.6, 0.095)
    }, slowMo ? 420 : 290)
  }

  /** RAIL-7 磁轨狙击：尖锐电磁释放 + 低频音爆 */
  playRailgun(slowMo = false): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const rate = slowMo ? 0.72 : 1.0

    const o1 = ctx.createOscillator()
    const g1 = ctx.createGain()
    o1.type = "sawtooth"
    o1.frequency.setValueAtTime(1250 * rate, t)
    o1.frequency.exponentialRampToValueAtTime(140 * rate, t + 0.26)
    g1.gain.setValueAtTime(0.16, t)
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
    o1.connect(g1).connect(ctx.destination)
    o1.start(t)
    o1.stop(t + 0.3)

    const sub = ctx.createOscillator()
    const g2 = ctx.createGain()
    sub.type = "sine"
    sub.frequency.setValueAtTime(145 * rate, t)
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.32)
    g2.gain.setValueAtTime(0.32, t)
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.34)
    sub.connect(g2).connect(ctx.destination)
    sub.start(t)
    sub.stop(t + 0.35)

    this.noiseBurst(0.16, 2600 * rate, 1.1, 0.22)
  }

  /** 身体命中：短促战术确认嘀声 */
  playHit(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(1650, t)
    o.frequency.exponentialRampToValueAtTime(980, t + 0.036)
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.042)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.046)
  }

  /** 爆头命中：极度解压的头盔碎裂 CRACK + 清脆金属 DING! */
  playHeadshot(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    this.noiseBurst(0.045, 4200, 1.6, 0.22)
    ;[1567.98, 2349.32].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "sine"
      o.frequency.setValueAtTime(hz, t + i * 0.02)
      g.gain.setValueAtTime(0.18, t + i * 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.02 + 0.22)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.02)
      o.stop(t + i * 0.02 + 0.24)
    })
  }

  /** 击杀爆裂低沉确认 */
  playKill(combo: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const base = 392 + Math.min(8, combo) * 48
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(base, t)
    o.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.11)
    g.gain.setValueAtTime(0.15, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.2)
  }

  /** 换弹：卸匣 + 插匣 + 塞霰弹 + 拉枪机/拉栓拟真机械音效 */
  playReloadStart(): void {
    this.noiseBurst(0.045, 2200, 3.0, 0.09)
  }

  playMagOut(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(420, t)
    o.frequency.exponentialRampToValueAtTime(190, t + 0.075)
    g.gain.setValueAtTime(0.11, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.09)
    this.noiseBurst(0.06, 1900, 2.6, 0.1)
  }

  playMagIn(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "triangle"
    o.frequency.setValueAtTime(210, t)
    o.frequency.exponentialRampToValueAtTime(520, t + 0.055)
    g.gain.setValueAtTime(0.16, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.075)
    this.noiseBurst(0.045, 2600, 3.2, 0.13)
  }

  playShellInsert(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(640, t)
    o.frequency.exponentialRampToValueAtTime(290, t + 0.048)
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.06)
    this.noiseBurst(0.032, 3100, 3.8, 0.085)
  }

  playBoltRack(): void {
    this.noiseBurst(0.04, 2900, 3.4, 0.11)
    setTimeout(() => {
      this.noiseBurst(0.045, 3600, 3.8, 0.12)
    }, 95)
  }

  playReloadDone(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[520, 780].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.055)
      g.gain.setValueAtTime(0.11, t + i * 0.055)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.07)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.055)
      o.stop(t + i * 0.055 + 0.08)
    })
  }

  /** 切枪轻响 */
  playSwap(): void {
    this.noiseBurst(0.04, 1700, 2.4, 0.075)
  }

  /** 战术滑铲 / 冲刺疾风 */
  playDash(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(240, t)
    o.frequency.exponentialRampToValueAtTime(95, t + 0.16)
    g.gain.setValueAtTime(0.14, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.2)
    this.noiseBurst(0.14, 1300, 0.9, 0.14)
  }

  /** 子弹时间低频下潜 */
  playFocus(enter: boolean): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(enter ? 220 : 88, t)
    o.frequency.exponentialRampToValueAtTime(enter ? 58 : 260, t + 0.34)
    g.gain.setValueAtTime(0.24, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.38)
  }

  /** 受击沉闷震响 */
  playHurt(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(110, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16)
    const lp = ctx.createBiquadFilter()
    lp.type = "lowpass"
    lp.frequency.setValueAtTime(340, t)
    g.gain.setValueAtTime(0.22, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
    o.connect(lp).connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.2)
  }

  /** 波次清剿 / 胜利战术和弦 */
  playWaveClear(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[440, 554.37, 659.25, 880].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.065)
      g.gain.setValueAtTime(0.12, t + i * 0.065)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.42)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.065)
      o.stop(t + i * 0.065 + 0.45)
    })
  }

  /** 爆破油桶重低音轰鸣 */
  playExplosion(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const sub = ctx.createOscillator()
    const g = ctx.createGain()
    sub.type = "sawtooth"
    sub.frequency.setValueAtTime(115, t)
    sub.frequency.exponentialRampToValueAtTime(24, t + 0.46)
    const lp = ctx.createBiquadFilter()
    lp.type = "lowpass"
    lp.frequency.setValueAtTime(420, t)
    lp.frequency.exponentialRampToValueAtTime(80, t + 0.44)
    g.gain.setValueAtTime(0.4, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48)
    sub.connect(lp).connect(g).connect(ctx.destination)
    sub.start(t)
    sub.stop(t + 0.5)
    this.noiseBurst(0.36, 620, 0.55, 0.34)
    this.noiseBurst(0.18, 1900, 1.0, 0.16)
  }

  /** 弹射跳板气动升空 */
  playJumpPad(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(190, t)
    o.frequency.exponentialRampToValueAtTime(680, t + 0.22)
    g.gain.setValueAtTime(0.18, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.26)
    this.noiseBurst(0.14, 1800, 1.4, 0.09)
  }

  /** 战地补给拾取清脆提示 */
  playPickup(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    ;[659.25, 987.77].forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "sine"
      o.frequency.setValueAtTime(hz, t + i * 0.05)
      g.gain.setValueAtTime(0.12, t + i * 0.05)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.18)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.05)
      o.stop(t + i * 0.05 + 0.2)
    })
  }

  /** 连杀播报递增战术铜鸣（双杀 / 三连破 / 四杀 / 主宰） */
  playStreak(tier: number): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const chord = tier >= 5
      ? [523.25, 659.25, 783.99, 1046.5]
      : tier === 4
        ? [493.88, 659.25, 987.77]
        : tier === 3
          ? [440.0, 659.25, 880.0]
          : [392.0, 587.33]
    chord.forEach((hz, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = "triangle"
      o.frequency.setValueAtTime(hz, t + i * 0.045)
      g.gain.setValueAtTime(0.13, t + i * 0.045)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.34)
      o.connect(g).connect(ctx.destination)
      o.start(t + i * 0.045)
      o.stop(t + i * 0.045 + 0.36)
    })
  }

  /** 黄铜弹壳落地叮当轻响 */
  playShellClink(): void {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const hz = 3400 + Math.random() * 900
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = "sine"
    o.frequency.setValueAtTime(hz, t)
    g.gain.setValueAtTime(0.032, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + 0.045)
  }

  /** 战术步伐轻踏与落地缓冲 */
  playFootstep(heavy = false): void {
    this.noiseBurst(heavy ? 0.07 : 0.032, heavy ? 280 : 420, 1.5, heavy ? 0.11 : 0.04)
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

export const redlineAudio = new RedlineAudio()
