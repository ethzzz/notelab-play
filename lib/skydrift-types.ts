// 《星海巡航》核心类型、飞艇涂装、武器系统、天色主题与调优常量

export const GAME_CODE = "skydrift"

export type CraftId = "zephyr" | "solaris" | "astral"
export type WeaponId = "pulse" | "spread" | "rail"
export type GamePhase = "menu" | "playing" | "paused" | "gameover"

export interface WeaponSpec {
  id: WeaponId
  name: string
  short: string
  color: string
  desc: string
}

export const WEAPON_ORDER: WeaponId[] = ["pulse", "spread", "rail"]

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  pulse: {
    id: "pulse",
    name: "双联脉冲",
    short: "脉冲",
    color: "#38bdf8",
    desc: "高频线性等离子连射，集火单体与稳定清线兼顾",
  },
  spread: {
    id: "spread",
    name: "扇形散弹",
    short: "散弹",
    color: "#fbbf24",
    desc: "大角度多弹道扫射，横扫敌机编队与密集浮标",
  },
  rail: {
    id: "rail",
    name: "追踪光束",
    short: "追踪",
    color: "#c084fc",
    desc: "高速穿甲制导光矛，自动锁定近距敌机与 BOSS 核心",
  },
}

export interface CraftSpec {
  id: CraftId
  name: string
  tag: string
  desc: string
  bodyColor: string
  accentColor: string
  canopyColor: string
  glowColor: string
  /** 初始主武器 */
  startWeapon: WeaponId
  /** 转向灵敏度倍率 */
  handling: number
  /** 超能/EMP 充能倍率 */
  boostRate: number
  /** 初始最大护盾 */
  maxShield: number
}

export const CRAFT_ORDER: CraftId[] = ["zephyr", "solaris", "astral"]

export const CRAFT_SPECS: Record<CraftId, CraftSpec> = {
  zephyr: {
    id: "zephyr",
    name: "苍穹号",
    tag: "均衡 · 脉冲",
    desc: "珍珠白流线机身，4 点护盾搭配双联脉冲，稳健全能",
    bodyColor: "#eef4fb",
    accentColor: "#0ea5e9",
    canopyColor: "#1d4ed8",
    glowColor: "#38bdf8",
    startWeapon: "pulse",
    handling: 1.0,
    boostRate: 1.0,
    maxShield: 4,
  },
  solaris: {
    id: "solaris",
    name: "炽阳号",
    tag: "火力 · 散弹",
    desc: "曜金钛合金涂装，扇形散弹配高速超能充能，爆破感十足",
    bodyColor: "#f5e6c8",
    accentColor: "#f97316",
    canopyColor: "#9a3412",
    glowColor: "#fbbf24",
    startWeapon: "spread",
    handling: 0.96,
    boostRate: 1.28,
    maxShield: 3,
  },
  astral: {
    id: "astral",
    name: "幻紫号",
    tag: "灵巧 · 追踪",
    desc: "星曜紫幻彩翼艇，极速横向闪避搭配制导穿甲光束",
    bodyColor: "#ddd6fe",
    accentColor: "#a855f7",
    canopyColor: "#312e81",
    glowColor: "#22d3ee",
    startWeapon: "rail",
    handling: 1.22,
    boostRate: 1.1,
    maxShield: 3,
  },
}

export interface SkyBiome {
  name: string
  bossName: string
  bossHull: string
  bossAccent: string
  bossGlow: string
  zenith: string
  horizon: string
  sunColor: string
  fogColor: string
  cloudTop: string
  cloudBot: string
  cloudRim: string
  ambientColor: string
  keyLightColor: string
}

/** 三大电影级空战空域与对应守关战舰 BOSS */
export const SKY_BIOMES: SkyBiome[] = [
  {
    name: "晨曦金海",
    bossName: "铁翼巡洋舰 · 苍穹刃",
    bossHull: "#334155",
    bossAccent: "#f43f5e",
    bossGlow: "#fb7185",
    zenith: "#2563a6",
    horizon: "#f8c9a8",
    sunColor: "#fff4d6",
    fogColor: "#ecc6b4",
    cloudTop: "#fff4ec",
    cloudBot: "#93a5c4",
    cloudRim: "#ffd8a8",
    ambientColor: "#dbeafe",
    keyLightColor: "#ffe4c4",
  },
  {
    name: "碧空流云",
    bossName: "烈焰空母 · 烬穹号",
    bossHull: "#475569",
    bossAccent: "#f97316",
    bossGlow: "#fbbf24",
    zenith: "#0c4a8a",
    horizon: "#a6e3f8",
    sunColor: "#fffff0",
    fogColor: "#b9e6f7",
    cloudTop: "#ffffff",
    cloudBot: "#7da8c9",
    cloudRim: "#d9f4ff",
    ambientColor: "#e0f2fe",
    keyLightColor: "#fffbeb",
  },
  {
    name: "紫霞暮光",
    bossName: "星渊旗舰 · 曜冕号",
    bossHull: "#1e1b4b",
    bossAccent: "#c084fc",
    bossGlow: "#22d3ee",
    zenith: "#1c1b47",
    horizon: "#e288a8",
    sunColor: "#ffd0b8",
    fogColor: "#9c6b94",
    cloudTop: "#f4b9cd",
    cloudBot: "#3b3260",
    cloudRim: "#ffb3c6",
    ambientColor: "#c7d2fe",
    keyLightColor: "#fda4af",
  },
]

export interface SkySnapshot {
  phase: GamePhase
  craftId: CraftId
  biomeName: string
  stage: number
  score: number
  distance: number // 米
  speedKmh: number
  combo: number
  bestCombo: number
  rings: number
  kills: number
  bosses: number
  shield: number
  maxShield: number
  weapon: WeaponId
  weaponLevel: number // 1..4
  overdrive: number // 0..100（每 50 可释放一次 EMP 清屏星爆，最多储存 2 次）
  empActive: boolean
  waveProgress: number // 0..1 当前空域距 BOSS 出现进度
  bossActive: boolean
  bossWarning: boolean
  bossName: string
  bossHp: number
  bossMaxHp: number
  bossPhase: number // 1 或 2
}

export interface SkyFinishSummary {
  craftId: CraftId
  score: number
  distance: number
  stage: number
  bestCombo: number
  rings: number
  kills: number
  bosses: number
}

/** 航道可飞行包络范围（世界坐标单位） */
export const FLIGHT_BOUNDS = {
  halfW: 11.5,
  minY: 2.2,
  maxY: 11.0,
}

/** EMP 清屏大招单次消耗（满 100 可连储 2 发） */
export const EMP_COST = 50
