"use client"
// 《星棋弈阵》主游玩页（/play/tactics）
// - 精简 6×4 星盘自走棋 Roguelike：抽卡买棋、三合一升星、羁绊激活、精英遗物三选一、10 关层层首领；
// - 复用 @notelab/shared/gameSave（game_code="tactics"）实现云端/本地双轨存档；
// - 顶部留出 pt-14 避开 PlayShell 浮层「游戏中心 / 全屏」胶囊。

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ArrowUpCircle,
  Coins,
  Crown,
  FastForward,
  Flame,
  Heart,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { track } from "@notelab/shared/track"
import {
  BENCH_SIZE,
  BOARD_COLS,
  BOARD_ROWS,
  buildStageEnemies,
  computeTraitCounts,
  FOE_SPECS,
  GAME_CODE,
  isBossStage,
  isEliteStage,
  LEVEL_TABLE,
  MAX_COMMANDER_HP,
  MAX_LEVEL,
  pickThreeRelics,
  relicById,
  rollShop,
  sellValueOf,
  TOTAL_STAGES,
  TRAIT_ORDER,
  TRAITS,
  UNIT_SPECS,
  type EnemyPlacement,
  type GamePhase,
  type OwnedUnit,
  type RelicDef,
  type UnitRole,
} from "@play/lib/tactics-types"
import {
  createBattleState,
  stepBattle,
  type BattleFx,
  type BattleState,
  type BattleUnit,
} from "@play/lib/tactics-engine"
import {
  isTacticsMuted,
  sfxBuy,
  sfxLevelUp,
  sfxMerge,
  sfxPlace,
  sfxRelic,
  sfxRoll,
  sfxRoundLose,
  sfxRoundWin,
  sfxSell,
  sfxStartBattle,
  setTacticsMuted,
} from "@play/lib/tactics-audio"
import {
  blankTacticsSave,
  loadTacticsSave,
  saveTacticsSave,
  type TacticsSave,
} from "@play/lib/tactics-save"

let uidSeq = 1
const mkUid = () => `u-${uidSeq++}-${Date.now().toString(36)}`

const COST_BADGE: Record<number, string> = {
  1: "border-slate-500/60 text-slate-200 bg-slate-800/80",
  2: "border-sky-400/60 text-sky-200 bg-sky-900/60",
  3: "border-purple-400/70 text-purple-200 bg-purple-900/60",
}

/** 渲染星级标识 */
function Stars({ star }: { star: 1 | 2 | 3 }) {
  const color = star === 3 ? "text-amber-300" : star === 2 ? "text-sky-300" : "text-slate-300"
  return <span className={`font-mono text-[10px] leading-none tracking-tight ${color}`}>{"★".repeat(star)}</span>
}

export default function TacticsPage() {
  const [phase, setPhase] = useState<GamePhase>("menu")
  const [stage, setStage] = useState(1)
  const [hp, setHp] = useState(MAX_COMMANDER_HP)
  const [gold, setGold] = useState(8)
  const [level, setLevel] = useState(1)
  const [streak, setStreak] = useState(0)
  const [score, setScore] = useState(0)
  const [merges, setMerges] = useState(0)
  const [speed, setSpeed] = useState<1 | 2>(1)
  const [muted, setMuted] = useState(false)

  const [units, setUnits] = useState<OwnedUnit[]>([])
  const [shop, setShop] = useState<Array<UnitRole | null>>([])
  const [enemies, setEnemies] = useState<EnemyPlacement[]>(() => buildStageEnemies(1))
  const [relics, setRelics] = useState<string[]>([])
  const [relicChoices, setRelicChoices] = useState<RelicDef[]>([])
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [roundBanner, setRoundBanner] = useState<{ won: boolean; text: string } | null>(null)

  // 战斗态视图快照（RAF 高频刷新独立 state）
  const battleRef = useRef<BattleState | null>(null)
  const [battleView, setBattleView] = useState<{ units: BattleUnit[]; fx: BattleFx[] } | null>(null)

  // 历史战绩存档
  const saveRef = useRef<TacticsSave>(blankTacticsSave())
  const [save, setSave] = useState<TacticsSave>(blankTacticsSave())
  const [finishInfo, setFinishInfo] = useState<{ victory: boolean; newBest: boolean } | null>(null)

  useEffect(() => {
    setMuted(isTacticsMuted())
    let alive = true
    loadTacticsSave()
      .then((s) => {
        if (!alive) return
        saveRef.current = s
        setSave(s)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  const boardUnits = useMemo(() => units.filter((u) => u.loc === "board"), [units])
  const benchUnits = useMemo(() => units.filter((u) => u.loc === "bench"), [units])
  const traitMap = useMemo(() => computeTraitCounts(boardUnits), [boardUnits])
  const deployCap = (LEVEL_TABLE[level]?.cap ?? 3) + (relics.includes("army_banner") ? 1 : 0)
  const rollCost = relics.includes("lucky_roll") ? 1 : 2
  const xpCost = level < MAX_LEVEL ? (LEVEL_TABLE[level]?.xpCost ?? 0) : 0
  const selectedUnit = useMemo(() => units.find((u) => u.uid === selectedUid) ?? null, [units, selectedUid])

  // 统计当前每种角色 1 星/2 星数量，用于商店「凑对提示」
  const roleStarCount = useMemo(() => {
    const m: Record<string, number> = {}
    for (const u of units) {
      if (u.star === 1) m[u.role] = (m[u.role] ?? 0) + 1
    }
    return m
  }, [units])

  /** 递归执行「三合一自动升星」 */
  const resolveMerges = useCallback((input: OwnedUnit[]): { next: OwnedUnit[]; mergeCount: number } => {
    let list = [...input]
    let mergeCount = 0
    let merged = true
    while (merged) {
      merged = false
      const buckets = new Map<string, OwnedUnit[]>()
      for (const u of list) {
        if (u.star >= 3) continue
        const k = `${u.role}:${u.star}`
        const arr = buckets.get(k) ?? []
        arr.push(u)
        buckets.set(k, arr)
      }
      for (const [, arr] of buckets) {
        if (arr.length >= 3) {
          // 优先保留已在场上的一只作为升星宿主
          arr.sort((a, b) => (a.loc === "board" ? -1 : 1) - (b.loc === "board" ? -1 : 1))
          const host = arr[0]
          const consumeIds = new Set([arr[1].uid, arr[2].uid])
          const nextStar = (host.star + 1) as 2 | 3
          list = list
            .filter((u) => !consumeIds.has(u.uid))
            .map((u) => (u.uid === host.uid ? { ...u, star: nextStar } : u))
          mergeCount += 1
          merged = true
          toast.success(`合成升星！${UNIT_SPECS[host.role].name} 晋升 ${"★".repeat(nextStar)}`)
          break
        }
      }
    }
    return { next: list, mergeCount }
  }, [])

  /** 结算整局战绩并写入双轨存档 */
  const persistEnd = useCallback(
    (victory: boolean, finalStage: number, finalScore: number, finalMerges: number) => {
      const prev = saveRef.current
      const newBest = finalScore > prev.bestScore || finalStage > prev.bestStage
      const next: TacticsSave = {
        version: 1,
        runs: prev.runs + 1,
        wins: prev.wins + (victory ? 1 : 0),
        bestStage: Math.max(prev.bestStage, finalStage),
        bestScore: Math.max(prev.bestScore, finalScore),
        totalMerges: prev.totalMerges + finalMerges,
        updatedAt: Date.now(),
      }
      saveRef.current = next
      setSave(next)
      setFinishInfo({ victory, newBest })
      saveTacticsSave(next).catch(() => {})
      track(victory ? "game_win" : "game_over", { game_code: GAME_CODE, stage: finalStage, score: finalScore })
    },
    [],
  )

  /** 开始一局新游戏 */
  const startNewRun = () => {
    const starter: OwnedUnit = { uid: mkUid(), role: "vanguard", star: 1, loc: "board", c: 2, r: 2, slot: -1 }
    const starter2: OwnedUnit = { uid: mkUid(), role: "ranger", star: 1, loc: "board", c: 3, r: 3, slot: -1 }
    setStage(1)
    setHp(MAX_COMMANDER_HP)
    setGold(8)
    setLevel(1)
    setStreak(0)
    setScore(0)
    setMerges(0)
    setSpeed(1)
    setUnits([starter, starter2])
    setShop(rollShop(1))
    setEnemies(buildStageEnemies(1))
    setRelics([])
    setRelicChoices([])
    setSelectedUid(null)
    setRoundBanner(null)
    setFinishInfo(null)
    battleRef.current = null
    setBattleView(null)
    setPhase("prep")
    track("game_start", { game_code: GAME_CODE })
  }

  /** 寻找空备战席 */
  const findEmptyBench = (list: OwnedUnit[]): number => {
    const used = new Set(list.filter((u) => u.loc === "bench").map((u) => u.slot))
    for (let i = 0; i < BENCH_SIZE; i++) if (!used.has(i)) return i
    return -1
  }

  /** 寻找空我方棋盘格（近战优先前排 r=2，远程优先后排 r=3） */
  const findEmptyBoard = (list: OwnedUnit[], role: UnitRole): { c: number; r: number } | null => {
    const used = new Set(list.filter((u) => u.loc === "board").map((u) => `${u.c},${u.r}`))
    const isMelee = UNIT_SPECS[role].range <= 2
    const rows = isMelee ? [2, 3] : [3, 2]
    const cols = [2, 3, 1, 4, 0, 5]
    for (const r of rows) {
      for (const c of cols) {
        if (!used.has(`${c},${r}`)) return { c, r }
      }
    }
    return null
  }

  /** 购买商店棋子 */
  const buyUnit = (shopIdx: number) => {
    if (phase !== "prep") return
    const role = shop[shopIdx]
    if (!role) return
    const cost = UNIT_SPECS[role].cost
    if (gold < cost) { toast.error("金币不足"); return }

    // 如果买完能直接凑 3 合 1，即使备战席满也允许购买！
    const sameOneStar = units.filter((u) => u.role === role && u.star === 1).length
    const canAutoDeploy = boardUnits.length < deployCap
    const emptyBench = findEmptyBench(units)
    const emptyBoard = canAutoDeploy ? findEmptyBoard(units, role) : null

    if (!emptyBoard && emptyBench < 0 && sameOneStar < 2) {
      toast.error("备战席与上阵位已满")
      return
    }

    const newUnit: OwnedUnit = emptyBoard
      ? { uid: mkUid(), role, star: 1, loc: "board", c: emptyBoard.c, r: emptyBoard.r, slot: -1 }
      : { uid: mkUid(), role, star: 1, loc: "bench", c: -1, r: -1, slot: Math.max(0, emptyBench) }

    const { next, mergeCount } = resolveMerges([...units, newUnit])
    setGold((g) => g - cost)
    setUnits(next)
    setShop((prev) => prev.map((x, i) => (i === shopIdx ? null : x)))
    if (mergeCount > 0) {
      setMerges((m) => m + mergeCount)
      setScore((s) => s + mergeCount * 120)
      sfxMerge()
    } else {
      sfxBuy()
    }
  }

  /** 刷新商店 */
  const doRoll = () => {
    if (phase !== "prep") return
    if (gold < rollCost) { toast.error("金币不足"); return }
    setGold((g) => g - rollCost)
    setShop(rollShop(level))
    sfxRoll()
  }

  /** 升级人口上限 */
  const doLevelUp = () => {
    if (phase !== "prep" || level >= MAX_LEVEL) return
    if (gold < xpCost) { toast.error("金币不足"); return }
    setGold((g) => g - xpCost)
    setLevel((lv) => lv + 1)
    sfxLevelUp()
    toast.success(`指挥等级提升至 Lv.${level + 1}！`)
  }

  /** 出售选中棋子 */
  const sellSelected = () => {
    if (phase !== "prep" || !selectedUnit) return
    const val = sellValueOf(selectedUnit.role, selectedUnit.star)
    setUnits((prev) => prev.filter((u) => u.uid !== selectedUnit.uid))
    setGold((g) => g + val)
    setSelectedUid(null)
    sfxSell()
  }

  /** 棋盘格点击（移动 / 换位 / 选中） */
  const handleBoardCellClick = (c: number, r: number) => {
    if (phase !== "prep" || r < 2) return
    const occupant = units.find((u) => u.loc === "board" && u.c === c && u.r === r) ?? null

    if (!selectedUnit) {
      if (occupant) setSelectedUid(occupant.uid)
      return
    }
    if (occupant && occupant.uid === selectedUnit.uid) {
      setSelectedUid(null)
      return
    }

    if (occupant) {
      // 互换位置
      setUnits((prev) =>
        prev.map((u) => {
          if (u.uid === selectedUnit.uid) {
            return { ...u, loc: occupant.loc, c: occupant.c, r: occupant.r, slot: occupant.slot }
          }
          if (u.uid === occupant.uid) {
            return { ...u, loc: selectedUnit.loc, c: selectedUnit.c, r: selectedUnit.r, slot: selectedUnit.slot }
          }
          return u
        }),
      )
      setSelectedUid(null)
      sfxPlace()
      return
    }

    // 移至空棋盘格
    if (selectedUnit.loc === "bench" && boardUnits.length >= deployCap) {
      toast.error(`当前上阵已满（${deployCap}/${deployCap}），请先升级或替换场上棋子`)
      return
    }
    setUnits((prev) =>
      prev.map((u) => (u.uid === selectedUnit.uid ? { ...u, loc: "board", c, r, slot: -1 } : u)),
    )
    setSelectedUid(null)
    sfxPlace()
  }

  /** 备战席点击（下阵 / 换位 / 选中） */
  const handleBenchClick = (slot: number) => {
    if (phase !== "prep") return
    const occupant = units.find((u) => u.loc === "bench" && u.slot === slot) ?? null

    if (!selectedUnit) {
      if (occupant) setSelectedUid(occupant.uid)
      return
    }
    if (occupant && occupant.uid === selectedUnit.uid) {
      setSelectedUid(null)
      return
    }

    if (occupant) {
      setUnits((prev) =>
        prev.map((u) => {
          if (u.uid === selectedUnit.uid) {
            return { ...u, loc: occupant.loc, c: occupant.c, r: occupant.r, slot: occupant.slot }
          }
          if (u.uid === occupant.uid) {
            return { ...u, loc: selectedUnit.loc, c: selectedUnit.c, r: selectedUnit.r, slot: selectedUnit.slot }
          }
          return u
        }),
      )
      setSelectedUid(null)
      sfxPlace()
      return
    }

    setUnits((prev) =>
      prev.map((u) => (u.uid === selectedUnit.uid ? { ...u, loc: "bench", c: -1, r: -1, slot } : u)),
    )
    setSelectedUid(null)
    sfxPlace()
  }

  /** 开启本关自动战斗 */
  const startBattle = () => {
    if (phase !== "prep") return
    if (boardUnits.length === 0) {
      toast.error("请至少上阵 1 名棋子再开战")
      return
    }
    setSelectedUid(null)
    const bs = createBattleState(boardUnits, enemies, relics)
    battleRef.current = bs
    setBattleView({ units: [...bs.units], fx: [] })
    setPhase("combat")
    sfxStartBattle()
  }

  // 战斗 RAF 循环
  useEffect(() => {
    if (phase !== "combat") return
    let rafId = 0
    let last = performance.now()
    let ended = false

    const tick = (now: number) => {
      const bs = battleRef.current
      if (!bs) return
      const dt = ((now - last) / 1000) * speed
      last = now
      stepBattle(bs, dt)
      setBattleView({ units: bs.units.map((u) => ({ ...u })), fx: [...bs.fx] })

      if (bs.finished && !ended) {
        ended = true
        const won = bs.won
        const nextStage = stage + 1
        const interest = Math.min(5, Math.floor(gold / 10))
        const relicGold = relics.includes("gold_glass") ? 3 : 0
        const nextStreak = won ? streak + 1 : 0
        const streakBonus = won ? Math.min(3, Math.floor(nextStreak / 2)) : 0
        const roundGold = 6 + (won ? 2 : 0) + interest + streakBonus + relicGold
        const roundScore = won ? 180 + stage * 55 + nextStreak * 25 : 40
        const nextScore = score + roundScore

        if (won) {
          sfxRoundWin()
          setRoundBanner({ won: true, text: `第 ${stage} 关胜利！+${roundGold} 金` })
        } else {
          sfxRoundLose()
          setRoundBanner({ won: false, text: `第 ${stage} 关失守 · -1 星心 · +${roundGold} 金` })
        }

        setStreak(nextStreak)
        setScore(nextScore)
        setPhase("round_end")

        setTimeout(() => {
          setRoundBanner(null)
          battleRef.current = null
          setBattleView(null)

          if (won && stage >= TOTAL_STAGES) {
            setPhase("victory")
            persistEnd(true, TOTAL_STAGES, nextScore, merges)
            return
          }
          const nextHp = won ? hp : Math.max(0, hp - 1)
          setHp(nextHp)
          if (nextHp <= 0) {
            setPhase("defeat")
            persistEnd(false, stage, nextScore, merges)
            return
          }

          setGold((g) => g + roundGold)
          // 击败精英关（第 3 / 6 关）进入遗物三选一
          if (won && isEliteStage(stage)) {
            setRelicChoices(pickThreeRelics(relics))
            setStage(nextStage)
            setEnemies(buildStageEnemies(nextStage))
            setShop(rollShop(level))
            setPhase("relic")
            return
          }

          setStage(nextStage)
          setEnemies(buildStageEnemies(nextStage))
          setShop(rollShop(level))
          setPhase("prep")
        }, 1250)
        return
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [phase, speed, stage, gold, relics, streak, score, hp, level, merges, persistEnd])

  /** 选择遗物 */
  const pickRelic = (r: RelicDef) => {
    sfxRelic()
    setRelics((prev) => [...prev, r.id])
    setRelicChoices([])
    toast.success(`获得遗物：${r.name}`)
    setPhase("prep")
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setTacticsMuted(next)
  }

  const inPrep = phase === "prep"
  const inCombat = phase === "combat" || phase === "round_end"

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#090d1a] text-slate-100 select-none">
      {/* 顶部 HUD 栏：留出 pt-14 避开 PlayShell 浮层「游戏中心 / 全屏」胶囊 */}
      <header className="shrink-0 border-b border-slate-800/90 bg-slate-950/90 px-2.5 pb-2 pt-14 backdrop-blur md:px-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg border border-purple-500/35 bg-purple-500/12 px-2.5 py-1 font-semibold text-purple-200 sm:inline-flex">
              <Swords size={13} />
              星棋弈阵
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono font-semibold ${
                isBossStage(stage)
                  ? "border-rose-500/50 bg-rose-500/18 text-rose-200"
                  : isEliteStage(stage)
                    ? "border-amber-400/50 bg-amber-500/18 text-amber-200"
                    : "border-slate-700 bg-slate-900 text-sky-300"
              }`}
            >
              第 {stage}/{TOTAL_STAGES} 关
              {isBossStage(stage) ? " · 首领" : isEliteStage(stage) ? " · 精英" : ""}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono font-semibold text-rose-300">
              <Heart size={13} className="fill-rose-400/35" />
              {hp}/{MAX_COMMANDER_HP}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono font-semibold text-amber-300">
              <Coins size={13} />
              {gold}
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono font-semibold text-emerald-300">
              阵 {boardUnits.length}/{deployCap}
            </span>
            {streak >= 2 && (
              <span className="hidden items-center gap-1 rounded-lg border border-orange-500/40 bg-orange-500/15 px-2 py-1 font-mono text-[11px] font-semibold text-orange-300 sm:inline-flex">
                <Flame size={12} />
                {streak}连胜
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {phase !== "menu" && (
              <>
                <button
                  type="button"
                  onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                    speed === 2
                      ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  <FastForward size={13} />
                  {speed}×
                </button>
                <button
                  type="button"
                  onClick={startNewRun}
                  aria-label="重新开局"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                >
                  <RotateCcw size={13} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "开启音效" : "静音"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
            >
              {muted ? <VolumeX size={14} className="text-rose-400" /> : <Volume2 size={14} />}
            </button>
          </div>
        </div>
      </header>

      {/* 主游戏区域 */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* 羁绊与已获遗物紧凑条 */}
        <div className="shrink-0 border-b border-slate-800/70 bg-slate-950/60 px-2.5 py-1.5 md:px-4">
          <div className="mx-auto flex max-w-5xl items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TRAIT_ORDER.map((key) => {
              const t = TRAITS[key]
              const info = traitMap[key]
              const active = info.tier > 0
              return (
                <div
                  key={key}
                  title={`${t.name}（${t.thresholds[0]}：${t.bonusDesc[0]}；${t.thresholds[1]}：${t.bonusDesc[1]}）`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition"
                  style={{
                    borderColor: active ? `${t.color}99` : "rgba(51,65,85,0.7)",
                    background: active ? `${t.color}22` : "rgba(15,23,42,0.7)",
                    color: active ? t.color : "#94a3b8",
                  }}
                >
                  <span>{t.name}</span>
                  <span className="font-mono text-[10.5px]">
                    {info.count}/{info.tier === 2 ? t.thresholds[1] : t.thresholds[info.tier]}
                  </span>
                </div>
              )
            })}
            {relics.map((id) => {
              const r = relicById(id)
              if (!r) return null
              return (
                <span
                  key={id}
                  title={`${r.name}：${r.desc}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200"
                >
                  <Sparkles size={10} />
                  {r.name}
                </span>
              )
            })}
          </div>
        </div>

        {/* 棋盘舞台（居中自适应，PC 宽阔，390px 手机满屏好点） */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-3">
          <div className="relative aspect-[6/4] w-full max-w-[660px] max-h-full rounded-2xl border border-slate-700/90 bg-[radial-gradient(ellipse_at_center,_#18223d_0%,_#0c1222_100%)] p-1.5 shadow-[0_0_50px_rgba(15,23,42,0.9)]">
            {/* 6×4 静态格网 */}
            <div className="grid h-full w-full grid-cols-6 grid-rows-4 gap-1 sm:gap-1.5">
              {Array.from({ length: BOARD_ROWS * BOARD_COLS }).map((_, idx) => {
                const c = idx % BOARD_COLS
                const r = Math.floor(idx / BOARD_COLS)
                const isAllySide = r >= 2
                const ally = !inCombat ? units.find((u) => u.loc === "board" && u.c === c && u.r === r) : null
                const foe = !inCombat ? enemies.find((e) => e.c === c && e.r === r) : null
                const isSel = ally && ally.uid === selectedUid
                const canPlaceHint = inPrep && isAllySide && selectedUnit && !ally

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!inPrep || !isAllySide}
                    onClick={() => handleBoardCellClick(c, r)}
                    className={`relative flex items-center justify-center overflow-hidden rounded-lg border transition sm:rounded-xl ${
                      isAllySide
                        ? isSel
                          ? "border-amber-300 bg-amber-500/22 ring-2 ring-amber-300/60"
                          : canPlaceHint
                            ? "border-emerald-400/70 bg-emerald-500/15"
                            : "border-sky-500/25 bg-slate-900/65 hover:border-sky-400/60"
                        : "cursor-default border-rose-500/18 bg-rose-950/20"
                    }`}
                  >
                    {/* 备战阶段：显示敌军预览与我方布阵棋子 */}
                    {ally && (
                      <div className="relative flex h-full w-full flex-col items-center justify-center p-0.5">
                        <img
                          src={UNIT_SPECS[ally.role].sprite}
                          alt={UNIT_SPECS[ally.role].name}
                          className="h-[78%] w-[78%] object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
                        />
                        <div className="absolute top-0.5 inset-x-0 text-center">
                          <Stars star={ally.star} />
                        </div>
                      </div>
                    )}
                    {foe && (
                      <div className="relative flex h-full w-full flex-col items-center justify-center p-0.5">
                        <img
                          src={FOE_SPECS[foe.kind].sprite}
                          alt={FOE_SPECS[foe.kind].name}
                          className="h-[78%] w-[78%] object-contain opacity-92 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
                        />
                        <div className="absolute top-0.5 inset-x-0 text-center">
                          <Stars star={foe.star} />
                        </div>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            {/* 战斗阶段：实时连续坐标单位层 + SVG 技能特效层 */}
            {inCombat && battleView && (
              <div className="pointer-events-none absolute inset-1.5 overflow-hidden">
                {/* 特效层（闪电/弹道/爆炸环） */}
                <svg className="h-full w-full" viewBox={`0 0 ${BOARD_COLS} ${BOARD_ROWS}`} preserveAspectRatio="none">
                  {battleView.fx.map((fx) => {
                    const a = Math.max(0, fx.life / fx.maxLife)
                    if (fx.kind === "bolt" || fx.kind === "beam") {
                      return (
                        <line
                          key={fx.id}
                          x1={fx.x1}
                          y1={fx.y1}
                          x2={fx.x2}
                          y2={fx.y2}
                          stroke={fx.color}
                          strokeOpacity={a}
                          strokeWidth={fx.kind === "beam" ? 0.08 : 0.045}
                          strokeLinecap="round"
                        />
                      )
                    }
                    if (fx.kind === "ring" || fx.kind === "heal") {
                      const p = 1 - a
                      return (
                        <circle
                          key={fx.id}
                          cx={fx.x1}
                          cy={fx.y1}
                          r={fx.x2 * (0.3 + p * 0.7)}
                          fill="none"
                          stroke={fx.color}
                          strokeOpacity={a * 0.85}
                          strokeWidth={0.07 * (1 - p * 0.5)}
                        />
                      )
                    }
                    return null
                  })}
                </svg>

                {/* 动态棋子单位 */}
                {battleView.units.map((u) => {
                  if (u.hp <= 0) return null
                  const hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100))
                  const shieldPct = Math.max(0, Math.min(100, (u.shield / u.maxHp) * 100))
                  const manaPct = Math.max(0, Math.min(100, (u.mana / u.maxMana) * 100))
                  return (
                    <div
                      key={u.id}
                      className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-transform duration-75"
                      style={{
                        left: `${((u.x + u.lungeX) / BOARD_COLS) * 100}%`,
                        top: `${((u.y + u.lungeY) / BOARD_ROWS) * 100}%`,
                        width: `${100 / BOARD_COLS}%`,
                        height: `${100 / BOARD_ROWS}%`,
                      }}
                    >
                      {/* 血条 / 护盾条 / 蓝条 */}
                      <div className="mb-0.5 flex w-[82%] flex-col gap-[1px]">
                        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-950/90 ring-1 ring-black/60">
                          <div
                            className={`h-full transition-all duration-100 ${u.team === "ally" ? "bg-emerald-400" : "bg-rose-400"}`}
                            style={{ width: `${hpPct}%` }}
                          />
                          {shieldPct > 0 && (
                            <div
                              className="absolute inset-y-0 left-0 bg-sky-200/80"
                              style={{ width: `${Math.min(100, shieldPct)}%` }}
                            />
                          )}
                        </div>
                        {u.team === "ally" && (
                          <div className="h-[3px] w-full overflow-hidden rounded-full bg-slate-950/80">
                            <div className="h-full bg-sky-400" style={{ width: `${manaPct}%` }} />
                          </div>
                        )}
                      </div>
                      {/* 单位精灵 */}
                      <div className={`relative flex-1 w-full flex items-center justify-center ${u.hitFlash > 0.3 ? "brightness-150" : ""} ${u.castFlash > 0.2 ? "scale-110" : ""} ${u.stunTimer > 0 ? "opacity-75" : ""}`}>
                        <img
                          src={u.sprite}
                          alt={u.name}
                          className="h-[88%] w-[88%] object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)]"
                        />
                        {u.stunTimer > 0 && (
                          <span className="absolute -top-1 text-[10px] font-bold text-amber-300">眩晕</span>
                        )}
                      </div>
                    </div>
                  )
                })}

                {/* 伤害/治疗飘字 */}
                {battleView.fx
                  .filter((fx) => fx.kind === "text" && fx.text)
                  .map((fx) => {
                    const p = 1 - fx.life / fx.maxLife
                    return (
                      <div
                        key={fx.id}
                        className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] font-black drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] sm:text-xs"
                        style={{
                          left: `${(fx.x1 / BOARD_COLS) * 100}%`,
                          top: `${((fx.y1 + (fx.y2 - fx.y1) * p) / BOARD_ROWS) * 100}%`,
                          color: fx.color,
                          opacity: Math.max(0, fx.life / fx.maxLife),
                        }}
                      >
                        {fx.text}
                      </div>
                    )
                  })}
              </div>
            )}

            {/* 单回合胜负横幅 */}
            {roundBanner && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 backdrop-blur-[1px]">
                <div
                  className={`rounded-2xl border px-6 py-3 text-base font-black shadow-2xl sm:text-lg ${
                    roundBanner.won
                      ? "border-emerald-400/60 bg-emerald-950/92 text-emerald-200"
                      : "border-rose-400/60 bg-rose-950/92 text-rose-200"
                  }`}
                >
                  {roundBanner.text}
                </div>
              </div>
            )}
          </div>

          {/* 选中己方棋子的详情 & 出售条 */}
          {inPrep && selectedUnit && (
            <div className="absolute bottom-2 left-1/2 z-20 flex w-[calc(100%-1rem)] max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-slate-950/95 px-3 py-2 shadow-2xl backdrop-blur">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={UNIT_SPECS[selectedUnit.role].sprite}
                  alt={UNIT_SPECS[selectedUnit.role].name}
                  className="h-9 w-9 shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <span>{UNIT_SPECS[selectedUnit.role].name}</span>
                    <Stars star={selectedUnit.star} />
                  </div>
                  <p className="truncate text-[10.5px] text-slate-400">
                    {UNIT_SPECS[selectedUnit.role].skillName}：{UNIT_SPECS[selectedUnit.role].skillDesc}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={sellSelected}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-500/18 px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/28"
                >
                  <Trash2 size={12} />
                  +{sellValueOf(selectedUnit.role, selectedUnit.star)}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedUid(null)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 主菜单覆盖层 */}
        {phase === "menu" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-purple-400/35 bg-slate-900/95 p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/25 to-sky-500/25 ring-1 ring-purple-300/35">
                <Crown size={28} className="text-amber-300" />
              </div>
              <div className="mt-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.2em] text-purple-300">
                AUTO-BATTLER ROGUELIKE
              </div>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-white">星棋弈阵</h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                抽卡布阵、凑齐 4 大羁绊、三合一自动升星！击败第 3 / 6 关精英挑选星辉遗物，闯过全部 10 关击败深渊领主。
              </p>

              {(save.runs > 0 || save.bestScore > 0) && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">最高关卡</div>
                    <div className="font-mono text-sm font-bold text-sky-300">{save.bestStage}/{TOTAL_STAGES}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">最高分</div>
                    <div className="font-mono text-sm font-bold text-amber-300">{save.bestScore.toLocaleString("en-US")}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">累计升星</div>
                    <div className="font-mono text-sm font-bold text-purple-300">{save.totalMerges}</div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={startNewRun}
                className="mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-sky-500 px-6 text-sm font-bold text-white shadow-lg shadow-purple-600/30 transition hover:brightness-110 active:scale-[0.98]"
              >
                <Play size={16} fill="currentColor" />
                开始弈阵
              </button>
              <p className="mt-3 text-[11px] text-slate-500">游客可直接游玩 · 登录后自动同步云端战绩</p>
            </div>
          </div>
        )}

        {/* 遗物三选一弹窗 */}
        {phase === "relic" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-xs">
            <div className="w-full max-w-xl rounded-2xl border border-amber-400/40 bg-slate-900/95 p-5 shadow-2xl sm:p-6">
              <div className="text-center">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                  <Sparkles size={13} />
                  精英奖励
                </div>
                <h2 className="mt-1 text-xl font-black text-white sm:text-2xl">选择一件星辉遗物</h2>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {relicChoices.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => pickRelic(r)}
                    className="flex flex-col items-start gap-2 rounded-xl border border-slate-700 bg-slate-950/75 p-4 text-left transition hover:-translate-y-0.5 hover:border-amber-400/75"
                  >
                    <span
                      className="grid h-9 w-9 place-items-center rounded-lg"
                      style={{ background: `${r.accent}24`, border: `1px solid ${r.accent}66`, color: r.accent }}
                    >
                      <Sparkles size={16} />
                    </span>
                    <div className="text-sm font-bold text-white">{r.name}</div>
                    <p className="text-xs leading-relaxed text-slate-400">{r.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 整局结算弹窗 */}
        {(phase === "victory" || phase === "defeat") && finishInfo && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900/95 p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 ring-1 ring-white/15">
                {finishInfo.victory ? <Trophy size={26} className="text-amber-300" /> : <Shield size={26} className="text-rose-400" />}
              </div>
              <h2 className={`mt-3 text-2xl font-black ${finishInfo.victory ? "text-amber-300" : "text-rose-300"}`}>
                {finishInfo.victory ? "通关胜利！" : "阵线崩溃"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                抵达第 {stage}/{TOTAL_STAGES} 关{finishInfo.newBest ? " · 刷新纪录！" : ""}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-700/80 bg-slate-950/75 p-3">
                <div>
                  <div className="text-[10.5px] text-slate-400">得分</div>
                  <div className="font-mono text-base font-bold text-amber-300">{score.toLocaleString("en-US")}</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-400">升星</div>
                  <div className="font-mono text-base font-bold text-purple-300">{merges}</div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-400">遗物</div>
                  <div className="font-mono text-base font-bold text-sky-300">{relics.length}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={startNewRun}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-sky-500 px-5 text-sm font-bold text-white transition hover:brightness-110"
              >
                <RotateCcw size={15} />
                再来一局
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 底部备战席 + 商店抽卡 + 行动按钮 */}
      <footer className="shrink-0 border-t border-slate-800/90 bg-slate-950/95 px-2 py-2 md:px-4">
        <div className="mx-auto flex max-w-5xl flex-col gap-2">
          {/* 5 格备战席 + 右侧快捷「升级/刷新/开战」 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid grid-cols-5 gap-1.5 flex-1 min-w-[200px] max-w-[340px]">
              {Array.from({ length: BENCH_SIZE }).map((_, slot) => {
                const u = benchUnits.find((x) => x.slot === slot)
                const isSel = u && u.uid === selectedUid
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!inPrep}
                    onClick={() => handleBenchClick(slot)}
                    className={`relative flex h-11 items-center justify-center rounded-lg border transition ${
                      isSel
                        ? "border-amber-300 bg-amber-500/20 ring-1 ring-amber-300"
                        : u
                          ? "border-slate-600 bg-slate-900 hover:border-sky-400"
                          : "border-dashed border-slate-700/80 bg-slate-950/70"
                    }`}
                  >
                    {u ? (
                      <>
                        <img
                          src={UNIT_SPECS[u.role].sprite}
                          alt={UNIT_SPECS[u.role].name}
                          className="h-8 w-8 object-contain"
                        />
                        <span className="absolute -top-0.5 right-0.5">
                          <Stars star={u.star} />
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] text-slate-600">备</span>
                    )}
                  </button>
                )
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={!inPrep || level >= MAX_LEVEL || gold < xpCost}
                onClick={doLevelUp}
                className="inline-flex h-11 items-center gap-1 rounded-xl border border-sky-500/40 bg-sky-500/15 px-2.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUpCircle size={13} />
                <span>{level >= MAX_LEVEL ? "满级" : `升${level + 1} (${xpCost})`}</span>
              </button>
              <button
                type="button"
                disabled={!inPrep || gold < rollCost}
                onClick={doRoll}
                className="inline-flex h-11 items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw size={13} />
                <span>刷新 ({rollCost})</span>
              </button>
              <button
                type="button"
                disabled={!inPrep}
                onClick={startBattle}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3.5 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4"
              >
                <Play size={13} fill="currentColor" />
                开战
              </button>
            </div>
          </div>

          {/* 4 张商店招募卡 */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
            {shop.map((role, idx) => {
              if (!role) {
                return (
                  <div
                    key={idx}
                    className="flex h-[58px] items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/50 text-[11px] text-slate-600 sm:h-[62px]"
                  >
                    已招募
                  </div>
                )
              }
              const spec = UNIT_SPECS[role]
              const owned1 = roleStarCount[role] ?? 0
              const affordable = gold >= spec.cost && inPrep
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!affordable}
                  onClick={() => buyUnit(idx)}
                  className={`relative flex h-[58px] items-center gap-1.5 rounded-xl border px-1.5 text-left transition sm:h-[62px] sm:gap-2.5 sm:px-2.5 ${COST_BADGE[spec.cost]} ${
                    owned1 >= 2
                      ? "ring-2 ring-amber-300/80"
                      : owned1 === 1
                        ? "ring-1 ring-sky-400/50"
                        : ""
                  } hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <img
                    src={spec.sprite}
                    alt={spec.name}
                    className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[11.5px] font-bold text-white sm:text-xs">{spec.name}</span>
                      <span className="hidden shrink-0 font-mono text-[11px] text-amber-300 sm:inline">{spec.cost}金</span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9.5px] text-slate-300 sm:text-[10.5px]">
                      <span className="font-mono text-amber-300 sm:hidden">{spec.cost}金</span>
                      {spec.traits.map((tk) => (
                        <span key={tk} className="hidden sm:inline" style={{ color: TRAITS[tk].color }}>
                          {TRAITS[tk].name}
                        </span>
                      ))}
                    </div>
                  </div>
                  {owned1 > 0 && (
                    <span
                      className={`absolute -top-1.5 right-1 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                        owned1 >= 2 ? "bg-amber-400 text-slate-950" : "bg-sky-500 text-white"
                      }`}
                    >
                      {owned1 >= 2 ? "合★" : "1/3"}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      </footer>
    </div>
  )
}
