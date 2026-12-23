// 《星海巡航》多场景 / 多关卡 / 多敌机 / 多弹幕 / 多 BOSS 声明式配置注册表
// 扩展新关卡、新场景、新敌机、新弹幕或新 BOSS 时，只需在此增删条目并在网格工厂注册对应模型。

export type SceneId = "orbital" | "cyber" | "rift" | "abyss" | "solar"
export type EnemyKind = "interceptor" | "viper" | "gunship" | "weaver" | "bomber" | "lancer"
export type PropKind = "citadel" | "relay" | "monolith" | "crystalSpire" | "solarRing"
export type BulletStyle = "plasma" | "needle" | "ember" | "arc" | "solar"
export type BossArchetype = "cruiser" | "carrier" | "fortress" | "leviathan" | "sovereign"

export interface SceneConfig {
  id: SceneId
  name: string
  short: string
  code: string
  /** 地表/云海着色模式：0=星轨云海微光城簇 1=霓虹云下都会 2=熔岩裂谷 3=渊海雷暴洋面 4=日冕黑曜尘海 */
  terrainMode: number
  zenith: string
  horizon: string
  sunColor: string
  fogColor: string
  fogDensity: number
  cloudTop: string
  cloudBot: string
  cloudRim: string
  accentGlow: string
  ambientMoteColor: string
  enemyHullTint: string
  enemyAccentTint: string
  ambientColor: string
  ambientIntensity: number
  keyLightColor: string
  keyLightIntensity: number
  rimLightColor: string
  rimLightIntensity: number
  starAlpha: number
  planetColor: string
  planetRingColor: string
  planetGlowColor: string
  planetPos: [number, number, number]
  planetRingTilt: number
  bloomStrength: number
  propWeights: Array<{ kind: PropKind; weight: number }>
  bossArchetype: BossArchetype
  bossBulletStyle: BulletStyle
  bossHull: string
  bossAccent: string
  bossGlow: string
  bossName: string
}

export const SCENE_ORDER: SceneId[] = ["orbital", "cyber", "rift", "abyss", "solar"]
export const STAGE_COUNT = 5

export const SCENES: Record<SceneId, SceneConfig> = {
  orbital: {
    id: "orbital",
    name: "星轨夜航",
    short: "星轨",
    code: "SECTOR 01",
    terrainMode: 0,
    zenith: "#040916",
    horizon: "#0d3a5c",
    sunColor: "#93e2ff",
    fogColor: "#08182d",
    fogDensity: 0.004,
    cloudTop: "#163b5e",
    cloudBot: "#040a16",
    cloudRim: "#38bdf8",
    accentGlow: "#38bdf8",
    ambientMoteColor: "#7dd3fc",
    enemyHullTint: "#232f42",
    enemyAccentTint: "#f43f5e",
    ambientColor: "#6399cf",
    ambientIntensity: 0.68,
    keyLightColor: "#c7e9ff",
    keyLightIntensity: 1.56,
    rimLightColor: "#38bdf8",
    rimLightIntensity: 1.68,
    starAlpha: 0.96,
    planetColor: "#1d527d",
    planetRingColor: "#7dd3fc",
    planetGlowColor: "#38bdf8",
    planetPos: [-34, 24, -228],
    planetRingTilt: 0.41,
    bloomStrength: 0.29,
    propWeights: [
      { kind: "citadel", weight: 44 },
      { kind: "relay", weight: 32 },
      { kind: "monolith", weight: 24 },
    ],
    bossArchetype: "cruiser",
    bossBulletStyle: "plasma",
    bossHull: "#1c2638",
    bossAccent: "#f43f5e",
    bossGlow: "#fb7185",
    bossName: "铁翼巡洋舰 · 苍穹刃",
  },
  cyber: {
    id: "cyber",
    name: "量子霓城",
    short: "霓城",
    code: "SECTOR 02",
    terrainMode: 1,
    zenith: "#090418",
    horizon: "#401266",
    sunColor: "#f0abfc",
    fogColor: "#190a30",
    fogDensity: 0.0043,
    cloudTop: "#2c134d",
    cloudBot: "#070312",
    cloudRim: "#e879f9",
    accentGlow: "#22d3ee",
    ambientMoteColor: "#f0abfc",
    enemyHullTint: "#21153b",
    enemyAccentTint: "#e879f9",
    ambientColor: "#9c7ee3",
    ambientIntensity: 0.64,
    keyLightColor: "#f5d0fe",
    keyLightIntensity: 1.52,
    rimLightColor: "#22d3ee",
    rimLightIntensity: 1.72,
    starAlpha: 0.88,
    planetColor: "#581c87",
    planetRingColor: "#f472b6",
    planetGlowColor: "#e879f9",
    planetPos: [34, 23, -232],
    planetRingTilt: 0.34,
    bloomStrength: 0.33,
    propWeights: [
      { kind: "relay", weight: 42 },
      { kind: "monolith", weight: 36 },
      { kind: "citadel", weight: 22 },
    ],
    bossArchetype: "carrier",
    bossBulletStyle: "needle",
    bossHull: "#1b1233",
    bossAccent: "#d946ef",
    bossGlow: "#22d3ee",
    bossName: "霓穹星母 · 幻光翼",
  },
  rift: {
    id: "rift",
    name: "苍穹裂隙",
    short: "裂隙",
    code: "SECTOR 03",
    terrainMode: 2,
    zenith: "#08080f",
    horizon: "#592212",
    sunColor: "#fdba74",
    fogColor: "#211112",
    fogDensity: 0.0045,
    cloudTop: "#2b1b1d",
    cloudBot: "#08080f",
    cloudRim: "#fb923c",
    accentGlow: "#f97316",
    ambientMoteColor: "#fb923c",
    enemyHullTint: "#2c1e1b",
    enemyAccentTint: "#f97316",
    ambientColor: "#b58b77",
    ambientIntensity: 0.66,
    keyLightColor: "#fed7aa",
    keyLightIntensity: 1.6,
    rimLightColor: "#f59e0b",
    rimLightIntensity: 1.68,
    starAlpha: 0.78,
    planetColor: "#7c2d12",
    planetRingColor: "#fdba74",
    planetGlowColor: "#f97316",
    planetPos: [-30, 22, -224],
    planetRingTilt: 0.46,
    bloomStrength: 0.32,
    propWeights: [
      { kind: "monolith", weight: 42 },
      { kind: "solarRing", weight: 32 },
      { kind: "citadel", weight: 26 },
    ],
    bossArchetype: "fortress",
    bossBulletStyle: "ember",
    bossHull: "#211b1e",
    bossAccent: "#f97316",
    bossGlow: "#fbbf24",
    bossName: "熔穹要塞 · 烬冕号",
  },
  abyss: {
    id: "abyss",
    name: "渊海磁暴",
    short: "磁暴",
    code: "SECTOR 04",
    terrainMode: 3,
    zenith: "#020e12",
    horizon: "#0d4f52",
    sunColor: "#5eead4",
    fogColor: "#062329",
    fogDensity: 0.0044,
    cloudTop: "#0f4247",
    cloudBot: "#02090c",
    cloudRim: "#2dd4bf",
    accentGlow: "#2dd4bf",
    ambientMoteColor: "#5eead4",
    enemyHullTint: "#122a30",
    enemyAccentTint: "#14b8a6",
    ambientColor: "#61b5ac",
    ambientIntensity: 0.65,
    keyLightColor: "#ccfbf1",
    keyLightIntensity: 1.54,
    rimLightColor: "#2dd4bf",
    rimLightIntensity: 1.72,
    starAlpha: 0.9,
    planetColor: "#0f766e",
    planetRingColor: "#5eead4",
    planetGlowColor: "#14b8a6",
    planetPos: [32, 24, -232],
    planetRingTilt: 0.37,
    bloomStrength: 0.31,
    propWeights: [
      { kind: "crystalSpire", weight: 44 },
      { kind: "relay", weight: 32 },
      { kind: "citadel", weight: 24 },
    ],
    bossArchetype: "leviathan",
    bossBulletStyle: "arc",
    bossHull: "#0d242b",
    bossAccent: "#14b8a6",
    bossGlow: "#5eead4",
    bossName: "沧澜母舰 · 磁暴核",
  },
  solar: {
    id: "solar",
    name: "恒星日冕",
    short: "日冕",
    code: "SECTOR 05",
    terrainMode: 4,
    zenith: "#0f0906",
    horizon: "#694112",
    sunColor: "#fde047",
    fogColor: "#26180a",
    fogDensity: 0.0042,
    cloudTop: "#3d2810",
    cloudBot: "#0b0704",
    cloudRim: "#fbbf24",
    accentGlow: "#fde047",
    ambientMoteColor: "#fde047",
    enemyHullTint: "#261f16",
    enemyAccentTint: "#eab308",
    ambientColor: "#d4ab6a",
    ambientIntensity: 0.66,
    keyLightColor: "#fef08a",
    keyLightIntensity: 1.62,
    rimLightColor: "#fbbf24",
    rimLightIntensity: 1.78,
    starAlpha: 0.85,
    planetColor: "#b45309",
    planetRingColor: "#fde047",
    planetGlowColor: "#f59e0b",
    planetPos: [-16, 25, -234],
    planetRingTilt: 0.28,
    bloomStrength: 0.34,
    propWeights: [
      { kind: "solarRing", weight: 46 },
      { kind: "monolith", weight: 30 },
      { kind: "crystalSpire", weight: 24 },
    ],
    bossArchetype: "sovereign",
    bossBulletStyle: "solar",
    bossHull: "#1c1813",
    bossAccent: "#f59e0b",
    bossGlow: "#fef08a",
    bossName: "恒星主宰 · 耀日神冕",
  },
}

export interface EnemyArchetypeConfig {
  kind: EnemyKind
  name: string
  baseHp: number
  hpPerStage: number
  radius: number
  scoreValue: number
  stayTime: number
  fireInterval: number
  bulletSpeed: number
  bulletStyle: BulletStyle
  dropChance: number
  showHpBar: boolean
  swayX: number
  swayY: number
  swayFreq: number
  overdriveGain: number
}

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetypeConfig> = {
  interceptor: {
    kind: "interceptor",
    name: "镰翼拦截机",
    baseHp: 34,
    hpPerStage: 14,
    radius: 2.05,
    scoreValue: 180,
    stayTime: 10.5,
    fireInterval: 2.45,
    bulletSpeed: 26,
    bulletStyle: "plasma",
    dropChance: 0.2,
    showHpBar: false,
    swayX: 3.1,
    swayY: 0.85,
    swayFreq: 1.65,
    overdriveGain: 6.5,
  },
  viper: {
    kind: "viper",
    name: "疾风毒蛇机",
    baseHp: 42,
    hpPerStage: 16,
    radius: 2.15,
    scoreValue: 260,
    stayTime: 9.2,
    fireInterval: 1.85,
    bulletSpeed: 32,
    bulletStyle: "needle",
    dropChance: 0.28,
    showHpBar: false,
    swayX: 5.4,
    swayY: 1.6,
    swayFreq: 2.6,
    overdriveGain: 8,
  },
  lancer: {
    kind: "lancer",
    name: "磁暴相位猎机",
    baseHp: 56,
    hpPerStage: 19,
    radius: 2.2,
    scoreValue: 340,
    stayTime: 9.6,
    fireInterval: 1.75,
    bulletSpeed: 35,
    bulletStyle: "arc",
    dropChance: 0.34,
    showHpBar: false,
    swayX: 4.5,
    swayY: 1.25,
    swayFreq: 2.15,
    overdriveGain: 9.5,
  },
  gunship: {
    kind: "gunship",
    name: "重装双体炮艇",
    baseHp: 145,
    hpPerStage: 50,
    radius: 2.9,
    scoreValue: 540,
    stayTime: 16,
    fireInterval: 2.55,
    bulletSpeed: 25,
    bulletStyle: "plasma",
    dropChance: 1.0,
    showHpBar: true,
    swayX: 2.2,
    swayY: 0.7,
    swayFreq: 0.9,
    overdriveGain: 14,
  },
  weaver: {
    kind: "weaver",
    name: "轨道棱镜炮台",
    baseHp: 122,
    hpPerStage: 42,
    radius: 2.55,
    scoreValue: 480,
    stayTime: 15,
    fireInterval: 2.2,
    bulletSpeed: 23,
    bulletStyle: "arc",
    dropChance: 0.78,
    showHpBar: true,
    swayX: 1.4,
    swayY: 1.15,
    swayFreq: 1.1,
    overdriveGain: 12,
  },
  bomber: {
    kind: "bomber",
    name: "熔核重型轰炸机",
    baseHp: 175,
    hpPerStage: 58,
    radius: 3.1,
    scoreValue: 660,
    stayTime: 16.5,
    fireInterval: 2.75,
    bulletSpeed: 22,
    bulletStyle: "ember",
    dropChance: 1.0,
    showHpBar: true,
    swayX: 2.6,
    swayY: 0.65,
    swayFreq: 0.75,
    overdriveGain: 16,
  },
}

export interface StageConfig {
  stageIndex: number
  sceneId: SceneId
  waveDuration: number
  maxActiveEnemies: number
  squadInterval: number
  heavyInterval: number
  bossHpScale: number
  lightPool: EnemyKind[]
  heavyPool: EnemyKind[]
}

export const BASE_STAGES: StageConfig[] = [
  {
    stageIndex: 1,
    sceneId: "orbital",
    waveDuration: 34,
    maxActiveEnemies: 7,
    squadInterval: 4.9,
    heavyInterval: 9.6,
    bossHpScale: 1.0,
    lightPool: ["interceptor"],
    heavyPool: ["gunship"],
  },
  {
    stageIndex: 2,
    sceneId: "cyber",
    waveDuration: 35,
    maxActiveEnemies: 8,
    squadInterval: 4.3,
    heavyInterval: 8.6,
    bossHpScale: 1.55,
    lightPool: ["viper", "interceptor"],
    heavyPool: ["weaver", "gunship"],
  },
  {
    stageIndex: 3,
    sceneId: "rift",
    waveDuration: 37,
    maxActiveEnemies: 9,
    squadInterval: 4.0,
    heavyInterval: 8.0,
    bossHpScale: 2.15,
    lightPool: ["interceptor", "viper"],
    heavyPool: ["bomber", "gunship"],
  },
  {
    stageIndex: 4,
    sceneId: "abyss",
    waveDuration: 38,
    maxActiveEnemies: 10,
    squadInterval: 3.7,
    heavyInterval: 7.4,
    bossHpScale: 2.75,
    lightPool: ["lancer", "viper"],
    heavyPool: ["weaver", "bomber"],
  },
  {
    stageIndex: 5,
    sceneId: "solar",
    waveDuration: 40,
    maxActiveEnemies: 11,
    squadInterval: 3.4,
    heavyInterval: 6.9,
    bossHpScale: 3.45,
    lightPool: ["lancer", "viper", "interceptor"],
    heavyPool: ["bomber", "weaver", "gunship"],
  },
]

/** 根据关卡号动态获取配置（超过基础 5 关后无缝进入无尽 Mk 进阶循环） */
export function resolveStageConfig(stage: number): { cfg: StageConfig; scene: SceneConfig; tier: number; displayTitle: string } {
  const safe = Math.max(1, Math.floor(stage))
  const idx = (safe - 1) % BASE_STAGES.length
  const tier = Math.floor((safe - 1) / BASE_STAGES.length) + 1
  const base = BASE_STAGES[idx]
  const scene = SCENES[base.sceneId]
  const cfg: StageConfig = {
    ...base,
    stageIndex: safe,
    maxActiveEnemies: Math.min(13, base.maxActiveEnemies + (tier - 1)),
    squadInterval: Math.max(2.7, base.squadInterval - (tier - 1) * 0.3),
    heavyInterval: Math.max(5.8, base.heavyInterval - (tier - 1) * 0.45),
    bossHpScale: base.bossHpScale + (tier - 1) * 1.6,
  }
  const bossTitle = tier > 1 ? `${scene.bossName} Mk.${tier}` : scene.bossName
  return {
    cfg,
    scene: { ...scene, bossName: bossTitle },
    tier,
    displayTitle: tier > 1 ? `SECTOR ${String(safe).padStart(2, "0")} · ${scene.name} Mk.${tier}` : `${scene.code} · ${scene.name}`,
  }
}

/** 按权重抽取当前场景的浮空建筑类型 */
export function pickSceneProp(scene: SceneConfig, rng = Math.random): PropKind {
  const total = scene.propWeights.reduce((acc, p) => acc + p.weight, 0)
  let r = rng() * total
  for (const item of scene.propWeights) {
    r -= item.weight
    if (r <= 0) return item.kind
  }
  return scene.propWeights[0].kind
}
