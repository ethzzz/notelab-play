// 《星棋弈阵》Web Audio API 实时合成音效（零外部音频文件）
// 纪律：exponentialRampToValueAtTime 目标值必须 > 0，全程 try/catch 防静默报错。

const MUTE_KEY = "tactics-muted"
const MIN_GAIN = 0.0001

let ctx: AudioContext | null = null
let mutedCache: boolean | null = null
let lastHitAt = 0

function getCtx(): AudioContext | null {
  if (typeof window === "undefined" || isTacticsMuted()) return null
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    try { ctx = new AudioCtx() } catch { return null }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {})
  return ctx
}

export function isTacticsMuted(): boolean {
  if (mutedCache !== null) return mutedCache
  try {
    mutedCache = typeof window !== "undefined" && window.localStorage.getItem(MUTE_KEY) === "1"
  } catch {
    mutedCache = false
  }
  return mutedCache
}

export function setTacticsMuted(m: boolean): void {
  mutedCache = m
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(MUTE_KEY, m ? "1" : "0")
  } catch { /* ignore */ }
}

function tone(freq: number, endFreq: number, dur: number, vol: number, type: OscillatorType = "triangle", delay = 0): void {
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
  } catch { /* ignore */ }
}

export function sfxBuy(): void { tone(420, 620, 0.08, 0.07, "triangle"); tone(620, 780, 0.09, 0.05, "sine", 0.04) }
export function sfxSell(): void { tone(580, 360, 0.1, 0.06, "triangle") }
export function sfxPlace(): void { tone(260, 380, 0.07, 0.065, "sine") }
export function sfxRoll(): void { tone(360, 540, 0.06, 0.04, "triangle"); tone(460, 680, 0.06, 0.035, "triangle", 0.05) }
export function sfxLevelUp(): void {
  tone(440, 440, 0.09, 0.07, "triangle", 0)
  tone(554, 554, 0.09, 0.07, "triangle", 0.08)
  tone(659, 880, 0.18, 0.08, "sine", 0.16)
}
export function sfxMerge(): void {
  tone(523, 523, 0.1, 0.08, "triangle", 0)
  tone(659, 659, 0.1, 0.08, "triangle", 0.07)
  tone(784, 1046, 0.24, 0.09, "sine", 0.14)
}
export function sfxStartBattle(): void { tone(293, 392, 0.15, 0.075, "sawtooth"); tone(392, 523, 0.2, 0.07, "triangle", 0.12) }
export function sfxHit(): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now()
  if (now - lastHitAt < 75) return
  lastHitAt = now
  tone(220, 95, 0.055, 0.035, "triangle")
}
export function sfxCast(): void { tone(480, 880, 0.14, 0.06, "sine"); tone(320, 640, 0.18, 0.04, "triangle", 0.04) }
export function sfxHeal(): void { tone(560, 740, 0.12, 0.045, "sine") }
export function sfxRelic(): void {
  tone(587, 587, 0.11, 0.07, "triangle", 0)
  tone(784, 784, 0.12, 0.075, "triangle", 0.1)
  tone(1046, 1175, 0.26, 0.08, "sine", 0.2)
}
export function sfxRoundWin(): void {
  tone(523, 523, 0.11, 0.07, "triangle", 0)
  tone(659, 659, 0.11, 0.07, "triangle", 0.1)
  tone(784, 988, 0.24, 0.08, "sine", 0.2)
}
export function sfxRoundLose(): void {
  tone(280, 210, 0.2, 0.07, "sawtooth", 0)
  tone(200, 130, 0.3, 0.075, "triangle", 0.16)
}
