// NoteLab C 端 API：浏览器同源请求 /api/c/*，经 nginx :80 前缀代理直达后端 :8001（不在 next.config 做任何 rewrite）
export function apiBase(): string {
  // 同源：直接用相对路径
  return ""
}

// 统一请求：同源，携带 Cookie（notelab_c_session）
export async function api(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${apiBase()}${path}`, { credentials: "include", ...init })
}

/**
 * 服务端返回 403 —— **已登录，但当前用户组没有这个接口的权限**。
 *
 * 与 401 严格区分：401 是「没登录」（该跳登录页），403 是「登录了但不被允许」
 * （跳登录页没有意义，只会让人反复登录）。
 * 单独一个类型是为了让调用方能 `instanceof` 判出来，给「需要更高权限」这类解释性提示。
 */
export class PermissionError extends Error {
  readonly status = 403
  constructor(message: string) {
    super(message)
    this.name = "PermissionError"
  }
}

export async function apiJson<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await api(path, init)
  let data: any = null
  try { data = await r.json() } catch { /* 非 JSON */ }
  if (!r.ok) {
    const msg = data?.error || `HTTP ${r.status}`
    if (r.status === 403) throw new PermissionError(msg)
    throw new Error(msg)
  }
  return data as T
}

export function postJson(path: string, body: any): Promise<any> {
  return apiJson(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

/** PUT（PRD-P5 起需要：改昵称/改密码是幂等的覆盖写，语义上不该用 POST） */
export function putJson(path: string, body: any): Promise<any> {
  return apiJson(path, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

// ---------------- 未登录回跳：记录被拦截的路由，登录成功后返回 ----------------
const REDIRECT_KEY = "notelab-c.redirect"

/**
 * 记录未登录被拦到 login 页前的路由（含 query）。
 *
 * ⚠️ 2026-10-21 修：这里原来会剥掉 `/games` 前缀，注释写的是「与 next.config.ts 的 basePath 保持一致」。
 *    但 next.config.ts **早已去掉 basePath**（见其注释：「去掉 basePath，让游戏路由落到 /games/*」），
 *    于是这段剥离变成了纯破坏 —— 从 `/games` 被拦会存成 `/`，登录后回首页而不是游戏中心。
 *    现在站点没有 basePath，路径按原样存即可（`/play/*` 由另一个应用提供，同样原样保存）。
 */
export function rememberPath(path: string) {
  const p = path.trim()
  if (!p.startsWith("/") || p.startsWith("//") || p.includes("\\")) return
  try { localStorage.setItem(REDIRECT_KEY, p) } catch { /* ignore */ }
}

/** 主动退出登录时清除回跳记录，避免下次登录误跳旧路由 */
export function clearRememberedPath() {
  try { localStorage.removeItem(REDIRECT_KEY) } catch { /* ignore */ }
}

/**
 * 取出并清除记录的路由：
 * - 格式非法（非站内路径 / login 自身）→ 回退 fallback（C 端默认首页）
 * - 传入 validPaths 时，不在其中也回退 fallback
 */
export function takeRedirectPath(validPaths?: string[], fallback = "/"): string {
  let p = ""
  try {
    p = localStorage.getItem(REDIRECT_KEY) || ""
    localStorage.removeItem(REDIRECT_KEY)
  } catch { /* ignore */ }
  if (!p.startsWith("/") || p === "/login") return fallback
  if (validPaths && !validPaths.includes(p.split("?")[0])) return fallback
  return p
}
