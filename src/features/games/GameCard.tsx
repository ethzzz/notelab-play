"use client"
// 游戏中心原画封面式橱窗卡片：
// - 整卡主区域是 <Link>（涵盖 16:9 原画封面与正文），右上角「收藏 / 详情 / 讨论」严格作为兄弟节点定位；
// - 克制留白：封面最多展示 1 个高信号状态角标，正文维持 3 行阅读层级 + 底部进度/操作栏。

import type { CSSProperties } from "react"
import Link from "next/link"
import { ArrowRight, Cloud, HardDrive, Info, Lock, MessageCircle, Play, Star } from "lucide-react"
import { rememberPath } from "@shared/api"
import { gameHref, type GameMeta } from "@shared/games"
import { discussionHref } from "@shared/community"
import { profileOfGame, SAVE_MODE_LABEL } from "./catalog"
import { coverOfGame } from "./covers"
import { fmtActivityAgo, type GameProgress, type ProgressBadge } from "./lobby-store"
import styles from "./GameLobby.module.css"

function statusToneClass(tone: ProgressBadge["tone"]): string {
  if (tone === "emerald") return styles.statusEmerald
  if (tone === "amber") return styles.statusAmber
  return styles.statusSky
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
  const coverSrc = coverOfGame(game.code)
  const href = progress?.resumeHref || gameHref(game.code)
  const hasProgress = !!progress?.hasProgress
  const primaryMetric = progress?.metrics?.[0]
  const secondaryMetric = progress?.metrics?.[1]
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
    <article style={accentStyle} className={`${styles.accentScope} ${styles.gameCard}`}>
      {/* 右上角快捷操作组：严格与 <Link> 兄弟并列；桌面端悬停/聚焦显现，已收藏常驻 */}
      <div className={`${styles.cardActionBar} ${isFav ? styles.cardActionBarPinned : ""}`}>
        <button
          type="button"
          onClick={() => onToggleFav(game.code)}
          aria-pressed={isFav}
          aria-label={isFav ? `取消收藏：${game.name}` : `收藏置顶：${game.name}`}
          title={isFav ? "取消收藏" : "收藏置顶"}
          className={`${styles.coverActionBtn} ${isFav ? styles.coverActionFav : ""}`}
        >
          <Star size={14} fill={isFav ? "currentColor" : "none"} />
        </button>
        <button
          type="button"
          onClick={() => onOpenDetail(game)}
          aria-label={`查看玩法与存档详情：${game.name}`}
          title="玩法与详情"
          className={styles.coverActionBtn}
        >
          <Info size={14} />
        </button>
        <a
          href={discussionHref("game", game.code, game.name)}
          className={styles.coverActionBtn}
          aria-label={`查看或发起讨论：${game.name}`}
          title="查看 / 发起讨论"
        >
          <MessageCircle size={14} />
        </a>
      </div>

      {/* 整卡主点击区域 */}
      <Link href={href} onClick={handleLaunch} className={styles.cardLink}>
        {/* 16:9 原画封面区 */}
        <div className={styles.coverWrap}>
          {coverSrc ? (
            <img
              src={coverSrc}
              alt={`${game.name} 封面原画`}
              loading="lazy"
              decoding="async"
              className={styles.coverImg}
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-4xl opacity-60">{game.emoji}</div>
          )}
          <div className={styles.coverVignette} aria-hidden />

          {/* 左上角单一高信号角标 */}
          {progress?.badge ? (
            <span className={`${styles.coverStatus} ${statusToneClass(progress.badge.tone)}`}>
              {progress.badge.text}
            </span>
          ) : needLogin ? (
            <span className={`${styles.coverStatus} ${styles.statusAmber}`}>
              <Lock size={10} />
              需登录
            </span>
          ) : null}

          {/* 悬停快捷开始浮标 */}
          <span className={styles.playHintPill} aria-hidden>
            <Play size={11} fill="currentColor" />
            {needLogin ? "登录开玩" : hasProgress ? "继续" : "开玩"}
          </span>
        </div>

        {/* 卡片正文区 */}
        <div className={styles.cardBody}>
          <div className={styles.cardTitleRow}>
            <h3 className={styles.cardTitle}>{game.name}</h3>
            <span className={styles.cardSession}>{profile.sessionHint}</span>
          </div>

          <div className={styles.cardGenre}>{game.tag}</div>

          <p className={styles.cardDesc}>{game.desc}</p>

          <div className={styles.cardFooter}>
            {hasProgress && primaryMetric ? (
              <span className={styles.cardStat} title={progress?.resumeHint || ago || undefined}>
                {primaryMetric.label} <strong>{primaryMetric.value}</strong>
                {secondaryMetric ? ` · ${secondaryMetric.value}` : ""}
              </span>
            ) : (
              <span className={`${styles.cardStat} inline-flex items-center gap-1`}>
                {profile.saveMode === "local" ? <HardDrive size={11} /> : <Cloud size={11} />}
                {ago ? ago : saveInfo.short}
              </span>
            )}

            <span className={styles.cardCta}>
              {needLogin ? "登录" : hasProgress ? "继续" : "开玩"}
              <ArrowRight size={13} />
            </span>
          </div>
        </div>
      </Link>
    </article>
  )
}
