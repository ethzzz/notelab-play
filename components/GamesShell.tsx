"use client"
// 独立游戏站大厅外壳（/games）：
// - 展示「NoteLab 游戏中心」品牌与 4 套共享主题（localStorage.notelab_c_theme）；
// - SSO 共享登录态：未登录引导至 C 端 /login?next=/games，已登录展示玩家信息、个人中心链接与退出登录；
// - 提供返回 NoteLab 主站（/）与社区（/community）的原生 <a> 跨应用入口。
import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { apiJson } from "@shared/api"
import { resolveBgStyle, themeById } from "@shared/themes"
import { fetchMe, logoutSso, ssoLoginHref, CUSER_CHANGED_EVENT, type CUser } from "@shared/auth"
import Modal from "@shared/ui/modal"
import ThemeToggle, { useCTheme } from "@shared/ui/ThemeToggle"
import { ExternalLink, Gamepad2, LogIn, LogOut, MessagesSquare, Settings, User as UserIcon } from "lucide-react"
import styles from "./GamesShell.module.css"

export default function GamesShell({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CUser | null>(null)
  const [meChecked, setMeChecked] = useState(false)
  const [bg, setBg] = useState<{ theme?: string; url?: string } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    apiJson<{ background?: { theme?: string; url?: string } }>("/api/c/config/background")
      .then((j) => setBg(j.background || null))
      .catch(() => {})
  }, [])

  useEffect(() => {
    let alive = true
    const load = () => {
      fetchMe().then((u) => {
        if (!alive) return
        setUser(u)
        setMeChecked(true)
      })
    }
    load()
    window.addEventListener(CUSER_CHANGED_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(CUSER_CHANGED_EVENT, load)
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener("mousedown", onClick)
    return () => document.removeEventListener("mousedown", onClick)
  }, [menuOpen])

  async function handleLogout() {
    setMenuOpen(false)
    setProfileOpen(false)
    await logoutSso()
    window.location.reload()
  }

  const { isDark: cDark, userSet } = useCTheme()
  const isDefaultBg = !bg || (!bg.url && (!bg.theme || bg.theme === "default"))
  const useMirrorBg = isDefaultBg || userSet
  const dark = useMirrorBg ? cDark : !!themeById(bg?.theme)?.dark
  const shellTheme = useMirrorBg ? "theme-inherit" : dark ? "theme-dark" : "theme-light"
  const bgStyle = useMirrorBg ? undefined : resolveBgStyle(bg)
  const avatarChar = String(user?.nickname || user?.username || "?").trim().charAt(0).toUpperCase()
  const loginHref = ssoLoginHref("/games")

  return (
    <div className={`${styles.shell} relative isolate min-h-screen ${shellTheme}`} style={bgStyle}>
      {useMirrorBg && (
        <div aria-hidden className={`${styles.ambient} pointer-events-none fixed inset-0 -z-20`} />
      )}
      <div
        aria-hidden
        className={`${styles.grid} pointer-events-none fixed inset-0 -z-10 ${useMirrorBg ? "opacity-100" : "opacity-35"}`}
      />

      <header className={`${styles.header} fixed top-0 inset-x-0 h-14 z-[60] flex items-center gap-3 px-3 md:px-5 backdrop-blur-xl`}>
        <span aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent ${dark ? "via-[#38bdf8]/60" : "via-[#0284c7]/45"} to-transparent`} />
        <span aria-hidden className={`pointer-events-none absolute inset-x-[22%] bottom-0 h-px ${dark ? "bg-[#38bdf8]/35" : "bg-[#0284c7]/20"} blur-[3px]`} />

        <Link href="/games" className="flex items-center gap-2.5 min-w-0">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-base text-white ${dark ? "bg-gradient-to-br from-indigo-500 to-violet-600 shadow-[0_0_16px_rgba(99,102,241,0.35)] ring-1 ring-indigo-400/40" : "bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md shadow-indigo-600/25 ring-1 ring-indigo-400/30"}`}>
            🎮
          </span>
          <span className="font-bold tracking-wide whitespace-nowrap">Haolo Space 游戏中心</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 ml-4">
          <Link
            href="/games"
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-all duration-150 ${
              dark
                ? "bg-sky-400/15 border-sky-400/40 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.18)]"
                : "bg-sky-50 border-sky-500/40 text-sky-800 shadow-xs"
            }`}
          >
            <Gamepad2 size={15} /> 游戏大厅
          </Link>
          <a
            href="/community"
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 ${
              dark ? "text-slate-200 hover:bg-white/10 hover:text-white" : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <MessagesSquare size={15} /> 社区
          </a>
          <a
            href="/"
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 ${
              dark ? "text-zinc-300 hover:bg-white/10 hover:text-white" : "text-zinc-600 hover:bg-white/70 hover:text-zinc-900"
            }`}
          >
            <ExternalLink size={15} /> 返回 Haolo Space
          </a>
        </nav>

        <div className="ml-auto flex items-center gap-2 min-w-0">
          <ThemeToggle dark={dark} />
          {!meChecked ? (
            <span className={`h-9 w-20 rounded-xl ${dark ? "bg-white/10" : "bg-black/[0.04]"}`} />
          ) : !user ? (
            <a href={loginHref} className="btn-primary !px-3.5 !py-2 text-xs md:text-sm">
              <LogIn size={14} /> 登录
            </a>
          ) : (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                className={`flex items-center gap-2 rounded-xl border py-1.5 pl-2 pr-3 min-w-0 transition active:scale-95 ${
                  dark ? "bg-white/10 border-white/10 hover:bg-white/20" : "bg-white/70 border-black/5 shadow-sm hover:bg-white/95"
                }`}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-[11px] font-bold text-white shadow-sm">
                  {avatarChar}
                </span>
                <span className="hidden sm:block truncate max-w-[7rem] text-sm font-medium">
                  {user.nickname || user.username}
                </span>
              </button>
              {menuOpen && (
                <div className={`absolute right-0 top-full mt-2 w-44 rounded-xl border p-1.5 shadow-xl backdrop-blur-xl ${
                  dark ? "bg-[#11151d]/95 border-white/10 text-[#f1f5f9]" : "bg-white/95 border-black/5 text-zinc-700"
                }`}>
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); setProfileOpen(true) }}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition ${dark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"}`}
                  >
                    <UserIcon size={14} /> 玩家信息
                  </button>
                  <a
                    href="/me"
                    onClick={() => setMenuOpen(false)}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition ${dark ? "hover:bg-white/10" : "hover:bg-black/[0.05]"}`}
                  >
                    <Settings size={14} /> 个人中心
                  </a>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition ${
                      dark ? "hover:bg-red-500/20 hover:text-red-300" : "hover:bg-red-50 hover:text-red-600"
                    }`}
                  >
                    <LogOut size={14} /> 退出登录
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="pt-14 pb-16 md:pb-0 min-h-screen min-w-0">
        <div className="p-3 md:p-7">{children}</div>
      </main>

      <nav className={`${styles.mobileNav} md:hidden fixed bottom-0 inset-x-0 h-14 z-[60] flex items-stretch border-t backdrop-blur-xl`}>
        <Link href="/games" className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-indigo-500">
          <Gamepad2 size={17} strokeWidth={2.4} />
          游戏大厅
        </Link>
        <a href="/community" className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium">
          <MessagesSquare size={17} />
          社区
        </a>
        <a href="/" className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium">
          <ExternalLink size={17} />
          主站
        </a>
        <a href={user ? "/me" : loginHref} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium">
          <UserIcon size={17} />
          {user ? "我的" : "登录"}
        </a>
      </nav>

      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title="👤 玩家信息" maxW="max-w-sm">
        {user && (
          <div className="flex flex-col items-center gap-3 py-2">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-2xl font-bold text-white shadow-lg shadow-indigo-500/30">
              {avatarChar}
            </span>
            <div className="text-lg font-bold text-zinc-800">{user.nickname || user.username}</div>
            <div className="w-full flex flex-col gap-2 text-sm">
              <div className={`flex justify-between rounded-xl px-4 py-2.5 ${dark ? "bg-white/[0.06]" : "bg-black/[0.04]"}`}>
                <span className="text-zinc-400">用户名</span>
                <span className="font-medium text-zinc-700">{user.username}</span>
              </div>
              <div className={`flex justify-between rounded-xl px-4 py-2.5 ${dark ? "bg-white/[0.06]" : "bg-black/[0.04]"}`}>
                <span className="text-zinc-400">用户组</span>
                <span className="font-medium text-zinc-700">{user.group_code || "default"}</span>
              </div>
            </div>
            <a href="/me" onClick={() => setProfileOpen(false)} className="btn-primary w-full py-2.5 mt-1">
              <Settings size={14} /> 前往个人中心
            </a>
            <button type="button" onClick={handleLogout} className="btn-ghost w-full py-2.5">
              <LogOut size={14} /> 退出登录
            </button>
          </div>
        )}
      </Modal>
    </div>
  )
}
