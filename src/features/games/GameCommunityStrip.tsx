"use client"
// 大厅底部「游戏讨论动态」轻板块：复用社区接口，仅取 link_type === "game" 的最近讨论帖。
// 注意：/api/c/community/posts 需要登录态（匿名 401），因此仅在已登录时请求，游客态展示友好引导。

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
    <section className={`${styles.communityCard} p-4 sm:p-5`}>
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--accent-veil)] text-[var(--accent-ink)]">
            <MessagesSquare size={14} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--text)]">玩家讨论动态</h2>
            <p className="truncate text-[11.5px] text-[var(--text-faint)]">来自社区的游戏攻略、流派分享与反馈</p>
          </div>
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
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--sunken)] px-3.5 py-3 text-xs text-[var(--text-soft)] sm:px-4 sm:py-3.5">
          <span>登录后可浏览社区游戏攻略、构筑心得，并参与每款游戏的专属讨论。</span>
          <a
            href={ssoLoginHref("/games")}
            onClick={() => rememberPath("/games")}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent-ink)] hover:underline"
          >
            <LogIn size={12} />
            登录查看讨论
          </a>
        </div>
      ) : posts.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--sunken)] px-3.5 py-3 text-xs text-[var(--text-soft)] sm:px-4 sm:py-3.5">
          <span>还没有游戏相关的讨论帖，点任意游戏卡片右上角的气泡即可发起第一条攻略或心得。</span>
          <a href="/community/new" className="shrink-0 font-semibold text-[var(--accent-ink)] hover:underline">
            去发帖 →
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {posts.map((p) => {
            const g = p.link_key ? gameByCode(p.link_key) : null
            return (
              <a key={p.id} href={`/community/p/${p.id}`} className={styles.postRow}>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-elev)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-soft)]">
                    {g ? `${g.emoji} ${g.name}` : "🎮 游戏"}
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
