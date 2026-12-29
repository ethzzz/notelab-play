"use client"
// 《翡翠牌局》（/play/jadehand）
// - 墨绿羊毛呢绒俱乐部牌桌 + 象牙白棉纸压纹扑克牌 + 珐琅徽章 × 蜡封印记连锁爆分肉鸽；
// - 6 幕 × 3 盲注（含 6 条首领规则）、14 枚徽章、10 种牌型升级卷轴、4 类牌面蜡封印记；
// - 双轨存档（登录云端 MySQL / 游客 localStorage c_game_jadehand）。

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Calculator,
  Club,
  Coins,
  Crown,
  Diamond,
  Dices,
  Flame,
  Gem,
  Heart,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Spade,
  Sparkles,
  Stamp,
  Store,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { track } from "@shared/track"
import { jadeAudio } from "@play/lib/jadehand-audio"
import {
  blankHandLevels,
  CHARM_DEFS,
  charmSellValue,
  createStandardDeck,
  getBlindDef,
  HAND_DEFS,
  HAND_ORDER,
  rollClubShop,
  shuffleCards,
  TOTAL_ANTES,
} from "@play/lib/jadehand-meta"
import { buildScorePlan, evaluateHand, isCardDebuffed } from "@play/lib/jadehand-rules"
import { blankJadeSave, loadJadeSave, saveJadeSave } from "@play/lib/jadehand-save"
import {
  ENHANCEMENT_META,
  GAME_CODE,
  type CardEnhancement,
  type CharmDef,
  type CharmInstance,
  type GamePhase,
  type HandTypeId,
  type JadeHandSave,
  type PlayingCard,
  type RoundReceipt,
  type ShopItem,
} from "@play/lib/jadehand-types"
import { PlayingCardView } from "./components/PlayingCard"
import "./jadehand.css"

const MAX_CHARMS = 5
const BASE_HAND_SIZE = 8
const BASE_HANDS = 4
const BASE_DISCARDS = 3
const REROLL_COST = 5

const PREVIEW_CARDS: PlayingCard[] = [
  { id: "pv_1", suit: "H", rank: 10, enhancement: "none" },
  { id: "pv_2", suit: "H", rank: 11, enhancement: "foil" },
  { id: "pv_3", suit: "H", rank: 12, enhancement: "none" },
  { id: "pv_4", suit: "H", rank: 13, enhancement: "ruby" },
  { id: "pv_5", suit: "H", rank: 14, enhancement: "jade" },
]

function CharmIcon({ icon, size = 15 }: { icon: CharmDef["icon"]; size?: number }) {
  switch (icon) {
    case "bell": return <Bell size={size} />
    case "heart": return <Heart size={size} fill="currentColor" />
    case "spade": return <Spade size={size} fill="currentColor" />
    case "diamond": return <Diamond size={size} fill="currentColor" />
    case "club": return <Club size={size} fill="currentColor" />
    case "seal": return <Stamp size={size} />
    case "crown": return <Crown size={size} />
    case "loupe": return <Search size={size} />
    case "die": return <Dices size={size} />
    case "abacus": return <Calculator size={size} />
    case "flame": return <Flame size={size} />
    case "coin": return <Coins size={size} />
    case "gem": return <Gem size={size} />
    case "wax": return <Sparkles size={size} />
  }
}

type SortMode = "rank" | "suit"
const SUIT_RANK: Record<PlayingCard["suit"], number> = { S: 4, H: 3, D: 2, C: 1 }

function sortHand(cards: PlayingCard[], mode: SortMode): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === "suit" && a.suit !== b.suit) return SUIT_RANK[b.suit] - SUIT_RANK[a.suit]
    if (b.rank !== a.rank) return b.rank - a.rank
    return SUIT_RANK[b.suit] - SUIT_RANK[a.suit]
  })
}

export default function JadeHandPage() {
  const [phase, setPhase] = useState<GamePhase>("title")
  const [ante, setAnte] = useState(1)
  const [stage, setStage] = useState<0 | 1 | 2>(0)
  const [money, setMoney] = useState(6)
  const [blindScore, setBlindScore] = useState(0)
  const [runTotalScore, setRunTotalScore] = useState(0)
  const [handsLeft, setHandsLeft] = useState(BASE_HANDS)
  const [discardsLeft, setDiscardsLeft] = useState(BASE_DISCARDS)

  const [masterDeck, setMasterDeck] = useState<PlayingCard[]>([])
  const [drawPile, setDrawPile] = useState<PlayingCard[]>([])
  const [hand, setHand] = useState<PlayingCard[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sortMode, setSortMode] = useState<SortMode>("rank")

  const [charms, setCharms] = useState<CharmInstance[]>([])
  const [handLevels, setHandLevels] = useState<Record<HandTypeId, number>>(blankHandLevels)
  const [shopItems, setShopItems] = useState<ShopItem[]>([])
  const [receipt, setReceipt] = useState<RoundReceipt | null>(null)
  const [shopHint, setShopHint] = useState<string>("")

  // 逐步连锁计分动画态
  const [playedRow, setPlayedRow] = useState<PlayingCard[]>([])
  const [scoringLabel, setScoringLabel] = useState<string>("")
  const [dispChips, setDispChips] = useState(0)
  const [dispMult, setDispMult] = useState(0)
  const [chipBump, setChipBump] = useState(false)
  const [multBump, setMultBump] = useState(false)
  const [slamScore, setSlamScore] = useState<number | null>(null)
  const [activeCardId, setActiveCardId] = useState<string | null>(null)
  const [activeCharmUid, setActiveCharmUid] = useState<string | null>(null)
  const [cardPop, setCardPop] = useState<{ id: string; label: string; tone: "chip" | "mult" | "xmult" | "gold" | "warn" } | null>(null)
  const [charmPop, setCharmPop] = useState<{ uid: string; label: string; tone: "chip" | "mult" | "xmult" | "gold" | "warn" } | null>(null)

  // 辅助界面态
  const [muted, setMuted] = useState(false)
  const [refOpen, setRefOpen] = useState(false)
  const [pausedFrom, setPausedFrom] = useState<GamePhase>("playing")
  const [inspectCharmUid, setInspectCharmUid] = useState<string | null>(null)

  // 战绩统计
  const [bestHandScore, setBestHandScore] = useState(0)
  const [bestHandName, setBestHandName] = useState("")
  const [handsPlayedRun, setHandsPlayedRun] = useState(0)
  const [savedMeta, setSavedMeta] = useState<JadeHandSave>(blankJadeSave())
  const [isNewBest, setIsNewBest] = useState(false)

  const saveRef = useRef<JadeHandSave>(blankJadeSave())
  const timersRef = useRef<number[]>([])
  const charmUidRef = useRef(1)

  const blind = useMemo(() => getBlindDef(ante, stage), [ante, stage])
  const effectiveHandSize = blind.bossRule === "small_hand" ? BASE_HAND_SIZE - 1 : BASE_HAND_SIZE

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) window.clearTimeout(t)
    timersRef.current = []
  }, [])

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
  }, [])

  useEffect(() => {
    let alive = true
    loadJadeSave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        setSavedMeta(s)
      })
      .catch(() => {})
    return () => {
      alive = false
      clearTimers()
    }
  }, [clearTimers])

  const persistProgress = useCallback(
    (patch: {
      totalScore: number
      handScore: number
      handName: string
      anteReached: number
      handsDelta: number
      finished: boolean
      won: boolean
    }) => {
      const cur = saveRef.current
      const next: JadeHandSave = {
        ...cur,
        runs: cur.runs + (patch.finished ? 1 : 0),
        wins: cur.wins + (patch.won ? 1 : 0),
        bestScore: Math.max(cur.bestScore, patch.totalScore),
        bestHandScore: Math.max(cur.bestHandScore, patch.handScore),
        bestHandName: patch.handScore >= cur.bestHandScore && patch.handName ? patch.handName : cur.bestHandName,
        bestAnte: Math.max(cur.bestAnte, patch.anteReached),
        totalHandsPlayed: cur.totalHandsPlayed + patch.handsDelta,
        updatedAt: Date.now(),
      }
      if (patch.totalScore > cur.bestScore && patch.totalScore > 0) {
        setIsNewBest(true)
      }
      saveRef.current = next
      setSavedMeta(next)
      void saveJadeSave(next)
    },
    [],
  )

  const selectedCards = useMemo(
    () => hand.filter((c) => selectedIds.includes(c.id)),
    [hand, selectedIds],
  )

  const previewEval = useMemo(
    () => (phase === "playing" ? evaluateHand(selectedCards, handLevels) : null),
    [phase, selectedCards, handLevels],
  )

  const dealFreshBlind = useCallback(
    (deckSource: PlayingCard[], nextAnte: number, nextStage: 0 | 1 | 2, mode: SortMode) => {
      const b = getBlindDef(nextAnte, nextStage)
      const shuffled = shuffleCards(deckSource)
      const hSize = b.bossRule === "small_hand" ? BASE_HAND_SIZE - 1 : BASE_HAND_SIZE
      const drawn = shuffled.slice(0, hSize)
      const rest = shuffled.slice(hSize)

      setAnte(nextAnte)
      setStage(nextStage)
      setBlindScore(0)
      setHandsLeft(BASE_HANDS)
      setDiscardsLeft(b.bossRule === "grand_house" ? BASE_DISCARDS - 1 : BASE_DISCARDS)
      setDrawPile(rest)
      setHand(sortHand(drawn, mode))
      setSelectedIds([])
      setPlayedRow([])
      setSlamScore(null)
      setScoringLabel("")
      setActiveCardId(null)
      setActiveCharmUid(null)
      setCardPop(null)
      setCharmPop(null)
      setInspectCharmUid(null)
      setPhase("playing")
      jadeAudio.playShuffle()
    },
    [],
  )

  const startNewRun = useCallback(() => {
    jadeAudio.unlock()
    track("game_start", { game: GAME_CODE })
    clearTimers()
    const freshDeck = createStandardDeck()
    // 开局赠 1 枚基础「黄铜摇铃」让玩家第一手就感受连锁弹跳爽感
    const starter: CharmInstance[] = [{ uid: `ch_${charmUidRef.current++}`, id: "brass_bell" }]
    setMasterDeck(freshDeck)
    setCharms(starter)
    setHandLevels(blankHandLevels())
    setMoney(6)
    setRunTotalScore(0)
    setBestHandScore(0)
    setBestHandName("")
    setHandsPlayedRun(0)
    setIsNewBest(false)
    setReceipt(null)
    setShopHint("")
    setRefOpen(false)
    dealFreshBlind(freshDeck, 1, 0, sortMode)
  }, [clearTimers, dealFreshBlind, sortMode])

  const toggleSelect = useCallback(
    (id: string) => {
      if (phase !== "playing") return
      jadeAudio.unlock()
      setSelectedIds((prev) => {
        if (prev.includes(id)) {
          jadeAudio.playSelect(false)
          return prev.filter((x) => x !== id)
        }
        if (prev.length >= 5) return prev
        jadeAudio.playSelect(true)
        return [...prev, id]
      })
    },
    [phase],
  )

  const handleSort = useCallback((mode: SortMode) => {
    jadeAudio.unlock()
    jadeAudio.playSelect(true)
    setSortMode(mode)
    setHand((prev) => sortHand(prev, mode))
  }, [])

  const handleDiscard = useCallback(() => {
    if (phase !== "playing" || selectedIds.length === 0 || discardsLeft <= 0) return
    jadeAudio.unlock()
    jadeAudio.playShuffle()
    const kept = hand.filter((c) => !selectedIds.includes(c.id))
    const need = Math.max(0, effectiveHandSize - kept.length)
    const drawn = drawPile.slice(0, need)
    const rest = drawPile.slice(need)
    setDrawPile(rest)
    setHand(sortHand([...kept, ...drawn], sortMode))
    setSelectedIds([])
    setDiscardsLeft((d) => d - 1)
  }, [phase, selectedIds, discardsLeft, hand, effectiveHandSize, drawPile, sortMode])

  const handlePlayHand = useCallback(() => {
    if (phase !== "playing" || selectedIds.length === 0 || handsLeft <= 0) return
    const played = hand.filter((c) => selectedIds.includes(c.id))
    const evalResult = evaluateHand(played, handLevels)
    if (!evalResult) return

    jadeAudio.unlock()
    jadeAudio.playShuffle()
    clearTimers()

    const remainingHands = handsLeft - 1
    const remainingHandCards = hand.filter((c) => !selectedIds.includes(c.id))

    const plan = buildScorePlan({
      played,
      evalResult,
      charms,
      bossRule: blind.bossRule,
      discardsLeft,
      isFinalHand: remainingHands === 0,
    })

    setPhase("scoring")
    setHandsLeft(remainingHands)
    setHandsPlayedRun((n) => n + 1)
    setSelectedIds([])
    setHand(remainingHandCards)
    setPlayedRow(played)
    setScoringLabel(`${evalResult.name} Lv.${evalResult.level}`)
    setDispChips(evalResult.baseChips)
    setDispMult(evalResult.baseMult)
    setSlamScore(null)
    setActiveCardId(null)
    setActiveCharmUid(null)
    setCardPop(null)
    setCharmPop(null)

    const stepDelay = plan.steps.length > 8 ? 255 : 335
    let delay = 220

    plan.steps.forEach((step, idx) => {
      schedule(() => {
        setDispChips(step.chipsAfter)
        setDispMult(step.multAfter)

        if (step.kind === "final") {
          setActiveCardId(null)
          setActiveCharmUid(null)
          setCardPop(null)
          setCharmPop(null)
          setSlamScore(plan.finalScore)
          jadeAudio.playSlam(plan.finalScore >= blind.target * 0.45)
          return
        }

        if (step.tone === "chip") {
          setChipBump(true)
          window.setTimeout(() => setChipBump(false), 140)
          jadeAudio.playChipStep(idx)
        } else if (step.tone === "mult") {
          setMultBump(true)
          window.setTimeout(() => setMultBump(false), 140)
          jadeAudio.playMultStep(idx)
        } else if (step.tone === "xmult") {
          setMultBump(true)
          window.setTimeout(() => setMultBump(false), 180)
          jadeAudio.playXMult(idx)
        }

        if ((step.kind === "card" || step.kind === "enhance" || step.kind === "boss_penalty") && step.targetId) {
          setActiveCardId(step.targetId)
          setActiveCharmUid(null)
          setCharmPop(null)
          setCardPop({ id: step.targetId, label: step.label, tone: step.tone })
        } else if (step.kind === "charm" && step.targetId) {
          setActiveCharmUid(step.targetId)
          setActiveCardId(null)
          setCardPop(null)
          setCharmPop({ uid: step.targetId, label: step.label, tone: step.tone })
        }
      }, delay)
      delay += step.kind === "final" ? 680 : stepDelay
    })

    // 整手结算收尾
    schedule(() => {
      const newBlindScore = blindScore + plan.finalScore
      const newRunTotal = runTotalScore + plan.finalScore
      const newBestHand = plan.finalScore > bestHandScore ? plan.finalScore : bestHandScore
      const newBestName = plan.finalScore > bestHandScore ? evalResult.name : bestHandName

      setBlindScore(newBlindScore)
      setRunTotalScore(newRunTotal)
      setBestHandScore(newBestHand)
      setBestHandName(newBestName)
      setActiveCardId(null)
      setActiveCharmUid(null)
      setCardPop(null)
      setCharmPop(null)

      if (newBlindScore >= blind.target) {
        // 过关结算奖励 + 金库印手牌留存奖励 + 存款利息
        const goldCardsHeld = remainingHandCards.filter(
          (c) => c.enhancement === "gold" && !isCardDebuffed(c, blind.bossRule),
        ).length
        const interestCap = charms.some((c) => c.id === "coin_press") ? 10 : 5
        const interestBonus = Math.min(interestCap, Math.floor(money / 5))
        const handsBonus = remainingHands
        const totalEarned = blind.reward + handsBonus + interestBonus + goldCardsHeld * 3
        const nextMoney = money + totalEarned
        setMoney(nextMoney)
        jadeAudio.playClear()

        const isFinalWin = ante === TOTAL_ANTES && stage === 2
        persistProgress({
          totalScore: newRunTotal,
          handScore: newBestHand,
          handName: newBestName,
          anteReached: ante,
          handsDelta: 1,
          finished: isFinalWin,
          won: isFinalWin,
        })

        if (isFinalWin) {
          setPhase("victory")
        } else {
          setReceipt({
            blindName: `第 ${ante} 幕 · ${blind.name}`,
            score: newBlindScore,
            target: blind.target,
            baseReward: blind.reward + goldCardsHeld * 3,
            handsBonus,
            interestBonus,
            totalEarned,
          })
          setPhase("round_clear")
        }
        return
      }

      if (remainingHands <= 0) {
        jadeAudio.playFail()
        persistProgress({
          totalScore: newRunTotal,
          handScore: newBestHand,
          handName: newBestName,
          anteReached: ante,
          handsDelta: 1,
          finished: true,
          won: false,
        })
        setPhase("gameover")
        return
      }

      // 补牌继续下一手
      const need = Math.max(0, effectiveHandSize - remainingHandCards.length)
      const drawn = drawPile.slice(0, need)
      const rest = drawPile.slice(need)
      setDrawPile(rest)
      setHand(sortHand([...remainingHandCards, ...drawn], sortMode))
      setPlayedRow([])
      setSlamScore(null)
      setScoringLabel("")
      setPhase("playing")
      jadeAudio.playShuffle()
    }, delay)
  }, [
    phase,
    selectedIds,
    handsLeft,
    hand,
    handLevels,
    clearTimers,
    charms,
    blind,
    discardsLeft,
    schedule,
    blindScore,
    runTotalScore,
    bestHandScore,
    bestHandName,
    money,
    ante,
    stage,
    persistProgress,
    effectiveHandSize,
    drawPile,
    sortMode,
  ])

  const enterShop = useCallback(() => {
    jadeAudio.unlock()
    jadeAudio.playCoin()
    setShopItems(rollClubShop(charms))
    setShopHint("")
    setInspectCharmUid(null)
    setPhase("shop")
  }, [charms])

  const buyShopItem = useCallback(
    (item: ShopItem) => {
      if (item.purchased || money < item.cost) return
      jadeAudio.unlock()
      if (item.kind === "charm" && item.charmId) {
        if (charms.length >= MAX_CHARMS) {
          setShopHint("徽章架已满（5/5），先点击上方徽章卖出腾位。")
          return
        }
        setCharms((prev) => [...prev, { uid: `ch_${charmUidRef.current++}`, id: item.charmId! }])
        setShopHint(`已佩戴「${item.title}」`)
      } else if (item.kind === "manual" && item.handType) {
        setHandLevels((prev) => ({ ...prev, [item.handType!]: (prev[item.handType!] ?? 1) + 1 }))
        setShopHint(`「${HAND_DEFS[item.handType].name}」升至 Lv.${(handLevels[item.handType] ?? 1) + 1}`)
      } else if (item.kind === "wax" && item.enhancement) {
        const enh: CardEnhancement = item.enhancement
        const count = enh === "jade" ? 1 : 2
        setMasterDeck((prev) => {
          const plainIdx = shuffleCards(prev.map((c, idx) => (c.enhancement === "none" ? idx : -1)).filter((i) => i >= 0))
          const picked = new Set(plainIdx.slice(0, count))
          if (picked.size === 0 && prev.length > 0) picked.add(Math.floor(Math.random() * prev.length))
          return prev.map((c, idx) => (picked.has(idx) ? { ...c, enhancement: enh } : c))
        })
        setShopHint(`已为 ${count} 张牌盖章「${ENHANCEMENT_META[enh].name}」`)
      }
      jadeAudio.playCoin()
      setMoney((m) => m - item.cost)
      setShopItems((prev) => prev.map((it) => (it.uid === item.uid ? { ...it, purchased: true } : it)))
    },
    [money, charms.length, handLevels],
  )

  const handleRerollShop = useCallback(() => {
    if (money < REROLL_COST) return
    jadeAudio.unlock()
    jadeAudio.playShuffle()
    setMoney((m) => m - REROLL_COST)
    setShopItems(rollClubShop(charms))
    setShopHint("账房已换上新货")
  }, [money, charms])

  const handleSellCharm = useCallback((uid: string) => {
    const target = charms.find((c) => c.uid === uid)
    if (!target) return
    jadeAudio.unlock()
    jadeAudio.playCoin()
    const val = charmSellValue(target.id)
    setMoney((m) => m + val)
    setCharms((prev) => prev.filter((c) => c.uid !== uid))
    setInspectCharmUid(null)
    setShopHint(`已卖出「${CHARM_DEFS[target.id].name}」+${val}`)
  }, [charms])

  const proceedNextBlind = useCallback(() => {
    jadeAudio.unlock()
    let nextAnte = ante
    let nextStage: 0 | 1 | 2 = stage
    if (stage === 0) nextStage = 1
    else if (stage === 1) nextStage = 2
    else {
      nextAnte = Math.min(TOTAL_ANTES, ante + 1)
      nextStage = 0
    }
    dealFreshBlind(masterDeck, nextAnte, nextStage, sortMode)
  }, [ante, stage, dealFreshBlind, masterDeck, sortMode])

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev
      jadeAudio.setMuted(next)
      return next
    })
  }, [])

  const togglePause = useCallback(() => {
    if (phase === "paused") {
      setPhase(pausedFrom)
      return
    }
    if (phase === "playing") {
      setPausedFrom("playing")
      setPhase("paused")
    }
  }, [phase, pausedFrom])

  // 键盘快捷键支持
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyM") toggleMute()
      else if (e.code === "KeyR" && phase !== "title") setRefOpen((o) => !o)
      else if (e.code === "Escape") {
        if (refOpen) setRefOpen(false)
        else if (inspectCharmUid) setInspectCharmUid(null)
        else togglePause()
      } else if (e.code === "KeyP") togglePause()
      else if (e.code === "Space" && phase === "playing" && selectedIds.length > 0) {
        e.preventDefault()
        handlePlayHand()
      } else if (e.code === "KeyD" && phase === "playing" && selectedIds.length > 0 && discardsLeft > 0) {
        handleDiscard()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [toggleMute, phase, refOpen, inspectCharmUid, togglePause, selectedIds.length, discardsLeft, handlePlayHand, handleDiscard])

  const blindPct = Math.min(100, Math.round((blindScore / Math.max(1, blind.target)) * 100))
  const blindCleared = blindScore >= blind.target
  const inspectedCharm = inspectCharmUid ? charms.find((c) => c.uid === inspectCharmUid) ?? null : null

  return (
    <div className="jh-root">
      <div className="jh-felt-table">
        {/* ==================== 顶部黄铜盲注计分栏 ==================== */}
        <header className="jh-topbar">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="shrink-0">
              <div className="jh-eyebrow">
                第 {ante}/{TOTAL_ANTES} 幕 · {blind.kind === "boss" ? "首领局" : blind.name}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-[#fef3c7] sm:text-base">{blind.name}</span>
                {blind.bossHint && (
                  <span className="rounded border border-rose-400/45 bg-rose-950/75 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                    {blind.bossHint}
                  </span>
                )}
              </div>
            </div>

            <div className="hidden min-w-[140px] max-w-[260px] flex-1 flex-col gap-1 sm:flex">
              <div className="flex justify-between text-[11px] text-[#dbc59b]">
                <span>目标进度</span>
                <span className="jh-mono font-bold text-[#fde68a]">
                  {blindScore.toLocaleString("en-US")} / {blind.target.toLocaleString("en-US")}
                </span>
              </div>
              <div className="jh-meter-track">
                <div
                  className={`jh-meter-fill ${blindCleared ? "jh-meter-fill-clear" : ""}`}
                  style={{ width: `${blindPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="jh-mono inline-flex items-center gap-1 rounded-lg border border-[#d4a24c]/35 bg-black/40 px-2.5 py-1 text-xs font-extrabold text-[#fde047]">
              <Coins size={12} />${money}
            </span>
            <button
              type="button"
              onClick={() => setRefOpen(true)}
              aria-label="查看牌型谱与余牌"
              title="牌型谱 (R)"
              className="jh-icon-btn"
            >
              <BookOpen size={14} />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "开启音效" : "静音"}
              title="音效 (M)"
              className="jh-icon-btn"
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <button
              type="button"
              onClick={togglePause}
              aria-label="暂停"
              title="暂停 (P)"
              className="jh-icon-btn"
            >
              {phase === "paused" ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>

          {/* 移动端独立细进度条 */}
          <div className="flex w-full items-center gap-2 sm:hidden">
            <div className="jh-meter-track flex-1">
              <div
                className={`jh-meter-fill ${blindCleared ? "jh-meter-fill-clear" : ""}`}
                style={{ width: `${blindPct}%` }}
              />
            </div>
            <span className="jh-mono shrink-0 text-[11px] font-bold text-[#fde68a]">
              {blindScore.toLocaleString("en-US")}/{blind.target.toLocaleString("en-US")}
            </span>
          </div>
        </header>

        {/* ==================== 珐琅牌桌徽章架（最多 5 枚） ==================== */}
        <section className="jh-charm-shelf" aria-label="已佩戴徽章">
          {charms.map((ch) => {
            const def = CHARM_DEFS[ch.id]
            const isHit = activeCharmUid === ch.uid
            const pop = charmPop?.uid === ch.uid ? charmPop : null
            return (
              <button
                key={ch.uid}
                type="button"
                onClick={() => setInspectCharmUid((cur) => (cur === ch.uid ? null : ch.uid))}
                title={`${def.name}：${def.desc}`}
                className={`jh-charm ${isHit ? "jh-charm-hit" : ""}`}
              >
                {pop && (
                  <span className={`jh-charm-pop jh-pop-${pop.tone}`}>{pop.label}</span>
                )}
                <span className="jh-charm-icon" style={{ background: def.accent }}>
                  <CharmIcon icon={def.icon} size={14} />
                </span>
                <span className="flex min-w-0 flex-col items-start text-left">
                  <span className="truncate text-[11.5px] font-bold text-[#fef3c7]">{def.name}</span>
                  <span className="truncate text-[10px] font-semibold text-[#e6c57a]">{def.short}</span>
                </span>
              </button>
            )
          })}
          {Array.from({ length: Math.max(0, MAX_CHARMS - charms.length) }).map((_, i) => (
            <div key={i} className="jh-charm-slot-empty">
              徽章槽
            </div>
          ))}
        </section>

        {/* ==================== 徽章查看 / 卖出轻条 ==================== */}
        {inspectedCharm && (
          <div className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[#d4a24c]/45 bg-[#24160e]/95 px-3 py-1.5 text-xs shadow-lg">
            <strong className="text-[#fde68a]">{CHARM_DEFS[inspectedCharm.id].name}</strong>
            <span className="text-[#e2cfa9]">{CHARM_DEFS[inspectedCharm.id].desc}</span>
            <button
              type="button"
              onClick={() => handleSellCharm(inspectedCharm.uid)}
              className="inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-900/55 px-2 py-0.5 text-[11px] font-bold text-rose-100 hover:bg-rose-800/75"
            >
              卖出 +${charmSellValue(inspectedCharm.id)}
            </button>
            <button
              type="button"
              aria-label="关闭说明"
              onClick={() => setInspectCharmUid(null)}
              className="text-[#cbb082] hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* ==================== 中央计分舞台 ==================== */}
        <section className="jh-stage" aria-live="polite">
          {phase === "scoring" && playedRow.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pb-1 sm:gap-2">
              {playedRow.map((card) => (
                <PlayingCardView
                  key={card.id}
                  card={card}
                  compact
                  scoring={activeCardId === card.id}
                  debuffed={isCardDebuffed(card, blind.bossRule)}
                  activePop={cardPop?.id === card.id ? cardPop : null}
                />
              ))}
            </div>
          )}

          {slamScore !== null ? (
            <div className="jh-slam-total">+{slamScore.toLocaleString("en-US")}</div>
          ) : (
            <>
              <div className="text-xs font-bold tracking-wide text-[#f2dfb8] sm:text-sm">
                {phase === "scoring"
                  ? scoringLabel
                  : previewEval
                    ? `${previewEval.name} · Lv.${previewEval.level}`
                    : "选择 1–5 张牌组成牌型出牌"}
              </div>
              <div className="jh-equation">
                <span className={`jh-chip-box ${chipBump ? "jh-bump" : ""}`}>
                  {phase === "scoring" ? dispChips : (previewEval?.baseChips ?? 0)}
                </span>
                <span className="text-lg font-black text-[#e6be6c]">×</span>
                <span className={`jh-mult-box ${multBump ? "jh-bump" : ""}`}>
                  {phase === "scoring"
                    ? dispMult
                    : (previewEval?.baseMult ?? 0)}
                </span>
              </div>
            </>
          )}
        </section>

        {/* ==================== 底部手牌扇形托盘 ==================== */}
        <section className="jh-hand-tray" aria-label="我的手牌">
          <div className="jh-hand-fan">
            {hand.map((card) => {
              const selected = selectedIds.includes(card.id)
              return (
                <PlayingCardView
                  key={card.id}
                  card={card}
                  selected={selected}
                  debuffed={isCardDebuffed(card, blind.bossRule)}
                  dimmed={phase === "scoring"}
                  onClick={() => toggleSelect(card.id)}
                />
              )
            })}
          </div>
        </section>

        {/* ==================== 底部操控栏 ==================== */}
        <footer className="jh-controls">
          <div className="flex w-full items-center justify-between gap-4 text-xs sm:w-auto sm:justify-start">
            <div className="flex items-baseline gap-1.5 sm:flex-col sm:gap-0 sm:leading-tight">
              <span className="text-[10.5px] text-[#cbb082]">剩余出牌</span>
              <strong className="jh-mono text-sm font-black text-[#7dd3fc]">{handsLeft}</strong>
            </div>
            <div className="flex items-baseline gap-1.5 sm:flex-col sm:gap-0 sm:leading-tight">
              <span className="text-[10.5px] text-[#cbb082]">剩余弃牌</span>
              <strong className="jh-mono text-sm font-black text-[#fca5a5]">{discardsLeft}</strong>
            </div>
            <div className="flex items-baseline gap-1.5 sm:flex-col sm:gap-0 sm:leading-tight">
              <span className="text-[10.5px] text-[#cbb082]">牌库余牌</span>
              <strong className="jh-mono text-sm font-black text-[#fef3c7]">{drawPile.length}</strong>
            </div>
          </div>

          <div className="grid w-full grid-cols-[auto_1fr_1.25fr] items-center gap-1.5 sm:flex sm:w-auto sm:gap-2">
            <button
              type="button"
              onClick={() => handleSort(sortMode === "rank" ? "suit" : "rank")}
              className="jh-btn-wood !min-h-[42px] sm:!min-h-[36px]"
            >
              {sortMode === "rank" ? "按花色" : "按点数"}
            </button>
            <button
              type="button"
              onClick={handleDiscard}
              disabled={phase !== "playing" || selectedIds.length === 0 || discardsLeft <= 0}
              className="jh-btn-discard"
            >
              <Trash2 size={14} />
              弃牌
            </button>
            <button
              type="button"
              onClick={handlePlayHand}
              disabled={phase !== "playing" || selectedIds.length === 0 || handsLeft <= 0}
              className="jh-btn-play"
            >
              出牌
              <ArrowRight size={15} />
            </button>
          </div>
        </footer>

        {/* ==================== 标题开场浮层 ==================== */}
        {phase === "title" && (
          <div className="jh-overlay">
            <div className="jh-sheet text-center">
              <div className="jh-eyebrow">JADE HAND · CLUB PARLOR</div>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-[#fef3c7]">翡翠牌局</h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#e2cfa9]">
                墨绿呢绒上的筹码狂欢：凑出扑克牌型，叠起珐琅徽章与蜡封印记倍率链条，闯过 6 幕首领盲注。
              </p>

              {/* 皇家同花顺预览扇面 */}
              <div className="mt-4 flex justify-center -space-x-4 sm:-space-x-2">
                {PREVIEW_CARDS.map((c, i) => (
                  <div
                    key={c.id}
                    style={{ transform: `rotate(${(i - 2) * 5.5}deg) translateY(${Math.abs(i - 2) * 3}px)` }}
                  >
                    <PlayingCardView card={c} compact />
                  </div>
                ))}
              </div>

              {savedMeta.bestScore > 0 && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#d4a24c]/25 bg-black/35 px-2.5 py-2 text-xs">
                  <div>
                    <div className="text-[10px] text-[#cbb082]">最高总分</div>
                    <div className="jh-mono font-bold text-[#fde68a]">
                      {savedMeta.bestScore.toLocaleString("en-US")}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#cbb082]">单手纪录</div>
                    <div className="jh-mono font-bold text-[#6ee7b7]">
                      {savedMeta.bestHandScore.toLocaleString("en-US")}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#cbb082]">通关次数</div>
                    <div className="jh-mono font-bold text-[#fef3c7]">{savedMeta.wins}</div>
                  </div>
                </div>
              )}

              <button type="button" onClick={startNewRun} className="jh-btn-play mt-5 w-full">
                <Play size={16} fill="currentColor" />
                入座开局
              </button>
            </div>
          </div>
        )}

        {/* ==================== 盲注达成回执 ==================== */}
        {phase === "round_clear" && receipt && (
          <div className="jh-overlay">
            <div className="jh-sheet text-center">
              <div className="jh-eyebrow">BLIND CLEARED</div>
              <h2 className="mt-1 text-2xl font-black text-[#fef3c7]">{receipt.blindName} 达成</h2>
              <div className="jh-mono mt-1 text-sm font-bold text-[#6ee7b7]">
                {receipt.score.toLocaleString("en-US")} / {receipt.target.toLocaleString("en-US")}
              </div>

              <div className="mt-3.5 flex flex-col gap-1.5 rounded-xl border border-[#d4a24c]/25 bg-black/35 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#cbb082]">底池赏金 / 金库印</span>
                  <span className="jh-mono font-bold text-[#fde68a]">+${receipt.baseReward}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#cbb082]">剩余出牌折算</span>
                  <span className="jh-mono font-bold text-[#fde68a]">+${receipt.handsBonus}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#cbb082]">账房存款利息</span>
                  <span className="jh-mono font-bold text-[#fde68a]">+${receipt.interestBonus}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-[#d4a24c]/25 pt-1.5 text-sm font-black">
                  <span className="text-[#fef3c7]">本局入账</span>
                  <span className="jh-mono text-[#fde047]">+${receipt.totalEarned}</span>
                </div>
              </div>

              <button type="button" onClick={enterShop} className="jh-btn-play mt-4 w-full">
                <Store size={15} />
                进入俱乐部账房
              </button>
            </div>
          </div>
        )}

        {/* ==================== 俱乐部账房（商店） ==================== */}
        {phase === "shop" && (
          <div className="jh-overlay">
            <div className="jh-sheet !max-w-[38rem]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="jh-eyebrow">CLUB LEDGER · 账房补给</div>
                  <h2 className="mt-0.5 text-xl font-black text-[#fef3c7]">挑些徽章与秘笈</h2>
                </div>
                <span className="jh-mono inline-flex items-center gap-1 rounded-lg border border-[#fde047]/45 bg-black/45 px-3 py-1 text-sm font-black text-[#fde047]">
                  <Coins size={14} />${money}
                </span>
              </div>

              {shopHint && (
                <div className="mt-2 rounded-lg border border-emerald-400/35 bg-emerald-950/60 px-3 py-1.5 text-xs text-emerald-200">
                  {shopHint}
                </div>
              )}

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {shopItems.map((item) => {
                  const canAfford = money >= item.cost && !item.purchased
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      disabled={!canAfford}
                      onClick={() => buyShopItem(item)}
                      className="jh-shop-card"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#fef3c7]">{item.title}</div>
                          <span
                            className="mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold"
                            style={{ background: `${item.accent}33`, color: "#fef3c7", border: `1px solid ${item.accent}88` }}
                          >
                            {item.badge}
                          </span>
                        </div>
                        <span className="jh-mono shrink-0 text-sm font-black text-[#fde047]">
                          {item.purchased ? "已购" : `$${item.cost}`}
                        </span>
                      </div>
                      <p className="text-[11.5px] leading-snug text-[#d9c39b]">{item.desc}</p>
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#d4a24c]/25 pt-3">
                <button
                  type="button"
                  disabled={money < REROLL_COST}
                  onClick={handleRerollShop}
                  className="jh-btn-wood"
                >
                  <RefreshCw size={13} />
                  换一批（${REROLL_COST}）
                </button>
                <button type="button" onClick={proceedNextBlind} className="jh-btn-play">
                  下一盲注
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 牌型谱参考弹窗 ==================== */}
        {refOpen && (
          <div className="jh-overlay" onClick={() => setRefOpen(false)}>
            <div className="jh-sheet !max-w-[32rem]" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-[#fef3c7]">牌型基础与当前等级</h2>
                <button type="button" onClick={() => setRefOpen(false)} className="jh-icon-btn">
                  <X size={15} />
                </button>
              </div>
              <div className="mt-3 flex flex-col gap-1.5 text-xs">
                {HAND_ORDER.map((id) => {
                  const def = HAND_DEFS[id]
                  const lv = handLevels[id] ?? 1
                  const chips = def.chips + (lv - 1) * def.chipStep
                  const mult = def.mult + (lv - 1) * def.multStep
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-lg border border-[#d4a24c]/20 bg-black/35 px-3 py-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <strong className="text-[#fef3c7]">{def.name}</strong>
                        <span className="text-[10.5px] text-[#d9c39b]">Lv.{lv}</span>
                      </div>
                      <span className="jh-mono font-bold">
                        <span className="text-[#7dd3fc]">{chips}</span>
                        <span className="mx-1 text-[#cbb082]">×</span>
                        <span className="text-[#fca5a5]">{mult}</span>
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="mt-3 border-t border-[#d4a24c]/20 pt-2 text-center text-[11px] text-[#cbb082]">
                快捷键：Space 出牌 · D 弃牌 · R 牌型谱 · P 暂停 · M 静音
              </div>
            </div>
          </div>
        )}

        {/* ==================== 暂停菜单 ==================== */}
        {phase === "paused" && (
          <div className="jh-overlay">
            <div className="jh-sheet !max-w-[22rem] text-center">
              <div className="jh-eyebrow">PAUSED</div>
              <h2 className="mt-1 text-2xl font-black text-[#fef3c7]">牌局暂停</h2>
              <div className="mt-4 flex flex-col gap-2">
                <button type="button" onClick={togglePause} className="jh-btn-play w-full">
                  <Play size={15} fill="currentColor" />
                  继续牌局
                </button>
                <button type="button" onClick={startNewRun} className="jh-btn-wood w-full py-2.5">
                  <RotateCcw size={14} />
                  重新开局
                </button>
                <Link href="/games" className="jh-btn-wood w-full py-2.5">
                  <ArrowLeft size={14} />
                  返回游戏大厅
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 通关 / 结束结算 ==================== */}
        {(phase === "victory" || phase === "gameover") && (
          <div className="jh-overlay">
            <div className="jh-sheet !max-w-[24rem] text-center">
              <div className="jh-eyebrow">
                {phase === "victory" ? "PARLOR CHAMPION" : "OUT OF HANDS"}
              </div>
              <h2 className="mt-1 flex items-center justify-center gap-2 text-2xl font-black text-[#fef3c7]">
                {phase === "victory" && <Trophy size={22} className="text-[#facc15]" />}
                {phase === "victory" ? "满贯赢家" : "筹码见底"}
              </h2>
              {isNewBest && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[#fde047]/55 bg-[#ca8a04]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#fef08a]">
                  <Sparkles size={11} /> 刷新历史最高分
                </span>
              )}
              <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2.5">
                  <div className="text-[10px] text-[#cbb082]">本局总分</div>
                  <div className="jh-mono mt-0.5 text-base font-black text-[#fde68a]">
                    {runTotalScore.toLocaleString("en-US")}
                  </div>
                </div>
                <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2.5">
                  <div className="text-[10px] text-[#cbb082]">最强一手</div>
                  <div className="jh-mono mt-0.5 text-base font-black text-[#6ee7b7]">
                    {bestHandScore.toLocaleString("en-US")}
                  </div>
                  {bestHandName && <div className="text-[10px] text-[#cbb082]">{bestHandName}</div>}
                </div>
                <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                  <div className="text-[10px] text-[#cbb082]">抵至幕次</div>
                  <div className="jh-mono font-bold text-[#fef3c7]">第 {ante}/{TOTAL_ANTES} 幕</div>
                </div>
                <div className="rounded-lg border border-[#d4a24c]/25 bg-black/35 p-2">
                  <div className="text-[10px] text-[#cbb082]">累计出牌</div>
                  <div className="jh-mono font-bold text-[#fef3c7]">{handsPlayedRun} 手</div>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <button type="button" onClick={startNewRun} className="jh-btn-play w-full">
                  <RotateCcw size={15} />
                  再来一局
                </button>
                <Link href="/games" className="jh-btn-wood w-full py-2.5">
                  <ArrowLeft size={14} />
                  返回游戏大厅
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
