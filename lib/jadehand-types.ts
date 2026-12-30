// 《翡翠牌局》（Jade Hand）核心类型、常量与数据模型

export const GAME_CODE = "jadehand"
export const LS_KEY = "c_game_jadehand"

export type Suit = "S" | "H" | "D" | "C" // 黑桃 / 红桃 / 方块 / 梅花
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 // 11=J, 12=Q, 13=K, 14=A

export type CardEnhancement = "none" | "foil" | "ruby" | "jade" | "gold"

export interface PlayingCard {
  id: string
  suit: Suit
  rank: Rank
  enhancement: CardEnhancement
}

export type HandTypeId =
  | "high_card"
  | "pair"
  | "two_pair"
  | "three_kind"
  | "straight"
  | "flush"
  | "full_house"
  | "four_kind"
  | "straight_flush"
  | "royal_flush"

export interface HandEval {
  type: HandTypeId
  name: string
  scoringIds: string[]
  baseChips: number
  baseMult: number
  level: number
}

export type CharmRarity = "common" | "uncommon" | "rare"

export type CharmId =
  | "brass_bell"
  | "crimson_knot"
  | "obsidian_eye"
  | "gilt_diamond"
  | "clover_brooch"
  | "double_seal"
  | "royal_cane"
  | "amber_loupe"
  | "velvet_die"
  | "iron_tally"
  | "last_wager"
  | "coin_press"
  | "jade_abacus"
  | "phoenix_wax"
  | "gilt_ledger"
  | "growing_vine"
  | "steel_anvil"
  | "ace_monocle"
  | "club_crown"
  | "echo_pocket"

export interface CharmDef {
  id: CharmId
  name: string
  short: string
  desc: string
  rarity: CharmRarity
  cost: number
  accent: string
  icon:
    | "bell"
    | "heart"
    | "spade"
    | "diamond"
    | "club"
    | "seal"
    | "crown"
    | "loupe"
    | "die"
    | "abacus"
    | "flame"
    | "coin"
    | "gem"
    | "wax"
    | "ledger"
    | "vine"
    | "anvil"
    | "eye"
    | "watch"
}

export interface CharmInstance {
  uid: string
  id: CharmId
  /** 成长型徽章累计数值（如翡翠藤蔓累计 +倍率、精钢砧台累计 +筹码） */
  stacks?: number
}

export type BossRuleId =
  | "none"
  | "ban_clubs"
  | "small_hand"
  | "ban_hearts"
  | "min_four"
  | "ban_spades"
  | "grand_house"

export interface BlindDef {
  ante: number          // 1..6 主线，7+ 无尽加赛
  stage: 0 | 1 | 2      // 0=小盲, 1=大盲, 2=首领盲注
  kind: "small" | "big" | "boss"
  name: string
  target: number
  reward: number
  bossRule: BossRuleId
  bossHint?: string
  endless?: boolean
}

export interface ScoringStep {
  kind: "card" | "enhance" | "charm" | "held" | "boss_penalty" | "final"
  targetId?: string     // 卡牌 id 或徽章 uid
  label: string         // 飘字文案，如 "+10"、"+4 倍"、"×1.5"
  tone: "chip" | "mult" | "xmult" | "gold" | "warn"
  chipsAfter: number
  multAfter: number
}

export interface ShopItem {
  uid: string
  kind: "charm" | "manual" | "wax" | "trim"
  title: string
  badge: string
  desc: string
  cost: number
  accent: string
  purchased: boolean
  charmId?: CharmId
  handType?: HandTypeId
  enhancement?: CardEnhancement
}

export type GamePhase =
  | "title"
  | "playing"
  | "scoring"
  | "round_clear"
  | "shop"
  | "paused"
  | "victory"
  | "gameover"

export interface RoundReceipt {
  blindName: string
  score: number
  target: number
  baseReward: number
  handsBonus: number
  interestBonus: number
  totalEarned: number
}

export interface JadeHandSave {
  version: number
  runs: number
  wins: number
  bestScore: number
  bestHandScore: number
  bestHandName: string
  bestAnte: number
  totalHandsPlayed: number
  updatedAt: number
}

export const SUIT_LABEL: Record<Suit, string> = {
  S: "黑桃",
  H: "红桃",
  D: "方块",
  C: "梅花",
}

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: "♠",
  H: "♥",
  D: "♦",
  C: "♣",
}

export function rankLabel(rank: Rank): string {
  if (rank === 14) return "A"
  if (rank === 13) return "K"
  if (rank === 12) return "Q"
  if (rank === 11) return "J"
  return String(rank)
}

export function rankChipValue(rank: Rank): number {
  if (rank === 14) return 11
  if (rank >= 11) return 10
  return rank
}

export const ENHANCEMENT_META: Record<CardEnhancement, { name: string; short: string; color: string }> = {
  none: { name: "素面", short: "", color: "" },
  foil: { name: "鎏金边", short: "+50 筹", color: "#d4a24c" },
  ruby: { name: "绯釉面", short: "+6 倍", color: "#dc2626" },
  jade: { name: "翠玉章", short: "×1.5", color: "#10b981" },
  gold: { name: "金库印", short: "留 +$3", color: "#f59e0b" },
}
