export const THEME_STORAGE_KEY = "notelab_c_theme"
export const THEMES = {
  dark: "石墨黑",
  ocean: "深空蓝",
  violet: "暗夜紫",
  light: "云雾白",
  system: "跟随系统",
}
export type Preference = keyof typeof THEMES
export type CTheme = "light" | "dark"
export const SYSTEM_QUERY = "(prefers-color-scheme: light)"
export const isPreference = (value: unknown): value is Preference =>
  typeof value === "string" && Object.hasOwn(THEMES, value)

// 深浅模式供 Tailwind 和图表使用，配色独立记录。首屏在 CSS 绘制前完成解析。
export const THEME_INIT_SCRIPT = `(function(){
  try {
    var root=document.documentElement, key=localStorage.getItem("${THEME_STORAGE_KEY}");
    if (${JSON.stringify(Object.keys(THEMES))}.indexOf(key)<0) key="dark";
    var palette=key==="system"?(matchMedia("${SYSTEM_QUERY}").matches?"light":"dark"):key;
    root.dataset.palette=palette;
    root.dataset.theme=palette==="light"?"light":"dark";
    root.style.colorScheme=root.dataset.theme;
  } catch(e) {}
})()`
