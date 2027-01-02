// 《赤线突击》（Redline Breach）第一人称 3D 战术射击核心类型、武器参数与改装池

export const GAME_CODE = "redline"
export const LS_KEY = "c_game_redline"

export type WeaponId = "rifle" | "shotgun" | "railgun"

export interface WeaponSpec {
  id: WeaponId
  slot: 1 | 2 | 3
  name: string
  short: string
  damage: number
  headMult: number
  pellets: number
  fireInterval: number   // 秒
  magSize: number
  reloadTime: number     // 秒
  hipSpread: number      // 弧度
  adsSpread: number      // 弧度
  adsFov: number
  recoilKick: number     // 仰角弧度
  auto: boolean
  pierce: boolean
  range: number
  tracerColor: string
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: "rifle",
    slot: 1,
    name: "AK-47 战术突击步枪",
    short: "步枪",
    damage: 24,
    headMult: 2.1,
    pellets: 1,
    fireInterval: 0.115,
    magSize: 30,
    reloadTime: 1.35,
    hipSpread: 0.014,
    adsSpread: 0.003,
    adsFov: 52,
    recoilKick: 0.018,
    auto: true,
    pierce: false,
    range: 120,
    tracerColor: "#fde68a",
  },
  shotgun: {
    id: "shotgun",
    slot: 2,
    name: "M3-12 破门战斗霰弹",
    short: "霰弹",
    damage: 16,
    headMult: 1.85,
    pellets: 7,
    fireInterval: 0.64,
    magSize: 8,
    reloadTime: 1.65,
    hipSpread: 0.058,
    adsSpread: 0.036,
    adsFov: 58,
    recoilKick: 0.052,
    auto: false,
    pierce: false,
    range: 46,
    tracerColor: "#fb923c",
  },
  railgun: {
    id: "railgun",
    slot: 3,
    name: "AWP 穿甲战术狙击",
    short: "狙击",
    damage: 88,
    headMult: 2.5,
    pellets: 1,
    fireInterval: 0.92,
    magSize: 5,
    reloadTime: 1.8,
    hipSpread: 0.022,
    adsSpread: 0.0005,
    adsFov: 28,
    recoilKick: 0.068,
    auto: false,
    pierce: true,
    range: 160,
    tracerColor: "#fef08a",
  },
}

export const WEAPON_ORDER: WeaponId[] = ["rifle", "shotgun", "railgun"]

export type EnemyKind = "striker" | "rusher" | "marksman" | "juggernaut" | "boss"

export interface EnemySpec {
  kind: EnemyKind
  name: string
  maxHp: number
  speed: number
  score: number
  bodyRadius: number
  bodyHeight: number
  headRadius: number
  headOffsetY: number
  fireCooldown: number
  damage: number
  preferredRange: number
  accentHex: number
  armorHex: number
}

export const ENEMY_SPECS: Record<EnemyKind, EnemySpec> = {
  striker: {
    kind: "striker",
    name: "红线突击兵",
    maxHp: 72,
    speed: 4.5,
    score: 120,
    bodyRadius: 0.56,
    bodyHeight: 1.55,
    headRadius: 0.34,
    headOffsetY: 1.78,
    fireCooldown: 1.55,
    damage: 9,
    preferredRange: 14,
    accentHex: 0xdc2626,
    armorHex: 0x262930,
  },
  rusher: {
    kind: "rusher",
    name: "破门冲锋手",
    maxHp: 56,
    speed: 7.4,
    score: 145,
    bodyRadius: 0.52,
    bodyHeight: 1.48,
    headRadius: 0.34,
    headOffsetY: 1.7,
    fireCooldown: 0.85,
    damage: 14,
    preferredRange: 2.2,
    accentHex: 0xf97316,
    armorHex: 0x2b211c,
  },
  marksman: {
    kind: "marksman",
    name: "激光狙击手",
    maxHp: 64,
    speed: 3.4,
    score: 190,
    bodyRadius: 0.5,
    bodyHeight: 1.58,
    headRadius: 0.34,
    headOffsetY: 1.82,
    fireCooldown: 2.8,
    damage: 22,
    preferredRange: 24,
    accentHex: 0xef4444,
    armorHex: 0x181c24,
  },
  juggernaut: {
    kind: "juggernaut",
    name: "重装盾卫",
    maxHp: 210,
    speed: 2.85,
    score: 290,
    bodyRadius: 0.78,
    bodyHeight: 1.92,
    headRadius: 0.38,
    headOffsetY: 2.15,
    fireCooldown: 1.25,
    damage: 11,
    preferredRange: 11,
    accentHex: 0xf59e0b,
    armorHex: 0x323740,
  },
  boss: {
    kind: "boss",
    name: "赤铁霸主 AEGIS-09",
    maxHp: 980,
    speed: 3.3,
    score: 1400,
    bodyRadius: 1.15,
    bodyHeight: 2.75,
    headRadius: 0.56,
    headOffsetY: 3.05,
    fireCooldown: 1.1,
    damage: 15,
    preferredRange: 15,
    accentHex: 0xe11d48,
    armorHex: 0x1e2028,
  },
}

export type PerkId =
  | "hollow_point"
  | "fast_hands"
  | "vamp_armor"
  | "overclock_mag"
  | "dash_reload"
  | "focus_surge"
  | "tungsten_slug"
  | "adrenaline_rush"

export interface PerkDef {
  id: PerkId
  name: string
  badge: string
  desc: string
  accent: string
}

export const PERK_DEFS: Record<PerkId, PerkDef> = {
  hollow_point: {
    id: "hollow_point",
    name: "穿甲空尖弹",
    badge: "爆头 +35%",
    desc: "全武器爆头伤害倍率提升 35%，清剿重装与首领如切黄油。",
    accent: "#dc2626",
  },
  fast_hands: {
    id: "fast_hands",
    name: "快拔战术握把",
    badge: "换弹 +35%",
    desc: "换弹与切枪速度大幅提升 35%，火力衔接零空档。",
    accent: "#0284c7",
  },
  vamp_armor: {
    id: "vamp_armor",
    name: "战地纳米护甲",
    badge: "击杀回甲 +14",
    desc: "每次击杀立刻回复 14 点护甲（爆头额外回复 8 点生命）。",
    accent: "#10b981",
  },
  overclock_mag: {
    id: "overclock_mag",
    name: "扩容弹匣",
    badge: "弹容 +35%",
    desc: "所有武器弹匣容量永久 +35%，并立即装满当前弹匣。",
    accent: "#d97706",
  },
  dash_reload: {
    id: "dash_reload",
    name: "滑铲瞬装",
    badge: "冲刺满弹",
    desc: "每次战术冲刺（Shift）自动填满当前武器弹匣并缩短冲刺冷却。",
    accent: "#7c3aed",
  },
  focus_surge: {
    id: "focus_surge",
    name: "肾上腺素超频",
    badge: "子弹时间 ×1.6",
    desc: "子弹时间（Q）持续延长 60%，开启期间全武器射速与伤害 +20%。",
    accent: "#ea580c",
  },
  tungsten_slug: {
    id: "tungsten_slug",
    name: "钨芯重弹",
    badge: "全伤 +22%",
    desc: "全武器基础伤害永久提升 22%，霰弹与步枪压制力暴增。",
    accent: "#b45309",
  },
  adrenaline_rush: {
    id: "adrenaline_rush",
    name: "战地急救针",
    badge: "回满 + 上限 +25",
    desc: "立即恢复满血满甲，并使最大护甲上限永久 +25。",
    accent: "#059669",
  },
}

export const ALL_PERK_IDS: PerkId[] = Object.keys(PERK_DEFS) as PerkId[]

export function rollPerkOptions(owned: PerkId[]): PerkDef[] {
  const pool = ALL_PERK_IDS.filter((id) => !owned.includes(id))
  const source = pool.length >= 3 ? pool : ALL_PERK_IDS
  const copy = [...source]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = copy[i]
    copy[i] = copy[j]
    copy[j] = t
  }
  return copy.slice(0, 3).map((id) => PERK_DEFS[id])
}

export type MapId = "atrium" | "skybridge" | "vault"

export interface BoxBlock {
  x: number
  y: number      // 底部 y
  z: number
  w: number
  h: number
  d: number
  material: "concrete" | "white" | "steel" | "red" | "crate" | "pillar"
  /** 是否可作为低掩体（高 <= 1.35）或可踩踏平台 */
  walkable?: boolean
}

export interface JumpPadDef {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

export interface BarrelDef {
  x: number
  y: number
  z: number
}

export interface ArenaMapDef {
  id: MapId
  code: string
  name: string
  subtitle: string
  halfW: number
  halfD: number
  wallH: number
  skyTop: number
  skyHorizon: number
  fogColor: number
  fogDensity: number
  sunColor: number
  sunPos: [number, number, number]
  accentColor: number
  playerSpawn: [number, number, number]
  enemySpawns: Array<[number, number, number]>
  blocks: BoxBlock[]
  jumpPads: JumpPadDef[]
  barrels: BarrelDef[]
}

export type FpsPhase = "title" | "playing" | "perk" | "paused" | "victory" | "gameover"

export type AimMode = "hip" | "tactical" | "ads"

export interface KillFeedItem {
  id: number
  text: string
  headshot: boolean
  ts: number
}

export interface FpsHudSnapshot {
  phase: FpsPhase
  pointerLocked: boolean
  mapId: MapId
  mapName: string
  wave: number
  totalWaves: number
  enemiesAlive: number
  enemiesRemaining: number
  score: number
  hp: number
  maxHp: number
  armor: number
  maxArmor: number
  focus: number          // 0..100 子弹时间能量
  focusActive: boolean
  dashReady: number      // 0..1
  weapon: WeaponId
  ammo: number
  magSize: number
  reloading: boolean
  reloadProgress: number // 0..1
  ads: boolean
  aimMode: AimMode
  combo: number
  kills: number
  headshots: number
  shotsFired: number
  shotsHit: number
  bossName: string
  bossHp: number
  bossMaxHp: number
  perks: PerkId[]
  killFeed: KillFeedItem[]
  muted: boolean
  sensitivity: number
  savedBestScore: number
  savedBestKills: number
  savedClearedMaps: MapId[]
  isNewBest: boolean
  assetsReady: boolean
  assetsProgress: number
}

export interface RedlineSave {
  version: number
  runs: number
  wins: number
  bestScore: number
  bestKills: number
  bestHeadshots: number
  totalKills: number
  totalHeadshots: number
  clearedMaps: MapId[]
  updatedAt: number
}
