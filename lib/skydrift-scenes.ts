// 《星海巡航》多场景 / 多关卡 / 多敌机 声明式配置注册表
// 扩展新关卡、新场景或新敌机时，只需在此新增条目并在网格工厂注册对应模型即可，无需改动引擎主循环。

export type SceneId = "orbital" | "cyber" | "rift" | "abyss"
export type EnemyKind = "interceptor" | "viper" | "gunship" | "weaver"
export type PropKind = "citadel" | "relay" | "monolith"

export interface SceneConfig {
  id: SceneId
  name: string
  code: string
  zenith: string
  horizon: string
  sunColor: string
  fogColor: string
  fogDensity: number
  cloudTop: string
  cloudBot: string
  cloudRim: string
  gridColor: string
  gridAlpha: number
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
  bloomStrength: number
  propWeights: Array<{ kind: PropKind; weight: number }>
  bossHull: string
  bossAccent: string
  bossGlow: string
  bossName: string
}

export const SCENE_ORDER: SceneId[] = ["orbital", "cyber", "rift", "abyss"]

export const SCENES: Record<SceneId, SceneConfig> = {
  orbital: {
    id: "orbital",
    name: "星轨夜航",
    code: "SECTOR 01",
    zenith: "#040916",
    horizon: "#0b3556",
    sunColor: "#7dd3fc",
    fogColor: "#08172b",
    fogDensity: 0.0042,
    cloudTop: "#112f4f",
    cloudBot: "#040a17",
    cloudRim: "#38bdf8",
    gridColor: "#22d3ee",
    gridAlpha: 0.22,
    ambientColor: "#5c92c9",
    ambientIntensity: 0.65,
    keyLightColor: "#c7e9ff",
    keyLightIntensity: 1.9,
    rimLightColor: "#38bdf8",
    rimLightIntensity: 2.0,
    starAlpha: 0.95,
    planetColor: "#1d4e78",
    planetRingColor: "#7dd3fc",
    planetGlowColor: "#38bdf8",
    bloomStrength: 0.42,
    propWeights: [
      { kind: "citadel", weight: 45 },
      { kind: "relay", weight: 30 },
      { kind: "monolith", weight: 25 },
    ],
    bossHull: "#1c2638",
    bossAccent: "#f43f5e",
    bossGlow: "#fb7185",
    bossName: "铁翼巡洋舰 · 苍穹刃",
  },
  cyber: {
    id: "cyber",
    name: "量子霓城",
    code: "SECTOR 02",
    zenith: "#090418",
    horizon: "#3d1261",
    sunColor: "#f0abfc",
    fogColor: "#180a2e",
    fogDensity: 0.0044,
    cloudTop: "#2b134a",
    cloudBot: "#070312",
    cloudRim: "#d946ef",
    gridColor: "#e879f9",
    gridAlpha: 0.26,
    ambientColor: "#9a7be0",
    ambientIntensity: 0.62,
    keyLightColor: "#f5d0fe",
    keyLightIntensity: 1.85,
    rimLightColor: "#22d3ee",
    rimLightIntensity: 2.1,
    starAlpha: 0.88,
    planetColor: "#4c1d95",
    planetRingColor: "#f472b6",
    planetGlowColor: "#e879f9",
    bloomStrength: 0.46,
    propWeights: [
      { kind: "relay", weight: 40 },
      { kind: "monolith", weight: 35 },
      { kind: "citadel", weight: 25 },
    ],
    bossHull: "#1d1433",
    bossAccent: "#d946ef",
    bossGlow: "#22d3ee",
    bossName: "烈焰空母 · 霓穹号",
  },
  rift: {
    id: "rift",
    name: "苍穹裂隙",
    code: "SECTOR 03",
    zenith: "#070a12",
    horizon: "#4f2114",
    sunColor: "#fdba74",
    fogColor: "#1c1114",
    fogDensity: 0.0046,
    cloudTop: "#331e1f",
    cloudBot: "#080a12",
    cloudRim: "#f97316",
    gridColor: "#fb923c",
    gridAlpha: 0.2,
    ambientColor: "#ad8978",
    ambientIntensity: 0.64,
    keyLightColor: "#fed7aa",
    keyLightIntensity: 1.95,
    rimLightColor: "#f59e0b",
    rimLightIntensity: 1.95,
    starAlpha: 0.8,
    planetColor: "#7c2d12",
    planetRingColor: "#fdba74",
    planetGlowColor: "#f97316",
    bloomStrength: 0.44,
    propWeights: [
      { kind: "monolith", weight: 45 },
      { kind: "citadel", weight: 35 },
      { kind: "relay", weight: 20 },
    ],
    bossHull: "#1a202c",
    bossAccent: "#f97316",
    bossGlow: "#fbbf24",
    bossName: "星渊旗舰 · 曜冕号",
  },
  abyss: {
    id: "abyss",
    name: "渊海磁暴",
    code: "SECTOR 04",
    zenith: "#020e12",
    horizon: "#0d4a4c",
    sunColor: "#5eead4",
    fogColor: "#062126",
    fogDensity: 0.0045,
    cloudTop: "#0e3c42",
    cloudBot: "#020a0d",
    cloudRim: "#2dd4bf",
    gridColor: "#34d399",
    gridAlpha: 0.25,
    ambientColor: "#5faea6",
    ambientIntensity: 0.62,
    keyLightColor: "#ccfbf1",
    keyLightIntensity: 1.88,
    rimLightColor: "#2dd4bf",
    rimLightIntensity: 2.05,
    starAlpha: 0.9,
    planetColor: "#115e59",
    planetRingColor: "#5eead4",
    planetGlowColor: "#14b8a6",
    bloomStrength: 0.45,
    propWeights: [
      { kind: "relay", weight: 38 },
      { kind: "citadel", weight: 32 },
      { kind: "monolith", weight: 30 },
    ],
    bossHull: "#0f2429",
    bossAccent: "#14b8a6",
    bossGlow: "#5eead4",
    bossName: "磁暴母舰 · 沧澜核",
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
    hpPerStage: 16,
    radius: 2.05,
    scoreValue: 180,
    stayTime: 10.5,
    fireInterval: 2.45,
    bulletSpeed: 26,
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
    hpPerStage: 18,
    radius: 2.15,
    scoreValue: 260,
    stayTime: 9.2,
    fireInterval: 1.85,
    bulletSpeed: 31,
    dropChance: 0.28,
    showHpBar: false,
    swayX: 5.4,
    swayY: 1.6,
    swayFreq: 2.6,
    overdriveGain: 8,
  },
  gunship: {
    kind: "gunship",
    name: "重装双体炮艇",
    baseHp: 145,
    hpPerStage: 58,
    radius: 2.9,
    scoreValue: 540,
    stayTime: 16,
    fireInterval: 2.6,
    bulletSpeed: 25,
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
    baseHp: 118,
    hpPerStage: 46,
    radius: 2.55,
    scoreValue: 480,
    stayTime: 15,
    fireInterval: 2.25,
    bulletSpeed: 23,
    dropChance: 0.75,
    showHpBar: true,
    swayX: 1.4,
    swayY: 1.15,
    swayFreq: 1.1,
    overdriveGain: 12,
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
  /** 本关可刷新的轻型编队敌种池 */
  lightPool: EnemyKind[]
  /** 本关可刷新的重型精英敌种池 */
  heavyPool: EnemyKind[]
}

const BASE_STAGES: StageConfig[] = [
  {
    stageIndex: 1,
    sceneId: "orbital",
    waveDuration: 34,
    maxActiveEnemies: 7,
    squadInterval: 4.9,
    heavyInterval: 9.8,
    bossHpScale: 1.0,
    lightPool: ["interceptor"],
    heavyPool: ["gunship"],
  },
  {
    stageIndex: 2,
    sceneId: "cyber",
    waveDuration: 36,
    maxActiveEnemies: 8,
    squadInterval: 4.4,
    heavyInterval: 8.8,
    bossHpScale: 1.55,
    lightPool: ["interceptor", "viper"],
    heavyPool: ["gunship", "weaver"],
  },
  {
    stageIndex: 3,
    sceneId: "rift",
    waveDuration: 38,
    maxActiveEnemies: 9,
    squadInterval: 4.0,
    heavyInterval: 8.0,
    bossHpScale: 2.15,
    lightPool: ["viper", "interceptor"],
    heavyPool: ["weaver", "gunship"],
  },
  {
    stageIndex: 4,
    sceneId: "abyss",
    waveDuration: 40,
    maxActiveEnemies: 10,
    squadInterval: 3.7,
    heavyInterval: 7.4,
    bossHpScale: 2.75,
    lightPool: ["viper", "interceptor"],
    heavyPool: ["weaver", "gunship"],
  },
]

/** 根据关卡号动态获取配置（超过基础 4 关后无缝进入无尽 Mk 进阶循环） */
export function resolveStageConfig(stage: number): { cfg: StageConfig; scene: SceneConfig; tier: number; displayTitle: string } {
  const safe = Math.max(1, Math.floor(stage))
  const idx = (safe - 1) % BASE_STAGES.length
  const tier = Math.floor((safe - 1) / BASE_STAGES.length) + 1
  const base = BASE_STAGES[idx]
  const scene = SCENES[base.sceneId]
  const cfg: StageConfig = {
    ...base,
    stageIndex: safe,
    maxActiveEnemies: Math.min(12, base.maxActiveEnemies + (tier - 1)),
    squadInterval: Math.max(3.0, base.squadInterval - (tier - 1) * 0.3),
    heavyInterval: Math.max(6.2, base.heavyInterval - (tier - 1) * 0.45),
    bossHpScale: base.bossHpScale + (tier - 1) * 1.4,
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
