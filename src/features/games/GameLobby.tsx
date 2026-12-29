"use client"
// C 端玩家中心 · 游戏中心大厅主视图（编辑式橱窗 / 启动器美学）
// - 顶部：全出血原画精选舞台 Hero Stage，支持「继续上次游玩」置顶与缩略图快切；
// - 中部：轻量单行玩家状态条 + 极简下划线分类筛选栏 + 3 列原画封面卡片网格；
// - 底部：精简社区讨论动态与原画头图玩法详情抽屉。

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react"
import Link from "next/link"
import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  Dices,
  Info,
  LogIn,
  Play,
  RotateCcw,
  Search,
  Star,
  User,
  X,
} from "lucide-react"
import { rememberPath } from "@shared/api"
import { fetchMe, ssoLoginHref, type CUser } from "@shared/auth"
import { GAMES, gameHref, type GameMeta } from "@shared/games"
import { GAME_CATEGORIES, profileOfGame, type GameCategory } from "./catalog"
import { coverOfGame } from "./covers"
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

/** 默认橱窗推荐顺序（视觉层次互补、代表作优先） */
const CURATED_SPOTLIGHT_ORDER = ["jadehand", "brassdrop", "skydrift", "spire", "tactics"]
const HERO_RAIL_LIMIT = 5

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

  // 大厅本地偏好（首帧空态，客户端挂载后水合避免 Hydration 不一致）
  const [favs, setFavs] = useState<string[]>([])
  const [recentClicks, setRecentClicks] = useState<Record<string, number>>({})

  // 筛选 / 搜索 / 排序 / 弹窗 / 橱窗选中游戏 code
  const [category, setCategory] = useState<GameCategory>("all")
  const [sort, setSort] = useState<SortMode>("default")
  const [query, setQuery] = useState("")
  const [detailGame, setDetailGame] = useState<GameMeta | null>(null)
  const [selectedHeroCode, setSelectedHeroCode] = useState<string | null>(null)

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

  const activeTimeMap = useMemo(() => {
    const map: Record<string, number> = {}
    for (const g of GAMES) {
      map[g.code] = activityTimeOf(g.code, runtime.progress, recentClicks)
    }
    return map
  }, [runtime.progress, recentClicks])

  const playedCount = useMemo(
    () => GAMES.filter((g) => runtime.progress[g.code]?.hasProgress || (recentClicks[g.code] ?? 0) > 0).length,
    [runtime.progress, recentClicks],
  )

  // 继续游玩候选：有紧急待办（待收菜 / 冒险中）优先，其次按最近活跃时间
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

  const resumeCodeSet = useMemo(() => new Set(resumeList.map((g) => g.code)), [resumeList])

  // 精选舞台候选列：先排有进度/最近玩过的，再由策展代表作补满 5 款
  const heroItems = useMemo(() => {
    const out: GameMeta[] = []
    const seen = new Set<string>()
    for (const g of resumeList) {
      if (out.length >= HERO_RAIL_LIMIT) break
      if (!seen.has(g.code)) {
        seen.add(g.code)
        out.push(g)
      }
    }
    for (const code of CURATED_SPOTLIGHT_ORDER) {
      if (out.length >= HERO_RAIL_LIMIT) break
      if (seen.has(code)) continue
      const match = GAMES.find((g) => g.code === code)
      if (match) {
        seen.add(match.code)
        out.push(match)
      }
    }
    for (const g of GAMES) {
      if (out.length >= HERO_RAIL_LIMIT) break
      if (!seen.has(g.code)) {
        seen.add(g.code)
        out.push(g)
      }
    }
    return out
  }, [resumeList])

  const featuredGame = useMemo(() => {
    if (selectedHeroCode) {
      const hit = heroItems.find((g) => g.code === selectedHeroCode)
      if (hit) return hit
    }
    return heroItems[0] ?? GAMES[0]
  }, [heroItems, selectedHeroCode])

  const featuredIdx = Math.max(0, heroItems.findIndex((g) => g.code === featuredGame.code))
  const featuredProfile = profileOfGame(featuredGame.code)
  const featuredProgress = runtime.progress[featuredGame.code]
  const featuredIsResume = resumeCodeSet.has(featuredGame.code)
  const featuredIsFav = favSet.has(featuredGame.code)
  const featuredNeedLogin = needsLoginFor(featuredGame.code, user, runtime)
  const featuredHref = featuredProgress?.resumeHref || gameHref(featuredGame.code)
  const featuredAgo = fmtActivityAgo(activeTimeMap[featuredGame.code] ?? 0)
  const featuredCover = coverOfGame(featuredGame.code)

  function stepHero(delta: number) {
    if (heroItems.length <= 1) return
    const next = heroItems[(featuredIdx + delta + heroItems.length) % heroItems.length]
    if (next) setSelectedHeroCode(next.code)
  }

  function handleRandomPick() {
    const pool = GAMES.filter((g) => !needsLoginFor(g.code, user, runtime))
    const list = pool.length > 0 ? pool : GAMES
    const pick = list[Math.floor(Math.random() * list.length)] ?? GAMES[0]
    setDetailGame(pick)
  }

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
    <div className={styles.page}>
      {/* ==================== 顶部沉浸式精选橱窗 Hero Stage ==================== */}
      <section
        style={featuredAccentStyle}
        className={`${styles.accentScope} ${styles.heroStage}`}
        aria-label="精选与续玩橱窗"
      >
        {featuredCover && (
          <img
            key={featuredGame.code}
            src={featuredCover}
            alt=""
            aria-hidden
            className={styles.heroBgImg}
          />
        )}
        <div className={styles.heroScrim} aria-hidden />

        {/* 桌面端右上切换箭头 */}
        {heroItems.length > 1 && (
          <div className={styles.heroNavArrows}>
            <button
              type="button"
              onClick={() => stepHero(-1)}
              aria-label="上一款精选"
              className={styles.heroArrowBtn}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => stepHero(1)}
              aria-label="下一款精选"
              className={styles.heroArrowBtn}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        <div className={styles.heroInner}>
          {/* 左侧主文案与主行动区 */}
          <div className={styles.heroCopy}>
            <span className={styles.heroEyebrow}>
              <span className={styles.heroDot} />
              {featuredIsResume ? (
                <>
                  <RotateCcw size={11} />
                  {featuredProgress?.urgent ? "待处理进度" : "继续游玩"}
                  {featuredAgo ? ` · ${featuredAgo}` : ""}
                </>
              ) : (
                <>精选推荐</>
              )}
            </span>

            <h1 className={styles.heroTitle}>{featuredGame.name}</h1>

            <div className={styles.heroMeta}>
              <span className={styles.heroMetaTag}>{featuredGame.tag}</span>
              <span>·</span>
              <span>{featuredProfile.sessionHint}</span>
              {featuredProgress?.badge && (
                <>
                  <span>·</span>
                  <span className="text-emerald-300">{featuredProgress.badge.text}</span>
                </>
              )}
            </div>

            <p className={styles.heroDesc}>
              {featuredProgress?.resumeHint || featuredGame.desc}
            </p>

            {/* 有记录时展示紧凑内联战绩 */}
            {featuredProgress?.hasProgress && featuredProgress.metrics.length > 0 && (
              <div className={styles.heroMetrics}>
                {featuredProgress.metrics.slice(0, 3).map((m) => (
                  <span key={m.label} className={styles.heroMetricItem}>
                    <span>{m.label}</span>
                    <strong>{m.value}</strong>
                  </span>
                ))}
              </div>
            )}

            <div className={styles.heroActions}>
              <Link
                href={featuredHref}
                onClick={() => {
                  handleLaunch(featuredGame.code)
                  if (featuredNeedLogin) rememberPath(featuredHref)
                }}
                className={styles.heroCta}
              >
                <Play size={14} fill="currentColor" />
                {featuredNeedLogin ? "登录后游玩" : featuredIsResume ? "继续游玩" : "立即开玩"}
              </Link>
              <button
                type="button"
                onClick={() => setDetailGame(featuredGame)}
                className={styles.heroSecondary}
              >
                <Info size={14} />
                详情
              </button>
              <button
                type="button"
                onClick={() => handleToggleFav(featuredGame.code)}
                aria-pressed={featuredIsFav}
                aria-label={featuredIsFav ? `取消收藏 ${featuredGame.name}` : `收藏 ${featuredGame.name}`}
                title={featuredIsFav ? "取消收藏" : "收藏置顶"}
                className={styles.heroIconBtn}
              >
                <Star
                  size={15}
                  className={featuredIsFav ? "text-amber-300" : ""}
                  fill={featuredIsFav ? "currentColor" : "none"}
                />
              </button>
            </div>
          </div>

          {/* 桌面端右下缩略图切换轨 */}
          <div className={styles.heroThumbRail} role="tablist" aria-label="切换精选游戏">
            {heroItems.map((g) => {
              const active = g.code === featuredGame.code
              const hasUrgent = !!runtime.progress[g.code]?.urgent
              const thumb = coverOfGame(g.code)
              return (
                <button
                  key={g.code}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`预览 ${g.name}`}
                  title={g.name}
                  onClick={() => setSelectedHeroCode(g.code)}
                  className={`${styles.heroThumb} ${active ? styles.heroThumbActive : ""}`}
                >
                  {thumb && <img src={thumb} alt="" />}
                  {hasUrgent && <span className={styles.heroThumbDot} />}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 移动端横滑迷你海报切换轨 */}
      <div className={styles.mobileSpotRail} role="tablist" aria-label="切换精选游戏">
        {heroItems.map((g) => {
          const active = g.code === featuredGame.code
          const thumb = coverOfGame(g.code)
          return (
            <button
              key={g.code}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedHeroCode(g.code)}
              className={`${styles.mobileSpotChip} ${active ? styles.mobileSpotChipActive : ""}`}
            >
              {thumb && <img src={thumb} alt="" />}
              <span>{g.name}</span>
            </button>
          )
        })}
      </div>

      {/* ==================== 轻量玩家状态条 ==================== */}
      <div className={styles.utilityStrip}>
        <div className={styles.utilityStats}>
          <span className={styles.utilityItem}>
            已体验 <strong>{playedCount}/{GAMES.length}</strong>
          </span>
          {favs.length > 0 && (
            <span className={styles.utilityItem}>
              <Star size={11} className="text-amber-500" fill="currentColor" />
              收藏 <strong>{favs.length}</strong>
            </span>
          )}
          <span className={styles.utilityItem}>
            <Cloud
              size={12}
              className={meChecked && user ? "text-[var(--tone-green)]" : "text-[var(--text-faint)]"}
            />
            {meChecked && user
              ? `云同步${runtime.cloudCount > 0 ? ` · ${runtime.cloudCount} 档` : "已开"}`
              : "游客模式"}
          </span>
        </div>

        <div className={styles.utilityActions}>
          <button type="button" onClick={handleRandomPick} className={styles.utilityLink}>
            <Dices size={13} />
            手气不错
          </button>
          {meChecked && !user && (
            <a
              href={ssoLoginHref("/games")}
              onClick={() => rememberPath("/games")}
              className={`${styles.utilityLink} ${styles.utilityLinkPrimary}`}
            >
              <LogIn size={13} />
              登录同步
            </a>
          )}
          {meChecked && user && (
            <a href="/me" className={styles.utilityLink}>
              <User size={13} />
              存档
            </a>
          )}
        </div>
      </div>

      {/* ==================== 极简下划线分类筛选 / 搜索 / 排序 ==================== */}
      <section className={styles.filterBar} aria-label="游戏筛选与排序">
        <div className={styles.catTabs} role="tablist" aria-label="游戏分类">
          {GAME_CATEGORIES.map((c) => {
            const active = category === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(c.id)}
                className={`${styles.catTab} ${active ? styles.catTabActive : ""}`}
              >
                {c.id === "fav" && <Star size={12} fill={active ? "currentColor" : "none"} />}
                <span>{c.label}</span>
                <span className={styles.catCount}>{categoryCounts[c.id]}</span>
              </button>
            )
          })}
        </div>

        <div className={styles.searchRow}>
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
                className="absolute right-1.5 grid h-6 w-6 place-items-center rounded text-[var(--text-faint)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            aria-label="排序方式"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className={styles.sortSelect}
          >
            <option value="default">默认排序</option>
            <option value="recent">最近游玩</option>
            <option value="fav">收藏优先</option>
          </select>
        </div>
      </section>

      {/* ==================== 3 列原画封面游戏网格 ==================== */}
      {filteredGames.length === 0 ? (
        <section className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
          <div className="text-sm font-semibold text-[var(--text)]">
            {category === "fav" ? "还没有收藏的游戏" : "没有找到匹配的游戏"}
          </div>
          <p className="max-w-sm text-xs text-[var(--text-faint)]">
            {category === "fav"
              ? "点击任意游戏封面右上角的星标，即可置顶收藏。"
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
        <section className={styles.gameGrid} aria-label="全部游戏列表">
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

      {/* ==================== 底部玩家讨论动态 ==================== */}
      <GameCommunityStrip user={user} meChecked={meChecked} />

      {/* ==================== 原画头图玩法详情抽屉 ==================== */}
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
