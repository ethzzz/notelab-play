"use client"
// 游戏玩法与进度详情弹窗：
// - 移动端表现为原生底部抽屉（顶部抓手 + 安全区底部留白 + 双列等宽易触达大按钮）；
// - 桌面端保持经典居中卡片；全量走 CSS 变量适配四套主题。

import { useEffect, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { ArrowRight, Clock, Cloud, Gamepad2, HardDrive, Lock, MessageCircle, Star, X } from "lucide-react"
import { rememberPath } from "@shared/api"
import { gameHref, type GameMeta } from "@shared/games"
import { discussionHref } from "@shared/community"
import { profileOfGame, SAVE_MODE_LABEL } from "./catalog"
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
        className={`${styles.accentScope} ${styles.modalSheet} px-5 pt-3.5 sm:p-6`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 移动端抽屉顶部小抓手 */}
        <div className={styles.sheetHandle} aria-hidden />

        {/* 头部 */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className={`${styles.gameIconBox} shrink-0`}>{game.emoji}</span>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[var(--text)]">{game.name}</h2>
              <p className="mt-0.5 text-xs text-[var(--text-faint)]">{game.tag}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFav(game.code)}
              aria-pressed={isFav}
              title={isFav ? "取消收藏" : "收藏置顶"}
              className={`${styles.actionIconBtn} ${isFav ? styles.favActive : ""}`}
            >
              <Star size={15} fill={isFav ? "currentColor" : "none"} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭弹窗"
              className={styles.actionIconBtn}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 元信息条 */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <span className={styles.chip}>
            <Clock size={12} />
            单局节奏：{profile.sessionHint}
          </span>
          <span className={styles.chip}>
            {profile.saveMode === "local" ? <HardDrive size={12} /> : <Cloud size={12} />}
            {saveInfo.short}
          </span>
          {needLogin ? (
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${styles.badgeAmber}`}>
              <Lock size={11} />
              需要登录后游玩
            </span>
          ) : (
            <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${styles.badgeEmerald}`}>
              游客可直接游玩
            </span>
          )}
        </div>

        {/* 当前进度 / 战绩 */}
        <div className={`${styles.metricTray} mt-3.5`}>
          <div className="mb-2 flex items-center justify-between text-[11.5px] text-[var(--text-faint)]">
            <span className="font-semibold text-[var(--text-soft)]">我的进度</span>
            <span>{ago || progress?.sourceLabel || saveInfo.short}</span>
          </div>
          {hasProgress && progress.metrics.length > 0 ? (
            <div className="flex flex-col gap-2">
              <div
                className="grid gap-2.5"
                style={{ gridTemplateColumns: `repeat(${Math.min(3, progress.metrics.length)}, minmax(0, 1fr))` }}
              >
                {progress.metrics.map((m) => (
                  <div key={m.label}>
                    <div className="text-[11px] text-[var(--text-faint)]">{m.label}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-[var(--text)]">{m.value}</div>
                  </div>
                ))}
              </div>
              {progress.resumeHint && (
                <p className="border-t border-[var(--border)] pt-2 text-xs text-[var(--text-soft)]">
                  {progress.resumeHint}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-faint)]">
              暂无游玩记录。{saveInfo.detail}。
            </p>
          )}
        </div>

        {/* 玩法与操作说明 */}
        <div className="mt-3.5 flex flex-col gap-3 text-[13px] leading-relaxed text-[var(--text-soft)]">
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
              <span
                key={hl}
                className="rounded-md border border-[var(--border)] bg-[var(--sunken)] px-2 py-0.5 text-[11.5px] text-[var(--text-soft)]"
              >
                {hl}
              </span>
            ))}
          </div>
        </div>

        {/* 底部操作区：移动端双列等宽大按钮，桌面端右对齐紧凑按钮 */}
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
            className="btn-primary min-h-[42px] !px-4 !py-2 text-xs sm:min-h-0"
          >
            {needLogin ? "登录后游玩" : hasProgress ? "继续游玩" : "立即开玩"}
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  )
}
