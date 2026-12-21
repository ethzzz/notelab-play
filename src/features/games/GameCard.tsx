"use client"
// 游戏中心单张游戏终端卡片：
// - 整卡主区域是 <Link>，右上角「收藏 / 玩法详情 / 社区讨论」作为兄弟节点定位，严禁嵌套 <a>；
// - 移动端增大右上角触控热区与间距，收紧垂直节奏让首屏与滑屏浏览效率更高；
// - 标题与类型标签全宽单行展示，绝不截断或折行。

import type { CSSProperties } from "react"
import Link from "next/link"
import { ArrowRight, Clock, Cloud, HardDrive, Info, Lock, MessageCircle, Star } from "lucide-react"
import { rememberPath } from "@shared/api"
import { gameHref, type GameMeta } from "@shared/games"
import { discussionHref } from "@shared/community"
import { profileOfGame, SAVE_MODE_LABEL } from "./catalog"
import { fmtActivityAgo, type GameProgress, type ProgressBadge } from "./lobby-store"
import styles from "./GameLobby.module.css"

function badgeClass(tone: ProgressBadge["tone"]): string {
  if (tone === "emerald") return styles.badgeEmerald
  if (tone === "amber") return styles.badgeAmber
  return styles.badgeSky
}

export function GameCard({
  game,
  progress,
  isFav,
  needLogin,
  lastActiveAt,
  onToggleFav,
  onOpenDetail,
  onLaunch,
}: {
  game: GameMeta
  progress?: GameProgress
  isFav: boolean
  /** 未登录且该游戏配置/硬性要求登录 */
  needLogin: boolean
  lastActiveAt: number
  onToggleFav: (code: string) => void
  onOpenDetail: (game: GameMeta) => void
  onLaunch: (code: string) => void
}) {
  const profile = profileOfGame(game.code)
  const saveInfo = SAVE_MODE_LABEL[profile.saveMode]
  const href = progress?.resumeHref || gameHref(game.code)
  const hasProgress = !!progress?.hasProgress
  const metrics = progress?.metrics ?? []
  const ago = fmtActivityAgo(lastActiveAt)

  const accentStyle = {
    "--game-accent-light": profile.accent,
    "--game-accent-dark": profile.accentDark,
    "--game-accent-alt": profile.accentAlt,
  } as CSSProperties

  function handleLaunch() {
    onLaunch(game.code)
    if (needLogin) rememberPath(href)
  }

  return (
    <article style={accentStyle} className={`${styles.accentScope} ${styles.gameCard} group flex h-full flex-col`}>
      {/* 右上角快捷操作组：移动端 36×36px + 8px 间距防误触，与整卡 <Link> 严格兄弟并列 */}
      <div className="absolute right-3.5 top-3.5 z-10 flex items-center gap-2 sm:right-4 sm:top-4 sm:gap-1.5">
        <button
          type="button"
          onClick={() => onToggleFav(game.code)}
          aria-pressed={isFav}
          aria-label={isFav ? `取消收藏：${game.name}` : `收藏置顶：${game.name}`}
          title={isFav ? "取消收藏" : "收藏置顶"}
          className={`${styles.actionIconBtn} ${isFav ? styles.favActive : ""}`}
        >
          <Star size={15} className="sm:h-3.5 sm:w-3.5" fill={isFav ? "currentColor" : "none"} />
        </button>
        <button
          type="button"
          onClick={() => onOpenDetail(game)}
          aria-label={`查看玩法与存档详情：${game.name}`}
          title="玩法与详情"
          className={styles.actionIconBtn}
        >
          <Info size={15} className="sm:h-3.5 sm:w-3.5" />
        </button>
        <a
          href={discussionHref("game", game.code, game.name)}
          className={styles.actionIconBtn}
          aria-label={`查看或发起讨论：${game.name}`}
          title="查看 / 发起讨论"
        >
          <MessageCircle width={15} height={15} />
        </a>
      </div>

      {/* 整卡主点击区域 */}
      <Link
        href={href}
        onClick={handleLaunch}
        className="flex h-full cursor-pointer select-none flex-col gap-2.5 p-4 sm:gap-3 sm:p-5"
      >
        {/* 顶行：仅放游戏图标，右侧留白给 3 颗快捷按钮，避免挤压标题文字 */}
        <div className="flex items-center justify-between">
          <span className={`${styles.gameIconBox} shrink-0`}>{game.emoji}</span>
        </div>

        {/* 标题与类型标签：全宽展示不截断；移动端同行紧排省高度，桌面端上下舒展 */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-col sm:items-start sm:gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[16.5px] font-bold leading-snug tracking-tight text-[var(--text)] sm:text-[17px]">
              {game.name}
            </h3>
            {progress?.badge && (
              <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${badgeClass(progress.badge.tone)}`}>
                {progress.badge.text}
              </span>
            )}
          </div>
          <span
            className="inline-block whitespace-nowrap rounded px-2 py-0.5 font-mono text-[10.5px] font-medium sm:text-[11px]"
            style={{
              background: "color-mix(in srgb, var(--game-accent) 14%, transparent)",
              color: "var(--game-accent)",
              border: "1px solid color-mix(in srgb, var(--game-accent) 30%, transparent)",
            }}
          >
            {game.tag}
          </span>
        </div>

        {/* 节奏 / 存档 / 门禁元信息行 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={styles.chip} title={`预计节奏：${profile.sessionHint}`}>
            <Clock size={11} />
            {profile.sessionHint}
          </span>
          <span className={styles.chip} title={saveInfo.detail}>
            {profile.saveMode === "local" ? <HardDrive size={11} /> : <Cloud size={11} />}
            {saveInfo.short}
          </span>
          {needLogin && (
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${styles.badgeAmber}`}>
              <Lock size={10} />
              需登录
            </span>
          )}
        </div>

        {/* 简介 + 桌面端亮点芯片（移动端收进玩法详情抽屉，降低单卡高度） */}
        <div className="flex flex-1 flex-col gap-2.5">
          <p className="line-clamp-2 text-[12.5px] leading-relaxed text-[var(--text-soft)] sm:text-[13px]">
            {game.desc}
          </p>
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            {profile.highlights.map((hl) => (
              <span
                key={hl}
                className="rounded border border-[var(--border)] px-1.5 py-0.5 text-[11px] text-[var(--text-faint)]"
              >
                {hl}
              </span>
            ))}
          </div>
        </div>

        {/* 个人战绩 / 存档进度微面板 */}
        <div className={styles.metricTray}>
          {hasProgress && metrics.length > 0 ? (
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${Math.min(3, metrics.length)}, minmax(0, 1fr))` }}
            >
              {metrics.slice(0, 3).map((m) => (
                <div key={m.label} className="min-w-0">
                  <div className="truncate text-[10.5px] text-[var(--text-faint)]">{m.label}</div>
                  <div className="mt-0.5 truncate font-mono text-[12px] font-semibold text-[var(--text)] sm:text-[12.5px]">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 py-0.5 text-[11.5px] text-[var(--text-faint)] sm:text-[12px]">
              <span>尚未留下游玩记录</span>
              <span className="shrink-0 font-mono text-[11px] opacity-85">
                {needLogin ? "登录解锁" : "游客可玩"}
              </span>
            </div>
          )}
        </div>

        {/* 底部行动条 */}
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 sm:pt-3">
          <span className="truncate text-[11.5px] text-[var(--text-faint)]">
            {ago ? `最近活跃 · ${ago}` : hasProgress ? (progress?.sourceLabel || "已有进度") : "即开即玩"}
          </span>
          <span
            className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold transition-all group-hover:gap-2"
            style={{ color: "var(--game-accent)" }}
          >
            {needLogin ? "登录后游玩" : hasProgress ? "继续游玩" : "开始游玩"}
            <ArrowRight size={14} />
          </span>
        </div>
      </Link>
    </article>
  )
}
