// C 端 SSO 登录态（与 notelab-c 共用同域 notelab_c_session Cookie）
// 未登录跳转统一走 /login?next=<当前路径>（整页跳转至 notelab-c 登录页，登录后自动回跳）
"use client"
import { useEffect, useState } from "react"
import { api, apiJson, rememberPath } from "./api"
import { setTrackUser } from "./track"

export type CUser = { id: number; username: string; nickname: string; group_code: string; created_at?: string }

export const CUSER_CHANGED_EVENT = "notelab:cuser-changed"

export function notifyCUserChanged() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(CUSER_CHANGED_EVENT))
}

/** 构造 NoteLab C 端 SSO 登录页地址，登录后自动回跳到 nextPath */
export function ssoLoginHref(nextPath = "/games"): string {
  const safe = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/games"
  return `/login?next=${encodeURIComponent(safe)}`
}

/** 整页跳转至 C 端统一登录页（SSO），替代客户端 router.replace（本仓无 /login 路由） */
export function redirectToSsoLogin(nextPath?: string): void {
  if (typeof window === "undefined") return
  const target = nextPath ?? (window.location.pathname + window.location.search || "/games")
  rememberPath(target)
  window.location.replace(ssoLoginHref(target))
}

/** SSO 统一退出登录：清除共享的 notelab_c_session Cookie */
export async function logoutSso(): Promise<void> {
  await api("/api/c/auth/logout", { method: "POST" }).catch(() => {})
  setTrackUser(null)
  notifyCUserChanged()
}

export type AuthState = "loading" | "ok"

/**
 * 路由守卫：挂载即校验登录态。未登录时通过 SSO 跳转至 C 端 /login?next=...，
 * 期间返回 "loading"（页面渲染占位，不渲染受保护内容）。
 */
export function useRequireAuth(): { state: AuthState; user: CUser | null } {
  const [state, setState] = useState<AuthState>("loading")
  const [user, setUser] = useState<CUser | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const me = await apiJson<CUser>("/api/c/auth/me")
        if (!alive) return
        setUser(me)
        setTrackUser(me?.id ?? null)
        setState("ok")
      } catch {
        if (!alive) return
        redirectToSsoLogin()
      }
    })()
    return () => { alive = false }
  }, [])

  return { state, user }
}

/** 尝试静默获取当前用户（外壳/大厅用）：未登录返回 null，不做跳转 */
export async function fetchMe(): Promise<CUser | null> {
  try {
    const me = await apiJson<CUser>("/api/c/auth/me")
    setTrackUser(me?.id ?? null)
    return me
  } catch {
    return null
  }
}
