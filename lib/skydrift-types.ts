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
    desc: "钛银隐身流线机身，4 点护盾搭配双联脉冲，稳健全能",
    bodyColor: "#788aa1",
    accentColor: "#0ea5e9",
    canopyColor: "#0284c7",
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
    desc: "黑金钛甲涂装，扇形散弹配高速超能充能，爆破感十足",
    bodyColor: "#334155",
    accentColor: "#f97316",
    canopyColor: "#c2410c",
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
    desc: "暗紫星曜陶瓷翼艇，极速横向闪避搭配制导穿甲光束",
    bodyColor: "#3b2f63",
    accentColor: "#a855f7",
    canopyColor: "#4338ca",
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

/** 三大未来科技感空域与对应守关战舰 BOSS */
export const SKY_BIOMES: SkyBiome[] = [
  {
    name: "星轨夜航",
    bossName: "铁翼巡洋舰 · 苍穹刃",
    bossHull: "#1e293b",
    bossAccent: "#f43f5e",
    bossGlow: "#fb7185",
    zenith: "#050b1a",
    horizon: "#0d3857",
    sunColor: "#7dd3fc",
    fogColor: "#0a1c33",
    cloudTop: "#133252",
    cloudBot: "#050d1c",
    cloudRim: "#38bdf8",
    ambientColor: "#6495c4",
    keyLightColor: "#bae6fd",
  },
  {
    name: "量子霓城",
    bossName: "烈焰空母 · 烬穹号",
    bossHull: "#1f1635",
    bossAccent: "#d946ef",
    bossGlow: "#22d3ee",
    zenith: "#0b051c",
    horizon: "#3b145c",
    sunColor: "#e879f9",
    fogColor: "#1b0d33",
    cloudTop: "#281445",
    cloudBot: "#090414",
    cloudRim: "#c084fc",
    ambientColor: "#9484d9",
    keyLightColor: "#f5d0fe",
  },
  {
    name: "苍穹裂隙",
    bossName: "星渊旗舰 · 曜冕号",
    bossHull: "#1a222f",
    bossAccent: "#f97316",
    bossGlow: "#fbbf24",
    zenith: "#090d16",
    horizon: "#4d2318",
    sunColor: "#fdba74",
    fogColor: "#1e1318",
    cloudTop: "#2e1f24",
    cloudBot: "#090c14",
    cloudRim: "#f59e0b",
    ambientColor: "#a08e84",
    keyLightColor: "#fed7aa",
  },
]

export interface SkySnapshot {
  phase: GamePhase
  craftId: CraftId
  biomeName: string
  stageTitle: string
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
  sectorBanner: string // 新关卡开场横幅文案（为空时不显示）
  toast: string // 拾取/破甲/穿环实时短提示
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
  startStage?: number
  clearedStages?: number[]
  bestCombo: number
  rings: number
  kills: number
  bosses: number
  grazes?: number
  crits?: number
}

/** 航道可飞行包络范围（世界坐标单位） */
export const FLIGHT_BOUNDS = {
  halfW: 11.5,
  minY: 2.2,
  maxY: 11.0,
}

/** EMP 清屏大招单次消耗（满 100 可连储 2 发） */
export const EMP_COST = 50
