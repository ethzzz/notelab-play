// C 端登录态：受保护页进入前 GET /api/c/auth/me，401 → 记录目标路由并引导 /login
"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { apiJson, rememberPath } from "./api"
import { setTrackUser } from "./track"

export type CUser = { id: number; username: string; nickname: string; group_code: string; created_at?: string }

/**
 * C 端用户资料变更广播（PRD-P5）：
 * 昵称的**写入**发生在 /me 页面，而**显示**在 Shell 顶栏 —— 两个组件之间没有父子关系，
 * 不广播的话改完昵称顶栏还是旧名。沿用 PRD-P4 定下的约定：
 * **「写入发生在别的组件里，就必须广播」**（写入方自己 reload 的不必广播）。
 */
export const CUSER_CHANGED_EVENT = "notelab:cuser-changed"

export function notifyCUserChanged() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(CUSER_CHANGED_EVENT))
}

export type AuthState = "loading" | "ok"

/**
 * 路由守卫：挂载即校验登录态。未登录时记录当前路径并跳转 /login，
 * 期间返回 "loading"（页面渲染占位，不渲染受保护内容）。
 */
export function useRequireAuth(): { state: AuthState; user: CUser | null } {
  const router = useRouter()
  const [state, setState] = useState<AuthState>("loading")
  const [user, setUser] = useState<CUser | null>(null)

  useEffect(() => {
    (async () => {
      try {
        const me = await apiJson<CUser>("/api/c/auth/me")
        setUser(me)
        setTrackUser(me?.id ?? null)   // 埋点身份回填（PRD-P0 §4.1）：登录前后连成一个人
        setState("ok")
      } catch {
        rememberPath(window.location.pathname + window.location.search)
        router.replace("/login")
      }
    })()
  }, [router])

  return { state, user }
}

/** 尝试静默获取当前用户（外壳用）：未登录返回 null，不做跳转 */
export async function fetchMe(): Promise<CUser | null> {
  try {
    const me = await apiJson<CUser>("/api/c/auth/me")
    setTrackUser(me?.id ?? null)
    return me
  } catch {
    return null
  }
}
