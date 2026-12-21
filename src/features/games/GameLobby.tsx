"use client"
// C 端玩家中心 · 游戏中心大厅主视图
// - 桌面端：双栏指挥台 + 筛选排序条 + 3 列游戏终端卡片 + 社区热议；
// - 移动端（<768px）：紧凑指挥台与横排续玩条 + 单行横滑分类胶囊，保证首屏直接呈现完整游戏卡片。

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react"
import Link from "next/link"
import { ArrowRight, Cloud, Dices, Gamepad2, Info, LogIn, Play, RotateCcw, Search, Sparkles, Star, User, X } from "lucide-react"
import { rememberPath } from "@shared/api"
import { fetchMe, ssoLoginHref, type CUser } from "@shared/auth"
import { GAMES, gameHref, type GameMeta } from "@shared/games"
import { GAME_CATEGORIES, profileOfGame, type GameCategory } from "./catalog"
import {
  activityTimeOf,
  EMPTY_RUNTIME,
  fmtActivityAgo,
  loadLobbyRuntime,
  readFavGames,
  readRecentClicks,
  recordGameClick,
  writeFavGames,
  type LobbyRuntime,
} from "./lobby-store"
import { GameCard } from "./GameCard"
import { GameDetailModal } from "./GameDetailModal"
import { GameCommunityStrip } from "./GameCommunityStrip"
import styles from "./GameLobby.module.css"

type SortMode = "default" | "recent" | "fav"

/** 判定未登录用户进入该游戏是否会被登录墙拦住 */
function needsLoginFor(code: string, user: CUser | null, runtime: LobbyRuntime): boolean {
  if (user) return false
  const profile = profileOfGame(code)
  if (profile.alwaysRequireLogin) return true
  return runtime.access[code]?.requireLogin === true
}

export default function GameLobby() {
  const [user, setUser] = useState<CUser | null>(null)
  const [meChecked, setMeChecked] = useState(false)
  const [runtime, setRuntime] = useState<LobbyRuntime>(EMPTY_RUNTIME)

  // 大厅本地偏好（首帧空态，客户端挂载后水合）
  const [favs, setFavs] = useState<string[]>([])
  const [recentClicks, setRecentClicks] = useState<Record<string, number>>({})

  // 筛选 / 搜索 / 排序 / 弹窗 / 推荐轮换状态
  const [category, setCategory] = useState<GameCategory>("all")
  const [sort, setSort] = useState<SortMode>("default")
  const [query, setQuery] = useState("")
  const [detailGame, setDetailGame] = useState<GameMeta | null>(null)
  const [spotIdx, setSpotIdx] = useState(1) // 默认推荐「爬塔」（游客友好、开局快）

  // 挂载后：读本地偏好 + 校验登录态 + 聚合运行时数据
  useEffect(() => {
    setFavs(readFavGames())
    setRecentClicks(readRecentClicks())

    let alive = true
    ;(async () => {
      const me = await fetchMe()
      if (!alive) return
      setUser(me)
      setMeChecked(true)
      const rt = await loadLobbyRuntime(me)
      if (alive) setRuntime(rt)
    })()

    return () => { alive = false }
  }, [])

  const favSet = useMemo(() => new Set(favs), [favs])

  const handleToggleFav = useCallback((code: string) => {
    setFavs((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [code, ...prev]
      writeFavGames(next)
      return next
    })
  }, [])

  const handleLaunch = useCallback((code: string) => {
    setRecentClicks(recordGameClick(code))
  }, [])

  // 计算每款游戏的综合活跃时间
  const activeTimeMap = useMemo(() => {
    const map: Record<string, number> = {}
    for (const g of GAMES) {
      map[g.code] = activityTimeOf(g.code, runtime.progress, recentClicks)
    }
    return map
  }, [runtime.progress, recentClicks])

  // 统计摘要
  const playedCount = useMemo(
    () => GAMES.filter((g) => runtime.progress[g.code]?.hasProgress || (recentClicks[g.code] ?? 0) > 0).length,
    [runtime.progress, recentClicks],
  )

  // 计算「继续上次游玩」候选序列：优先有紧急待办（待收菜/进行中冒险）或最近活跃的游戏
  const resumeList = useMemo(() => {
    const candidates = GAMES.filter(
      (g) => runtime.progress[g.code]?.hasProgress || (activeTimeMap[g.code] ?? 0) > 0,
    )
    return candidates.sort((a, b) => {
      const pa = runtime.progress[a.code]
      const pb = runtime.progress[b.code]
      const ua = pa?.urgent ? 1 : 0
      const ub = pb?.urgent ? 1 : 0
      if (ua !== ub) return ub - ua
      const ta = activeTimeMap[a.code] ?? 0
      const tb = activeTimeMap[b.code] ?? 0
      if (ta !== tb) return tb - ta
      return (pb?.hasProgress ? 1 : 0) - (pa?.hasProgress ? 1 : 0)
    })
  }, [runtime.progress, activeTimeMap])

  const primaryResume = resumeList[0] ?? null
  const secondaryResumes = resumeList.slice(1, 3)

  // 无游玩记录时的推荐游戏（支持点「换一款」原地切换）
  const spotlightGame = GAMES[spotIdx % GAMES.length] ?? GAMES[0]
  const featuredGame = primaryResume ?? spotlightGame
  const featuredProfile = profileOfGame(featuredGame.code)
  const featuredProgress = runtime.progress[featuredGame.code]
  const featuredNeedLogin = needsLoginFor(featuredGame.code, user, runtime)
  const featuredHref = featuredProgress?.resumeHref || gameHref(featuredGame.code)
  const featuredAgo = fmtActivityAgo(activeTimeMap[featuredGame.code] ?? 0)

  // 随机挑一款：优先当前可直接玩的游戏并弹出玩法详情预览
  function handleRandomPick() {
    const pool = GAMES.filter((g) => !needsLoginFor(g.code, user, runtime))
    const list = pool.length > 0 ? pool : GAMES
    const pick = list[Math.floor(Math.random() * list.length)] ?? GAMES[0]
    setDetailGame(pick)
  }

  // 分类计数
  const categoryCounts = useMemo(() => {
    const counts: Record<GameCategory, number> = {
      all: GAMES.length,
      strategy: 0,
      action: 0,
      story: 0,
      fav: favs.length,
    }
    for (const g of GAMES) {
      counts[profileOfGame(g.code).category] += 1
    }
    return counts
  }, [favs.length])

  // 筛选 + 搜索 + 排序后的列表
  const filteredGames = useMemo(() => {
    const kw = query.trim().toLowerCase()
    const base = GAMES.filter((g) => {
      const profile = profileOfGame(g.code)
      if (category === "fav" && !favSet.has(g.code)) return false
      if (category !== "all" && category !== "fav" && profile.category !== category) return false
      if (!kw) return true
      const haystack = `${g.name} ${g.tag} ${g.desc} ${profile.highlights.join(" ")}`.toLowerCase()
      return haystack.includes(kw)
    })

    if (sort === "recent") {
      return [...base].sort((a, b) => {
        const diff = (activeTimeMap[b.code] ?? 0) - (activeTimeMap[a.code] ?? 0)
        if (diff !== 0) return diff
        return (runtime.progress[b.code]?.hasProgress ? 1 : 0) - (runtime.progress[a.code]?.hasProgress ? 1 : 0)
      })
    }
    if (sort === "fav") {
      return [...base].sort((a, b) => Number(favSet.has(b.code)) - Number(favSet.has(a.code)))
    }
    return base
  }, [category, query, sort, favSet, activeTimeMap, runtime.progress])

  const featuredAccentStyle = {
    "--game-accent-light": featuredProfile.accent,
    "--game-accent-dark": featuredProfile.accentDark,
    "--game-accent-alt": featuredProfile.accentAlt,
  } as CSSProperties

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-3.5 pb-6 pt-1 md:gap-6 md:pb-14 md:pt-7">
      {/* ==================== 顶部大厅指挥台：移动端极致紧凑，桌面端双栏大气 ==================== */}
      <section className={styles.heroGrid}>
        {/* 左卡：游戏中心主视觉与玩家状态 */}
        <div className={`${styles.heroPanel} flex flex-col justify-between gap-2.5 p-3.5 sm:gap-4 sm:p-5 md:gap-5 md:p-6`}>
          <div className={styles.heroAmbient} />

          {/* 头部行：移动端将「手气不错」与「登录/存档」收进顶行右侧，大幅压缩首屏垂直占用 */}
          <div className="relative flex flex-col gap-2 sm:gap-3">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xl shadow-[0_0_20px_rgba(56,189,248,0.26)] ring-1 ring-sky-300/35 sm:h-12 sm:w-12 sm:text-2xl">
                  🎮
                </span>
                <div className="min-w-0">
                  <span className="hidden font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-ink)] sm:inline-block">
                    PLAYER HUB · GAMES
                  </span>
                  <h1 className="truncate text-xl font-black tracking-tight text-[var(--text)] sm:text-2xl md:text-3xl">
                    游戏中心
                  </h1>
                </div>
              </div>

              {/* 移动端快捷操作按钮（桌面端在下方独立一行展开） */}
              <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
                <button
                  type="button"
                  onClick={handleRandomPick}
                  className="btn-ghost !min-h-[34px] !px-2.5 !py-1.5 text-xs"
                  aria-label="随机挑选一款游戏"
                >
                  <Dices size={14} />
                  随机
                </button>
                {meChecked && !user && (
                  <a
                    href={ssoLoginHref("/games")}
                    onClick={() => rememberPath("/games")}
                    className="btn-primary !min-h-[34px] !px-2.5 !py-1.5 text-xs"
                  >
                    <LogIn size={13} />
                    同步
                  </a>
                )}
                {meChecked && user && (
                  <a href="/me" className="btn-ghost !min-h-[34px] !px-2.5 !py-1.5 text-xs">
                    <User size={13} />
                    存档
                  </a>
                )}
              </div>
            </div>

            <p className="hidden max-w-lg text-[13.5px] leading-relaxed text-[var(--text-soft)] sm:block">
              卡牌构筑、摸金撤离、文字跑团、弹幕射击与放置经营——随时开局，进度自动保存。
            </p>

            {/* 玩家统计胶囊 */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 sm:pt-0.5">
              <span className={styles.statPill}>
                <Gamepad2 size={12} className="text-[var(--accent-ink)]" />
                已体验 <strong className="font-mono text-[var(--text)]">{playedCount}/{GAMES.length}</strong>
              </span>
              {meChecked && user ? (
                <span className={styles.statPill}>
                  <Cloud size={12} className="text-[var(--tone-green)]" />
                  云同步{runtime.cloudCount > 0 ? ` · ${runtime.cloudCount} 档` : "已开"}
                </span>
              ) : (
                <span className={styles.statPill}>
                  <Cloud size={12} className="text-[var(--text-faint)]" />
                  游客模式 · 登录后云同步
                </span>
              )}
              {favs.length > 0 && (
                <span className={styles.statPill}>
                  <Star size={11} className="text-amber-400" fill="currentColor" />
                  收藏 <strong className="font-mono text-[var(--text)]">{favs.length}</strong>
                </span>
              )}
            </div>
          </div>

          {/* 桌面端快捷动作栏 */}
          <div className="relative hidden flex-wrap items-center gap-2.5 pt-1 sm:flex">
            {meChecked && !user && (
              <a
                href={ssoLoginHref("/games")}
                onClick={() => rememberPath("/games")}
                className="btn-primary !px-4 !py-2 text-[13px]"
              >
                <LogIn size={14} />
                登录同步进度
              </a>
            )}
            <button
              type="button"
              onClick={handleRandomPick}
              className="btn-ghost !px-3.5 !py-2 text-[13px]"
            >
              <Dices size={14} />
              手气不错
            </button>
            {meChecked && user && (
              <a href="/me" className="btn-ghost !px-3.5 !py-2 text-[13px]">
                <User size={14} />
                个人与存档
              </a>
            )}
          </div>
        </div>

        {/* 右卡：继续上次游玩 / 新手推荐开局（移动端横向紧凑条，桌面端丰满展示） */}
        <div
          style={featuredAccentStyle}
          className={`${styles.accentScope} ${styles.resumeCard} flex flex-col justify-between gap-2.5 p-3.5 sm:gap-4 sm:p-5 md:p-6`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
              {primaryResume ? (
                <>
                  <RotateCcw size={12} style={{ color: "var(--game-accent)" }} />
                  {featuredProgress?.urgent ? "待处理进度" : "继续上次游玩"}
                </>
              ) : (
                <>
                  <Sparkles size={12} style={{ color: "var(--game-accent)" }} />
                  推荐开一局
                </>
              )}
            </span>
            {primaryResume ? (
              featuredAgo && <span className="text-[11.5px] text-[var(--text-faint)]">{featuredAgo}</span>
            ) : (
              <button
                type="button"
                onClick={() => setSpotIdx((i) => (i + 1) % GAMES.length)}
                className="text-[11.5px] font-medium text-[var(--accent-ink)] hover:underline"
              >
                换一款 ↻
              </button>
            )}
          </div>

          {/* 焦点游戏内容：移动端把「开玩」主按钮直接并入同行右侧，省去额外按钮行 */}
          <div className="flex items-center gap-3 sm:items-start sm:gap-3.5">
            <span className={`${styles.gameIconBox} shrink-0`}>{featuredGame.emoji}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="truncate text-base font-bold text-[var(--text)] sm:text-lg">{featuredGame.name}</h2>
                {featuredProgress?.badge && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold sm:px-2 sm:text-[11px] ${
                      featuredProgress.badge.tone === "emerald"
                        ? styles.badgeEmerald
                        : featuredProgress.badge.tone === "amber"
                          ? styles.badgeAmber
                          : styles.badgeSky
                    }`}
                  >
                    {featuredProgress.badge.text}
                  </span>
                )}
              </div>
              <p className="mt-0.5 line-clamp-1 text-xs leading-relaxed text-[var(--text-soft)] sm:mt-1 sm:line-clamp-2 sm:text-[13px]">
                {featuredProgress?.resumeHint || featuredGame.desc}
              </p>
            </div>

            {/* 移动端同行紧凑行动按钮 */}
            <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={() => setDetailGame(featuredGame)}
                aria-label={`查看 ${featuredGame.name} 玩法详情`}
                className={styles.actionIconBtn}
              >
                <Info size={15} />
              </button>
              <Link
                href={featuredHref}
                onClick={() => {
                  handleLaunch(featuredGame.code)
                  if (featuredNeedLogin) rememberPath(featuredHref)
                }}
                className="btn-primary !min-h-[36px] !px-3 !py-1.5 text-xs"
              >
                <Play size={12} fill="currentColor" />
                {featuredNeedLogin ? "登录" : primaryResume ? "继续" : "开玩"}
              </Link>
            </div>
          </div>

          {/* 桌面端按钮行 + 全端「最近还玩过」快捷胶囊 */}
          <div className={`${secondaryResumes.length > 0 ? "flex" : "hidden sm:flex"} flex-col gap-2.5 sm:gap-3`}>
            <div className="hidden flex-wrap items-center gap-2.5 sm:flex">
              <Link
                href={featuredHref}
                onClick={() => {
                  handleLaunch(featuredGame.code)
                  if (featuredNeedLogin) rememberPath(featuredHref)
                }}
                className="btn-primary !px-4 !py-2 text-[13px]"
              >
                <Play size={13} fill="currentColor" />
                {featuredNeedLogin ? "登录后游玩" : primaryResume ? "继续游玩" : "立即开玩"}
                <ArrowRight size={14} />
              </Link>
              <button
                type="button"
                onClick={() => setDetailGame(featuredGame)}
                className="btn-ghost !px-3.5 !py-2 text-[13px]"
              >
                玩法详情
              </button>
            </div>

            {secondaryResumes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2.5 sm:gap-2 sm:pt-3">
                <span className="text-[11px] text-[var(--text-faint)]">最近还玩过：</span>
                {secondaryResumes.map((g) => {
                  const p = runtime.progress[g.code]
                  const href = p?.resumeHref || gameHref(g.code)
                  const need = needsLoginFor(g.code, user, runtime)
                  return (
                    <Link
                      key={g.code}
                      href={href}
                      onClick={() => {
                        handleLaunch(g.code)
                        if (need) rememberPath(href)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--sunken)] px-2.5 py-1 text-xs font-medium text-[var(--text-soft)] transition hover:border-[var(--accent-ink)] hover:text-[var(--text)]"
                    >
                      <span>{g.emoji}</span>
                      <span>{g.name}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ==================== 分类筛选 / 搜索 / 排序工具栏 ==================== */}
      <section className={styles.toolbar} aria-label="游戏筛选与排序">
        <div className={styles.catScroll} role="tablist" aria-label="游戏分类">
          {GAME_CATEGORIES.map((c) => {
            const active = category === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(c.id)}
                className={`${styles.catBtn} ${active ? styles.catBtnActive : ""}`}
              >
                {c.id === "fav" && <Star size={12} fill={active ? "currentColor" : "none"} />}
                <span>{c.label}</span>
                <span className={styles.catCount}>{categoryCounts[c.id]}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 lg:flex-1 lg:justify-end">
          <div className={styles.searchWrap}>
            <Search size={14} className="pointer-events-none absolute left-2.5 text-[var(--text-faint)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索游戏或玩法…"
              aria-label="搜索游戏"
              className={styles.searchInput}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="清空搜索"
                className="absolute right-2 grid h-6 w-6 place-items-center rounded text-[var(--text-faint)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            aria-label="排序方式"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className={`${styles.sortSelect} shrink-0`}
          >
            <option value="default">默认排序</option>
            <option value="recent">最近游玩</option>
            <option value="fav">收藏优先</option>
          </select>
        </div>
      </section>

      {/* ==================== 游戏卡片网格 ==================== */}
      {filteredGames.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center sm:py-14">
          <span className="text-4xl">{category === "fav" ? "⭐" : "🔍"}</span>
          <div className="text-sm font-semibold text-[var(--text)]">
            {category === "fav" ? "还没有收藏的游戏" : "没有找到匹配的游戏"}
          </div>
          <p className="max-w-sm text-xs text-[var(--text-faint)]">
            {category === "fav"
              ? "点击任意游戏卡片右上角的星标，即可把常玩的游戏置顶收藏。"
              : `试试更换关键词或切回全部分类查看全部 ${GAMES.length} 款游戏。`}
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory("all")
              setQuery("")
            }}
            className="btn-ghost mt-1 !px-4 !py-2 text-xs"
          >
            查看全部游戏
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4 lg:grid-cols-3 lg:gap-5">
          {filteredGames.map((g) => (
            <GameCard
              key={g.code}
              game={g}
              progress={runtime.progress[g.code]}
              isFav={favSet.has(g.code)}
              needLogin={needsLoginFor(g.code, user, runtime)}
              lastActiveAt={activeTimeMap[g.code] ?? 0}
              onToggleFav={handleToggleFav}
              onOpenDetail={setDetailGame}
              onLaunch={handleLaunch}
            />
          ))}
        </section>
      )}

      {/* ==================== 底部社区讨论动态 ==================== */}
      <GameCommunityStrip user={user} meChecked={meChecked} />

      {/* ==================== 游戏玩法与进度详情弹窗 ==================== */}
      <GameDetailModal
        game={detailGame}
        progress={detailGame ? runtime.progress[detailGame.code] : undefined}
        isFav={detailGame ? favSet.has(detailGame.code) : false}
        needLogin={detailGame ? needsLoginFor(detailGame.code, user, runtime) : false}
        lastActiveAt={detailGame ? (activeTimeMap[detailGame.code] ?? 0) : 0}
        onClose={() => setDetailGame(null)}
        onToggleFav={handleToggleFav}
        onLaunch={handleLaunch}
      />
    </div>
  )
}
