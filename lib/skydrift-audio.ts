// 《星海巡航》Web Audio API 实时合成音效（零外部音频文件）
// 红线：exponentialRampToValueAtTime 目标值必须 > 0，全程 try/catch。

const MUTE_KEY = "skydrift-muted"
const MIN_GAIN = 0.0001

let ctx: AudioContext | null = null
let mutedCache: boolean | null = null
let lastLaserAt = 0
let lastHitAt = 0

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
    gain.gain.linearRampToValueAtTime(Math.max(MIN_GAIN, vol), t0 + 0.012)
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, t1)
    osc.connect(gain)
    gain.connect(c.destination)
    osc.start(t0)
    osc.stop(t1 + 0.02)
  } catch { /* ignore */ }
}

/** 自动射击主炮（带节流避免高频刺耳） */
export function sfxLaser(weapon: "pulse" | "spread" | "rail"): void {
  const now = performance.now()
  if (now - lastLaserAt < 85) return
  lastLaserAt = now
  if (weapon === "pulse") {
    tone(780, 260, 0.065, 0.024, "triangle", 0)
  } else if (weapon === "spread") {
    tone(560, 210, 0.075, 0.026, "sawtooth", 0)
  } else {
    tone(1120, 420, 0.09, 0.024, "sine", 0)
  }
}

/** 命中敌机或 BOSS 装甲（清脆金属反馈） */
export function sfxEnemyHit(): void {
  const now = performance.now()
  if (now - lastHitAt < 60) return
  lastHitAt = now
  tone(320, 140, 0.045, 0.022, "square", 0)
}

/** 击毁敌机 */
export function sfxEnemyExplode(heavy = false): void {
  if (heavy) {
    tone(190, 52, 0.26, 0.085, "sawtooth", 0)
    tone(360, 95, 0.18, 0.055, "triangle", 0.03)
  } else {
    tone(280, 75, 0.14, 0.06, "sawtooth", 0)
    tone(520, 160, 0.09, 0.035, "triangle", 0.02)
  }
}

/** BOSS 来袭警报 */
export function sfxBossWarning(): void {
  tone(520, 260, 0.24, 0.075, "sawtooth", 0)
  tone(520, 260, 0.24, 0.075, "sawtooth", 0.34)
  tone(660, 220, 0.32, 0.08, "sawtooth", 0.68)
}

/** BOSS 战舰爆炸胜利音 */
export function sfxBossExplode(): void {
  tone(160, 42, 0.55, 0.12, "sawtooth", 0)
  tone(220, 55, 0.48, 0.1, "sawtooth", 0.14)
  tone(330, 660, 0.24, 0.08, "triangle", 0.42)
  tone(494, 988, 0.36, 0.085, "sine", 0.56)
}

/** 拾取火力/武器/护盾补给 */
export function sfxPowerup(): void {
  tone(523, 784, 0.1, 0.065, "triangle", 0)
  tone(784, 1175, 0.14, 0.065, "sine", 0.06)
  tone(1046, 1568, 0.18, 0.055, "sine", 0.12)
}

/** 释放 EMP 清屏星爆大招 */
export function sfxEmpBomb(): void {
  tone(120, 920, 0.22, 0.11, "sawtooth", 0)
  tone(880, 72, 0.58, 0.12, "triangle", 0.12)
  tone(240, 48, 0.62, 0.1, "sawtooth", 0.16)
}

/** 穿过星环（音高随连击倍率阶梯上升） */
export function sfxRing(combo: number): void {
  const shift = Math.min(7, Math.max(0, combo - 1))
  const semitone = Math.pow(2, shift / 12)
  tone(440 * semitone, 660 * semitone, 0.14, 0.065, "triangle", 0)
  tone(880 * semitone, 1175 * semitone, 0.22, 0.05, "sine", 0.04)
}

/** 拾取星辉光晶 */
export function sfxCrystal(): void {
  tone(784, 1174, 0.1, 0.045, "sine", 0)
  tone(1046, 1568, 0.14, 0.032, "triangle", 0.03)
}

/** 擦弹微音 */
export function sfxGraze(): void {
  tone(1320, 1760, 0.045, 0.02, "sine", 0)
}

/** 开启星轨氮气冲刺 */
export function sfxBoost(): void {
  sfxEmpBomb()
}

/** 霸体撞碎障碍 */
export function sfxSmash(): void {
  tone(260, 95, 0.16, 0.075, "sawtooth", 0)
  tone(520, 220, 0.12, 0.045, "triangle", 0.02)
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

/** 机库切换战区/战机轻触音效 */
export function sfxUiSelect(): void {
  tone(640, 880, 0.055, 0.032, "triangle", 0)
}

/** 点击出击确认音效 */
export function sfxUiConfirm(): void {
  tone(520, 780, 0.08, 0.045, "sine", 0)
  tone(780, 1040, 0.11, 0.04, "triangle", 0.04)
}

/** EMP 单格充能就绪提示音 */
export function sfxEmpReady(): void {
  tone(660, 990, 0.11, 0.045, "sine", 0)
  tone(990, 1320, 0.16, 0.04, "triangle", 0.06)
}

// ==================== 程序化低负担科幻氛围律动（零外部音频） ====================

let bgmTimer: number | null = null
let bgmStep = 0
let bgmActive = false
let bgmBoss = false

const BGM_BASS_NORMAL = [65.41, 65.41, 77.78, 65.41, 58.27, 58.27, 73.42, 65.41]
const BGM_ARP_NORMAL = [261.63, 311.13, 392.0, 523.25, 392.0, 311.13, 349.23, 293.66]
const BGM_BASS_BOSS = [55.0, 55.0, 61.74, 55.0, 65.41, 61.74, 51.91, 55.0]
const BGM_ARP_BOSS = [220.0, 261.63, 329.63, 415.3, 329.63, 293.66, 261.63, 329.63]

function playBgmTick(): void {
  if (!bgmActive || isSkyMuted()) return
  const step = bgmStep % 8
  const bass = (bgmBoss ? BGM_BASS_BOSS : BGM_BASS_NORMAL)[step]
  const arp = (bgmBoss ? BGM_ARP_BOSS : BGM_ARP_NORMAL)[step]
  // 极轻柔低频脉冲，营造巡航推力感而不盖过主炮与打击音效
  tone(bass, bass * 0.98, bgmBoss ? 0.16 : 0.2, bgmBoss ? 0.026 : 0.02, "triangle", 0)
  if (step % 2 === 0 || bgmBoss) {
    tone(arp, arp, bgmBoss ? 0.11 : 0.15, bgmBoss ? 0.015 : 0.012, "sine", 0.01)
  }
  bgmStep += 1
}

export function startSkyBgm(bossMode = false): void {
  bgmActive = true
  bgmBoss = bossMode
  if (typeof window === "undefined") return
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer)
    bgmTimer = null
  }
  const intervalMs = bossMode ? 195 : 260
  bgmTimer = window.setInterval(playBgmTick, intervalMs)
}

export function setSkyBgmBoss(bossMode: boolean): void {
  if (bgmBoss === bossMode) return
  bgmBoss = bossMode
  if (bgmActive) startSkyBgm(bossMode)
}

export function stopSkyBgm(): void {
  bgmActive = false
  if (typeof window !== "undefined" && bgmTimer !== null) {
    window.clearInterval(bgmTimer)
    bgmTimer = null
  }
}
