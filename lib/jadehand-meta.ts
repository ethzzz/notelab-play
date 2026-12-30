// 《翡翠牌局》20 枚珐琅牌桌徽章、牌型基础值/升级卷轴、6 幕主线 + 无尽加赛盲注表与账房抽选

import type {
  BlindDef,
  BossRuleId,
  CardEnhancement,
  CharmDef,
  CharmId,
  CharmInstance,
  HandTypeId,
  PlayingCard,
  Rank,
  ShopItem,
  Suit,
} from "./jadehand-types"
import { ENHANCEMENT_META } from "./jadehand-types"

export interface HandBaseDef {
  id: HandTypeId
  name: string
  chips: number
  mult: number
  chipStep: number
  multStep: number
  scrollName: string
  desc: string
}

export const HAND_ORDER: HandTypeId[] = [
  "royal_flush",
  "straight_flush",
  "four_kind",
  "full_house",
  "flush",
  "straight",
  "three_kind",
  "two_pair",
  "pair",
  "high_card",
]

export const HAND_DEFS: Record<HandTypeId, HandBaseDef> = {
  high_card: {
    id: "high_card", name: "高牌", chips: 10, mult: 1, chipStep: 12, multStep: 1,
    scrollName: "孤注手记", desc: "任意单张最高点数牌",
  },
  pair: {
    id: "pair", name: "对子", chips: 18, mult: 2, chipStep: 16, multStep: 2,
    scrollName: "双榫牌谱", desc: "两张点数相同的牌",
  },
  two_pair: {
    id: "two_pair", name: "两对", chips: 28, mult: 3, chipStep: 20, multStep: 2,
    scrollName: "并蒂典籍", desc: "两组不同点数的对子",
  },
  three_kind: {
    id: "three_kind", name: "三条", chips: 36, mult: 4, chipStep: 22, multStep: 3,
    scrollName: "三才牌录", desc: "三张点数相同的牌",
  },
  straight: {
    id: "straight", name: "顺子", chips: 42, mult: 5, chipStep: 26, multStep: 3,
    scrollName: "连环谱", desc: "五张点数连续的牌（含 A2345）",
  },
  flush: {
    id: "flush", name: "同花", chips: 48, mult: 5, chipStep: 28, multStep: 3,
    scrollName: "纯色典", desc: "五张花色完全相同的牌",
  },
  full_house: {
    id: "full_house", name: "葫芦", chips: 58, mult: 6, chipStep: 30, multStep: 3,
    scrollName: "满堂策", desc: "三条外加一组对子",
  },
  four_kind: {
    id: "four_kind", name: "四条", chips: 80, mult: 8, chipStep: 36, multStep: 4,
    scrollName: "四柱志", desc: "四张点数相同的牌",
  },
  straight_flush: {
    id: "straight_flush", name: "同花顺", chips: 115, mult: 10, chipStep: 44, multStep: 5,
    scrollName: "御制连环", desc: "五张同花且连续的牌",
  },
  royal_flush: {
    id: "royal_flush", name: "皇家同花顺", chips: 160, mult: 14, chipStep: 56, multStep: 6,
    scrollName: "皇室绝响", desc: "同花色的 10-J-Q-K-A",
  },
}

export const CHARM_DEFS: Record<CharmId, CharmDef> = {
  brass_bell: {
    id: "brass_bell",
    name: "黄铜摇铃",
    short: "+18 筹码",
    desc: "每次出牌计分固定 +18 筹码。",
    rarity: "common",
    cost: 4,
    accent: "#d4a24c",
    icon: "bell",
  },
  crimson_knot: {
    id: "crimson_knot",
    name: "绯红绳结",
    short: "♥ +4 倍",
    desc: "每张计分的红桃牌额外 +4 倍率。",
    rarity: "common",
    cost: 5,
    accent: "#e11d48",
    icon: "heart",
  },
  obsidian_eye: {
    id: "obsidian_eye",
    name: "黑曜瞳印",
    short: "♠ +4 倍",
    desc: "每张计分的黑桃牌额外 +4 倍率。",
    rarity: "common",
    cost: 5,
    accent: "#64748b",
    icon: "spade",
  },
  gilt_diamond: {
    id: "gilt_diamond",
    name: "鎏金方棱",
    short: "♦ +30 筹",
    desc: "每张计分的方块牌额外 +30 筹码。",
    rarity: "common",
    cost: 5,
    accent: "#f59e0b",
    icon: "diamond",
  },
  clover_brooch: {
    id: "clover_brooch",
    name: "翠叶胸针",
    short: "♣ +4 倍",
    desc: "每张计分的梅花牌额外 +4 倍率。",
    rarity: "common",
    cost: 5,
    accent: "#10b981",
    icon: "club",
  },
  double_seal: {
    id: "double_seal",
    name: "双生火漆",
    short: "对子 +8 倍",
    desc: "打出对子、两对或葫芦时额外 +8 倍率。",
    rarity: "common",
    cost: 5,
    accent: "#c2410c",
    icon: "seal",
  },
  royal_cane: {
    id: "royal_cane",
    name: "爵士手杖",
    short: "人头 +5 倍",
    desc: "每张计分的 J / Q / K / A 额外 +5 倍率。",
    rarity: "uncommon",
    cost: 7,
    accent: "#b45309",
    icon: "crown",
  },
  amber_loupe: {
    id: "amber_loupe",
    name: "琥珀镜片",
    short: "≤3张 +65 筹",
    desc: "本次打出牌数不超过 3 张时，额外 +65 筹码。",
    rarity: "uncommon",
    cost: 6,
    accent: "#d97706",
    icon: "loupe",
  },
  velvet_die: {
    id: "velvet_die",
    name: "丝绒骰子",
    short: "顺/花 ×2.0",
    desc: "打出顺子、同花或同花顺时总倍率 ×2.0。",
    rarity: "rare",
    cost: 8,
    accent: "#9333ea",
    icon: "die",
  },
  iron_tally: {
    id: "iron_tally",
    name: "铸铁算盘",
    short: "余弃 +4 倍",
    desc: "当前每剩余 1 次弃牌机会，出牌时额外 +4 倍率。",
    rarity: "uncommon",
    cost: 6,
    accent: "#475569",
    icon: "abacus",
  },
  last_wager: {
    id: "last_wager",
    name: "孤注一掷",
    short: "末手 ×2.5",
    desc: "在剩余最后 1 次出牌时，总倍率直接 ×2.5。",
    rarity: "rare",
    cost: 8,
    accent: "#b91c1c",
    icon: "flame",
  },
  coin_press: {
    id: "coin_press",
    name: "压币铜模",
    short: "利息上限 +$5",
    desc: "每过一个盲注，存款利息结算上限提高 $5（每 $5 返 $1）。",
    rarity: "common",
    cost: 5,
    accent: "#ca8a04",
    icon: "coin",
  },
  jade_abacus: {
    id: "jade_abacus",
    name: "翡翠珠算",
    short: "≥4计分 ×1.6",
    desc: "当本次有效计分牌满 4 张及以上时，总倍率 ×1.6。",
    rarity: "rare",
    cost: 8,
    accent: "#059669",
    icon: "gem",
  },
  phoenix_wax: {
    id: "phoenix_wax",
    name: "赤金火漆",
    short: "印记 ×1.25",
    desc: "每次触发鎏金/绯釉/翠玉印记时额外 +12 筹码并 ×1.25 倍率。",
    rarity: "rare",
    cost: 9,
    accent: "#ea580c",
    icon: "wax",
  },
  gilt_ledger: {
    id: "gilt_ledger",
    name: "鎏金账簿",
    short: "每$5 +15 筹",
    desc: "账房存款每满 $5，每次出牌额外 +15 筹码（滚雪球经济流）。",
    rarity: "uncommon",
    cost: 6,
    accent: "#a16207",
    icon: "ledger",
  },
  growing_vine: {
    id: "growing_vine",
    name: "翡翠藤蔓",
    short: "顺/花成长 +倍",
    desc: "每次打出顺子、同花或同花顺，本徽章永久 +2 倍率并立即计分。",
    rarity: "rare",
    cost: 8,
    accent: "#047857",
    icon: "vine",
  },
  steel_anvil: {
    id: "steel_anvil",
    name: "精钢砧台",
    short: "弃牌成长 +筹",
    desc: "每次执行弃牌时本徽章永久 +12 筹码，每次出牌全部兑现。",
    rarity: "uncommon",
    cost: 6,
    accent: "#334155",
    icon: "anvil",
  },
  ace_monocle: {
    id: "ace_monocle",
    name: "单眼镜片",
    short: "A +35筹+4倍",
    desc: "每张计分的 A 额外 +35 筹码与 +4 倍率。",
    rarity: "uncommon",
    cost: 7,
    accent: "#0f766e",
    icon: "eye",
  },
  club_crown: {
    id: "club_crown",
    name: "黑金王冠",
    short: "留手K/Q ×1.25",
    desc: "结算时手牌中每留存 1 张 K 或 Q，总倍率额外 ×1.25。",
    rarity: "rare",
    cost: 9,
    accent: "#7c2d12",
    icon: "crown",
  },
  echo_pocket: {
    id: "echo_pocket",
    name: "怀表回响",
    short: "首牌重触发",
    desc: "本手第 1 张计分牌完整再触发一次牌面、印记与单牌徽章效果。",
    rarity: "rare",
    cost: 9,
    accent: "#4f46e5",
    icon: "watch",
  },
}

export const ALL_CHARM_IDS: CharmId[] = Object.keys(CHARM_DEFS) as CharmId[]

const BOSS_CYCLE: Array<{ name: string; rule: BossRuleId; hint: string }> = [
  { name: "封禁梅花", rule: "ban_clubs", hint: "梅花牌不计筹码与印记加成" },
  { name: "寡手牌局", rule: "small_hand", hint: "本轮手牌上限临时 -1" },
  { name: "封禁红桃", rule: "ban_hearts", hint: "红桃牌不计筹码与印记加成" },
  { name: "铁血高注", rule: "min_four", hint: "出牌少于 4 张时基础筹码减半" },
  { name: "封禁黑桃", rule: "ban_spades", hint: "黑桃牌不计筹码与印记加成" },
  { name: "翡翠庄家", rule: "grand_house", hint: "终幕高注局 · 弃牌次数 -1" },
]

export const TOTAL_ANTES = 6

/** 6 幕主线 + 无尽加赛（7 幕起指数跃升） */
const ANTE_BASE_TARGETS = [280, 720, 1650, 3400, 6800, 12500]

export function getBlindDef(ante: number, stage: 0 | 1 | 2): BlindDef {
  const safeAnte = Math.max(1, ante)
  const endless = safeAnte > TOTAL_ANTES
  const base = endless
    ? Math.round(ANTE_BASE_TARGETS[TOTAL_ANTES - 1] * Math.pow(2.15, safeAnte - TOTAL_ANTES))
    : ANTE_BASE_TARGETS[safeAnte - 1]

  if (stage === 0) {
    return {
      ante: safeAnte,
      stage: 0,
      kind: "small",
      name: "小盲注",
      target: Math.round(base * 1.0),
      reward: 3 + Math.min(8, safeAnte),
      bossRule: "none",
      endless,
    }
  }
  if (stage === 1) {
    return {
      ante: safeAnte,
      stage: 1,
      kind: "big",
      name: "大盲注",
      target: Math.round(base * 1.55),
      reward: 4 + Math.min(8, safeAnte),
      bossRule: "none",
      endless,
    }
  }
  const boss = BOSS_CYCLE[(safeAnte - 1) % BOSS_CYCLE.length]
  return {
    ante: safeAnte,
    stage: 2,
    kind: "boss",
    name: boss.name,
    target: Math.round(base * 2.25),
    reward: 6 + Math.min(10, safeAnte),
    bossRule: boss.rule,
    bossHint: boss.hint,
    endless,
  }
}

export function getNextBlindCoords(ante: number, stage: 0 | 1 | 2): { ante: number; stage: 0 | 1 | 2 } {
  if (stage === 0) return { ante, stage: 1 }
  if (stage === 1) return { ante, stage: 2 }
  return { ante: ante + 1, stage: 0 }
}

export function charmLiveSubLabel(ch: CharmInstance, money: number): string {
  const def = CHARM_DEFS[ch.id]
  if (ch.id === "growing_vine") return `当前 +${ch.stacks ?? 0} 倍`
  if (ch.id === "steel_anvil") return `当前 +${ch.stacks ?? 0} 筹`
  if (ch.id === "gilt_ledger") return `当前 +${Math.floor(money / 5) * 15} 筹`
  return def.short
}

export function createStandardDeck(): PlayingCard[] {
  const suits: Suit[] = ["S", "H", "D", "C"]
  const deck: PlayingCard[] = []
  let idx = 1
  for (const suit of suits) {
    for (let r = 2; r <= 14; r++) {
      deck.push({
        id: `c_${suit}_${r}_${idx++}`,
        suit,
        rank: r as Rank,
        enhancement: "none",
      })
    }
  }
  return deck
}

export function shuffleCards<T>(arr: T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

export function blankHandLevels(): Record<HandTypeId, number> {
  return {
    high_card: 1,
    pair: 1,
    two_pair: 1,
    three_kind: 1,
    straight: 1,
    flush: 1,
    full_house: 1,
    four_kind: 1,
    straight_flush: 1,
    royal_flush: 1,
  }
}

export function charmSellValue(id: CharmId): number {
  return Math.max(2, Math.floor(CHARM_DEFS[id].cost / 2))
}

let shopUid = 1

/** 生成俱乐部账房货架（2 枚徽章 + 2 份牌谱卷轴 + 1 枚定向蜡封 + 1 把牌库修剪剪刀） */
export function rollClubShop(ownedCharms: CharmInstance[]): ShopItem[] {
  const items: ShopItem[] = []
  const ownedIds = new Set(ownedCharms.map((c) => c.id))
  const pool = shuffleCards(ALL_CHARM_IDS.filter((id) => !ownedIds.has(id)))
  const fallbackPool = shuffleCards(ALL_CHARM_IDS)

  for (let i = 0; i < 2; i++) {
    const pick = pool[i] ?? fallbackPool[i]
    const def = CHARM_DEFS[pick]
    items.push({
      uid: `sh_${shopUid++}`,
      kind: "charm",
      title: def.name,
      badge: def.rarity === "rare" ? "稀有徽章" : def.rarity === "uncommon" ? "精良徽章" : "徽章",
      desc: def.desc,
      cost: def.cost,
      accent: def.accent,
      purchased: false,
      charmId: pick,
    })
  }

  const manualPool = shuffleCards<HandTypeId>([
    "pair", "two_pair", "three_kind", "straight", "flush", "full_house", "four_kind", "high_card",
  ])
  for (let i = 0; i < 2; i++) {
    const ht = manualPool[i]
    const def = HAND_DEFS[ht]
    items.push({
      uid: `sh_${shopUid++}`,
      kind: "manual",
      title: def.scrollName,
      badge: `升级 ${def.name}`,
      desc: `永久 +${def.chipStep} 筹码、+${def.multStep} 倍率`,
      cost: 3,
      accent: "#0d9488",
      purchased: false,
      handType: ht,
    })
  }

  // 定向蜡封：购入后从 5 张抽样牌中亲手挑选 1 张盖章
  const waxList = shuffleCards<CardEnhancement>(["foil", "ruby", "jade", "gold"])
  const wax = waxList[0]
  const wm = ENHANCEMENT_META[wax]
  items.push({
    uid: `sh_${shopUid++}`,
    kind: "wax",
    title: `${wm.name}蜡封`,
    badge: `定向印记 · ${wm.short}`,
    desc:
      wax === "jade"
        ? "从抽样牌中亲手挑 1 张盖「翠玉章」（计分 ×1.5）"
        : wax === "gold"
          ? "从抽样牌中亲手挑 1 张盖「金库印」（留手 +$3）"
          : wax === "ruby"
            ? "从抽样牌中亲手挑 1 张盖「绯釉面」（计分 +6 倍）"
            : "从抽样牌中亲手挑 1 张盖「鎏金边」（计分 +50 筹）",
    cost: wax === "jade" ? 5 : 4,
    accent: wm.color,
    purchased: false,
    enhancement: wax,
  })

  // 牌库修剪：永久删掉 1 张碍事低牌，提高同花/对子/顺子成型率
  items.push({
    uid: `sh_${shopUid++}`,
    kind: "trim",
    title: "黄铜裁牌剪",
    badge: "精简牌库",
    desc: "从抽样 5 张牌中永久移出 1 张牌，让核心花色与大牌更易上手。",
    cost: 4,
    accent: "#b91c1c",
    purchased: false,
  })

  return items
}
