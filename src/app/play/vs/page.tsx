"use client"
// 吸血鬼幸存者：C 端包装页（登录墙由 vs/layout.tsx 挂 RequireAuth，gameCode="vs"）。
//
// 2026-10-19：**以原版为准** —— 这里原来是本仓重写的 lite 版（`lib/vs-engine.ts` + 476 行页面），
// 现在改为内嵌原版静态游戏（原独立仓 `vs-h5`，31 个模块 / 4 轮迭代），代码在
// `apps/play/public/vs/`。lite 版页面与引擎已删除（只有这一页引用过它）。
//
// 为什么换：原版是完整玩法（武器/进化/毒圈/分裂虫/死灵法师 BOSS/三档难度/程序化音效），
// lite 版只是「引擎 v2」的简化重写，两者不是一份代码。
//
// ⚠️ 两个已知差异（都源于"原版是独立静态站"）：
//   1. 存档只在 localStorage（键 `vs-h5-save-v1` / `vs-h5-prefs-v1`），**不再走云端存档**
//      （lite 版用过 shared 的 loadGame/saveGame；`/me` 页「云端存档」文案对 vs 已不准确）。
//   2. 无埋点（lite 版调过 shared 的 track）。
//
// ⚠️ iframe 用 `/vs/index.html` 而不是 `/vs/`：Next 的 `public/` 没有目录索引（会 404）。
export default function VsPage() {
  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-black/10 bg-black shadow-xl">
      <iframe src="/vs/index.html" title="吸血鬼幸存者" className="h-full w-full border-0" allow="fullscreen" />
      <a href="/vs/index.html" target="_blank" rel="noreferrer"
        className="absolute bottom-3 right-3 z-10 rounded-xl border border-black/5 bg-white/70 px-3 py-1.5 text-xs font-medium text-indigo-500 shadow-sm backdrop-blur transition hover:bg-white">
        新窗口打开 ↗
      </a>
    </div>
  )
}
