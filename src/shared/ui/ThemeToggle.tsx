"use client"

import { useCallback, useEffect, useState } from "react"
import { ChevronDown, Moon, Sun } from "lucide-react"
import { isPreference, SYSTEM_QUERY, THEME_STORAGE_KEY, THEMES, type CTheme, type Preference } from "../theme"

export { THEME_STORAGE_KEY, type CTheme } from "../theme"
export const THEME_CHANGED_EVENT = "notelab:c-theme-changed"
const LAST_DARK = THEME_STORAGE_KEY + "_last_dark"

function stored(key: string) {
  try {
    const value = localStorage.getItem(key)
    if (isPreference(value)) return value
  } catch { /* 存储不可用时沿用当前页面的选择 */ }
}

function apply(preference: Preference) {
  const palette = preference === "system"
    ? window.matchMedia(SYSTEM_QUERY).matches ? "light" : "dark"
    : preference
  const theme: CTheme = palette === "light" ? "light" : "dark"
  const root = document.documentElement
  root.dataset.palette = palette
  root.dataset.theme = theme
  root.style.colorScheme = theme
  return theme
}

export function useCTheme() {
  const [state, setState] = useState<{ theme: CTheme; preference: Preference; userSet: boolean }>({
    theme: "dark", preference: "dark", userSet: false,
  })

  useEffect(() => {
    const system = window.matchMedia(SYSTEM_QUERY)
    function sync(event?: Event) {
      if (event instanceof StorageEvent && event.key && event.key !== THEME_STORAGE_KEY) return
      const choice = event instanceof CustomEvent ? event.detail : stored(THEME_STORAGE_KEY)
      const preference = isPreference(choice) ? choice : "dark"
      setState({ theme: apply(preference), preference, userSet: isPreference(choice) })
    }
    sync()
    window.addEventListener(THEME_CHANGED_EVENT, sync)
    window.addEventListener("storage", sync)
    system.addEventListener("change", sync)
    return () => {
      window.removeEventListener(THEME_CHANGED_EVENT, sync)
      window.removeEventListener("storage", sync)
      system.removeEventListener("change", sync)
    }
  }, [])

  const setTheme = useCallback((next: Preference) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
      if (next !== "light" && next !== "system") localStorage.setItem(LAST_DARK, next)
    } catch { /* 仍可在本页切换 */ }
    window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: next }))
  }, [])

  const toggle = useCallback(() => {
    const last = stored(LAST_DARK)
    setTheme(state.theme === "dark" ? "light" : last === "ocean" || last === "violet" ? last : "dark")
  }, [state.theme, setTheme])

  return { ...state, isDark: state.theme === "dark", setTheme, toggle }
}

export default function ThemeToggle({ dark, className = "" }: { dark?: boolean; className?: string }) {
  const { isDark, preference, setTheme, toggle } = useCTheme()
  const activeDark = dark ?? isDark
  const label = activeDark ? "切换为浅色模式" : "切换为深色模式"
  return (
    <div className={`flex h-9 shrink-0 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-soft)] ${className}`}>
      <button type="button" data-testid="theme-toggle" title={label} aria-label={label}
        onClick={toggle} className="grid h-full w-8 place-items-center rounded-l-lg hover:bg-[var(--accent-veil)]">
        {activeDark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <label className="relative grid h-full w-6 place-items-center rounded-r-lg border-l border-[var(--border)] hover:bg-[var(--accent-veil)] focus-within:ring-2 focus-within:ring-blue-400">
        <ChevronDown size={14} aria-hidden />
        <select aria-label="选择主题" title={`当前主题 · ${THEMES[preference]}`} value={preference}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={event => { if (isPreference(event.target.value)) setTheme(event.target.value) }}>
          {Object.entries(THEMES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </div>
  )
}
