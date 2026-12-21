// 游戏站消费社区讨论的轻量封装（只读列表 + 讨论跳转链接，与 notelab-c 社区通过 HTTP API 与原生跳转联动）
import { apiJson } from "./api"

export type PostRow = {
  id: number
  board_id: number
  board_slug: string
  board_name: string
  author_id: number
  author_name: string
  title: string
  link_type: "none" | "blog" | "game" | "tool" | string
  link_key: string
  status: string
  is_pinned: number
  is_featured: number
  view_count: number
  comment_count: number
  like_count: number
  last_reply_at: string | null
  created_at: string
}

export function fetchPosts(
  board: string | undefined,
  page: number,
  size = 20,
  filter: "all" | "featured" | "mine" = "all",
  sort: "latest" | "new" = "latest",
) {
  const qs = new URLSearchParams({ page: String(page), size: String(size), filter, sort })
  if (board) qs.set("board", board)
  return apiJson<{ total: number; page: number; size: number; posts: PostRow[] }>(
    `/api/c/community/posts?${qs}`,
  )
}

/** 构造跳往 NoteLab 主站社区讨论的中转链接（外部应用原生跳转） */
export function discussionHref(type: "game", key: string, title?: string): string {
  const qs = new URLSearchParams({ type, key })
  if (title) qs.set("title", title)
  return `/community/link?${qs.toString()}`
}

/** 服务端时间解析（兼容 Safari，不直接 new Date(s)） */
export function parseTime(s?: string | null): number {
  if (!s) return 0
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
  if (!m) return 0
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime()
}

/** 相对时间：刚刚 / x 分钟前 / x 小时前 / x 天前 / MM-DD */
export function timeAgo(s?: string | null): string {
  const t = parseTime(s)
  if (!t) return "—"
  const diff = Date.now() - t
  if (diff < 60_000) return "刚刚"
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)} 小时前`
  if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)} 天前`
  const d = new Date(t)
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
