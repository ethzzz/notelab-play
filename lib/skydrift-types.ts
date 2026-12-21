// 《星海巡航》核心类型、飞艇涂装、天色主题与调优常量

export const GAME_CODE = "skydrift"

export type CraftId = "zephyr" | "solaris" | "astral"
export type GamePhase = "menu" | "playing" | "paused" | "gameover"

export interface CraftSpec {
  id: CraftId
  name: string
  tag: string
  desc: string
  bodyColor: string
  accentColor: string
  canopyColor: string
  glowColor: string
  /** 转向灵敏度倍率 */
  handling: number
  /** 氮气充能倍率 */
  boostRate: number
  /** 初始护盾 */
  maxShield: number
}

export const CRAFT_ORDER: CraftId[] = ["zephyr", "solaris", "astral"]

export const CRAFT_SPECS: Record<CraftId, CraftSpec> = {
  zephyr: {
    id: "zephyr",
    name: "苍穹号",
    tag: "均衡",
    desc: "珍珠白流线机身，操控稳定，适合长距离巡航",
    bodyColor: "#eef4fb",
    accentColor: "#0ea5e9",
    canopyColor: "#1d4ed8",
    glowColor: "#38bdf8",
    handling: 1.0,
    boostRate: 1.0,
    maxShield: 3,
  },
  solaris: {
    id: "solaris",
    name: "炽阳号",
    tag: "疾速",
    desc: "曜金钛合金涂装，氮气充能快，极限冲刺感更强",
    bodyColor: "#f5e6c8",
    accentColor: "#f97316",
    canopyColor: "#9a3412",
    glowColor: "#fbbf24",
    handling: 0.96,
    boostRate: 1.28,
    maxShield: 3,
  },
  astral: {
    id: "astral",
    name: "幻紫号",
    tag: "灵巧",
    desc: "星曜紫幻彩翼艇，横向响应极快，穿环连击利器",
    bodyColor: "#ddd6fe",
    accentColor: "#a855f7",
    canopyColor: "#312e81",
    glowColor: "#22d3ee",
    handling: 1.22,
    boostRate: 1.08,
    maxShield: 3,
  },
}

export interface SkyBiome {
  name: string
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

/** 三大电影级天空与云海色系（随航行距离无缝平滑插值过渡） */
export const SKY_BIOMES: SkyBiome[] = [
  {
    name: "晨曦金海",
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
  score: number
  distance: number // 米
  speedKmh: number
  combo: number
  bestCombo: number
  rings: number
  shield: number
  maxShield: number
  boost: number // 0..100
  boosting: boolean
}

export interface SkyFinishSummary {
  craftId: CraftId
  score: number
  distance: number
  bestCombo: number
  rings: number
}

/** 航道可飞行包络范围（世界坐标单位） */
export const FLIGHT_BOUNDS = {
  halfW: 11.5,
  minY: 2.2,
  maxY: 11.0,
}
