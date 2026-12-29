// 《翡翠牌局》纯函数牌型判定与逐步连锁计分管线

import { CHARM_DEFS, HAND_DEFS } from "./jadehand-meta"
import {
  rankChipValue,
  type BossRuleId,
  type CharmInstance,
  type HandEval,
  type HandTypeId,
  type PlayingCard,
  type ScoringStep,
} from "./jadehand-types"

function round1(v: number): number {
  return Math.round(v * 10) / 10
}

/** 判定选中 1–5 张牌的最佳扑克牌型与有效计分牌 ID */
export function evaluateHand(cards: PlayingCard[], levels: Record<HandTypeId, number>): HandEval | null {
  if (cards.length === 0) return null
  const sorted = [...cards].sort((a, b) => b.rank - a.rank)

  const rankGroups = new Map<number, PlayingCard[]>()
  for (const c of sorted) {
    const arr = rankGroups.get(c.rank) ?? []
    arr.push(c)
    rankGroups.set(c.rank, arr)
  }
  const groups = [...rankGroups.values()].sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length
    return b[0].rank - a[0].rank
  })

  const isFlush = cards.length === 5 && cards.every((c) => c.suit === cards[0].suit)

  let isStraight = false
  let isRoyal = false
  if (cards.length === 5 && groups.length === 5) {
    const ranks = sorted.map((c) => c.rank)
    const normal = ranks[0] - ranks[4] === 4
    const wheel = ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2
    isStraight = normal || wheel
    if (isFlush && normal && ranks[0] === 14 && ranks[4] === 10) {
      isRoyal = true
    }
  }

  let type: HandTypeId = "high_card"
  let scoringCards: PlayingCard[] = [sorted[0]]

  if (isRoyal) {
    type = "royal_flush"
    scoringCards = sorted
  } else if (isFlush && isStraight) {
    type = "straight_flush"
    scoringCards = sorted
  } else if (groups[0].length === 4) {
    type = "four_kind"
    scoringCards = groups[0]
  } else if (groups[0].length === 3 && groups[1]?.length === 2) {
    type = "full_house"
    scoringCards = sorted
  } else if (isFlush) {
    type = "flush"
    scoringCards = sorted
  } else if (isStraight) {
    type = "straight"
    scoringCards = sorted
  } else if (groups[0].length === 3) {
    type = "three_kind"
    scoringCards = groups[0]
  } else if (groups[0].length === 2 && groups[1]?.length === 2) {
    type = "two_pair"
    scoringCards = [...groups[0], ...groups[1]]
  } else if (groups[0].length === 2) {
    type = "pair"
    scoringCards = groups[0]
  } else {
    type = "high_card"
    scoringCards = [sorted[0]]
  }

  const def = HAND_DEFS[type]
  const lv = Math.max(1, levels[type] ?? 1)
  return {
    type,
    name: def.name,
    scoringIds: scoringCards.map((c) => c.id),
    baseChips: def.chips + (lv - 1) * def.chipStep,
    baseMult: def.mult + (lv - 1) * def.multStep,
    level: lv,
  }
}

export function isCardDebuffed(card: PlayingCard, rule: BossRuleId): boolean {
  if (rule === "ban_clubs" && card.suit === "C") return true
  if (rule === "ban_hearts" && card.suit === "H") return true
  if (rule === "ban_spades" && card.suit === "S") return true
  return false
}

export interface ScorePlan {
  evalResult: HandEval
  steps: ScoringStep[]
  finalChips: number
  finalMult: number
  finalScore: number
}

/** 生成按播放顺序排列的连锁计分步骤（供 UI 逐卡/逐徽章弹跳暴涨） */
export function buildScorePlan(params: {
  played: PlayingCard[]
  evalResult: HandEval
  charms: CharmInstance[]
  bossRule: BossRuleId
  discardsLeft: number
  isFinalHand: boolean
}): ScorePlan {
  const { played, evalResult, charms, bossRule, discardsLeft, isFinalHand } = params
  const scoringSet = new Set(evalResult.scoringIds)
  const scoringCards = played.filter((c) => scoringSet.has(c.id))
  const hasCharmId = (id: string) => charms.some((ch) => ch.id === id)
  const hasPhoenix = hasCharmId("phoenix_wax")

  let chips = evalResult.baseChips
  let mult = evalResult.baseMult
  const steps: ScoringStep[] = []

  // 若首领盲注要求至少 4 张牌且不足，基础筹码折半
  if (bossRule === "min_four" && played.length < 4) {
    chips = Math.max(1, Math.floor(chips / 2))
    steps.push({
      kind: "boss_penalty",
      label: "铁血折半",
      tone: "warn",
      chipsAfter: chips,
      multAfter: mult,
    })
  }

  // 1) 逐张结算计分牌 → 印记 → 按牌面触发的徽章
  for (const card of scoringCards) {
    if (isCardDebuffed(card, bossRule)) {
      steps.push({
        kind: "boss_penalty",
        targetId: card.id,
        label: "受封禁",
        tone: "warn",
        chipsAfter: chips,
        multAfter: mult,
      })
      continue
    }

    const cv = rankChipValue(card.rank)
    chips += cv
    steps.push({
      kind: "card",
      targetId: card.id,
      label: `+${cv}`,
      tone: "chip",
      chipsAfter: chips,
      multAfter: mult,
    })

    // 牌面蜡封印记结算
    if (card.enhancement === "foil") {
      chips += 50
      steps.push({
        kind: "enhance",
        targetId: card.id,
        label: "+50 筹",
        tone: "chip",
        chipsAfter: chips,
        multAfter: mult,
      })
    } else if (card.enhancement === "ruby") {
      mult = round1(mult + 6)
      steps.push({
        kind: "enhance",
        targetId: card.id,
        label: "+6 倍",
        tone: "mult",
        chipsAfter: chips,
        multAfter: mult,
      })
    } else if (card.enhancement === "jade") {
      mult = round1(mult * 1.5)
      steps.push({
        kind: "enhance",
        targetId: card.id,
        label: "×1.5",
        tone: "xmult",
        chipsAfter: chips,
        multAfter: mult,
      })
    }

    // 赤金火漆联动：每次触发非素面/非金库印记额外增益
    if (hasPhoenix && (card.enhancement === "foil" || card.enhancement === "ruby" || card.enhancement === "jade")) {
      const ph = charms.find((c) => c.id === "phoenix_wax")
      chips += 12
      mult = round1(mult * 1.25)
      steps.push({
        kind: "charm",
        targetId: ph?.uid,
        label: "×1.25",
        tone: "xmult",
        chipsAfter: chips,
        multAfter: mult,
      })
    }

    // 花色与人头牌徽章（按徽章栏从左到右顺序触发）
    for (const ch of charms) {
      if (ch.id === "crimson_knot" && card.suit === "H") {
        mult = round1(mult + 4)
        steps.push({ kind: "charm", targetId: ch.uid, label: "+4 倍", tone: "mult", chipsAfter: chips, multAfter: mult })
      } else if (ch.id === "obsidian_eye" && card.suit === "S") {
        mult = round1(mult + 4)
        steps.push({ kind: "charm", targetId: ch.uid, label: "+4 倍", tone: "mult", chipsAfter: chips, multAfter: mult })
      } else if (ch.id === "gilt_diamond" && card.suit === "D") {
        chips += 30
        steps.push({ kind: "charm", targetId: ch.uid, label: "+30 筹", tone: "chip", chipsAfter: chips, multAfter: mult })
      } else if (ch.id === "clover_brooch" && card.suit === "C") {
        mult = round1(mult + 4)
        steps.push({ kind: "charm", targetId: ch.uid, label: "+4 倍", tone: "mult", chipsAfter: chips, multAfter: mult })
      } else if (ch.id === "royal_cane" && card.rank >= 11) {
        mult = round1(mult + 5)
        steps.push({ kind: "charm", targetId: ch.uid, label: "+5 倍", tone: "mult", chipsAfter: chips, multAfter: mult })
      }
    }
  }

  // 2) 全局型 / 牌型型徽章（严格从左到右，加法先于乘法直观易读）
  const isPairLike = evalResult.type === "pair" || evalResult.type === "two_pair" || evalResult.type === "full_house"
  const isSeqOrFlush =
    evalResult.type === "straight" ||
    evalResult.type === "flush" ||
    evalResult.type === "straight_flush" ||
    evalResult.type === "royal_flush"

  for (const ch of charms) {
    const def = CHARM_DEFS[ch.id]
    if (ch.id === "brass_bell") {
      chips += 18
      steps.push({ kind: "charm", targetId: ch.uid, label: "+18 筹", tone: "chip", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "double_seal" && isPairLike) {
      mult = round1(mult + 8)
      steps.push({ kind: "charm", targetId: ch.uid, label: "+8 倍", tone: "mult", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "amber_loupe" && played.length <= 3) {
      chips += 65
      steps.push({ kind: "charm", targetId: ch.uid, label: "+65 筹", tone: "chip", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "iron_tally" && discardsLeft > 0) {
      const bonus = discardsLeft * 4
      mult = round1(mult + bonus)
      steps.push({ kind: "charm", targetId: ch.uid, label: `+${bonus} 倍`, tone: "mult", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "jade_abacus" && scoringCards.length >= 4) {
      mult = round1(mult * 1.6)
      steps.push({ kind: "charm", targetId: ch.uid, label: "×1.6", tone: "xmult", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "velvet_die" && isSeqOrFlush) {
      mult = round1(mult * 2.0)
      steps.push({ kind: "charm", targetId: ch.uid, label: "×2.0", tone: "xmult", chipsAfter: chips, multAfter: mult })
    } else if (ch.id === "last_wager" && isFinalHand) {
      mult = round1(mult * 2.5)
      steps.push({ kind: "charm", targetId: ch.uid, label: "×2.5", tone: "xmult", chipsAfter: chips, multAfter: mult })
    } else if (def && ch.id === "coin_press") {
      // 利息型徽章在过关结算生效，出牌阶段不占跳拍
    }
  }

  const finalScore = Math.round(chips * mult)
  steps.push({
    kind: "final",
    label: finalScore.toLocaleString("en-US"),
    tone: "gold",
    chipsAfter: chips,
    multAfter: mult,
  })

  return {
    evalResult,
    steps,
    finalChips: chips,
    finalMult: mult,
    finalScore,
  }
}
