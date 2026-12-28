// 《黄铜落珠》（Brass Drop）核心类型、常量与物理参数定义

export const GAME_CODE = "brassdrop"
export const LS_KEY = "c_game_brassdrop"

/** 逻辑棋盘尺寸（经典竖版弹珠机比例，兼顾桌面端与 390px 移动端） */
export const BOARD_W = 560
export const BOARD_H = 760
export const WALL_PAD = 22
export const LAUNCH_Y = 58
export const BALL_R = 11
export const PEG_R = 10.5
export const BUMPER_R = 20

/** 固定时间步长物理常量 */
export const FIXED_DT = 1 / 120
export const GRAVITY = 880
export const MAX_SPEED = 1180
export const BALL_RESTITUTION = 0.74
export const PEG_RESTITUTION = 0.78
export const BUMPER_RESTITUTION = 1.12
export const WALL_RESTITUTION = 0.68

export type PegKind =
  | "oak"     // 木钉：基础分 +10，常规反弹
  | "brass"   // 黄铜核心钉：基础分 +25，清台关键目标
  | "jade"    // 翡翠倍钉：本球倍率 +0.5×（配合棱镜首颗 ×2）
  | "cobalt"  // 钴蓝分裂钉：触发发条分裂出 1 颗副球
  | "amber"   // 琥珀爆裂钉：引爆周围一定半径的钉子引发连锁
  | "bumper"  // 橡胶缓冲鼓：高弹性不消失，保活续连击

export type OrbKind =
  | "brass"     // 铜芯标准球：均衡稳定
  | "heavy"     // 重铸铜球：基础高分 +8，落点沉稳
  | "jade"      // 翡翠琉璃球：每次撞钉额外叠加 +0.08× 倍率
  | "clockwork" // 双生发条球：第 3 次有效撞钉自动分裂
  | "pyro"      // 火漆爆竹球：首次击中核心/爆裂钉额外引发震荡波
  | "magnet"    // 磁吸银球：微弱向未点亮黄铜核心钉偏转

export type RelicId =
  | "tuning_fork" // 调音音叉：单球每 5 次撞钉额外 +0.8× 倍率
  | "coil_spring" // 精密弹簧：弹力微增且每次撞缓冲鼓 +12 分
  | "velvet_cup"  // 加厚呢绒：中央金杯倍率 +0.5×
  | "brass_fuse"  // 引信铜管：爆裂钉爆炸半径 +30% 且连锁 +18 分/钉
  | "spare_chute" // 备用钢槽：每关初始弹珠 +1
  | "flywheel"    // 黄铜飞轮：每球开局自带 45 基础分
  | "clear_seal"  // 清台火漆：清光黄铜核心钉额外获 1.5× 赏金与 +250 分
  | "glass_prism" // 玻璃棱镜：每球首颗翡翠倍钉改为直接 ×2

export type CabinetThemeId = "walnut" | "baize" | "brassclock"

export interface Peg {
  id: number
  x: number
  y: number
  /** 可选旋转锚点（用于钟楼机关盘的公转钉） */
  baseX: number
  baseY: number
  orbitRadius?: number
  orbitAngle?: number
  orbitSpeed?: number
  orbitPivotX?: number
  orbitPivotY?: number
  r: number
  kind: PegKind
  lit: boolean
  cleared: boolean
  hitAnim: number      // 0..1 撞击弹性缩放/闪光
  litTime: number      // 点亮持续时间
  exploded: boolean    // 爆裂钉是否已引爆
  splitUsed: boolean   // 分裂钉是否已分裂
  popAnim: number      // 0..1 结算消除动画
}

export interface Ball {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  r: number
  orb: OrbKind
  isClone: boolean
  age: number
  hits: number
  splitDone: boolean
  pyroUsed: boolean
  stuckTime: number
  trail: Array<{ x: number; y: number }>
  active: boolean
  spin: number
}

export interface PocketDef {
  id: number
  label: string
  mult: number
  refund?: boolean
  tone: "oak" | "slate" | "jackpot"
}

export interface StageDef {
  index: number       // 1..8
  name: string
  subtitle: string
  theme: CabinetThemeId
  targetScore: number
  baseBalls: number
  isBoss?: boolean
  pegs: Array<{
    x: number
    y: number
    kind: PegKind
    orbitRadius?: number
    orbitSpeed?: number
    orbitPivotX?: number
    orbitPivotY?: number
  }>
}

export interface FloatingPop {
  x: number
  y: number
  vy: number
  text: string
  color: string
  scale: number
  life: number
  maxLife: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
  kind: "spark" | "dust" | "ring" | "chip"
  rot: number
  vrot: number
}

export interface Shockwave {
  x: number
  y: number
  radius: number
  maxRadius: number
  color: string
  life: number
  maxLife: number
}

export type GamePhase =
  | "title"
  | "aim"
  | "dropping"
  | "tally"
  | "shop"
  | "paused"
  | "victory"
  | "gameover"

export interface DropSummary {
  basePoints: number
  mult: number
  pocketLabel: string
  pocketMult: number
  refunded: boolean
  total: number
  hits: number
  clearedCount: number
  feverClear: boolean
}

export interface HudSnapshot {
  phase: GamePhase
  stageIndex: number
  stageTotal: number
  stageName: string
  stageSubtitle: string
  stageTheme: CabinetThemeId
  isBoss: boolean
  score: number
  stageScore: number
  targetScore: number
  ballsLeft: number
  maxBalls: number
  brassLeft: number
  brassTotal: number
  coins: number
  curBase: number
  curMult: number
  curHits: number
  comboPeak: number
  bestDrop: number
  pegsClearedTotal: number
  currentOrb: OrbKind
  nextOrb: OrbKind
  orbBag: OrbKind[]
  relics: RelicId[]
  muted: boolean
  lastDrop: DropSummary | null
  aimDeg: number
  savedBestScore: number
  savedBestDrop: number
  savedWins: number
  isNewBest: boolean
  stageRewardCoins: number
  clearBonusScore: number
  leftoverBallBonus: number
}

export interface ShopOption {
  id: string
  kind: "relic" | "orb" | "upgrade"
  title: string
  badge: string
  desc: string
  cost: number
  relicId?: RelicId
  orbKind?: OrbKind
  upgradeKey?: "extra_ball" | "oak_boost" | "bomb_peg"
  accent: string
}

export interface BrassDropSave {
  version: number
  runs: number
  wins: number
  bestScore: number
  bestDropScore: number
  bestCombo: number
  bestStage: number
  totalPegsCleared: number
  updatedAt: number
}
