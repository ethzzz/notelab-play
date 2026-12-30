"use client"
// 复古象牙白亚麻压纹扑克牌组件
// 全 SVG 精细绘制四花色与角标、人头牌纹章（J/Q/K）与 Wax 印记光泽，零 emoji。

import {
  ENHANCEMENT_META,
  rankLabel,
  SUIT_SYMBOL,
  type PlayingCard as CardData,
  type Suit,
} from "@play/lib/jadehand-types"

function SuitGlyph({ suit, size = 16 }: { suit: Suit; size?: number }) {
  if (suit === "H") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    )
  }
  if (suit === "D") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2L4.2 12 12 22l7.8-10L12 2z" />
      </svg>
    )
  }
  if (suit === "S") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2C9 7 4 10.2 4 14.2c0 2.6 2 4.5 4.4 4.5 1.3 0 2.3-.5 2.9-1.2-.2 1.8-.9 3.2-2.2 4.1h5.8c-1.3-.9-2-2.3-2.2-4.1.6.7 1.6 1.2 2.9 1.2 2.4 0 4.4-1.9 4.4-4.5C20 10.2 15 7 12 2z" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="12" cy="7.2" r="4.1" />
      <circle cx="7.4" cy="13.4" r="4.1" />
      <circle cx="16.6" cy="13.4" r="4.1" />
      <path d="M10.4 13.5h3.2L14.8 21H9.2l1.2-7.5z" />
    </svg>
  )
}

function CourtEmblem({ rank }: { rank: number }) {
  if (rank === 13) {
    return (
      <svg width="28" height="24" viewBox="0 0 28 24" fill="currentColor" opacity="0.88" aria-hidden>
        <path d="M3 18L1 6l7 5 6-8 6 8 7-5-2 12H3zm0 2h22v2.5H3V20z" />
      </svg>
    )
  }
  if (rank === 12) {
    return (
      <svg width="28" height="24" viewBox="0 0 28 24" fill="currentColor" opacity="0.88" aria-hidden>
        <path d="M14 2c2 3.2 2.8 6 2 8.5 1.9-1.1 3.7-2.2 5.4-4.5.3 3.2-.6 6.2-3 8.4H9.6C7.2 12.2 6.3 9.2 6.6 6c1.7 2.3 3.5 3.4 5.4 4.5-.8-2.5 0-5.3 2-8.5zM8 16.5h12l1.4 3.5H6.6L8 16.5z" />
      </svg>
    )
  }
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" opacity="0.88" aria-hidden>
      <path d="M12 2l2.6 5.2L20 8.5l-4 3.8 1 5.7-5-2.6L7 18l1-5.7-4-3.8 5.4-1.3L12 2z" />
    </svg>
  )
}

export function PlayingCardView({
  card,
  selected = false,
  scoring = false,
  willScore = false,
  activePop,
  debuffed = false,
  dimmed = false,
  compact = false,
  onClick,
}: {
  card: CardData
  selected?: boolean
  scoring?: boolean
  /** 选牌预览时标识该牌属于当前牌型的有效计分牌 */
  willScore?: boolean
  activePop?: { label: string; tone: "chip" | "mult" | "xmult" | "gold" | "warn" } | null
  debuffed?: boolean
  dimmed?: boolean
  compact?: boolean
  onClick?: () => void
}) {
  const isRed = card.suit === "H" || card.suit === "D"
  const enh = card.enhancement
  const enhMeta = ENHANCEMENT_META[enh]
  const label = rankLabel(card.rank)

  const finishClass =
    enh === "foil"
      ? "jh-card-foil"
      : enh === "ruby"
        ? "jh-card-ruby"
        : enh === "jade"
          ? "jh-card-jade"
          : enh === "gold"
            ? "jh-card-gold"
            : ""

  const classes = [
    "jh-card",
    isRed ? "jh-card-red" : "jh-card-black",
    finishClass,
    selected ? "jh-card-selected" : "",
    willScore ? "jh-card-willscore" : "",
    scoring ? "jh-card-scoring" : "",
    debuffed ? "jh-card-debuffed" : "",
    dimmed ? "jh-card-dimmed" : "",
    compact ? "jh-card-compact" : "",
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${SUIT_SYMBOL[card.suit]}${label}${enh !== "none" ? ` · ${enhMeta.name}` : ""}`}
      className={classes}
    >
      {/* 飘浮触发数值气泡 */}
      {activePop && (
        <span className={`jh-card-pop jh-pop-${activePop.tone}`}>{activePop.label}</span>
      )}

      {/* 左上角标 */}
      <span className="jh-corner-tl">
        <span className="jh-rank">{label}</span>
        <SuitGlyph suit={card.suit} size={compact ? 11 : 13} />
      </span>

      {/* 内框线（古典棉纸牌压纹） */}
      <span className="jh-inner-frame" aria-hidden>
        {card.rank >= 11 && card.rank <= 13 ? (
          <span className="jh-center-court">
            <CourtEmblem rank={card.rank} />
            <SuitGlyph suit={card.suit} size={compact ? 15 : 18} />
          </span>
        ) : card.rank === 14 ? (
          <span className="jh-center-ace">
            <SuitGlyph suit={card.suit} size={compact ? 26 : 34} />
          </span>
        ) : (
          <span className="jh-center-num">
            <SuitGlyph suit={card.suit} size={compact ? 20 : 25} />
          </span>
        )}
      </span>

      {/* 右下角倒置小标 */}
      <span className="jh-corner-br" aria-hidden>
        <span className="jh-rank">{label}</span>
        <SuitGlyph suit={card.suit} size={compact ? 10 : 11} />
      </span>

      {/* 选牌时有效计分牌微标 */}
      {willScore && !compact && enh === "none" && (
        <span className="jh-score-pip" aria-hidden />
      )}

      {/* 蜡封印记底签 */}
      {enh !== "none" && !compact && (
        <span
          className="jh-enh-tag"
          style={{
            backgroundColor: `${enhMeta.color}e6`,
          }}
        >
          {enhMeta.short}
        </span>
      )}

      {/* 首领封禁斜印 */}
      {debuffed && (
        <span className="jh-debuff-stamp" aria-hidden>
          封禁
        </span>
      )}
    </button>
  )
}
