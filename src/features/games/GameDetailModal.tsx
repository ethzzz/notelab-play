"use client"
// 游戏玩法与进度详情弹窗：
// - 全出血 16:9 原画头图底部渐变衔接卡片主体；
// - 移动端底部抽屉（安全区留白 + 等宽双按钮），桌面端居中弹窗；全量适配四套主题。

import { useEffect, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { ArrowRight, Clock, Cloud, Gamepad2, HardDrive, Lock, MessageCircle, Star, X } from "lucide-react"
import { rememberPath } from "@shared/api"
import { gameHref, type GameMeta } from "@shared/games"
import { discussionHref } from "@shared/community"
import { profileOfGame, SAVE_MODE_LABEL } from "./catalog"
import { coverOfGame } from "./covers"
import { fmtActivityAgo, type GameProgress } from "./lobby-store"
import styles from "./GameLobby.module.css"

export function GameDetailModal({
  game,
  progress,
  isFav,
  needLogin,
  lastActiveAt,
  onClose,
  onToggleFav,
  onLaunch,
}: {
  game: GameMeta | null
  progress?: GameProgress
  isFav: boolean
  needLogin: boolean
  lastActiveAt: number
  onClose: () => void
  onToggleFav: (code: string) => void
  onLaunch: (code: string) => void
}) {
  useEffect(() => {
    if (!game) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [game, onClose])

  if (typeof window === "undefined" || !game) return null

  const profile = profileOfGame(game.code)
  const saveInfo = SAVE_MODE_LABEL[profile.saveMode]
  const coverSrc = coverOfGame(game.code)
  const href = progress?.resumeHref || gameHref(game.code)
  const hasProgress = !!progress?.hasProgress
  const ago = fmtActivityAgo(lastActiveAt)

  const accentStyle = {
    "--game-accent-light": profile.accent,
    "--game-accent-dark": profile.accentDark,
    "--game-accent-alt": profile.accentAlt,
  } as CSSProperties

  function handleLaunch() {
    if (!game) return
    onLaunch(game.code)
    if (needLogin) rememberPath(href)
    onClose()
  }

  return createPortal(
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`${game.name} 玩法详情`}
      onClick={onClose}
    >
      <div
        style={accentStyle}
        className={`${styles.accentScope} ${styles.modalSheet}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部全出血原画头图 */}
        <div className={styles.modalBanner}>
          <div className={styles.sheetHandle} aria-hidden />
          {coverSrc ? (
            <img src={coverSrc} alt={`${game.name} 封面`} className={styles.modalBannerImg} />
          ) : null}
          <div className={styles.modalBannerScrim} aria-hidden />

          <div className={styles.modalBannerControls}>
            <button
              type="button"
              onClick={() => onToggleFav(game.code)}
              aria-pressed={isFav}
              title={isFav ? "取消收藏" : "收藏置顶"}
              className={`${styles.coverActionBtn} ${isFav ? styles.coverActionFav : ""}`}
            >
              <Star size={15} fill={isFav ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className={styles.coverActionBtn}
            >
              <X size={16} />
            </button>
          </div>

          <div className={styles.modalBannerTitle}>
            <div className="text-[11.5px] font-semibold tracking-wide" style={{ color: profile.accentDark }}>
              {game.tag}
            </div>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white drop-shadow">
              {game.name}
            </h2>
          </div>
        </div>

        {/* 正文详情 */}
        <div className="px-5 pt-4 sm:px-6 sm:pb-5 sm:pt-4">
          {/* 元信息行 */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={styles.chip}>
              <Clock size={12} />
              {profile.sessionHint}
            </span>
            <span className={styles.chip}>
              {profile.saveMode === "local" ? <HardDrive size={12} /> : <Cloud size={12} />}
              {saveInfo.short}
            </span>
            {needLogin ? (
              <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium ${styles.badgeAmber}`}>
                <Lock size={11} />
                需要登录
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium ${styles.badgeEmerald}`}>
                游客可玩
              </span>
            )}
            {ago && (
              <span className="ml-auto text-[11.5px] text-[var(--text-faint)]">{ago}</span>
            )}
          </div>

          {/* 进度指标 */}
          {hasProgress && progress.metrics.length > 0 ? (
            <div className="mt-3.5">
              <div
                className={styles.modalMetricsGrid}
                style={{ gridTemplateColumns: `repeat(${Math.min(3, progress.metrics.length)}, minmax(0, 1fr))` }}
              >
                {progress.metrics.map((m) => (
                  <div key={m.label}>
                    <div className="text-[11px] text-[var(--text-faint)]">{m.label}</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-[var(--text)]">{m.value}</div>
                  </div>
                ))}
              </div>
              {progress.resumeHint && (
                <p className="mt-2 text-xs text-[var(--text-soft)]">{progress.resumeHint}</p>
              )}
            </div>
          ) : (
            <p className="mt-3.5 border-y border-[var(--border)] py-2.5 text-xs text-[var(--text-faint)]">
              暂无游玩记录 · {saveInfo.detail}。
            </p>
          )}

          {/* 玩法与操作 */}
          <div className="mt-4 flex flex-col gap-3 text-[13px] leading-relaxed text-[var(--text-soft)]">
            <div>
              <div className="mb-1 text-xs font-semibold text-[var(--text)]">玩法说明</div>
              <p>{profile.guide}</p>
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Gamepad2 size={13} />
                操作方式
              </div>
              <p>{profile.controls}</p>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {profile.highlights.map((hl) => (
                <span key={hl} className={styles.chip}>
                  {hl}
                </span>
              ))}
            </div>
          </div>

          {/* 底部行动区 */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-[var(--border)] pt-4 sm:flex sm:items-center sm:justify-end">
            <a
              href={discussionHref("game", game.code, game.name)}
              onClick={onClose}
              className="btn-ghost min-h-[42px] !px-3.5 !py-2 text-xs sm:min-h-0"
            >
              <MessageCircle size={14} />
              讨论区
            </a>
            <Link
              href={href}
              onClick={handleLaunch}
              className="btn-primary min-h-[42px] !px-5 !py-2 text-xs sm:min-h-0"
            >
              {needLogin ? "登录后游玩" : hasProgress ? "继续游玩" : "立即开玩"}
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
