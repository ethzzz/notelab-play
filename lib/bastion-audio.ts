// 《星港防线》Web Audio API 实时合成音效（零外部音频文件）
// 纪律：exponentialRampToValueAtTime 目标值必须 > 0（使用 MIN_GAIN），全程 try/catch 防静默崩溃。

const MUTE_KEY = "bastion-muted"
const MIN_GAIN = 0.0001

let ctx: AudioContext | null = null
let mutedCache: boolean | null = null
let lastShootAt = 0
let lastKillAt = 0

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null
  if (isBastionMuted()) return null
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    try {
      ctx = new AudioCtx()
    } catch {
      return null
    }
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {})
  }
  return ctx
}

export function isBastionMuted(): boolean {
  if (mutedCache !== null) return mutedCache
  try {
    mutedCache = typeof window !== "undefined" && window.localStorage.getItem(MUTE_KEY) === "1"
  } catch {
    mutedCache = false
  }
  return mutedCache
}

export function setBastionMuted(m: boolean): void {
  mutedCache = m
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(MUTE_KEY, m ? "1" : "0")
  } catch {
    /* ignore */
  }
}

function tone(
  freq: number,
  endFreq: number,
  dur: number,
  vol: number,
  type: OscillatorType = "sine",
  delay = 0,
): void {
  const c = getCtx()
  if (!c) return
  try {
    const t0 = c.currentTime + delay
    const t1 = t0 + Math.max(0.02, dur)
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(40, freq), t0)
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t1)
    gain.gain.setValueAtTime(MIN_GAIN, t0)
    gain.gain.linearRampToValueAtTime(Math.max(MIN_GAIN, vol), t0 + 0.01)
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, t1)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t0)
    osc.stop(t1 + 0.02)
  } catch {
    /* ignore */
  }
}

export function sfxBuild(): void {
  tone(320, 520, 0.09, 0.08, "triangle")
  tone(520, 740, 0.11, 0.06, "sine", 0.05)
}

export function sfxUpgrade(): void {
  tone(440, 560, 0.09, 0.07, "triangle")
  tone(660, 880, 0.12, 0.07, "triangle", 0.07)
  tone(880, 1120, 0.16, 0.06, "sine", 0.14)
}

export function sfxSell(): void {
  tone(640, 420, 0.09, 0.07, "triangle")
  tone(420, 300, 0.12, 0.05, "sine", 0.06)
}

export function sfxShoot(kind: "pulse" | "frost" | "cannon" | "rail"): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now()
  if (now - lastShootAt < 55) return // 节流防多塔齐射爆音
  lastShootAt = now
  if (kind === "pulse") tone(760, 320, 0.06, 0.032, "square")
  else if (kind === "frost") tone(540, 260, 0.14, 0.035, "sine")
  else if (kind === "cannon") tone(190, 68, 0.16, 0.06, "sawtooth")
  else tone(1080, 220, 0.19, 0.055, "sawtooth")
}

export function sfxKill(): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now()
  if (now - lastKillAt < 65) return
  lastKillAt = now
  tone(280, 110, 0.09, 0.04, "triangle")
}

export function sfxHurt(): void {
  tone(160, 72, 0.22, 0.1, "sawtooth")
}

export function sfxWave(): void {
  tone(392, 392, 0.12, 0.06, "triangle")
  tone(523, 523, 0.18, 0.065, "triangle", 0.1)
}

export function sfxWin(): void {
  tone(523, 523, 0.14, 0.07, "triangle", 0)
  tone(659, 659, 0.14, 0.07, "triangle", 0.11)
  tone(784, 784, 0.16, 0.075, "triangle", 0.22)
  tone(1046, 1046, 0.34, 0.08, "sine", 0.34)
}

export function sfxLose(): void {
  tone(330, 260, 0.2, 0.07, "sawtooth", 0)
  tone(246, 175, 0.28, 0.075, "sawtooth", 0.18)
  tone(164, 110, 0.42, 0.07, "triangle", 0.38)
}
