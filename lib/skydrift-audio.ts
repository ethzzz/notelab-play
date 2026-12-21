// 《星海巡航》Web Audio API 实时合成音效（零外部音频文件）
// 红线：exponentialRampToValueAtTime 目标值必须 > 0，全程 try/catch。

const MUTE_KEY = "skydrift-muted"
const MIN_GAIN = 0.0001

let ctx: AudioContext | null = null
let mutedCache: boolean | null = null

function getCtx(): AudioContext | null {
  if (typeof window === "undefined" || isSkyMuted()) return null
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    try { ctx = new AudioCtx() } catch { return null }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {})
  return ctx
}

export function isSkyMuted(): boolean {
  if (mutedCache !== null) return mutedCache
  try {
    mutedCache = typeof window !== "undefined" && window.localStorage.getItem(MUTE_KEY) === "1"
  } catch {
    mutedCache = false
  }
  return mutedCache
}

export function setSkyMuted(m: boolean): void {
  mutedCache = m
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(MUTE_KEY, m ? "1" : "0")
  } catch { /* ignore */ }
}

function tone(freq: number, endFreq: number, dur: number, vol: number, type: OscillatorType = "sine", delay = 0): void {
  const c = getCtx()
  if (!c) return
  try {
    const t0 = c.currentTime + delay
    const t1 = t0 + Math.max(0.03, dur)
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(40, freq), t0)
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t1)
    gain.gain.setValueAtTime(MIN_GAIN, t0)
    gain.gain.linearRampToValueAtTime(Math.max(MIN_GAIN, vol), t0 + 0.015)
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, t1)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t0)
    osc.stop(t1 + 0.02)
  } catch { /* ignore */ }
}

/** 穿过星环（音高随连击倍率阶梯上升） */
export function sfxRing(combo: number): void {
  const shift = Math.min(7, Math.max(0, combo - 1))
  const semitone = Math.pow(2, shift / 12)
  tone(440 * semitone, 660 * semitone, 0.14, 0.075, "triangle", 0)
  tone(880 * semitone, 1175 * semitone, 0.24, 0.06, "sine", 0.04)
}

/** 拾取星辉光晶 */
export function sfxCrystal(): void {
  tone(784, 1174, 0.12, 0.055, "sine", 0)
  tone(1046, 1568, 0.16, 0.04, "triangle", 0.03)
}

/** 开启星轨氮气冲刺 */
export function sfxBoost(): void {
  tone(180, 520, 0.28, 0.085, "sawtooth", 0)
  tone(360, 880, 0.34, 0.06, "triangle", 0.05)
}

/** 霸体撞碎障碍 */
export function sfxSmash(): void {
  tone(260, 95, 0.16, 0.08, "sawtooth", 0)
  tone(520, 220, 0.12, 0.05, "triangle", 0.02)
}

/** 护盾受击 */
export function sfxCrash(): void {
  tone(190, 62, 0.3, 0.11, "sawtooth", 0)
  tone(120, 48, 0.36, 0.09, "triangle", 0.05)
}

/** 游戏开始 */
export function sfxLaunch(): void {
  tone(329, 440, 0.16, 0.07, "triangle", 0)
  tone(494, 659, 0.24, 0.07, "sine", 0.08)
}

/** 坠机/结算 */
export function sfxGameOver(): void {
  tone(392, 311, 0.22, 0.075, "triangle", 0)
  tone(293, 220, 0.28, 0.075, "triangle", 0.18)
  tone(196, 130, 0.45, 0.07, "sine", 0.36)
}
