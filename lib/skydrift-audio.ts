// 《星海巡航》Web Audio API 实时合成音效（零外部音频文件）
// 红线：exponentialRampToValueAtTime 目标值必须 > 0，全程 try/catch。

const MUTE_KEY = "skydrift-muted"
const MIN_GAIN = 0.0001

let ctx: AudioContext | null = null
let noiseBuf: AudioBuffer | null = null
let mutedCache: boolean | null = null
let lastLaserAt = 0
let lastHitAt = 0
let lastLockAt = 0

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

function getNoiseBuffer(c: AudioContext): AudioBuffer | null {
  if (noiseBuf) return noiseBuf
  try {
    const len = Math.floor(c.sampleRate * 0.65)
    const buf = c.createBuffer(1, len, c.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    noiseBuf = buf
    return buf
  } catch {
    return null
  }
}

/** 滤波噪声爆发：为爆炸/激光/破甲提供真实电影级物理质感（脱离 8-bit 电子嘟声） */
function noiseBurst(
  dur: number,
  fStart: number,
  fEnd: number,
  vol: number,
  filterType: BiquadFilterType = "lowpass",
  delay = 0,
): void {
  const c = getCtx()
  if (!c) return
  const buf = getNoiseBuffer(c)
  if (!buf) return
  try {
    const t0 = c.currentTime + delay
    const t1 = t0 + Math.max(0.025, dur)
    const src = c.createBufferSource()
    src.buffer = buf
    const filter = c.createBiquadFilter()
    filter.type = filterType
    filter.Q.setValueAtTime(filterType === "bandpass" ? 2.2 : 1.0, t0)
    filter.frequency.setValueAtTime(Math.max(40, fStart), t0)
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t1)
    const gain = c.createGain()
    gain.gain.setValueAtTime(MIN_GAIN, t0)
    gain.gain.linearRampToValueAtTime(Math.max(MIN_GAIN, vol), t0 + 0.008)
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, t1)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(c.destination)
    src.start(t0)
    src.stop(t1 + 0.02)
  } catch { /* ignore */ }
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

/** 自动射击主炮（带瞬态噪声起振与节流，告别廉价电子音） */
export function sfxLaser(weapon: "pulse" | "spread" | "rail"): void {
  const now = performance.now()
  if (now - lastLaserAt < 85) return
  lastLaserAt = now
  if (weapon === "pulse") {
    tone(760, 210, 0.068, 0.024, "triangle", 0)
    noiseBurst(0.032, 3400, 900, 0.015, "highpass", 0)
  } else if (weapon === "spread") {
    tone(520, 140, 0.085, 0.028, "sawtooth", 0)
    noiseBurst(0.065, 2100, 320, 0.032, "bandpass", 0)
  } else {
    tone(1180, 360, 0.095, 0.024, "sine", 0)
    noiseBurst(0.04, 4800, 1600, 0.014, "highpass", 0)
  }
}

/** 命中敌机或 BOSS 装甲（清脆金属爆裂反馈） */
export function sfxEnemyHit(): void {
  const now = performance.now()
  if (now - lastHitAt < 60) return
  lastHitAt = now
  tone(310, 120, 0.04, 0.02, "square", 0)
  noiseBurst(0.028, 2800, 1100, 0.016, "bandpass", 0)
}

/** 击毁敌机（低通爆破轰鸣 + 金属撕裂声） */
export function sfxEnemyExplode(heavy = false): void {
  if (heavy) {
    noiseBurst(0.46, 1200, 95, 0.14, "lowpass", 0)
    noiseBurst(0.18, 3200, 620, 0.06, "bandpass", 0.01)
    tone(155, 38, 0.34, 0.09, "sawtooth", 0)
  } else {
    noiseBurst(0.24, 1500, 140, 0.09, "lowpass", 0)
    tone(240, 62, 0.16, 0.055, "sawtooth", 0)
  }
}

/** BOSS 来袭警报 */
export function sfxBossWarning(): void {
  tone(520, 260, 0.24, 0.075, "sawtooth", 0)
  tone(520, 260, 0.24, 0.075, "sawtooth", 0.34)
  tone(660, 220, 0.32, 0.08, "sawtooth", 0.68)
}

/** BOSS 战舰爆炸胜利音（双段深层震荡爆鸣 + 凯旋和弦） */
export function sfxBossExplode(): void {
  noiseBurst(0.62, 1100, 68, 0.19, "lowpass", 0)
  noiseBurst(0.54, 1800, 90, 0.14, "lowpass", 0.18)
  tone(140, 32, 0.6, 0.13, "sawtooth", 0)
  tone(330, 660, 0.24, 0.075, "triangle", 0.44)
  tone(494, 988, 0.38, 0.085, "sine", 0.58)
}

/** 拾取火力/武器/护盾补给 */
export function sfxPowerup(): void {
  tone(523, 784, 0.1, 0.065, "triangle", 0)
  tone(784, 1175, 0.14, 0.065, "sine", 0.06)
  tone(1046, 1568, 0.18, 0.055, "sine", 0.12)
}

/** 释放 EMP 清屏星爆大招 */
export function sfxEmpBomb(): void {
  tone(110, 960, 0.2, 0.1, "sawtooth", 0)
  noiseBurst(0.56, 2600, 82, 0.16, "lowpass", 0.1)
  tone(880, 62, 0.58, 0.11, "triangle", 0.12)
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
  noiseBurst(0.035, 5200, 2600, 0.015, "highpass", 0)
}

/** 锁定新目标轻脆嘀声 */
export function sfxLockOn(): void {
  const now = performance.now()
  if (now - lastLockAt < 210) return
  lastLockAt = now
  tone(1760, 2240, 0.032, 0.012, "sine", 0)
}

let lastCritAt = 0

/** BOSS 核心暴击清脆金属蜂鸣 */
export function sfxCritHit(): void {
  const now = performance.now()
  if (now - lastCritAt < 110) return
  lastCritAt = now
  tone(920, 1480, 0.055, 0.026, "triangle", 0)
  noiseBurst(0.025, 4200, 1800, 0.016, "highpass", 0)
}

/** 机库切换战区航母中继嘀声（区分战机切换） */
export function sfxSectorSwitch(): void {
  tone(420, 560, 0.05, 0.026, "sine", 0)
  noiseBurst(0.022, 2200, 900, 0.01, "bandpass", 0)
}

/** 开启星轨氮气冲刺 */
export function sfxBoost(): void {
  sfxEmpBomb()
}

/** 霸体撞碎障碍 */
export function sfxSmash(): void {
  noiseBurst(0.24, 1600, 180, 0.1, "lowpass", 0)
  tone(260, 95, 0.16, 0.07, "sawtooth", 0)
}

/** 护盾受击 */
export function sfxCrash(): void {
  noiseBurst(0.32, 950, 90, 0.14, "lowpass", 0)
  tone(185, 54, 0.32, 0.11, "sawtooth", 0)
  tone(120, 44, 0.38, 0.09, "triangle", 0.05)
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
