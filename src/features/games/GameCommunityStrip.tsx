"use client"
// 大厅底部「玩家讨论动态」：极简编排，去掉嵌套卡片边框疲劳。
// 注意：/api/c/community/posts 需要登录态（匿名 401），仅在已登录时请求。

import { useEffect, useState } from "react"
import { ArrowRight, LogIn, MessageCircle, MessagesSquare, ThumbsUp } from "lucide-react"
import { rememberPath } from "@shared/api"
import { ssoLoginHref, type CUser } from "@shared/auth"
import { gameByCode } from "@shared/games"
import { fetchPosts, timeAgo, type PostRow } from "@shared/community"
import styles from "./GameLobby.module.css"

const MAX_POSTS = 4

export function GameCommunityStrip({ user, meChecked }: { user: CUser | null; meChecked: boolean }) {
  const [posts, setPosts] = useState<PostRow[] | null>(null)

  useEffect(() => {
    if (!meChecked) return
    if (!user) {
      setPosts([])
      return
    }
    let alive = true
    setPosts(null)
    fetchPosts(undefined, 1, 20, "all", "latest")
      .then((res) => {
        if (!alive) return
        const gamePosts = (res.posts || []).filter((p) => p.link_type === "game").slice(0, MAX_POSTS)
        setPosts(gamePosts)
      })
      .catch(() => {
        if (alive) setPosts([])
      })
    return () => { alive = false }
  }, [user, meChecked])

  return (
    <section className={styles.communitySection}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <MessagesSquare size={15} className="shrink-0 text-[var(--accent-ink)]" />
          <h2 className="text-[14.5px] font-bold tracking-tight text-[var(--text)]">玩家讨论</h2>
          <span className="hidden text-xs text-[var(--text-faint)] sm:inline">攻略、构筑与反馈</span>
        </div>
        <a
          href="/community"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline"
        >
          进入社区 <ArrowRight size={13} />
        </a>
      </div>

      {!meChecked || posts === null ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--sunken)]"
            />
          ))}
        </div>
      ) : !user ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--sunken)] px-4 py-3 text-xs text-[var(--text-soft)]">
          <span>登录后浏览游戏攻略、构筑心得与玩家反馈。</span>
          <a
            href={ssoLoginHref("/games")}
            onClick={() => rememberPath("/games")}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent-ink)] hover:underline"
          >
            <LogIn size={12} />
            登录查看
          </a>
        </div>
      ) : posts.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--sunken)] px-4 py-3 text-xs text-[var(--text-soft)]">
          <span>还没有游戏讨论帖，悬停或点击卡片上的气泡即可发起第一条攻略。</span>
          <a href="/community/new" className="shrink-0 font-semibold text-[var(--accent-ink)] hover:underline">
            去发帖 →
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {posts.map((p) => {
            const g = p.link_key ? gameByCode(p.link_key) : null
            return (
              <a key={p.id} href={`/community/p/${p.id}`} className={styles.postRow}>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--sunken)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-soft)]">
                    {g ? g.name : "游戏"}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text)]">
                    {p.title}
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-2.5 text-[11px] text-[var(--text-faint)]">
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle size={11} />
                    {p.comment_count}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp size={11} />
                    {p.like_count}
                  </span>
                  <span>{timeAgo(p.last_reply_at || p.created_at)}</span>
                </span>
              </a>
            )
          })}
        </div>
      )}
    </section>
  )
}
