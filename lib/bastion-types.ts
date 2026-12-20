// 《星港防线》核心类型、数值表与地图定义（单一真相源）
// 所有平衡数值集中在此处，引擎与 UI 共用，避免魔数散落。

export const GAME_CODE = "bastion"
export const GRID_COLS = 11
export const GRID_ROWS = 7

export type TowerType = "pulse" | "frost" | "cannon" | "rail"
export type EnemyType = "scout" | "grunt" | "tank" | "swarm" | "boss"
export type GamePhase = "menu" | "playing" | "paused" | "victory" | "defeat"

export interface GridPoint {
  c: number
  r: number
}

export interface TowerSpec {
  type: TowerType
  name: string
  short: string
  desc: string
  cost: number
  color: string
  colorLight: string
  /** 基础射程（格） */
  range: number
  /** 基础攻速（次/秒） */
  fireRate: number
  /** 基础伤害 */
  damage: number
  /** 溅射半径（格，0 表示单体） */
  splash?: number
  /** 减速比例（0..1） */
  slowPct?: number
  /** 减速持续秒数 */
  slowSec?: number
  /** 无视护甲 */
  armorPierce?: boolean
  /** 弹体速度（格/秒，0 表示瞬发激光） */
  projSpeed: number
  /** 升级成本（下标 0 = Lv1->Lv2，下标 1 = Lv2->Lv3） */
  upgradeCosts: [number, number]
  /** 快捷键 */
  hotkey: string
}

export const TOWER_ORDER: TowerType[] = ["pulse", "frost", "cannon", "rail"]

export const TOWER_SPECS: Record<TowerType, TowerSpec> = {
  pulse: {
    type: "pulse",
    name: "脉冲塔",
    short: "脉冲",
    desc: "高速单体连射，开局稳定防漏",
    cost: 50,
    color: "#0ea5e9",
    colorLight: "#7dd3fc",
    range: 2.35,
    fireRate: 2.2,
    damage: 16,
    projSpeed: 10.5,
    upgradeCosts: [65, 110],
    hotkey: "1",
  },
  frost: {
    type: "frost",
    name: "冰霜塔",
    short: "冰霜",
    desc: "范围冰环减速，打乱敌群阵型",
    cost: 75,
    color: "#38bdf8",
    colorLight: "#bae6fd",
    range: 2.05,
    fireRate: 0.9,
    damage: 12,
    splash: 2.05,
    slowPct: 0.4,
    slowSec: 2.4,
    projSpeed: 0,
    upgradeCosts: [85, 135],
    hotkey: "2",
  },
  cannon: {
    type: "cannon",
    name: "聚能炮",
    short: "聚能",
    desc: "重型范围溅射，专克密集蜂群",
    cost: 100,
    color: "#f59e0b",
    colorLight: "#fde68a",
    range: 2.55,
    fireRate: 0.72,
    damage: 46,
    splash: 1.25,
    projSpeed: 6.2,
    upgradeCosts: [115, 175],
    hotkey: "3",
  },
  rail: {
    type: "rail",
    name: "轨道狙",
    short: "轨道",
    desc: "超远破甲激光，重创铁卫首领",
    cost: 130,
    color: "#a855f7",
    colorLight: "#e9d5ff",
    range: 4.1,
    fireRate: 0.56,
    damage: 98,
    armorPierce: true,
    projSpeed: 0,
    upgradeCosts: [145, 220],
    hotkey: "4",
  },
}

export interface EnemySpec {
  type: EnemyType
  name: string
  color: string
  maxHp: number
  speed: number // 格/秒
  armor: number // 固定减伤
  reward: number
  score: number
  damage: number // 突破基地扣除生命
  radius: number // 相对格宽比例
}

export const ENEMY_SPECS: Record<EnemyType, EnemySpec> = {
  scout: {
    type: "scout",
    name: "斥候",
    color: "#34d399",
    maxHp: 46,
    speed: 1.85,
    armor: 0,
    reward: 11,
    score: 25,
    damage: 1,
    radius: 0.22,
  },
  grunt: {
    type: "grunt",
    name: "步兵",
    color: "#fb923c",
    maxHp: 96,
    speed: 1.18,
    armor: 2,
    reward: 14,
    score: 35,
    damage: 1,
    radius: 0.26,
  },
  swarm: {
    type: "swarm",
    name: "蜂群",
    color: "#facc15",
    maxHp: 34,
    speed: 1.65,
    armor: 0,
    reward: 7,
    score: 18,
    damage: 1,
    radius: 0.17,
  },
  tank: {
    type: "tank",
    name: "铁卫",
    color: "#c084fc",
    maxHp: 280,
    speed: 0.72,
    armor: 8,
    reward: 28,
    score: 80,
    damage: 2,
    radius: 0.32,
  },
  boss: {
    type: "boss",
    name: "母舰",
    color: "#f43f5e",
    maxHp: 920,
    speed: 0.56,
    armor: 10,
    reward: 120,
    score: 350,
    damage: 5,
    radius: 0.4,
  },
}

export interface WaveGroup {
  type: EnemyType
  count: number
  interval: number // 秒
  delay?: number // 组前延迟（秒）
}

export interface MapDef {
  id: string
  name: string
  diff: "简单" | "标准" | "困难"
  desc: string
  startGold: number
  startLives: number
  waves: number
  /** 难度生命倍率 */
  hpScale: number
  /** 路径折点（相邻两点必须在同行或同列） */
  waypoints: GridPoint[]
  /** 氛围主题色 */
  accent: string
}

export const MAPS: MapDef[] = [
  {
    id: "outpost",
    name: "前哨走廊",
    diff: "简单",
    desc: "宽阔长弯道，交叉火力覆盖极佳",
    startGold: 220,
    startLives: 20,
    waves: 10,
    hpScale: 0.92,
    accent: "#0ea5e9",
    waypoints: [
      { c: 0, r: 1 },
      { c: 8, r: 1 },
      { c: 8, r: 3 },
      { c: 2, r: 3 },
      { c: 2, r: 5 },
      { c: 10, r: 5 },
    ],
  },
  {
    id: "spiral",
    name: "双曲回环",
    diff: "标准",
    desc: "经典 S 型折返防线，考验减速与溅射",
    startGold: 200,
    startLives: 18,
    waves: 12,
    hpScale: 1.05,
    accent: "#f59e0b",
    waypoints: [
      { c: 0, r: 0 },
      { c: 2, r: 0 },
      { c: 2, r: 5 },
      { c: 4, r: 5 },
      { c: 4, r: 1 },
      { c: 6, r: 1 },
      { c: 6, r: 5 },
      { c: 8, r: 5 },
      { c: 8, r: 2 },
      { c: 10, r: 2 },
    ],
  },
  {
    id: "canyon",
    name: "核心峡谷",
    diff: "困难",
    desc: "高速直冲与急弯交替，高强度运营挑战",
    startGold: 190,
    startLives: 15,
    waves: 15,
    hpScale: 1.18,
    accent: "#f43f5e",
    waypoints: [
      { c: 0, r: 5 },
      { c: 3, r: 5 },
      { c: 3, r: 1 },
      { c: 6, r: 1 },
      { c: 6, r: 4 },
      { c: 9, r: 4 },
      { c: 9, r: 2 },
      { c: 10, r: 2 },
    ],
  },
]

export function mapById(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0]
}

/** 展开折点为完整的格子序列（按行进顺序） */
export function expandPathCells(waypoints: GridPoint[]): GridPoint[] {
  const cells: GridPoint[] = []
  for (let i = 0; i < waypoints.length; i++) {
    const cur = waypoints[i]
    if (i === 0) {
      cells.push({ ...cur })
      continue
    }
    const prev = waypoints[i - 1]
    const dc = Math.sign(cur.c - prev.c)
    const dr = Math.sign(cur.r - prev.r)
    let c = prev.c
    let r = prev.r
    while (c !== cur.c || r !== cur.r) {
      c += dc
      r += dr
      cells.push({ c, r })
    }
  }
  return cells
}

export function buildPathKeySet(waypoints: GridPoint[]): Set<string> {
  const s = new Set<string>()
  for (const p of expandPathCells(waypoints)) s.add(`${p.c},${p.r}`)
  return s
}

/** 按波次与地图生成出兵剧本 */
export function buildWaveGroups(wave: number, totalWaves: number): WaveGroup[] {
  const groups: WaveGroup[] = []
  if (wave === 1) {
    groups.push({ type: "grunt", count: 6, interval: 1.05 })
    return groups
  }
  if (wave === 2) {
    groups.push({ type: "grunt", count: 6, interval: 0.9 })
    groups.push({ type: "scout", count: 4, interval: 0.65, delay: 1.4 })
    return groups
  }
  if (wave === 3) {
    groups.push({ type: "swarm", count: 10, interval: 0.42 })
    groups.push({ type: "grunt", count: 5, interval: 0.9, delay: 1.2 })
    return groups
  }

  const gruntCount = 5 + Math.floor(wave * 1.15)
  const scoutCount = 4 + Math.floor(wave * 0.75)
  const swarmCount = 8 + Math.floor(wave * 1.6)
  const tankCount = Math.max(1, Math.floor((wave - 2) * 0.65))

  if (wave % 5 === 0 || wave === totalWaves) {
    // 首领波：前哨护卫 + 母舰
    groups.push({ type: "tank", count: Math.max(2, Math.floor(tankCount * 0.8)), interval: 1.5 })
    groups.push({ type: "boss", count: wave >= 14 ? 2 : 1, interval: 3.4, delay: 1.8 })
    groups.push({ type: "swarm", count: Math.min(18, swarmCount), interval: 0.36, delay: 1.5 })
    return groups
  }

  if (wave % 3 === 1) {
    groups.push({ type: "tank", count: tankCount, interval: 1.6 })
    groups.push({ type: "grunt", count: gruntCount, interval: 0.78, delay: 1.0 })
  } else if (wave % 3 === 2) {
    groups.push({ type: "scout", count: scoutCount, interval: 0.56 })
    groups.push({ type: "swarm", count: swarmCount, interval: 0.34, delay: 1.1 })
  } else {
    groups.push({ type: "grunt", count: gruntCount, interval: 0.72 })
    groups.push({ type: "tank", count: tankCount, interval: 1.45, delay: 1.0 })
    groups.push({ type: "scout", count: Math.max(4, Math.floor(scoutCount * 0.8)), interval: 0.55, delay: 1.0 })
  }
  return groups
}

/** 计算防御塔当前等级的实战属性 */
export function towerStats(spec: TowerSpec, level: number) {
  const lv = Math.max(1, Math.min(3, level))
  const dmgMul = lv === 1 ? 1 : lv === 2 ? 1.58 : 2.38
  const rateMul = lv === 1 ? 1 : lv === 2 ? 1.16 : 1.34
  const rangeBonus = lv === 1 ? 0 : lv === 2 ? 0.3 : 0.65
  const slowBonus = lv === 1 ? 0 : lv === 2 ? 0.08 : 0.16
  return {
    damage: Math.round(spec.damage * dmgMul),
    fireRate: Number((spec.fireRate * rateMul).toFixed(2)),
    range: Number((spec.range + rangeBonus).toFixed(2)),
    slowPct: spec.slowPct ? Math.min(0.68, spec.slowPct + slowBonus) : 0,
    slowSec: spec.slowSec ? spec.slowSec + (lv - 1) * 0.45 : 0,
    splash: spec.splash ? spec.splash + (spec.type === "frost" ? rangeBonus : (lv - 1) * 0.18) : 0,
  }
}

/** 出售折价比例 */
export const SELL_REFUND_RATE = 0.75

/** 提前召波的额外金币奖励 */
export function earlyWaveBonus(remainSec: number): number {
  return Math.max(0, Math.round(remainSec * 3.5))
}
